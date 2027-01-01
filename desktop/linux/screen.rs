use base64::{engine::general_purpose::STANDARD, Engine};
use gtk::{gdk, prelude::*};
use image::{codecs::jpeg::JpegEncoder, DynamicImage, Rgba, RgbaImage};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{sync::mpsc, time::Duration};
use xcap::{Monitor, Window};

/// Left, top, right and bottom in the root window's physical pixels.
type Area = [i32; 4];

fn on_main<T: Send + 'static>(
    window: &tauri::Window,
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, &'static str> {
    let (send, receive) = mpsc::channel();
    window
        .run_on_main_thread(move || {
            let _ = send.send(work());
        })
        .map_err(|_| "exclude")?;
    receive.recv_timeout(Duration::from_secs(5)).map_err(|_| "exclude")
}

// Linux has no flag to leave a window out of a capture. Locate every LexiCon
// surface instead, menus included, and paint over them before encoding. Native
// Wayland windows do not know their position, so the capture is refused there.
fn own_areas() -> Option<Vec<Area>> {
    if !gdk::Display::default()?.type_().name().contains("X11") {
        return None;
    }
    Some(
        gtk::Window::list_toplevels()
            .iter()
            .filter(|w| w.is_mapped())
            .filter_map(|w| {
                let surface = w.window()?;
                if surface.state().contains(gdk::WindowState::ICONIFIED) {
                    return None;
                }
                let (area, scale) = (surface.frame_extents(), surface.scale_factor());
                Some([area.x(), area.y(), area.x() + area.width(), area.y() + area.height()]
                    .map(|v| v * scale))
            })
            .collect(),
    )
}

// `frame` is the monitor's area. A Wayland portal can return another resolution,
// so scale each area to the image and round outwards with a small margin.
fn cover(image: &mut RgbaImage, frame: Area, areas: &[Area], margin: i32) {
    let (width, height) = (image.width(), image.height());
    let scale = |v: i32, from: i32, to: i32, size: u32| {
        (v - from) as f64 * size as f64 / (to - from).max(1) as f64
    };
    for area in areas {
        let x = |v| scale(v, frame[0], frame[2], width).clamp(0.0, width as f64);
        let y = |v| scale(v, frame[1], frame[3], height).clamp(0.0, height as f64);
        let (left, right) = (x(area[0] - margin).floor() as u32, x(area[2] + margin).ceil() as u32);
        let (top, bottom) = (y(area[1] - margin).floor() as u32, y(area[3] + margin).ceil() as u32);
        for row in top..bottom {
            for column in left..right {
                image.put_pixel(column, row, Rgba([0, 0, 0, 255]));
            }
        }
    }
}

#[derive(Serialize)]
pub struct Display {
    id: u32,
    device: String,
    title: String,
}

#[tauri::command(async)]
pub fn monitors(window: tauri::Window) -> Result<Vec<Display>, &'static str> {
    // Check support before offering the source. No pixels are read here.
    on_main(&window, own_areas)?.ok_or("exclude")?;
    Ok(Monitor::all()
        .map_err(|_| "display")?
        .iter()
        .enumerate()
        .filter_map(|(i, m)| {
            let name = m.name().ok()?;
            let title = format!(
                "Pantalla {} · {} · {} × {}",
                i + 1,
                name,
                m.width().ok()?,
                m.height().ok()?
            );
            Some(Display { id: m.id().ok()?, device: name, title })
        })
        .collect())
}

fn area(monitor: &Monitor) -> Result<(Area, i32), xcap::XCapError> {
    let scale = monitor.scale_factor()?;
    let physical = |v: i32| (v as f32 * scale).round() as i32;
    let (x, y) = (physical(monitor.x()?), physical(monitor.y()?));
    let (width, height) = (monitor.width()? as i32, monitor.height()? as i32);
    // xcap truncates to logical units, which can lose up to one of them.
    Ok(([x, y, x + physical(width), y + physical(height)], scale.ceil() as i32 + 2))
}

#[tauri::command(async)]
pub fn capture_monitor(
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
    // Other LexiCon processes cannot be located by this instance.
    if Window::all().map_err(|_| "exclude")?.iter().any(|w| {
        w.pid().ok() != Some(std::process::id())
            && w.is_minimized().ok() != Some(true)
            && w.title().is_ok_and(|s| s.eq_ignore_ascii_case("LexiCon"))
    }) {
        return Err("other");
    }
    let (frame, margin) = area(&monitor).map_err(|_| "display")?;
    // A window that moved in the meantime could be outside the painted area.
    for _ in 0..3 {
        let before = on_main(&window, own_areas)?.ok_or("exclude")?;
        let mut image = monitor.capture_image().map_err(|_| "display")?;
        if on_main(&window, own_areas)?.as_ref() == Some(&before) {
            cover(&mut image, frame, &before, margin);
            return encode(DynamicImage::ImageRgba8(image), &previous).map_err(|_| "display");
        }
    }
    Err("exclude")
}

// Without a compositor, X11 returns whatever covers the window, including
// notifications and other applications. Do not offer single windows there.
fn composited(window: &tauri::Window) -> Result<(), &'static str> {
    let ready = on_main(window, || gdk::Screen::default().is_some_and(|s| s.is_composited()));
    if ready? { Ok(()) } else { Err("compositor") }
}

#[derive(Serialize)]
pub struct Choice {
    id: u32,
    pid: u32,
    title: String,
}

#[tauri::command(async)]
pub fn windows(window: tauri::Window) -> Result<Vec<Choice>, &'static str> {
    composited(&window)?;
    Ok(Window::all()
        .map_err(|_| "window")?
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
            Some(Choice { id: w.id().ok()?, pid, title })
        })
        .collect())
}

#[tauri::command(async)]
pub fn capture(
    window: tauri::Window,
    id: u32,
    pid: u32,
    previous: String,
) -> Result<Option<(String, String)>, &'static str> {
    if pid == std::process::id() {
        return Err("window");
    }
    composited(&window)?;
    let selected = |w: &Window| {
        w.id().ok() == Some(id) && w.pid().ok() == Some(pid) && w.is_minimized().ok() == Some(false)
    };
    let w = Window::all()
        .map_err(|_| "window")?
        .into_iter()
        .find(selected)
        .ok_or("window")?;
    let image = w.capture_image().map_err(|_| "window")?;
    if !selected(&w) {
        return Err("window");
    }
    encode(DynamicImage::ImageRgba8(image), &previous).map_err(|_| "window")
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_unchanged_pixels() {
        let image = DynamicImage::new_rgb8(20, 10);
        let (hash, jpeg) = encode(image.clone(), "").unwrap().unwrap();
        assert!(jpeg.starts_with("/9j/"));
        assert!(encode(image, &hash).unwrap().is_none());
    }

    #[test]
    fn covers_lexicon_on_an_offset_monitor_at_another_resolution() {
        // Second monitor of 200 × 100, delivered at twice its size.
        let mut image = RgbaImage::from_pixel(400, 200, Rgba([255; 4]));
        cover(&mut image, [200, 0, 400, 100], &[[250, 20, 300, 60], [0, 0, 100, 100]], 1);
        let hidden = |x, y| image.get_pixel(x, y)[0] == 0;
        assert!(hidden(98, 38) && hidden(100, 40) && hidden(199, 119) && hidden(201, 121));
        assert!(!hidden(97, 40) && !hidden(202, 60) && !hidden(150, 122) && !hidden(0, 0));
        assert_eq!(image.pixels().filter(|p| p[0] == 0).count(), 104 * 84);
        // An area that covers the whole monitor leaves nothing visible.
        cover(&mut image, [200, 0, 400, 100], &[[0, -50, 900, 900]], 3);
        assert!(image.pixels().all(|p| p[0] == 0));
    }
}
