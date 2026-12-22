use crate::Layout;
use std::{ptr, sync::Mutex};
use tauri::Window;
use windows_sys::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn, HRGN, RGN_AND,
    RGN_OR,
};

struct Region(HRGN);

impl Drop for Region {
    fn drop(&mut self) {
        unsafe {
            DeleteObject(self.0);
        }
    }
}

pub fn reset(window: &Window) -> tauri::Result<()> {
    unsafe {
        SetWindowRgn(window.hwnd()?.0, ptr::null_mut(), 1);
    }
    Ok(())
}

// The frameless window's client origin coincides with its outer origin.
// Use physical pixels and clip partially scrolled messages to the feed.
#[tauri::command]
pub fn chat_region(
    window: Window,
    state: tauri::State<Mutex<Layout>>,
    areas: Vec<[i32; 7]>,
) -> Result<(), ()> {
    if state.lock().unwrap().full.is_none() || areas.is_empty() {
        return Ok(());
    }
    let hwnd = window.hwnd().map_err(|_| ())?.0;
    unsafe {
        let total = Region(CreateRectRgn(0, 0, 0, 0));
        for [left, top, right, bottom, diameter, start, end] in areas {
            let part = Region(CreateRoundRectRgn(
                left,
                top,
                right + 1,
                bottom + 1,
                diameter,
                diameter,
            ));
            if start > top || end < bottom {
                let clip = Region(CreateRectRgn(left, start, right, end));
                if CombineRgn(part.0, part.0, clip.0, RGN_AND) == 0 {
                    return Err(());
                }
            }
            if CombineRgn(total.0, total.0, part.0, RGN_OR) == 0 {
                return Err(());
            }
        }
        if SetWindowRgn(hwnd, total.0, 1) == 0 {
            return Err(());
        }
        // Windows owns this handle only after SetWindowRgn succeeds.
        std::mem::forget(total);
    }
    Ok(())
}
