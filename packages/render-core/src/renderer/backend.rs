use crate::error::{Error, Result as RenderResult};

#[expect(
  async_fn_in_trait,
  reason = "the compiler checks Send on each concrete backend's futures where they're awaited"
)]
pub trait Backend {
  fn device(&self) -> &wgpu::Device;
  fn queue(&self) -> &wgpu::Queue;
  fn format(&self) -> wgpu::TextureFormat;

  #[cfg(target_arch = "wasm32")]
  fn config(&self) -> &wgpu::SurfaceConfiguration;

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
}
