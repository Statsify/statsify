use std::sync::Arc;
use winit::dpi::PhysicalSize;
use winit::window::Window;

use super::backend::Backend;
use crate::error::Result as RenderResult;

pub struct WasmBackend {
  device: wgpu::Device,
  queue: wgpu::Queue,
  surface: wgpu::Surface<'static>,
  config: wgpu::SurfaceConfiguration,

  window: Arc<Window>,

  pub(crate) mouse_pressed: bool,
}

impl WasmBackend {
  pub async fn new(window: Window) -> RenderResult<Self> {
    let instance = Self::create_instance();
    let window = Arc::new(window);
    let surface = instance.create_surface(Arc::clone(&window))?;
    let adapter = Self::request_adapter(instance).await?;
    let (device, queue) = Self::request_device(&adapter).await?;

    let size = window.inner_size();
    let surface_caps = surface.get_capabilities(&adapter);

    // TODO: handle non srgb surfaces
    // If the surface isn't srgb then it will appear darker
    let surface_format = surface_caps
      .formats
      .iter()
      .copied()
      .find(|f| f.is_srgb())
      .unwrap_or(surface_caps.formats[0]);

    let config = wgpu::SurfaceConfiguration {
      usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
      format: surface_format,
      width: size.width,
      height: size.height,
      present_mode: surface_caps.present_modes[0],
      alpha_mode: surface_caps.alpha_modes[0],
      color_space: wgpu::SurfaceColorSpace::Auto,
      view_formats: vec![],
      desired_maximum_frame_latency: 2,
    };

    surface.configure(&device, &config);

    Ok(Self {
      device,
      queue,
      surface,
      config,
      window,
      mouse_pressed: false,
    })
  }

  pub(crate) fn resize(&mut self, size: PhysicalSize<u32>) {
    self.config.width = size.width;
    self.config.height = size.height;
    self.surface.configure(&self.device, &self.config);
  }

  pub(crate) fn output_texture(&self) -> wgpu::SurfaceTexture {
    match self.surface.get_current_texture() {
      wgpu::CurrentSurfaceTexture::Success(texture)
      | wgpu::CurrentSurfaceTexture::Suboptimal(texture) => texture,
      status => panic!("Failed to acquire the surface texture: {status:?}"),
    }
  }

  pub(crate) fn present(
    &self,
    encoder: wgpu::CommandEncoder,
    output_texture: wgpu::SurfaceTexture,
  ) {
    self.queue.submit(Some(encoder.finish()));
    self.queue.present(output_texture);
  }

  pub(crate) fn window(&self) -> &Window {
    &self.window
  }
}

impl Backend for WasmBackend {
  fn device(&self) -> &wgpu::Device {
    &self.device
  }

  fn queue(&self) -> &wgpu::Queue {
    &self.queue
  }

  fn format(&self) -> wgpu::TextureFormat {
    self.config.format
  }

  fn config(&self) -> &wgpu::SurfaceConfiguration {
    &self.config
  }
}
