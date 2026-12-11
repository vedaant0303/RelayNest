use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::{codecs::jpeg::JpegEncoder, DynamicImage, ImageBuffer, Rgba};
use relaynest_shared::{RelayNestError, Result, ScreenFrameHeader};
use std::io::Cursor;

#[derive(Debug, Clone)]
pub struct RawFrame {
    pub monitor_id: String,
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
    pub timestamp_ms: i64,
}

#[derive(Debug, Clone)]
pub struct EncodedFrame {
    pub header: ScreenFrameHeader,
    pub encoded_bytes: Vec<u8>,
}

impl EncodedFrame {
    pub fn to_base64(&self) -> String {
        STANDARD.encode(&self.encoded_bytes)
    }
}

pub fn encode_jpeg(raw: &RawFrame, sequence: u64, quality: u8) -> Result<EncodedFrame> {
    let img: ImageBuffer<Rgba<u8>, Vec<u8>> =
        ImageBuffer::from_raw(raw.width, raw.height, raw.rgba.clone()).ok_or_else(|| {
            RelayNestError::ScreenCaptureError("raw frame buffer size mismatch".to_string())
        })?;
    let mut dyn_img = DynamicImage::ImageRgba8(img);
    if raw.width > 1280 {
        let new_h = ((raw.height as f64) * (1280.0 / raw.width as f64)).round() as u32;
        dyn_img = dyn_img.resize(1280, new_h.max(1), image::imageops::FilterType::Triangle);
    }
    let out_w = dyn_img.width();
    let out_h = dyn_img.height();
    let rgb = dyn_img.to_rgb8();

    let mut out = Cursor::new(Vec::new());
    let mut encoder = JpegEncoder::new_with_quality(&mut out, quality.clamp(30, 95));
    encoder
        .encode_image(&rgb)
        .map_err(|e| RelayNestError::ScreenCaptureError(format!("jpeg encode failed: {e}")))?;

    Ok(EncodedFrame {
        header: ScreenFrameHeader {
            monitor_id: raw.monitor_id.clone(),
            sequence,
            width: out_w,
            height: out_h,
            format: "jpeg".to_string(),
            timestamp_ms: raw.timestamp_ms,
        },
        encoded_bytes: out.into_inner(),
    })
}
