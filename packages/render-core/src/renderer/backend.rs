use crate::error::{Error, Result as RenderResult};

#[cfg(target_arch = "wasm32")]
pub type OutputTexture<'a> = wgpu::SurfaceTexture;

#[cfg(not(target_arch = "wasm32"))]
pub type OutputTexture<'a> = &'a wgpu::Texture;

#[expect(
  async_fn_in_trait,
  reason = "the compiler checks Send on each concrete backend's futures where they're awaited"
)]
pub trait Backend {
  fn device(&self) -> &wgpu::Device;
  fn queue(&self) -> &wgpu::Queue;

  fn create_instance() -> wgpu::Instance {
    wgpu::Instance::new(wgpu::InstanceDescriptor {
      backends: wgpu::Backends::all(),
      ..wgpu::InstanceDescriptor::new_without_display_handle()
    })
  }

  async fn request_adapter(instance: wgpu::Instance) -> RenderResult<wgpu::Adapter> {
    instance
      .request_adapter(&wgpu::RequestAdapterOptions::default())
      .await
      .map_err(|_| Error::MissingAdapter)
  }

  async fn request_device(
    adapter: &wgpu::Adapter,
  ) -> Result<(wgpu::Device, wgpu::Queue), wgpu::RequestDeviceError> {
    adapter
      .request_device(&wgpu::DeviceDescriptor {
        label: None,
        required_features: wgpu::Features::empty(),
        required_limits: wgpu::Limits::downlevel_defaults(),
        experimental_features: wgpu::ExperimentalFeatures::disabled(),
        memory_hints: Default::default(),
        trace: wgpu::Trace::Off,
      })
      .await
  }

  fn create_config(&self) -> wgpu::SurfaceConfiguration;

  fn get_output_texture(&self) -> OutputTexture<'_>;

  fn create_view(output_texture: &OutputTexture) -> wgpu::TextureView;

  #[cfg(not(target_arch = "wasm32"))]
  fn handle_encoder_after_render(
    &self,
    encoder: wgpu::CommandEncoder,
    output_texture: OutputTexture<'_>,
  ) -> RenderResult<Vec<u8>>;

  #[cfg(target_arch = "wasm32")]
  fn handle_encoder_after_render(
    &self,
    encoder: wgpu::CommandEncoder,
    output_texture: OutputTexture,
  );

  #[cfg(target_arch = "wasm32")]
  fn window(&self) -> &winit::window::Window;
}
