use std::sync::mpsc;
use std::time::Duration;

use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};

use super::backend::Backend;
use crate::buffer_dimensions::BufferDimensions;
use crate::error::{Error, Result as RenderResult};

const OUTPUT_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8UnormSrgb;

pub struct NativeBackend {
  device: wgpu::Device,
  queue: wgpu::Queue,
}

impl NativeBackend {
  pub async fn new() -> RenderResult<Self> {
    let instance = Self::create_instance();
    let adapter = Self::request_adapter(instance).await?;
    let (device, queue) = Self::request_device(&adapter).await?;

    Ok(Self { device, queue })
  }

  pub(crate) fn create_texture(&self, width: u32, height: u32) -> wgpu::Texture {
    self.device.create_texture(&wgpu::TextureDescriptor {
      label: None,
      size: wgpu::Extent3d {
        width,
        height,
        depth_or_array_layers: 1,
      },
      mip_level_count: 1,
      sample_count: 1,
      dimension: wgpu::TextureDimension::D2,
      format: OUTPUT_FORMAT,
      usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
      view_formats: &[],
    })
  }

  // Blocks until the GPU finishes
  pub(crate) fn read_png(
    &self,
    mut encoder: wgpu::CommandEncoder,
    output_texture: &wgpu::Texture,
  ) -> RenderResult<Vec<u8>> {
    let dimensions = BufferDimensions::new(output_texture.width(), output_texture.height());

    let output_buffer = self.device.create_buffer(&wgpu::BufferDescriptor {
      label: None,
      size: (dimensions.padded_bytes_per_row * dimensions.height) as u64,
      usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
      mapped_at_creation: false,
    });

    encoder.copy_texture_to_buffer(
      output_texture.as_image_copy(),
      wgpu::TexelCopyBufferInfo {
        buffer: &output_buffer,
        layout: wgpu::TexelCopyBufferLayout {
          offset: 0,
          bytes_per_row: Some(dimensions.padded_bytes_per_row),
          rows_per_image: Some(dimensions.height),
        },
      },
      output_texture.size(),
    );

    let index = self.queue.submit(Some(encoder.finish()));

    let buffer_slice = output_buffer.slice(..);
    let (sender, receiver) = mpsc::channel();
    buffer_slice.map_async(wgpu::MapMode::Read, move |v| {
      let _ = sender.send(v);
    });

    self.device.poll(wgpu::PollType::Wait {
      submission_index: Some(index),
      timeout: Some(Duration::from_secs(60)),
    })?;

    let Ok(Ok(())) = receiver.recv() else {
      return Err(Error::RenderFailure);
    };

    let padded_buffer = buffer_slice.get_mapped_range()?;

    let row_bytes = dimensions.unpadded_bytes_per_row as usize;
    let mut buffer = Vec::with_capacity(row_bytes * dimensions.height as usize);

    for row in padded_buffer
      .chunks(dimensions.padded_bytes_per_row as usize)
      .take(dimensions.height as usize)
    {
      buffer.extend_from_slice(&row[..row_bytes]);
    }

    unpremultiply_pixels(&mut buffer);

    let mut png = Vec::new();

    PngEncoder::new(&mut png).write_image(
      &buffer,
      dimensions.width,
      dimensions.height,
      ExtendedColorType::Rgba8,
    )?;

    Ok(png)
  }
}

impl Backend for NativeBackend {
  fn device(&self) -> &wgpu::Device {
    &self.device
  }

  fn queue(&self) -> &wgpu::Queue {
    &self.queue
  }

  fn format(&self) -> wgpu::TextureFormat {
    OUTPUT_FORMAT
  }
}

// Blending over the clear color leaves partly covered pixels premultiplied in linear light
fn unpremultiply_pixels(rgba: &mut [u8]) {
  for pixel in rgba.as_chunks_mut::<4>().0 {
    let alpha = pixel[3];

    if alpha == 0 || alpha == u8::MAX {
      continue;
    }

    for channel in &mut pixel[..3] {
      let linear = srgb_to_linear(*channel as f32 / 255.0) / (alpha as f32 / 255.0);
      *channel = (linear_to_srgb(linear.min(1.0)) * 255.0).round() as u8;
    }
  }
}

fn srgb_to_linear(value: f32) -> f32 {
  if value <= 0.04045 {
    value / 12.92
  } else {
    ((value + 0.055) / 1.055).powf(2.4)
  }
}

fn linear_to_srgb(value: f32) -> f32 {
  if value <= 0.0031308 {
    value * 12.92
  } else {
    1.055 * value.powf(1.0 / 2.4) - 0.055
  }
}
