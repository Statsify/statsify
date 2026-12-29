use crate::texture::Texture;
use crate::ALPHA_CUTOFF;

pub struct Material {
  pub(crate) bind_group: wgpu::BindGroup,
  pub(crate) blends: bool,
}

impl Material {
  pub(crate) fn new(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    layout: &wgpu::BindGroupLayout,
    sampler: &wgpu::Sampler,
    image: &image::RgbaImage,
    format: wgpu::TextureFormat,
  ) -> Self {
    let diffuse_texture = Texture::from_image(device, queue, image, format);

    // This has to match the texels blended_color in shader.wgsl keeps
    let blends = image
      .pixels()
      .any(|pixel| pixel[3] > ALPHA_CUTOFF && pixel[3] < u8::MAX);

    let bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
      layout,
      entries: &[
        wgpu::BindGroupEntry {
          binding: 0,
          resource: wgpu::BindingResource::TextureView(&diffuse_texture.view),
        },
        wgpu::BindGroupEntry {
          binding: 1,
          resource: wgpu::BindingResource::Sampler(sampler),
        },
      ],
      label: None,
    });

    Self { bind_group, blends }
  }
}
