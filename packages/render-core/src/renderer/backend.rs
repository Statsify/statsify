use crate::error::{Error, Result as RenderResult};

pub(super) async fn request_adapter(instance: wgpu::Instance) -> RenderResult<wgpu::Adapter> {
  instance
    .request_adapter(&wgpu::RequestAdapterOptions::default())
    .await
    .map_err(|_| Error::MissingAdapter)
}

pub(super) async fn request_device(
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

pub trait Backend {
  fn device(&self) -> &wgpu::Device;
  fn queue(&self) -> &wgpu::Queue;
  fn format(&self) -> wgpu::TextureFormat;

  fn create_instance() -> wgpu::Instance {
    wgpu::Instance::new(wgpu::InstanceDescriptor {
      backends: wgpu::Backends::all(),
      ..wgpu::InstanceDescriptor::new_without_display_handle()
    })
  }
}
