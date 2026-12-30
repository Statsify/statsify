mod backend;
#[cfg(not(target_arch = "wasm32"))]
pub mod native;
#[cfg(target_arch = "wasm32")]
pub mod wasm;

use std::mem::size_of;

use bytemuck::cast_slice;
use cgmath::{Matrix4, Transform};
use image::RgbaImage;
use wgpu::util::DeviceExt;
#[cfg(target_arch = "wasm32")]
use winit::dpi::PhysicalSize;
#[cfg(target_arch = "wasm32")]
use winit::event::{ElementState, MouseScrollDelta};

pub use self::backend::Backend;
use crate::camera::{Camera, CameraBehavior, CameraUniform};
use crate::error::Result;
use crate::geometry::vertex::{Vertex, VertexDescriptor};
use crate::instance::InstanceRaw;
use crate::light::LightUniform;
use crate::material::Material;
use crate::mesh::{DrawMesh, Mesh};
use crate::texture::Texture;

pub enum Pipeline<'a> {
  // Opaque texels, then a blending material's partly transparent ones sorted back to front
  Model,
  // Model for a player's skin, which sorts as one draw with what they wear
  Skin,
  // Skin for what a player wears, with both sides of each face and an enchanted piece's glint
  Worn(Option<&'a Material>),
}

pub struct DrawItem<'a> {
  pub mesh: &'a Mesh,
  pub material: &'a Material,
  pub pipeline: Pipeline<'a>,
  pub transform: Matrix4<f32>,
}

struct Pipelines {
  cutout: wgpu::RenderPipeline,
  blended: wgpu::RenderPipeline,
  worn_cutout: wgpu::RenderPipeline,
  worn_blended: wgpu::RenderPipeline,
  enchanted_cutout: wgpu::RenderPipeline,
  enchanted_blended: wgpu::RenderPipeline,
}

impl Pipelines {
  fn select<'a>(
    &self,
    pipeline: &Pipeline<'a>,
    blended: bool,
  ) -> (&wgpu::RenderPipeline, Option<&'a Material>) {
    match (pipeline, blended) {
      (Pipeline::Worn(Some(glint)), false) => (&self.enchanted_cutout, Some(*glint)),
      (Pipeline::Worn(Some(glint)), true) => (&self.enchanted_blended, Some(*glint)),
      (Pipeline::Worn(None), false) => (&self.worn_cutout, None),
      (Pipeline::Worn(None), true) => (&self.worn_blended, None),
      (_, false) => (&self.cutout, None),
      (_, true) => (&self.blended, None),
    }
  }
}

pub struct SkinRenderer<T: Backend> {
  backend: T,

  texture_bind_group_layout: wgpu::BindGroupLayout,
  sampler: wgpu::Sampler,
  glint_sampler: wgpu::Sampler,

  uniform_bind_group_layout: wgpu::BindGroupLayout,
  pipelines: Pipelines,
}

impl<T: Backend> SkinRenderer<T> {
  fn create(backend: T) -> Self {
    let device = backend.device();

    let texture_bind_group_layout =
      device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        entries: &[
          wgpu::BindGroupLayoutEntry {
            binding: 0,
            visibility: wgpu::ShaderStages::FRAGMENT,
            ty: wgpu::BindingType::Texture {
              multisampled: false,
              view_dimension: wgpu::TextureViewDimension::D2,
              sample_type: wgpu::TextureSampleType::Float { filterable: true },
            },
            count: None,
          },
          wgpu::BindGroupLayoutEntry {
            binding: 1,
            visibility: wgpu::ShaderStages::FRAGMENT,
            ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
            count: None,
          },
        ],
        label: Some("texture_bind_group_layout"),
      });

    let sampler = device.create_sampler(&wgpu::SamplerDescriptor::default());

    let glint_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
      address_mode_u: wgpu::AddressMode::Repeat,
      address_mode_v: wgpu::AddressMode::Repeat,
      mag_filter: wgpu::FilterMode::Linear,
      min_filter: wgpu::FilterMode::Linear,
      ..Default::default()
    });

    let uniform_bind_group_layout =
      device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        entries: &[wgpu::BindGroupLayoutEntry {
          binding: 0,
          visibility: wgpu::ShaderStages::VERTEX | wgpu::ShaderStages::FRAGMENT,
          ty: wgpu::BindingType::Buffer {
            ty: wgpu::BufferBindingType::Uniform,
            has_dynamic_offset: false,
            min_binding_size: None,
          },
          count: None,
        }],
        label: Some("uniform_bind_group_layout"),
      });

    let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
      label: Some("shader.wgsl"),
      source: wgpu::ShaderSource::Wgsl(include_str!("shader.wgsl").into()),
    });

    let bind_group_layouts = [
      Some(&texture_bind_group_layout),
      Some(&uniform_bind_group_layout),
      Some(&uniform_bind_group_layout),
    ];

    let enchanted_bind_group_layouts = [
      Some(&texture_bind_group_layout),
      Some(&uniform_bind_group_layout),
      Some(&uniform_bind_group_layout),
      Some(&texture_bind_group_layout),
    ];

    let create = |layouts: &[Option<&wgpu::BindGroupLayout>], fragment_entry_point, cull_mode| {
      Self::create_render_pipeline(
        device,
        &shader,
        layouts,
        backend.format(),
        fragment_entry_point,
        cull_mode,
      )
    };

    let back = Some(wgpu::Face::Back);

    let pipelines = Pipelines {
      cutout: create(&bind_group_layouts, "fs_cutout", back),
      blended: create(&bind_group_layouts, "fs_blended", back),
      worn_cutout: create(&bind_group_layouts, "fs_cutout", None),
      worn_blended: create(&bind_group_layouts, "fs_blended", None),
      enchanted_cutout: create(&enchanted_bind_group_layouts, "fs_enchanted_cutout", None),
      enchanted_blended: create(&enchanted_bind_group_layouts, "fs_enchanted_blended", None),
    };

    Self {
      backend,

      texture_bind_group_layout,
      sampler,
      glint_sampler,

      uniform_bind_group_layout,
      pipelines,
    }
  }

  fn create_render_pipeline(
    device: &wgpu::Device,
    shader: &wgpu::ShaderModule,
    bind_group_layouts: &[Option<&wgpu::BindGroupLayout>],
    format: wgpu::TextureFormat,
    fragment_entry_point: &str,
    cull_mode: Option<wgpu::Face>,
  ) -> wgpu::RenderPipeline {
    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
      label: Some("Render Pipeline Layout"),
      bind_group_layouts,
      immediate_size: 0,
    });

    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
      label: Some("Render Pipeline"),
      layout: Some(&layout),
      vertex: wgpu::VertexState {
        module: shader,
        entry_point: Some("vs_main"),
        buffers: &[Some(Vertex::descriptor()), Some(InstanceRaw::descriptor())],
        compilation_options: wgpu::PipelineCompilationOptions::default(),
      },
      fragment: Some(wgpu::FragmentState {
        module: shader,
        entry_point: Some(fragment_entry_point),
        targets: &[Some(wgpu::ColorTargetState {
          format,
          blend: Some(wgpu::BlendState::ALPHA_BLENDING),
          write_mask: wgpu::ColorWrites::ALL,
        })],
        compilation_options: wgpu::PipelineCompilationOptions::default(),
      }),
      primitive: wgpu::PrimitiveState {
        topology: wgpu::PrimitiveTopology::TriangleList,
        strip_index_format: None,
        front_face: wgpu::FrontFace::Ccw,
        cull_mode,
        polygon_mode: wgpu::PolygonMode::Fill,
        unclipped_depth: false,
        conservative: false,
      },
      depth_stencil: Some(wgpu::DepthStencilState {
        format: Texture::DEPTH_FORMAT,
        depth_write_enabled: Some(true),
        depth_compare: Some(wgpu::CompareFunction::LessEqual),
        stencil: wgpu::StencilState::default(),
        bias: wgpu::DepthBiasState::default(),
      }),
      multisample: wgpu::MultisampleState {
        count: 1,
        mask: !0,
        alpha_to_coverage_enabled: false,
      },
      multiview_mask: None,
      cache: None,
    })
  }

  fn render_sync(
    &self,
    items: &[DrawItem<'_>],
    camera: &Camera,
    view: &wgpu::TextureView,
    depth_view: &wgpu::TextureView,
  ) -> wgpu::CommandEncoder {
    let device = self.backend.device();
    let camera_bind_group = self.uniform_bind_group(cast_slice(&[CameraUniform::new(camera)]));
    let light_bind_group = self.uniform_bind_group(cast_slice(&[LightUniform::from(camera)]));

    let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
      label: Some("Render Encoder"),
    });

    let instances: Vec<InstanceRaw> = items
      .iter()
      .map(|item| InstanceRaw::new(item.transform))
      .collect();

    let instance_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: Some("Instance Buffer"),
      contents: cast_slice(&instances),
      usage: wgpu::BufferUsages::VERTEX,
    });

    let instance_size = size_of::<InstanceRaw>() as wgpu::BufferAddress;

    let mut groups = Vec::new();
    let mut worn = Vec::new();

    for (index, item) in items.iter().enumerate() {
      match item.pipeline {
        Pipeline::Model if item.material.blends => groups.push(vec![index]),
        Pipeline::Skin | Pipeline::Worn(_) if item.material.blends => worn.push(index),
        _ => {}
      }
    }

    if !worn.is_empty() {
      groups.push(worn);
    }

    let view_projection = camera.view_projection_matrix();

    let depth = |group: &[usize]| {
      let sum: f32 = group
        .iter()
        .map(|&index| {
          let item = &items[index];
          let center = item.transform.transform_point(item.mesh.center);
          (view_projection * center.to_homogeneous()).w
        })
        .sum();

      sum / group.len() as f32
    };

    let mut by_depth: Vec<(f32, Vec<usize>)> = groups
      .into_iter()
      .map(|group| (depth(&group), group))
      .collect();
    by_depth.sort_by(|(a, _), (b, _)| b.total_cmp(a));

    let draws = (0..items.len()).map(|index| (index, false)).chain(
      by_depth
        .iter()
        .flat_map(|(_, group)| group)
        .map(|&index| (index, true)),
    );

    {
      let mut render_pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
        label: Some("Render Pass"),
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
          view,
          resolve_target: None,
          depth_slice: None,
          ops: wgpu::Operations {
            load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
            store: wgpu::StoreOp::Store,
          },
        })],
        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
          view: depth_view,
          depth_ops: Some(wgpu::Operations {
            load: wgpu::LoadOp::Clear(1.0),
            store: wgpu::StoreOp::Store,
          }),
          stencil_ops: None,
        }),
        occlusion_query_set: None,
        timestamp_writes: None,
        multiview_mask: None,
      });

      for (index, blended) in draws {
        let item = &items[index];
        let (pipeline, glint) = self.pipelines.select(&item.pipeline, blended);
        render_pass.set_pipeline(pipeline);

        if let Some(glint) = glint {
          render_pass.set_bind_group(3, &glint.bind_group, &[]);
        }

        let offset = index as wgpu::BufferAddress * instance_size;
        render_pass.set_vertex_buffer(1, instance_buffer.slice(offset..offset + instance_size));

        render_pass.draw_mesh(
          item.mesh,
          item.material,
          &camera_bind_group,
          &light_bind_group,
        );
      }
    };

    encoder
  }

  fn uniform_bind_group(&self, contents: &[u8]) -> wgpu::BindGroup {
    let device = self.backend.device();

    let buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: None,
      contents,
      usage: wgpu::BufferUsages::UNIFORM,
    });

    device.create_bind_group(&wgpu::BindGroupDescriptor {
      layout: &self.uniform_bind_group_layout,
      entries: &[wgpu::BindGroupEntry {
        binding: 0,
        resource: buffer.as_entire_binding(),
      }],
      label: None,
    })
  }

  pub fn device(&self) -> &wgpu::Device {
    self.backend.device()
  }

  pub fn material(&self, image: &RgbaImage) -> Material {
    self.create_material(image, &self.sampler, wgpu::TextureFormat::Rgba8UnormSrgb)
  }

  pub fn glint_material(&self, image: &RgbaImage) -> Material {
    self.create_material(image, &self.glint_sampler, wgpu::TextureFormat::Rgba8Unorm)
  }

  fn create_material(
    &self,
    image: &RgbaImage,
    sampler: &wgpu::Sampler,
    format: wgpu::TextureFormat,
  ) -> Material {
    Material::new(
      self.backend.device(),
      self.backend.queue(),
      &self.texture_bind_group_layout,
      sampler,
      image,
      format,
    )
  }
}

#[cfg(target_arch = "wasm32")]
use winit::window::Window;

#[cfg(target_arch = "wasm32")]
impl SkinRenderer<wasm::WasmBackend> {
  pub async fn new(window: Window) -> Result<Self> {
    Ok(Self::create(wasm::WasmBackend::new(window).await?))
  }

  pub fn render(&self, items: &[DrawItem<'_>]) {
    let output_texture = self.backend.output_texture();

    let encoder = self.render_sync(
      items,
      &self.backend.camera,
      &output_texture
        .texture
        .create_view(&wgpu::TextureViewDescriptor::default()),
      &self.backend.depth_texture.view,
    );

    self.backend.present(encoder, output_texture)
  }

  pub fn window(&self) -> &Window {
    self.backend.window()
  }

  pub fn process_mouse_input(&mut self, state: &ElementState) {
    self.backend.mouse_pressed = state == &ElementState::Pressed;
  }

  pub fn process_mouse_movement(&mut self, delta: (f64, f64)) {
    if !self.backend.mouse_pressed {
      return;
    }

    self.backend.camera.process_mouse_movement(delta);
  }

  pub fn process_mouse_scroll(&mut self, delta: &MouseScrollDelta) {
    if !self.backend.mouse_pressed {
      return;
    }

    match delta {
      MouseScrollDelta::LineDelta(_, y) => self.backend.camera.process_mouse_scroll(*y),
      MouseScrollDelta::PixelDelta(delta) => {
        self.backend.camera.process_mouse_scroll(delta.y as f32)
      }
    }
  }

  pub fn resize(&mut self, new_size: PhysicalSize<u32>) {
    if new_size.width > 0 && new_size.height > 0 {
      self.backend.resize(new_size);
    }
  }
}

#[cfg(not(target_arch = "wasm32"))]
impl SkinRenderer<native::NativeBackend> {
  pub async fn new() -> Result<Self> {
    Ok(Self::create(native::NativeBackend::new().await?))
  }

  pub fn render(
    &self,
    items: &[DrawItem<'_>],
    camera: &Camera,
    width: u32,
    height: u32,
  ) -> Result<Vec<u8>> {
    let output_texture = self.backend.create_texture(width, height);
    let depth_texture = Texture::create_depth_texture(self.backend.device(), width, height);

    let encoder = self.render_sync(
      items,
      camera,
      &output_texture.create_view(&wgpu::TextureViewDescriptor::default()),
      &depth_texture.view,
    );

    self.backend.read_png(encoder, &output_texture)
  }
}
