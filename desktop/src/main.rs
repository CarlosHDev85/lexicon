#![windows_subsystem = "windows"]
mod credentials;
mod provider;
mod region;
mod screen;
use std::sync::Mutex;
use tauri::{LogicalSize, PhysicalPosition, PhysicalSize, Window};

struct Bounds {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}

#[derive(Default)]
struct Layout {
    full: Option<Bounds>,
    chat: Option<Bounds>,
}

#[tauri::command]
fn floating(
    window: Window,
    enabled: bool,
    state: tauri::State<Mutex<Layout>>,
) -> tauri::Result<()> {
    let mut layout = state.lock().unwrap();
    if enabled == layout.full.is_some() {
        return Ok(());
    }
    if !enabled {
        region::reset(&window)?;
    }
    let current = Bounds {
        position: window.outer_position()?,
        size: window.inner_size()?,
        maximized: window.is_maximized()?,
    };
    if current.maximized {
        window.unmaximize()?;
    }
    window.set_decorations(!enabled)?;
    window.set_shadow(!enabled)?;
    window.set_always_on_top(enabled)?;
    window.set_min_size(Some(if enabled {
        LogicalSize::new(260, 185)
    } else {
        LogicalSize::new(340, 530)
    }))?;
    let target = if enabled { &layout.chat } else { &layout.full };
    match target {
        Some(bounds) if bounds.maximized => window.maximize()?,
        Some(bounds) => {
            window.set_size(bounds.size)?;
            window.set_position(bounds.position)?;
        }
        None => window.set_size(LogicalSize::new(355, 310))?,
    }
    if enabled {
        layout.full = Some(current);
    } else {
        layout.chat = Some(current);
        layout.full = None;
    }
    Ok(())
}

#[tauri::command]
fn drag(window: Window, resize: bool) -> tauri::Result<()> {
    if resize {
        window.start_resize_dragging(tauri_runtime::ResizeDirection::SouthEast)
    } else {
        window.start_dragging()
    }
}

fn main() {
    tauri::Builder::default()
        .manage(provider::Vault::default())
        .manage(Mutex::new(Layout::default()))
        .invoke_handler(tauri::generate_handler![
            floating,
            region::chat_region,
            credentials::saved_key,
            provider::forget_key,
            drag,
            provider::configure,
            provider::consult,
            screen::windows,
            screen::monitors,
            screen::capture_monitor,
            screen::capture
        ])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar LexiCon");
}
