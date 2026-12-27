use cgmath::{Deg, Matrix3, Matrix4, Rotation as _, Vector3};
use image::RgbaImage;
use strum::{EnumIter, IntoEnumIterator};

use crate::armor::{Armor, ArmorLayer, ArmorPiece};
use crate::error::{Error, Result};
use crate::geometry::coordinate::Coordinate;
use crate::geometry::{
  axis_angle, BoxGeometry, Geometry, OuterLayerGeometry, Rotation, TextureRegion,
};
use crate::instance::InstanceRaw;
use crate::material::Material;
use crate::mesh::{DrawMesh, Mesh};
use crate::pose::{PartPose, Pose};
use crate::renderer::{Backend, SkinRenderer};
use crate::skin_loader::{load_cape_from_memory, load_skin_from_memory, CAPE_SIZE};

pub enum ModelKind {
  Classic,
  Slim,
}

impl ModelKind {
  fn arm_width(&self) -> f32 {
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

const VOXEL_3D_THICKNESS: f32 = 0.75;
const SKULL_SCALE: f32 = 1.1875;
const STANDING_CAPE_ANGLE: f32 = 6.0;

struct Placement {
  position: Vector3<f32>,
  dimensions: Vector3<f32>,
  rotation: Option<Rotation>,
}

#[derive(EnumIter, Clone, Copy, PartialEq)]
pub enum Part {
  Head,
  Body,
  RightArm,
  LeftArm,
  RightLeg,
  LeftLeg,
}

impl Part {
  fn placement(self, arm_width: f32, pose: Pose) -> Placement {
    let side = match self {
      Part::RightArm | Part::RightLeg => -1.0,
      _ => 1.0,
    };

    let (mut position, dimensions, rest_angle, pivot_height) = match self {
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

    let quaternion = match pose.part(self) {
      None if self == Part::Body => None,
      None => Some(axis_angle(Vector3::unit_z(), Deg(rest_angle))),
      Some(PartPose { rotation, offset }) => {
        position += offset;

        Some(
          axis_angle(Vector3::unit_z(), Deg(rest_angle + rotation.z))
            * axis_angle(Vector3::unit_y(), Deg(rotation.y))
            * axis_angle(Vector3::unit_x(), Deg(rotation.x)),
        )
      }
    };

    Placement {
      position,
      dimensions,
      rotation: quaternion.map(|quaternion| Rotation {
        quaternion,
        pivot: position + Vector3::unit_y() * pivot_height,
      }),
    }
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
    layer: ArmorLayer,
    layout_size: Coordinate<u32>,
    pose: Pose,
  ) -> Geometry {
    let Placement {
      position,
      dimensions,
      rotation,
    } = self.placement(ModelKind::Classic.arm_width(), pose);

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

    let (inflation, hat_inflation) = if piece.is_skull() {
      (0.0, 0.25)
    } else {
      (layer.inflation(), layer.inflation() + 0.5)
    };

    let mut geometry = armor_box(self.armor_region(layout_size), inflation);

    if self == Part::Head {
      let hat_region = TextureRegion {
        location: self.skin_layer_locations().1,
        texture_size: layout_size,
        mirror: false,
      };

      geometry.combine(armor_box(hat_region, hat_inflation));
    }

    if piece.is_skull() {
      let neck = position - Vector3::unit_y() * dimensions.y / 2.0;
      geometry.scale_around(SKULL_SCALE, neck);
    } else {
      geometry.scale_around(self.z_fighting_scale(), position);
    }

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
        let center = rotation.map_or(position, |rotation| {
          rotation.quaternion.rotate_vector(position - rotation.pivot) + rotation.pivot
        });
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

pub struct Model {
  material: Material,
  meshes: Vec<Mesh>,
  attachments: Vec<Attachment>,
  glint: Option<Material>,
  pose: Pose,
  points: Vec<Vector3<f32>>,
}

fn posed_mesh(
  device: &wgpu::Device,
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
  Mesh::from_geometry(device, geometry)
}

#[derive(Default)]
pub struct ModelOptions<'a> {
  pub armor: Armor,
  pub glint: Option<&'a [u8]>,
  pub cape: Option<&'a [u8]>,
  pub pose: Pose,
}

impl Model {
  pub fn load<T: Backend>(
    renderer: &SkinRenderer<T>,
    skin: &[u8],
    kind: ModelKind,
    outer_layer: ModelOuterLayer,
    options: &ModelOptions,
  ) -> Result<Self> {
    let armor = &options.armor;
    let pose = options.pose;
    let arm_width = kind.arm_width();
    let image = load_skin_from_memory(skin)?;

    let (inner_geometries, outer_geometries): (Vec<Geometry>, Vec<Geometry>) = Part::iter()
      .map(|part| {
        let (layer1_location, layer2_location) = part.skin_layer_locations();

        BodyPart {
          placement: part.placement(arm_width, pose),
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
      .map(|geometry| posed_mesh(renderer.device(), pose, geometry, &mut points))
      .collect();

    let mut model = Self {
      material: renderer.material(&image),
      meshes,
      attachments: vec![],
      glint: None,
      pose,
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
        &load_cape_from_memory(cape)?,
        armor.chestplate.is_some(),
      );
    }

    Ok(model)
  }

  pub fn points(&self) -> &[Vector3<f32>] {
    &self.points
  }

  fn attach_armor<T: Backend>(&mut self, renderer: &SkinRenderer<T>, armor: &Armor) -> Result<()> {
    for (piece, layer, parts) in armor.pieces() {
      let texture = piece.load_texture()?;
      let layout_size = (64, 64 * texture.height() / texture.width());
      let mut geometry = Geometry::new(vec![], vec![]);

      for part in parts {
        geometry.combine(part.armor_geometry(piece, layer, layout_size, self.pose));
      }

      self.attach(renderer, &texture, geometry, piece.enchanted);
    }

    Ok(())
  }

  pub fn glint(&self) -> Option<&Material> {
    self.glint.as_ref()
  }

  fn attach_cape<T: Backend>(
    &mut self,
    renderer: &SkinRenderer<T>,
    cape: &RgbaImage,
    chestplate: bool,
  ) {
    let body = Part::Body.placement(ModelKind::Classic.arm_width(), Pose::Standing);

    let (lift, gap) = if chestplate { (0.85, 1.1) } else { (0.0, 0.0) };
    let top = body.position.y + body.dimensions.y / 2.0 + lift;
    let back = body.position.z - body.dimensions.z / 2.0 - gap;

    let dimensions = Vector3::new(10.0, 16.0, 1.0);
    let position = Vector3::new(0.0, top - dimensions.y / 2.0, back - dimensions.z / 2.0);

    let facing_back = axis_angle(Vector3::unit_y(), Deg(180.0));

    let mut geometry = BoxGeometry {
      position,
      dimensions,
      texture_region: TextureRegion {
        location: (0, 0),
        texture_size: CAPE_SIZE,
        mirror: false,
      },
      rotation: Some(Rotation {
        quaternion: facing_back,
        pivot: position,
      }),
      inflation: 0.0,
    }
    .create();

    let PartPose { rotation, offset } = self.pose.cape();

    geometry.rotate_around(Rotation {
      quaternion: axis_angle(Vector3::unit_x(), Deg(STANDING_CAPE_ANGLE + rotation.x)),
      pivot: Vector3::new(0.0, top, back),
    });
    geometry.translate(offset);

    self.attach(renderer, cape, geometry, false);
  }

  fn attach<T: Backend>(
    &mut self,
    renderer: &SkinRenderer<T>,
    image: &RgbaImage,
    geometry: Geometry,
    enchanted: bool,
  ) {
    self.attachments.push(Attachment {
      material: renderer.material(image),
      mesh: posed_mesh(renderer.device(), self.pose, geometry, &mut self.points),
      enchanted,
    });
  }

  pub fn to_raw() -> InstanceRaw {
    let position = Vector3::new(0.0, 0.0, 0.0);
    let rotation = axis_angle(Vector3::unit_y(), Deg(0.0));

    InstanceRaw {
      model: (Matrix4::from_translation(position) * Matrix4::from(rotation)).into(),
      normal: Matrix3::from(rotation).into(),
    }
  }
}

pub trait DrawModel<'a> {
  fn draw_model(
    &mut self,
    model: &'a Model,
    camera_bind_group: &'a wgpu::BindGroup,
    light_bind_group: &'a wgpu::BindGroup,
  );

  fn draw_attachments(
    &mut self,
    model: &'a Model,
    enchanted: bool,
    camera_bind_group: &'a wgpu::BindGroup,
    light_bind_group: &'a wgpu::BindGroup,
  );
}

impl<'a> DrawModel<'a> for wgpu::RenderPass<'a> {
  fn draw_model(
    &mut self,
    model: &'a Model,
    camera_bind_group: &'a wgpu::BindGroup,
    light_bind_group: &'a wgpu::BindGroup,
  ) {
    model.meshes.iter().for_each(|mesh| {
      self.draw_mesh(mesh, &model.material, camera_bind_group, light_bind_group);
    });
  }

  fn draw_attachments(
    &mut self,
    model: &'a Model,
    enchanted: bool,
    camera_bind_group: &'a wgpu::BindGroup,
    light_bind_group: &'a wgpu::BindGroup,
  ) {
    model
      .attachments
      .iter()
      .filter(|attachment| attachment.enchanted == enchanted)
      .for_each(|attachment| {
        self.draw_mesh(
          &attachment.mesh,
          &attachment.material,
          camera_bind_group,
          light_bind_group,
        );
      });
  }
}
