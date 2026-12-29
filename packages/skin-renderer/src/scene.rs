use std::collections::HashMap;
use std::f32::consts::FRAC_PI_2;
use std::sync::{Arc, Mutex, PoisonError};

use cgmath::{EuclideanSpace, InnerSpace, Matrix4, Point3, Transform as _, Vector3, Zero};
use image::RgbaImage;
use napi::bindgen_prelude::{Buffer, Uint8Array};
use napi_derive::napi;
use statsify_minecraft_models::{bake_model, load_texture, Display, Pack, Quad, UNITS_PER_BLOCK};
use statsify_render_core::camera::{Camera, OrbitalCamera};
use statsify_render_core::geometry::vertex::Vertex;
use statsify_render_core::geometry::Geometry;
use statsify_render_core::material::Material;
use statsify_render_core::mesh::Mesh;
use statsify_render_core::renderer::native::NativeBackend;
use statsify_render_core::renderer::{DrawItem, Pipeline, Renderer};
use statsify_render_core::ALPHA_CUTOFF;

use crate::armor::Armor;
use crate::attachment::{
  bone_transform, item_transform, root_transform, Bone, DisplayContext, Wearer,
};
use crate::error::{Error, Result};
use crate::model::{Model, ModelKind, ModelOptions, ModelOuterLayer};
use crate::mount::{Mount, SceneMount};
use crate::native::draw_blocking;
use crate::pose::{Held, Pose};

// Of the output's shorter side, left clear on each side of the scene
const MARGIN: f32 = 0.04;

#[napi(object)]
pub struct PackAssets {
  /// Model JSON by name under `models`, such as `block/furnace`.
  pub models: HashMap<String, String>,
  /// Texture PNGs by name under `textures`, such as `items/hypixel_kart_red`.
  pub textures: HashMap<String, Uint8Array>,
  /// Animation metadata (`.png.mcmeta`) by the name of its texture.
  pub mcmeta: HashMap<String, String>,
}

#[napi(object)]
pub struct ScenePlayer {
  pub skin: Uint8Array,
  pub slim: bool,
  pub extruded: bool,
  pub armor: Option<Armor>,
  /// Enchantment glint texture (PNG), needed when an armor piece is enchanted.
  pub glint: Option<Uint8Array>,
  /// Cape texture (PNG).
  pub cape: Option<Uint8Array>,
  /// Sits on the scene's mount when there is one, stands otherwise.
  pub pose: Option<Pose>,
}

#[napi(object)]
pub struct ModelInstance {
  /// Model name in the library, such as `block/furnace`.
  pub model: String,
  /// What the model hangs from. On `root`, a display context wears it on an invisible armor stand
  /// where the player stands, which the game draws at 16/15 the player's size.
  pub bone: Bone,
  /// Which of the model's `display` transforms places it, with the game's chain for a worn
  /// (`head`) or held (`thirdperson`) item. Without one, the model is centered on the bone, a block
  /// to 16 pixels.
  pub display: Option<DisplayContext>,
  /// Moves the placed model in its bone's frame, in pixels (sixteenths of a block).
  pub translation: Option<(f64, f64, f64)>,
  /// Whether the camera fits the model in the frame, true by default. A model left out still
  /// draws, cut off at the frame's edges.
  pub framed: Option<bool>,
}

#[napi(object)]
pub struct Scene {
  pub player: Option<ScenePlayer>,
  /// What the player rides, seated on its saddle. Without a player, it's drawn alone.
  pub mount: Option<SceneMount>,
  pub models: Vec<ModelInstance>,
}

#[napi(object)]
pub struct SceneOutput {
  pub width: u32,
  pub height: u32,
  /// Camera angle around the scene in radians: 0 faces the player's front, π the back.
  pub yaw: f64,
  /// Camera angle above the horizon in radians.
  pub pitch: f64,
}

struct LoadedTexture {
  material: Material,
  /// The frame drawn, kept to tell which faces show.
  image: RgbaImage,
}

impl LoadedTexture {
  /// Whether a face over these texture coordinates has a texel that passes the alpha test.
  fn shows(&self, uvs: [[f32; 2]; 4]) -> bool {
    let (min, max) = uvs
      .into_iter()
      .fold(([f32::MAX; 2], [f32::MIN; 2]), |(min, max), [u, v]| {
        (
          [min[0].min(u), min[1].min(v)],
          [max[0].max(u), max[1].max(v)],
        )
      });

    // At least the texel under a face too thin to cover one
    let texels = |min: f32, max: f32, size: u32| {
      let start = ((min * size as f32).floor() as u32).min(size - 1);
      start..((max * size as f32).ceil() as u32).clamp(start + 1, size)
    };

    let (width, height) = self.image.dimensions();
    let columns = texels(min[0], max[0], width);

    texels(min[1], max[1], height).any(|y| {
      columns
        .clone()
        .any(|x| self.image.get_pixel(x, y)[3] > ALPHA_CUTOFF)
    })
  }
}

struct LoadedPart {
  mesh: Mesh,
  texture: Arc<LoadedTexture>,
  /// The corners of the faces that show.
  points: Vec<Point3<f32>>,
}

impl LoadedPart {
  fn new<'a>(
    renderer: &Renderer<NativeBackend>,
    texture: Arc<LoadedTexture>,
    quads: impl Iterator<Item = &'a Quad>,
  ) -> Self {
    let mut geometry = Geometry::new(vec![], vec![]);
    let mut points = vec![];

    for quad in quads {
      let base = geometry.vertices.len() as u32;
      let uvs = quad.uvs.map(|uv| uv.map(|c| c as f32));

      let corners = quad.corners.map(|corner| {
        Vector3::from(corner.map(|c| c as f32)) / UNITS_PER_BLOCK - Vector3::new(0.5, 0.5, 0.5)
      });

      let [a, b, c, _] = corners;
      let normal = (b - a).cross(c - b).normalize();

      geometry.vertices.extend(
        corners
          .into_iter()
          .zip(uvs)
          .map(|(corner, uv)| Vertex::new(corner, uv, normal)),
      );
      geometry
        .indices
        .extend([0, 1, 2, 0, 2, 3].map(|index| base + index));

      if texture.shows(uvs) {
        points.extend(corners.map(Point3::from_vec));
      }
    }

    Self {
      mesh: Mesh::from_geometry(renderer.device(), geometry),
      texture,
      points,
    }
  }
}

struct LoadedModel {
  parts: Vec<LoadedPart>,
  display: Display,
}

#[derive(Default)]
struct Cache {
  models: HashMap<String, Arc<LoadedModel>>,
  textures: HashMap<String, Arc<LoadedTexture>>,
}

/// A resource pack's models and textures, baked and uploaded the first time a scene uses them.
#[napi]
#[derive(Clone)]
pub struct ModelLibrary {
  pack: Arc<Pack>,
  cache: Arc<Mutex<Cache>>,
}

#[napi]
impl ModelLibrary {
  #[napi(constructor)]
  pub fn new(assets: PackAssets) -> Self {
    let pack = Pack {
      models: assets.models,
      textures: assets
        .textures
        .into_iter()
        .map(|(name, bytes)| (name, bytes.to_vec()))
        .collect(),
      mcmeta: assets.mcmeta,
    };

    Self {
      pack: Arc::new(pack),
      cache: Arc::default(),
    }
  }
}

impl ModelLibrary {
  fn model(&self, renderer: &Renderer<NativeBackend>, name: &str) -> Result<Arc<LoadedModel>> {
    // A load either finishes before it's cached or leaves the cache untouched
    let mut cache = self.cache.lock().unwrap_or_else(PoisonError::into_inner);

    if let Some(model) = cache.models.get(name) {
      return Ok(Arc::clone(model));
    }

    let baked = bake_model(&self.pack, name)?;
    let mut parts = Vec::with_capacity(baked.textures.len());

    for (index, name) in baked.textures.into_iter().enumerate() {
      let texture = match cache.textures.get(&name) {
        Some(texture) => Arc::clone(texture),
        None => {
          let texture = Arc::new(self.upload_texture(renderer, &name)?);
          cache.textures.insert(name, Arc::clone(&texture));
          texture
        }
      };

      let quads = baked.quads.iter().filter(|quad| quad.texture == index);
      parts.push(LoadedPart::new(renderer, texture, quads));
    }

    let model = Arc::new(LoadedModel {
      parts,
      display: baked.display,
    });

    cache.models.insert(name.to_string(), Arc::clone(&model));
    Ok(model)
  }

  fn upload_texture(
    &self,
    renderer: &Renderer<NativeBackend>,
    name: &str,
  ) -> Result<LoadedTexture> {
    let image = load_texture(&self.pack, name)?;

    Ok(LoadedTexture {
      material: renderer.material(&image),
      image,
    })
  }
}

#[napi]
pub async fn render_scene(
  library: &ModelLibrary,
  scene: Scene,
  output: SceneOutput,
) -> napi::Result<Buffer> {
  let library = library.clone();
  draw_blocking(move |renderer| draw_scene(renderer, &library, scene, output)).await
}

fn draw_scene(
  renderer: &Renderer<NativeBackend>,
  library: &ModelLibrary,
  scene: Scene,
  output: SceneOutput,
) -> Result<Vec<u8>> {
  let player = match scene.player {
    Some(player) => {
      let kind = ModelKind::new(player.slim);
      let holds = |bone: Bone| scene.models.iter().any(|instance| instance.bone == bone);

      let wearer = Wearer {
        kind,
        pose: player.pose.unwrap_or(if scene.mount.is_some() {
          Pose::Sit
        } else {
          Pose::Standing
        }),
        held: Held {
          right: holds(Bone::RightHand),
          left: holds(Bone::LeftHand),
        },
      };

      let model = Model::load(
        renderer,
        &player.skin,
        kind,
        ModelOuterLayer::new(player.extruded),
        &ModelOptions {
          armor: player.armor.unwrap_or_default(),
          glint: player.glint.as_deref(),
          cape: player.cape.as_deref(),
          pose: wearer.pose,
          held: wearer.held,
        },
      )?;

      Some((model, wearer))
    }
    None => None,
  };

  let mut models = Vec::with_capacity(scene.models.len());
  let (mut points, mut unframed) = (Vec::new(), Vec::new());

  for instance in &scene.models {
    let bone = match (instance.bone, &player) {
      (Bone::Root, _) => root_transform(instance.display),
      (bone, Some((_, wearer))) => bone_transform(bone, wearer),
      (_, None) => return Err(Error::MissingPlayer),
    };

    let translation = instance.translation.map_or(Vector3::zero(), |(x, y, z)| {
      Vector3::new(x as f32, y as f32, z as f32)
    });

    let model = library.model(renderer, &instance.model)?;

    let transform = bone
      * Matrix4::from_translation(translation)
      * item_transform(instance.display, &model.display);

    let placed = if instance.framed.unwrap_or(true) {
      &mut points
    } else {
      &mut unframed
    };

    placed.extend(
      model
        .parts
        .iter()
        .flat_map(|part| &part.points)
        .map(|&point| transform.transform_point(point).to_vec()),
    );

    models.push((model, transform));
  }

  let mount = scene
    .mount
    .as_ref()
    .map(|mount| Mount::load(renderer, mount, player.is_some()))
    .transpose()?;

  let mut items = Vec::new();

  if let Some(mount) = &mount {
    items.push(mount.draw_item());
    points.extend_from_slice(mount.points());
  }

  for (model, transform) in &models {
    for part in &model.parts {
      items.push(DrawItem {
        mesh: &part.mesh,
        material: &part.texture.material,
        pipeline: Pipeline::Model,
        transform: *transform,
      });
    }
  }

  if let Some((model, _)) = &player {
    items.extend(model.draw_items());

    points.extend_from_slice(model.points());
  }

  if points.is_empty() {
    return Err(Error::NothingToFrame);
  }

  let SceneOutput {
    width,
    height,
    yaw,
    pitch,
  } = output;

  let middle = points.iter().sum::<Vector3<f32>>() / points.len() as f32;

  let camera = OrbitalCamera::new(Point3::from_vec(middle), width as f32, height as f32)
    .with_theta(yaw as f32)
    .with_phi(FRAC_PI_2 - pitch as f32)
    .framed(&points, &unframed, MARGIN * width.min(height) as f32);

  Ok(renderer.render(&items, &Camera::Orbital(camera), width, height)?)
}
