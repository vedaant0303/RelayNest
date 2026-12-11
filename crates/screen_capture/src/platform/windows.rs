use crate::frame::RawFrame;
use crate::monitor::MonitorInfo;
use crate::platform::synthetic_preview_frame;
use chrono::Utc;
use relaynest_shared::Result;
use std::ffi::c_void;

#[repr(C)]
struct BitmapInfoHeader {
    bi_size: u32,
    bi_width: i32,
    bi_height: i32,
    bi_planes: u16,
    bi_bit_count: u16,
    bi_compression: u32,
    bi_size_image: u32,
    bi_x_pels_per_meter: i32,
    bi_y_pels_per_meter: i32,
    bi_clr_used: u32,
    bi_clr_important: u32,
}

#[repr(C)]
struct BitmapInfo {
    bmi_header: BitmapInfoHeader,
    bmi_colors: [u32; 3],
}

#[link(name = "user32")]
extern "system" {
    fn GetSystemMetrics(n_index: i32) -> i32;
    fn GetDC(hwnd: *mut c_void) -> *mut c_void;
    fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
}

#[link(name = "gdi32")]
extern "system" {
    fn CreateCompatibleDC(hdc: *mut c_void) -> *mut c_void;
    fn DeleteDC(hdc: *mut c_void) -> i32;
    fn CreateCompatibleBitmap(hdc: *mut c_void, cx: i32, cy: i32) -> *mut c_void;
    fn SelectObject(hdc: *mut c_void, h: *mut c_void) -> *mut c_void;
    fn DeleteObject(ho: *mut c_void) -> i32;
    fn BitBlt(
        hdc: *mut c_void,
        x: i32,
        y: i32,
        cx: i32,
        cy: i32,
        hdc_src: *mut c_void,
        x1: i32,
        y1: i32,
        rop: u32,
    ) -> i32;
    fn GetDIBits(
        hdc: *mut c_void,
        hbm: *mut c_void,
        start: u32,
        c_lines: u32,
        lpv_bits: *mut c_void,
        lpbmi: *mut BitmapInfo,
        usage: u32,
    ) -> i32;
}

const SM_CXSCREEN: i32 = 0;
const SM_CYSCREEN: i32 = 1;
const SM_XVIRTUALSCREEN: i32 = 76;
const SM_YVIRTUALSCREEN: i32 = 77;
const SM_CXVIRTUALSCREEN: i32 = 78;
const SM_CYVIRTUALSCREEN: i32 = 79;
const SRCCOPY: u32 = 0x00CC0020;
const BI_RGB: u32 = 0;
const DIB_RGB_COLORS: u32 = 0;

pub fn list_monitors() -> Vec<MonitorInfo> {
    let w = unsafe { GetSystemMetrics(SM_CXSCREEN) }.max(1280) as u32;
    let h = unsafe { GetSystemMetrics(SM_CYSCREEN) }.max(720) as u32;
    let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
    let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
    let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) }.max(w as i32) as u32;
    let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) }.max(h as i32) as u32;

    let mut monitors = vec![MonitorInfo {
        id: "monitor-1".to_string(),
        name: "Primary Display".to_string(),
        width: w,
        height: h,
        x: 0,
        y: 0,
        is_primary: true,
    }];

    if vw > w || vh > h {
        monitors.push(MonitorInfo {
            id: "monitor-virtual".to_string(),
            name: "All Displays (Virtual Desktop)".to_string(),
            width: vw,
            height: vh,
            x: vx,
            y: vy,
            is_primary: false,
        });
    }

    monitors
}

pub fn capture_monitor(monitor_id: &str) -> Result<RawFrame> {
    let monitors = list_monitors();
    let monitor = monitors
        .into_iter()
        .find(|m| m.id == monitor_id)
        .unwrap_or_else(|| MonitorInfo {
            id: monitor_id.to_string(),
            name: "Primary Display".to_string(),
            width: 1280,
            height: 720,
            x: 0,
            y: 0,
            is_primary: true,
        });

    unsafe {
        let screen_dc = GetDC(std::ptr::null_mut());
        if screen_dc.is_null() {
            return Ok(synthetic_preview_frame(&monitor));
        }

        let mem_dc = CreateCompatibleDC(screen_dc);
        if mem_dc.is_null() {
            ReleaseDC(std::ptr::null_mut(), screen_dc);
            return Ok(synthetic_preview_frame(&monitor));
        }

        let width = monitor.width as i32;
        let height = monitor.height as i32;
        let bitmap = CreateCompatibleBitmap(screen_dc, width, height);
        if bitmap.is_null() {
            DeleteDC(mem_dc);
            ReleaseDC(std::ptr::null_mut(), screen_dc);
            return Ok(synthetic_preview_frame(&monitor));
        }

        let old_obj = SelectObject(mem_dc, bitmap);
        let blt_ok = BitBlt(
            mem_dc,
            0,
            0,
            width,
            height,
            screen_dc,
            monitor.x,
            monitor.y,
            SRCCOPY,
        );

        if blt_ok == 0 {
            SelectObject(mem_dc, old_obj);
            DeleteObject(bitmap);
            DeleteDC(mem_dc);
            ReleaseDC(std::ptr::null_mut(), screen_dc);
            return Ok(synthetic_preview_frame(&monitor));
        }

        let mut bmi = BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                bi_width: width,
                bi_height: -height, // top-down
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0; 3],
        };

        let mut bgra = vec![0u8; (width * height * 4) as usize];
        let lines = GetDIBits(
            mem_dc,
            bitmap,
            0,
            height as u32,
            bgra.as_mut_ptr() as *mut c_void,
            &mut bmi,
            DIB_RGB_COLORS,
        );

        SelectObject(mem_dc, old_obj);
        DeleteObject(bitmap);
        DeleteDC(mem_dc);
        ReleaseDC(std::ptr::null_mut(), screen_dc);

        if lines == 0 {
            return Ok(synthetic_preview_frame(&monitor));
        }

        // Convert BGRA to RGBA in-place.
        for px in bgra.chunks_exact_mut(4) {
            px.swap(0, 2);
            px[3] = 255;
        }

        Ok(RawFrame {
            monitor_id: monitor.id,
            width: monitor.width,
            height: monitor.height,
            rgba: bgra,
            timestamp_ms: Utc::now().timestamp_millis(),
        })
    }
}
