use crate::error::Result;
use crate::texture::Texture;

// This has to match the texels blended_color in shader.wgsl keeps
const ALPHA_TEST_CUTOFF: u8 = 25;

pub struct Material {
  pub(crate) bind_group: wgpu::BindGroup,
  pub(crate) blends: bool,
}

impl Material {
  pub fn new(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    layout: &wgpu::BindGroupLayout,
    sampler: &wgpu::Sampler,
    image: &image::DynamicImage,
    format: wgpu::TextureFormat,
  ) -> Result<Self> {
    let rgba = image.to_rgba8();
    let diffuse_texture = Texture::from_image(device, queue, &rgba, format)?;

    let blends = rgba
      .pixels()
      .any(|pixel| pixel[3] > ALPHA_TEST_CUTOFF && pixel[3] < u8::MAX);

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

    Ok(Self { bind_group, blends })
  }
}
