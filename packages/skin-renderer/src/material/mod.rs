use crate::texture::Texture;

/// The highest alpha 1.8's item alpha test at 0.1 hides.
pub const ALPHA_CUTOFF: u8 = 25;

pub struct Material {
  pub bind_group: wgpu::BindGroup,
  pub blends: bool,
}

impl Material {
  pub fn new(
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
