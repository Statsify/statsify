use cgmath::{Deg, Matrix4, Quaternion, Rotation as _, Rotation3, SquareMatrix, Vector3};
use image::RgbaImage;
use statsify_render_core::material::Material;
use statsify_render_core::mesh::Mesh;
use statsify_render_core::renderer::{Backend, DrawItem, Pipeline, Renderer};
use strum::{EnumIter, IntoEnumIterator};

use crate::armor::{Armor, ArmorPiece};
use crate::error::{Error, Result};
use crate::geometry::coordinate::Coordinate;
use crate::geometry::{BoxGeometry, Geometry, OuterLayerGeometry, Rotation, TextureRegion};
use crate::pose::{Held, PartPose, Pose};
use crate::skin_loader::load_skin_from_memory;

#[derive(Clone, Copy)]
pub enum ModelKind {
  Classic,
  Slim,
}

impl ModelKind {
  pub fn new(slim: bool) -> Self {
    if slim {
      Self::Slim
    } else {
      Self::Classic
    }
  }

  pub(crate) fn arm_width(&self) -> f32 {
    match self {
      ModelKind::Classic => 4.0,
      ModelKind::Slim => 3.0,
    }
  }
}

#[derive(Clone, Copy)]
pub enum ModelOuterLayer {
  // Extrude outer layer (3D)
  D3,
  // Scale outer layer up (2D)
  D2,
}

impl ModelOuterLayer {
  pub fn new(extruded: bool) -> Self {
    if extruded {
      Self::D3
    } else {
      Self::D2
    }
  }
}

const VOXEL_3D_THICKNESS: f32 = 0.75;
const SKULL_SCALE: f32 = 1.1875;
const SKULL_HAT_INFLATION: f32 = 0.25;
const CAPE_SIZE: Coordinate<u32> = (64, 32);
const STANDING_CAPE_ANGLE: f32 = 6.0;

struct Placement {
  position: Vector3<f32>,
  dimensions: Vector3<f32>,
  rotation: Rotation,
}

#[derive(EnumIter, Clone, Copy)]
pub enum Part {
  Head,
  Body,
  RightArm,
  LeftArm,
  RightLeg,
  LeftLeg,
}

impl Part {
  fn placement(self, arm_width: f32, pose: Pose, held: Held) -> Placement {
    let side = match self {
      Part::RightArm | Part::RightLeg => -1.0,
      _ => 1.0,
    };

    let (position, dimensions, rest_angle, pivot_height) = match self {
      Part::Head => (
        Vector3::new(0.0, 11.0, 0.0),
        Vector3::new(8.0, 8.0, 8.0),
        0.0,
        -4.0,
      ),
      Part::Body => (
        Vector3::new(0.0, 1.0, 0.0),
        Vector3::new(8.0, 12.0, 4.0),
        0.0,
        6.0,
      ),
      Part::RightArm | Part::LeftArm => (
        Vector3::new(side * (8.0 + arm_width) / 2.0, 1.0, 0.0),
        Vector3::new(arm_width, 12.0, 4.0),
        side * 7.0,
        4.0,
      ),
      Part::RightLeg | Part::LeftLeg => (
        Vector3::new(side * 2.0, -11.0, 0.0),
        Vector3::new(4.0, 12.0, 4.0),
        side,
        6.0,
      ),
    };

    let PartPose { rotation, offset } = if held.holds(self) {
      pose.holding(self)
    } else {
      pose.part(self)
    };
    let position = position + offset;
    let quaternion = Quaternion::from_angle_z(Deg(rest_angle + rotation.z))
      * Quaternion::from_angle_y(Deg(rotation.y))
      * Quaternion::from_angle_x(Deg(rotation.x));

    Placement {
      position,
      dimensions,
      rotation: Rotation {
        quaternion,
        pivot: position + Vector3::unit_y() * pivot_height,
      },
    }
  }

  // The frame the part turns in, with its origin on the joint, before the pose places the model
  #[cfg(not(target_arch = "wasm32"))]
  pub(crate) fn joint(self, arm_width: f32, pose: Pose, held: Held) -> Matrix4<f32> {
    let rotation = self.placement(arm_width, pose, held).rotation;

    Matrix4::from_translation(rotation.pivot) * Matrix4::from(rotation.quaternion)
  }

  fn skin_layer_locations(self) -> (Coordinate<u32>, Coordinate<u32>) {
    match self {
      Part::Head => ((0, 0), (32, 0)),
      Part::Body => ((16, 16), (16, 32)),
      Part::RightArm => ((40, 16), (40, 32)),
      Part::LeftArm => ((32, 48), (48, 48)),
      Part::RightLeg => ((0, 16), (0, 32)),
      Part::LeftLeg => ((16, 48), (0, 48)),
    }
  }

  fn armor_region(self, layout_size: Coordinate<u32>) -> TextureRegion {
    let location = match self {
      Part::Head => (0, 0),
      Part::Body => (16, 16),
      Part::RightArm | Part::LeftArm => (40, 16),
      Part::RightLeg | Part::LeftLeg => (0, 16),
    };

    TextureRegion {
      location,
      texture_size: layout_size,
      mirror: matches!(self, Part::LeftArm | Part::LeftLeg),
    }
  }

  fn armor_geometry(
    self,
    piece: &ArmorPiece,
    inflation: f32,
    layout_size: Coordinate<u32>,
    pose: Pose,
    held: Held,
  ) -> Geometry {
    let Placement {
      position,
      dimensions,
      rotation,
    } = self.placement(ModelKind::Classic.arm_width(), pose, held);

    let armor_box = |texture_region, inflation| {
      BoxGeometry {
        position,
        dimensions,
        texture_region,
        rotation,
        inflation,
      }
      .create()
    };

    if piece.is_skull() {
      let mut geometry = armor_box(self.armor_region(layout_size), 0.0);

      let hat_region = TextureRegion {
        location: self.skin_layer_locations().1,
        texture_size: layout_size,
        mirror: false,
      };
      geometry.combine(armor_box(hat_region, SKULL_HAT_INFLATION));

      let neck = position - Vector3::unit_y() * dimensions.y / 2.0;
      geometry.scale_around(SKULL_SCALE, neck);

      return geometry;
    }

    let mut geometry = armor_box(self.armor_region(layout_size), inflation);
    geometry.scale_around(self.z_fighting_scale(), position);
    geometry
  }

  // When the meshes exactly overlap a weird flickering occurs called z fighting
  // This is fixed by making some parts slightly bigger
  fn z_fighting_scale(self) -> f32 {
    let z_fighting_scale = 0.002;

    match self {
      Part::Head | Part::LeftLeg => 1.0 + 2.0 * z_fighting_scale,
      Part::Body => 1.0,
      Part::RightArm | Part::LeftArm | Part::RightLeg => 1.0 + z_fighting_scale,
    }
  }
}

struct BodyPart<'a> {
  pub placement: Placement,

  pub image: &'a RgbaImage,

  pub layer1_location: Coordinate<u32>,
  pub layer2_location: Coordinate<u32>,

  pub outer_layer: ModelOuterLayer,
}

impl<'a> BodyPart<'a> {
  fn create(self, scale: f32) -> (Geometry, Geometry) {
    let texture_size = (64, 64);

    let Placement {
      position,
      dimensions,
      rotation,
    } = self.placement;

    let mut inner_geometry = BoxGeometry {
      position,
      dimensions,
      texture_region: TextureRegion {
        location: self.layer1_location,
        texture_size,
        mirror: false,
      },
      rotation,
      inflation: 0.0,
    }
    .create();

    let texture_region = TextureRegion {
      location: self.layer2_location,
      texture_size,
      mirror: false,
    };

    let mut outer_geometry = match self.outer_layer {
      ModelOuterLayer::D3 => OuterLayerGeometry {
        position,
        dimensions,
        image: self.image,
        thickness: VOXEL_3D_THICKNESS,
        texture_region,
        rotation,
        extrude: true,
      }
      .create(),
      ModelOuterLayer::D2 => {
        let mut layer = OuterLayerGeometry {
          position,
          dimensions,
          image: self.image,
          thickness: 0.001,
          texture_region,
          rotation,
          extrude: false,
        }
        .create();
        // In Minecraft the outer layer is scaled up 12.5%
        let center = rotation.quaternion.rotate_vector(position - rotation.pivot) + rotation.pivot;
        layer.scale_around(1.125, center);
        layer
      }
    };

    inner_geometry.scale_around(scale, position);
    outer_geometry.scale_around(scale, position);

    (inner_geometry, outer_geometry)
  }
}

struct Attachment {
  material: Material,
  mesh: Mesh,
  enchanted: bool,
}

impl Attachment {
  fn draw_item<'a>(&'a self, pipeline: Pipeline<'a>) -> DrawItem<'a> {
    DrawItem {
      mesh: &self.mesh,
      material: &self.material,
      pipeline,
      transform: Matrix4::identity(),
    }
  }
}

pub struct Model {
  material: Material,
  meshes: Vec<Mesh>,
  attachments: Vec<Attachment>,
  glint: Option<Material>,
  pose: Pose,
  held: Held,
  points: Vec<Vector3<f32>>,
}

fn posed_mesh<T: Backend>(
  renderer: &Renderer<T>,
  pose: Pose,
  mut geometry: Geometry,
  points: &mut Vec<Vector3<f32>>,
) -> Mesh {
  pose.place(&mut geometry);
  points.extend(
    geometry
      .vertices
      .iter()
      .map(|vertex| Vector3::from(vertex.position)),
  );
  Mesh::from_geometry(renderer.device(), geometry)
}

#[derive(Default)]
pub struct ModelOptions<'a> {
  pub armor: Armor,
  pub glint: Option<&'a [u8]>,
  pub cape: Option<&'a [u8]>,
  pub pose: Pose,
  pub held: Held,
}

impl Model {
  pub fn load<T: Backend>(
    renderer: &Renderer<T>,
    skin: &[u8],
    kind: ModelKind,
    outer_layer: ModelOuterLayer,
    options: &ModelOptions,
  ) -> Result<Self> {
    let armor = &options.armor;
    let pose = options.pose;
    let held = options.held;
    let arm_width = kind.arm_width();
    let image = load_skin_from_memory(skin)?;

    let (inner_geometries, outer_geometries): (Vec<Geometry>, Vec<Geometry>) = Part::iter()
      .map(|part| {
        let (layer1_location, layer2_location) = part.skin_layer_locations();

        BodyPart {
          placement: part.placement(arm_width, pose, held),
          image: &image,
          layer1_location,
          layer2_location,
          outer_layer: if armor.flattens(part) {
            ModelOuterLayer::D2
          } else {
            outer_layer
          },
        }
        .create(part.z_fighting_scale())
      })
      .unzip();

    let mut points = vec![];
    let meshes = inner_geometries
      .into_iter()
      .chain(outer_geometries)
      .map(|geometry| posed_mesh(renderer, pose, geometry, &mut points))
      .collect();

    let mut model = Self {
      material: renderer.material(&image),
      meshes,
      attachments: vec![],
      glint: None,
      pose,
      held,
      points,
    };

    model.attach_armor(renderer, armor)?;

    if armor.pieces().any(|(piece, ..)| piece.enchanted) {
      let glint = image::load_from_memory(options.glint.ok_or(Error::MissingGlint)?)?;
      model.glint = Some(renderer.glint_material(&glint.into_rgba8()));
    }

    if let Some(cape) = options.cape {
      model.attach_cape(
        renderer,
        &image::load_from_memory(cape)?.into_rgba8(),
        armor.chestplate.is_some(),
      );
    }

    Ok(model)
  }

  #[cfg(not(target_arch = "wasm32"))]
  pub fn points(&self) -> &[Vector3<f32>] {
    &self.points
  }

  fn attach_armor<T: Backend>(&mut self, renderer: &Renderer<T>, armor: &Armor) -> Result<()> {
    for (piece, inflation, parts) in armor.pieces() {
      let texture = piece.load_texture()?;
      let layout_size = (64, 64 * texture.height() / texture.width());
      let mut geometry = Geometry::new(vec![], vec![]);

      for part in parts {
        geometry.combine(part.armor_geometry(piece, inflation, layout_size, self.pose, self.held));
      }

      self.attach(renderer, &texture, geometry, piece.enchanted);
    }

    Ok(())
  }

  fn attach_cape<T: Backend>(
    &mut self,
    renderer: &Renderer<T>,
    cape: &RgbaImage,
    chestplate: bool,
  ) {
    let body = Part::Body.placement(
      ModelKind::Classic.arm_width(),
      Pose::Standing,
      Held::default(),
    );

    let (lift, gap) = if chestplate { (0.85, 1.1) } else { (0.0, 0.0) };
    let top = body.position.y + body.dimensions.y / 2.0 + lift;
    let back = body.position.z - body.dimensions.z / 2.0 - gap;

    let dimensions = Vector3::new(10.0, 16.0, 1.0);
    let position = Vector3::new(0.0, top - dimensions.y / 2.0, back - dimensions.z / 2.0);

    let facing_back = Quaternion::from_angle_y(Deg(180.0));

    let mut geometry = BoxGeometry {
      position,
      dimensions,
      texture_region: TextureRegion {
        location: (0, 0),
        texture_size: CAPE_SIZE,
        mirror: false,
      },
      rotation: Rotation {
        quaternion: facing_back,
        pivot: position,
      },
      inflation: 0.0,
    }
    .create();

    let PartPose { rotation, offset } = self.pose.cape();

    geometry.rotate_around(Rotation {
      quaternion: Quaternion::from_angle_x(Deg(STANDING_CAPE_ANGLE + rotation.x)),
      pivot: Vector3::new(0.0, top, back),
    });
    geometry.translate(offset);

    self.attach(renderer, cape, geometry, false);
  }

  fn attach<T: Backend>(
    &mut self,
    renderer: &Renderer<T>,
    image: &RgbaImage,
    geometry: Geometry,
    enchanted: bool,
  ) {
    self.attachments.push(Attachment {
      material: renderer.material(image),
      mesh: posed_mesh(renderer, self.pose, geometry, &mut self.points),
      enchanted,
    });
  }

  // Partly transparent texels blend in this order: the skin, then what the player wears
  pub fn draw_items(&self) -> Vec<DrawItem<'_>> {
    let mut items = vec![];

    for mesh in &self.meshes {
      items.push(DrawItem {
        mesh,
        material: &self.material,
        pipeline: Pipeline::Skin,
        transform: Matrix4::identity(),
      });
    }

    for attachment in &self.attachments {
      if !attachment.enchanted {
        items.push(attachment.draw_item(Pipeline::Worn(None)));
      }
    }

    if let Some(glint) = &self.glint {
      for attachment in &self.attachments {
        if attachment.enchanted {
          items.push(attachment.draw_item(Pipeline::Worn(Some(glint))));
        }
      }
    }

    items
  }
}
