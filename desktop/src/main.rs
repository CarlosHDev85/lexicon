#![windows_subsystem = "windows"]
#[cfg_attr(target_os = "linux", path = "../linux/credentials.rs")]
mod credentials;
mod provider;
#[cfg_attr(target_os = "linux", path = "../linux/region.rs")]
mod region;
#[cfg_attr(target_os = "linux", path = "../linux/screen.rs")]
mod screen;
#[cfg(target_os = "linux")]
#[path = "../linux/launcher.rs"]
mod launcher;
#[cfg(target_os = "linux")]
#[path = "../linux/system.rs"]
mod system;
use std::sync::{
    atomic::{AtomicU32, Ordering},
    Mutex,
};
use tauri::{LogicalSize, Manager, PhysicalPosition, PhysicalSize, Window, WindowEvent};
#[cfg(windows)]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    MessageBoxW, IDOK, MB_DEFBUTTON2, MB_ICONWARNING, MB_OKCANCEL,
};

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

// Only the count crosses this bridge. Reminder contents stay in the current WebView session.
#[tauri::command]
fn office_reminders(count: u32, state: tauri::State<AtomicU32>) {
    state.store(count, Ordering::Relaxed);
}

#[cfg(windows)]
fn confirm_close(window: &Window, count: u32) -> bool {
    let Ok(owner) = window.hwnd() else {
        return false;
    };
    let pending = if count == 1 {
        "Queda un aviso pendiente de Oficina.".to_owned()
    } else {
        format!("Quedan {count} avisos pendientes de Oficina.")
    };
    let text: Vec<_> = format!(
        "{pending}\nAl cerrar se borrarán los avisos de la sesión. ¿Cerrar LexiCon?\0"
    )
    .encode_utf16()
    .collect();
    let title: Vec<_> = "LexiCon · Oficina\0".encode_utf16().collect();
    // Both buffers stay alive for the modal call. Cancel, escape and failure all keep the window.
    unsafe {
        MessageBoxW(
            owner.0,
            text.as_ptr(),
            title.as_ptr(),
            MB_OKCANCEL | MB_ICONWARNING | MB_DEFBUTTON2,
        ) == IDOK
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    {
        system::prepare();
        if launcher::run() {
            return;
        }
    }
    let app = tauri::Builder::default();
    #[cfg(target_os = "linux")]
    let app = app.setup(system::setup);
    app
        .manage(provider::Vault::default())
        .manage(Mutex::new(Layout::default()))
        .manage(AtomicU32::new(0))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let count = window.state::<AtomicU32>().load(Ordering::Relaxed);
                #[cfg(windows)]
                if count > 0 && !confirm_close(window, count) {
                    api.prevent_close();
                }
                #[cfg(target_os = "linux")]
                if count > 0 {
                    api.prevent_close();
                    system::confirm_close(window, count);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            floating,
            office_reminders,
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
