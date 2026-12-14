mod backend;
#[cfg(not(target_arch = "wasm32"))]
pub mod native;
#[cfg(target_arch = "wasm32")]
pub mod wasm;

use bytemuck::cast_slice;
use image::RgbaImage;
use wgpu::util::DeviceExt;
#[cfg(target_arch = "wasm32")]
use winit::dpi::PhysicalSize;
#[cfg(target_arch = "wasm32")]
use winit::event::{ElementState, MouseScrollDelta};

pub use self::backend::Backend;
use self::backend::OutputTexture;
use crate::camera::{Camera, CameraUniform, OrbitalCamera};
use crate::error::Result;
use crate::geometry::vertex::{Vertex, VertexDescriptor};
use crate::instance::InstanceRaw;
use crate::light::LightUniform;
use crate::material::Material;
use crate::mesh::{DrawMesh, Mesh};
use crate::texture::Texture;

pub enum Pipeline<'a> {
  Main,
  Attachment,
  Enchanted(&'a Material),
}

pub struct DrawItem<'a> {
  pub mesh: &'a Mesh,
  pub material: &'a Material,
  pub pipeline: Pipeline<'a>,
}

pub struct Renderer<T: Backend> {
  backend: T,
  config: wgpu::SurfaceConfiguration,

  texture_bind_group_layout: wgpu::BindGroupLayout,
  sampler: wgpu::Sampler,
  glint_sampler: wgpu::Sampler,

  #[cfg(target_arch = "wasm32")]
  viewer: Viewer,

  #[cfg(not(target_arch = "wasm32"))]
  camera_bind_group_layout: wgpu::BindGroupLayout,
  #[cfg(not(target_arch = "wasm32"))]
  light_bind_group_layout: wgpu::BindGroupLayout,
  render_pipeline: wgpu::RenderPipeline,
  attachment_pipeline: wgpu::RenderPipeline,
  enchanted_pipeline: wgpu::RenderPipeline,
  instance_buffer: wgpu::Buffer,

  depth_texture: Texture,
}

impl<T: Backend> Renderer<T> {
  async fn create(backend: T) -> Result<Self> {
    let device = backend.device();
    let config = backend.create_config();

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

    let instance_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: Some("Instance Buffer"),
      contents: cast_slice(&[InstanceRaw::identity()]),
      usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
    });

    let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
      address_mode_u: wgpu::AddressMode::ClampToEdge,
      address_mode_v: wgpu::AddressMode::ClampToEdge,
      address_mode_w: wgpu::AddressMode::ClampToEdge,
      mag_filter: wgpu::FilterMode::Nearest,
      min_filter: wgpu::FilterMode::Nearest,
      mipmap_filter: wgpu::MipmapFilterMode::Nearest,
      ..Default::default()
    });

    let glint_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
      address_mode_u: wgpu::AddressMode::Repeat,
      address_mode_v: wgpu::AddressMode::Repeat,
      mag_filter: wgpu::FilterMode::Linear,
      min_filter: wgpu::FilterMode::Linear,
      ..Default::default()
    });

    let camera_bind_group_layout = uniform_layout(device);
    let light_bind_group_layout = uniform_layout(device);

    #[cfg(target_arch = "wasm32")]
    let viewer = Viewer::new(
      device,
      &config,
      &camera_bind_group_layout,
      &light_bind_group_layout,
    );

    let bind_group_layouts = [
      Some(&texture_bind_group_layout),
      Some(&camera_bind_group_layout),
      Some(&light_bind_group_layout),
    ];

    let render_pipeline = Self::create_render_pipeline(
      device,
      &bind_group_layouts,
      &config,
      "fs_main",
      Some(wgpu::Face::Back),
    );

    // 1.8 draws both sides of every face of what a player wears
    let attachment_pipeline =
      Self::create_render_pipeline(device, &bind_group_layouts, &config, "fs_attachment", None);

    let enchanted_pipeline = Self::create_render_pipeline(
      device,
      &[
        Some(&texture_bind_group_layout),
        Some(&camera_bind_group_layout),
        Some(&light_bind_group_layout),
        Some(&texture_bind_group_layout),
      ],
      &config,
      "fs_enchanted",
      None,
    );

    let depth_texture = Texture::create_depth_texture(device, &config, "depth_texture");

    Ok(Self {
      backend,
      config,

      texture_bind_group_layout,
      sampler,
      glint_sampler,

      #[cfg(target_arch = "wasm32")]
      viewer,

      #[cfg(not(target_arch = "wasm32"))]
      camera_bind_group_layout,
      #[cfg(not(target_arch = "wasm32"))]
      light_bind_group_layout,
      render_pipeline,
      attachment_pipeline,
      enchanted_pipeline,
      instance_buffer,

      depth_texture,
    })
  }

  fn create_render_pipeline(
    device: &wgpu::Device,
    bind_group_layouts: &[Option<&wgpu::BindGroupLayout>],
    config: &wgpu::SurfaceConfiguration,
    fragment_entry_point: &str,
    cull_mode: Option<wgpu::Face>,
  ) -> wgpu::RenderPipeline {
    let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
      label: Some("shader.wgsl"),
      source: wgpu::ShaderSource::Wgsl(include_str!("shader.wgsl").into()),
    });

    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
      label: Some("Render Pipeline Layout"),
      bind_group_layouts,
      immediate_size: 0,
    });

    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
      label: Some("Render Pipeline"),
      layout: Some(&layout),
      vertex: wgpu::VertexState {
        module: &shader,
        entry_point: Some("vs_main"),
        buffers: &[Some(Vertex::descriptor()), Some(InstanceRaw::descriptor())],
        compilation_options: wgpu::PipelineCompilationOptions::default(),
      },
      fragment: Some(wgpu::FragmentState {
        module: &shader,
        entry_point: Some(fragment_entry_point),
        targets: &[Some(wgpu::ColorTargetState {
          format: config.format,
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
    camera_bind_group: &wgpu::BindGroup,
    light_bind_group: &wgpu::BindGroup,
  ) -> (wgpu::CommandEncoder, OutputTexture<'_>) {
    let device = self.backend.device();
    let output_texture = self.backend.get_output_texture();
    let view = T::create_view(&output_texture);

    let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
      label: Some("Render Encoder"),
    });

    {
      let mut render_pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
        label: Some("Render Pass"),
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
          view: &view,
          resolve_target: None,
          depth_slice: None,
          ops: wgpu::Operations {
            load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
            store: wgpu::StoreOp::Store,
          },
        })],
        depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
          view: &self.depth_texture.view,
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

      render_pass.set_vertex_buffer(1, self.instance_buffer.slice(..));

      for item in items {
        match item.pipeline {
          Pipeline::Main => render_pass.set_pipeline(&self.render_pipeline),
          Pipeline::Attachment => render_pass.set_pipeline(&self.attachment_pipeline),
          Pipeline::Enchanted(glint) => {
            render_pass.set_pipeline(&self.enchanted_pipeline);
            render_pass.set_bind_group(3, &glint.bind_group, &[]);
          }
        }

        render_pass.draw_mesh(
          item.mesh,
          item.material,
          camera_bind_group,
          light_bind_group,
        );
      }
    };

    (encoder, output_texture)
  }

  pub fn device(&self) -> &wgpu::Device {
    self.backend.device()
  }

  pub fn material(&self, image: &RgbaImage) -> Material {
    self.create_material(image, &self.sampler, wgpu::TextureFormat::Rgba8UnormSrgb)
  }

  // The game adds the glint's stored values, not the colors they encode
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

fn uniform_layout(device: &wgpu::Device) -> wgpu::BindGroupLayout {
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
    label: None,
  })
}

#[cfg(target_arch = "wasm32")]
use winit::window::Window;

#[cfg(target_arch = "wasm32")]
use crate::camera::CameraBehavior;

#[cfg(target_arch = "wasm32")]
struct Viewer {
  camera: Camera,
  camera_uniform: CameraUniform,
  camera_buffer: wgpu::Buffer,
  camera_bind_group: wgpu::BindGroup,

  light_uniform: LightUniform,
  light_buffer: wgpu::Buffer,
  light_bind_group: wgpu::BindGroup,
}

#[cfg(target_arch = "wasm32")]
impl Viewer {
  fn new(
    device: &wgpu::Device,
    config: &wgpu::SurfaceConfiguration,
    camera_layout: &wgpu::BindGroupLayout,
    light_layout: &wgpu::BindGroupLayout,
  ) -> Self {
    let camera = Camera::Orbital(OrbitalCamera::new(
      (0.0, 0.0, 0.0).into(),
      config.width as f32,
      config.height as f32,
    ));

    let camera_uniform = CameraUniform::new(&camera);

    let camera_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: Some("Camera Buffer"),
      contents: cast_slice(&[camera_uniform]),
      usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
    });

    let camera_bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
      layout: camera_layout,
      entries: &[wgpu::BindGroupEntry {
        binding: 0,
        resource: camera_buffer.as_entire_binding(),
      }],
      label: Some("camera_bind_group"),
    });

    let light_uniform = LightUniform::from(&camera);

    let light_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: Some("Light VB"),
      contents: cast_slice(&[light_uniform]),
      usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
    });

    let light_bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
      layout: light_layout,
      entries: &[wgpu::BindGroupEntry {
        binding: 0,
        resource: light_buffer.as_entire_binding(),
      }],
      label: None,
    });

    Self {
      camera,
      camera_uniform,
      camera_buffer,
      camera_bind_group,

      light_uniform,
      light_buffer,
      light_bind_group,
    }
  }
}

#[cfg(target_arch = "wasm32")]
impl Renderer<wasm::WasmBackend> {
  pub async fn new(window: Window) -> Result<Self> {
    let backend = wasm::WasmBackend::new(window).await?;
    Self::create(backend).await
  }

  pub fn render(&self, items: &[DrawItem<'_>]) {
    let (encoder, output_texture) = self.render_sync(
      items,
      &self.viewer.camera_bind_group,
      &self.viewer.light_bind_group,
    );

    self
      .backend
      .handle_encoder_after_render(encoder, output_texture)
  }

  pub fn window(&self) -> &Window {
    self.backend.window()
  }

  pub fn update(&mut self) {
    let queue = self.backend.queue();
    let viewer = &mut self.viewer;

    viewer.camera_uniform.update_view_projection(&viewer.camera);
    queue.write_buffer(
      &viewer.camera_buffer,
      0,
      cast_slice(&[viewer.camera_uniform]),
    );

    viewer
      .light_uniform
      .update_position(viewer.camera.eye().into());
    queue.write_buffer(&viewer.light_buffer, 0, cast_slice(&[viewer.light_uniform]));
  }

  pub fn process_mouse_input(&mut self, state: &ElementState) {
    self.backend.mouse_pressed = state == &ElementState::Pressed;
  }

  pub fn process_mouse_movement(&mut self, delta: (f64, f64)) {
    if !self.backend.mouse_pressed {
      return;
    }

    self.viewer.camera.process_mouse_movement(delta);
  }

  pub fn process_mouse_scroll(&mut self, delta: &MouseScrollDelta) {
    if !self.backend.mouse_pressed {
      return;
    }

    match delta {
      MouseScrollDelta::LineDelta(_, y) => self.viewer.camera.process_mouse_scroll(*y),
      MouseScrollDelta::PixelDelta(delta) => {
        self.viewer.camera.process_mouse_scroll(delta.y as f32)
      }
    }
  }

  pub fn resize(&mut self, new_size: PhysicalSize<u32>) {
    if new_size.width > 0 && new_size.height > 0 {
      self.backend.size = new_size;
      self.config.width = new_size.width;
      self.config.height = new_size.height;

      let device = self.backend.device();
      let surface = &self.backend.surface;

      surface.configure(device, &self.config);
      self.depth_texture = Texture::create_depth_texture(device, &self.config, "depth_texture");
    }
  }
}

#[cfg(not(target_arch = "wasm32"))]
impl Renderer<native::NativeBackend> {
  pub async fn new(width: u32, height: u32) -> Result<Self> {
    let backend = native::NativeBackend::new(width, height).await?;
    Self::create(backend).await
  }

  pub fn camera(&self) -> OrbitalCamera {
    OrbitalCamera::new(
      (0.0, 0.0, 0.0).into(),
      self.config.width as f32,
      self.config.height as f32,
    )
  }

  pub fn render(&self, items: &[DrawItem<'_>], camera: &Camera) -> Result<Vec<u8>> {
    let camera_bind_group = self.uniform_bind_group(
      &self.camera_bind_group_layout,
      cast_slice(&[CameraUniform::new(camera)]),
    );
    let light_bind_group = self.uniform_bind_group(
      &self.light_bind_group_layout,
      cast_slice(&[LightUniform::from(camera)]),
    );

    let (encoder, _) = self.render_sync(items, &camera_bind_group, &light_bind_group);
    self.backend.handle_encoder_after_render(encoder)
  }

  fn uniform_bind_group(&self, layout: &wgpu::BindGroupLayout, contents: &[u8]) -> wgpu::BindGroup {
    let device = self.backend.device();

    let buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
      label: None,
      contents,
      usage: wgpu::BufferUsages::UNIFORM,
    });

    device.create_bind_group(&wgpu::BindGroupDescriptor {
      layout,
      entries: &[wgpu::BindGroupEntry {
        binding: 0,
        resource: buffer.as_entire_binding(),
      }],
      label: None,
    })
  }
}
