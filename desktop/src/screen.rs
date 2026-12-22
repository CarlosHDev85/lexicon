use base64::{engine::general_purpose::STANDARD, Engine};
use image::{codecs::jpeg::JpegEncoder, DynamicImage};
use serde::Serialize;
use sha2::{Digest, Sha256};
use windows_sys::Win32::{
    Foundation::HWND,
    UI::WindowsAndMessaging::{
        GetWindowDisplayAffinity, SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
    },
};
use xcap::{Monitor, Window};

// Limit exclusion to this capture. Never encode a frame if Windows cannot
// confirm that the top-level LexiCon window is excluded.
struct Exclusion(HWND);

impl Exclusion {
    fn start(window: &tauri::Window) -> Result<Self, &'static str> {
        let hwnd = window.hwnd().map_err(|_| "exclude")?.0;
        if unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) } == 0 {
            return Err("exclude");
        }
        let guard = Self(hwnd);
        guard.check()?;
        Ok(guard)
    }

    fn check(&self) -> Result<(), &'static str> {
        let mut value = WDA_NONE;
        if unsafe { GetWindowDisplayAffinity(self.0, &mut value) } == 0
            || value != WDA_EXCLUDEFROMCAPTURE
        {
            return Err("exclude");
        }
        Ok(())
    }
}

impl Drop for Exclusion {
    fn drop(&mut self) {
        unsafe {
            SetWindowDisplayAffinity(self.0, WDA_NONE);
        }
    }
}

#[derive(Serialize)]
pub struct Display {
    id: u32,
    device: String,
    title: String,
}

#[tauri::command]
pub fn monitors(window: tauri::Window) -> Result<Vec<Display>, &'static str> {
    // Check support before offering the source. No pixels are read here.
    drop(Exclusion::start(&window)?);
    Ok(Monitor::all()
        .map_err(|_| "display")?
        .iter()
        .enumerate()
        .filter_map(|(i, m)| {
            let name = m.friendly_name().or_else(|_| m.name()).ok()?;
            let title = format!(
                "Pantalla {} · {} · {} × {}",
                i + 1,
                name,
                m.width().ok()?,
                m.height().ok()?
            );
            Some(Display {
                id: m.id().ok()?,
                device: m.name().ok()?,
                title,
            })
        })
        .collect())
}

#[tauri::command]
pub async fn capture_monitor(
    window: tauri::Window,
    id: u32,
    device: String,
    previous: String,
) -> Result<Option<(String, String)>, &'static str> {
    let monitor = Monitor::all()
        .map_err(|_| "display")?
        .into_iter()
        .find(|m| m.id().ok() == Some(id) && m.name().ok().as_ref() == Some(&device))
        .ok_or("display")?;
    // Other LexiCon processes cannot be excluded by this instance.
    if Window::all().map_err(|_| "exclude")?.iter().any(|w| {
        w.pid().ok() != Some(std::process::id())
            && w.is_minimized().ok() != Some(true)
            && w.title().is_ok_and(|s| s.eq_ignore_ascii_case("LexiCon"))
    }) {
        return Err("other");
    }
    let guard = Exclusion::start(&window)?;
    let image = monitor.capture_image().map_err(|_| "display")?;
    guard.check()?;
    drop(guard);
    encode(DynamicImage::ImageRgba8(image), &previous).map_err(|_| "display")
}

#[derive(Serialize)]
pub struct Choice {
    id: u32,
    pid: u32,
    title: String,
}

#[tauri::command]
pub async fn windows() -> Result<Vec<Choice>, ()> {
    Ok(Window::all()
        .map_err(|_| ())?
        .iter()
        .filter_map(|w| {
            let pid = w.pid().ok()?;
            if pid == std::process::id() || w.is_minimized().ok()? {
                return None;
            }
            let title = w.title().ok()?;
            if title.trim().is_empty() {
                return None;
            }
            Some(Choice {
                id: w.id().ok()?,
                pid,
                title,
            })
        })
        .collect())
}

fn encode(image: DynamicImage, previous: &str) -> Result<Option<(String, String)>, ()> {
    let rgb = image.thumbnail(1280, 960).into_rgb8();
    let hash = STANDARD.encode(Sha256::digest(rgb.as_raw()));
    if hash == previous {
        return Ok(None);
    }
    let mut bytes = vec![];
    JpegEncoder::new_with_quality(&mut bytes, 80)
        .encode_image(&rgb)
        .map_err(|_| ())?;
    Ok(Some((hash, STANDARD.encode(bytes))))
}

#[tauri::command]
pub async fn capture(id: u32, pid: u32, previous: String) -> Result<Option<(String, String)>, ()> {
    if pid == std::process::id() {
        return Err(());
    }
    let selected = |w: &Window| {
        w.id().ok() == Some(id) && w.pid().ok() == Some(pid) && w.is_minimized().ok() == Some(false)
    };
    let w = Window::all()
        .map_err(|_| ())?
        .into_iter()
        .find(selected)
        .ok_or(())?;
    let image = w.capture_image().map_err(|_| ())?;
    if !selected(&w) {
        return Err(());
    }
    encode(DynamicImage::ImageRgba8(image), &previous)
}

#[test]
fn skips_unchanged_pixels() {
    let image = DynamicImage::new_rgb8(20, 10);
    let (hash, jpeg) = encode(image.clone(), "").unwrap().unwrap();
    assert!(jpeg.starts_with("/9j/"));
    assert!(encode(image, &hash).unwrap().is_none());
}
