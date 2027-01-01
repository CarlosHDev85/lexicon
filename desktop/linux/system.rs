use gtk::prelude::*;
use tauri::{Manager, Window};
use webkit2gtk::{
    PermissionRequestExt, SettingsExt, UserMediaPermissionRequest, UserMediaPermissionRequestExt,
    WebViewExt,
};

/// Runs before GTK starts and before any other thread exists.
pub fn prepare() {
    let unset = |name| std::env::var_os(name).is_none();
    // Wayland lets no application place itself, stay on top or know its position.
    // The floating chat and the screen exclusion need all three, so use XWayland.
    if unset("GDK_BACKEND") && !unset("DISPLAY") {
        std::env::set_var("GDK_BACKEND", "x11");
    }
    // WebKitGTK can open an empty window with NVIDIA's proprietary driver.
    if unset("WEBKIT_DISABLE_DMABUF_RENDERER") && std::path::Path::new("/proc/driver/nvidia").exists() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
}

/// WebKitGTK keeps the microphone disabled. The page only asks for it after the
/// person presses "Activar micrófono". Cameras stay blocked.
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let window = app.get_webview_window("main").ok_or("window")?;
    window.with_webview(|webview| {
        let view = webview.inner();
        if let Some(settings) = WebViewExt::settings(&view) {
            settings.set_enable_media_stream(true);
        }
        view.connect_permission_request(|_, request| {
            let microphone = request
                .downcast_ref::<UserMediaPermissionRequest>()
                .is_some_and(|r| r.is_for_audio_device() && !r.is_for_video_device());
            if microphone {
                request.allow();
            } else {
                request.deny();
            }
            true
        });
    })?;
    Ok(())
}

/// Ask without blocking the event loop. Only an explicit answer closes LexiCon.
pub fn confirm_close(window: &Window, count: u32) {
    let pending = if count == 1 {
        "Queda un aviso pendiente de Oficina.".to_owned()
    } else {
        format!("Quedan {count} avisos pendientes de Oficina.")
    };
    let Ok(parent) = window.gtk_window() else { return };
    let dialog = gtk::MessageDialog::new(
        Some(&parent),
        gtk::DialogFlags::MODAL | gtk::DialogFlags::DESTROY_WITH_PARENT,
        gtk::MessageType::Warning,
        gtk::ButtonsType::None,
        &format!("{pending}\nAl cerrar se borrarán los avisos de la sesión. ¿Cerrar LexiCon?"),
    );
    dialog.set_title("LexiCon · Oficina");
    dialog.add_button("Cancelar", gtk::ResponseType::Cancel);
    dialog.add_button("Cerrar LexiCon", gtk::ResponseType::Accept);
    dialog.set_default_response(gtk::ResponseType::Cancel);
    let window = window.clone();
    dialog.connect_response(move |dialog, answer| {
        dialog.close();
        if answer == gtk::ResponseType::Accept {
            let _ = window.destroy();
        }
    });
    dialog.show_all();
}
