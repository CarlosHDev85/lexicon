//! Puts LexiCon in the applications menu and on the desktop.
//!
//! The .deb and .rpm already ship the menu entry. Their install script runs
//! `lexicon --launcher` as the person, and the first start repeats it in case the
//! installer could not tell who was installing. An AppImage has no installer, so
//! its first start creates both entries. A deleted icon is never created again.
use gtk::glib;
use sha2::{Digest, Sha256};
use std::{
    fs,
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

const INSTALLED: &str = "/usr/bin/lexicon";
const MENU: &str = "/usr/share/applications/Lexicon.desktop";
const ICON: &[u8] = include_bytes!("../icons/256x256.png");

fn entry(command: &str) -> String {
    format!(
        "[Desktop Entry]\nType=Application\nName=Lexicon\nComment=Diccionario vivo para tus prompts\n\
         Exec={command}\nIcon=lexicon\nCategories=Utility;\nTerminal=false\nStartupWMClass=lexicon\n"
    )
}

// Quote a path for Exec, which the entry format then escapes a second time.
fn quoted(path: &str) -> String {
    let mut result = String::from("\"");
    for c in path.chars() {
        match c {
            '\\' => result.push_str("\\\\\\\\"),
            '"' | '`' | '$' => result.extend(["\\\\", &c.to_string()]),
            '%' => result.push_str("%%"),
            _ => result.push(c),
        }
    }
    result + "\""
}

// A graphical session can only mark its own files. The AppImage's libraries must
// not reach the system's `gio`.
fn mark(path: &Path, name: &str, value: &str) -> bool {
    Command::new("gio")
        .args(["set", "-t", "string"])
        .arg(path)
        .args([name, value])
        .env_remove("LD_LIBRARY_PATH")
        .env_remove("GIO_MODULE_DIR")
        .env_remove("GIO_EXTRA_MODULES")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

// GNOME asks for "Allow launching" and XFCE for confirmation without these marks.
fn trust(path: &Path, text: &str) -> bool {
    let sum: String = Sha256::digest(text).iter().map(|b| format!("{b:02x}")).collect();
    mark(path, "metadata::trusted", "true") & mark(path, "metadata::xfce-exe-checksum", &sum)
}

struct Places {
    data: PathBuf,
    desktop: Option<PathBuf>,
}

impl Places {
    fn current() -> Self {
        let home = glib::home_dir();
        Self {
            data: glib::user_data_dir(),
            // Without a desktop folder, XDG points at the home folder itself.
            desktop: glib::user_special_dir(glib::UserDirectory::Desktop)
                .filter(|d| *d != home && d.is_dir()),
        }
    }

    fn record(&self) -> PathBuf {
        self.data.join("dev.lexicon.companion/desktop-icon")
    }

    fn icon(&self) -> Option<PathBuf> {
        Some(self.desktop.as_ref()?.join("Lexicon.desktop"))
    }

    fn menu(&self, text: &str) -> std::io::Result<()> {
        let icons = self.data.join("icons/hicolor/256x256/apps");
        let entries = self.data.join("applications");
        fs::create_dir_all(&icons)?;
        fs::create_dir_all(&entries)?;
        fs::write(icons.join("lexicon.png"), ICON)?;
        fs::write(entries.join("Lexicon.desktop"), text)
    }

    // The record keeps the text this app wrote, and whether it was trusted.
    fn desktop(&self, text: &str) -> std::io::Result<()> {
        let Some(path) = self.icon() else { return Ok(()) };
        let trusted = format!("trusted\n{text}");
        let record = fs::read_to_string(self.record()).ok();
        let existing = fs::read_to_string(&path).ok();
        let written = record.as_deref().and_then(|r| r.split_once('\n')).map(|(_, t)| t);
        match (&record, &existing) {
            (Some(r), Some(e)) if *r == trusted && e == text => return Ok(()),
            // Deleted by the person.
            (Some(_), None) if !path.exists() => return Ok(()),
            // Created or edited by the person.
            (_, Some(e)) if e != text && Some(e.as_str()) != written => return Ok(()),
            (_, None) if path.exists() => return Ok(()),
            _ => {}
        }
        if existing.as_deref() != Some(text) {
            fs::write(&path, text)?;
        }
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755))?;
        let state = if trust(&path, text) { "trusted" } else { "pending" };
        fs::create_dir_all(self.record().parent().unwrap())?;
        fs::write(self.record(), format!("{state}\n{text}"))
    }

    // Only remove an icon that still is the one this app wrote.
    fn remove(&self) {
        let Ok(record) = fs::read_to_string(self.record()) else { return };
        if let (Some(path), Some((_, text))) = (self.icon(), record.split_once('\n')) {
            if fs::read_to_string(&path).is_ok_and(|e| e == text) {
                let _ = fs::remove_file(path);
            }
        }
        let _ = fs::remove_file(self.record());
    }
}

fn install() {
    let places = Places::current();
    let result = if std::env::current_exe().is_ok_and(|p| p == Path::new(INSTALLED)) {
        fs::read_to_string(MENU).and_then(|text| places.desktop(&text))
    } else if let Some(image) = std::env::var("APPIMAGE").ok().filter(|_| !Path::new(MENU).exists()) {
        let text = entry(&quoted(&image));
        places.menu(&text).and_then(|_| places.desktop(&text))
    } else {
        // A development build leaves the person's desktop alone.
        Ok(())
    };
    if let Err(error) = result {
        eprintln!("LexiCon: no se pudo crear el icono: {error}");
    }
}

/// Returns whether this process only had to manage the icon.
pub fn run() -> bool {
    match std::env::args().nth(1).as_deref() {
        Some("--launcher") => install(),
        Some("--remove-launcher") => Places::current().remove(),
        _ => {
            std::thread::spawn(install);
            return false;
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn places(name: &str) -> Places {
        let root = std::env::temp_dir().join(format!("lexicon-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("Escritorio")).unwrap();
        Places { data: root.join("data"), desktop: Some(root.join("Escritorio")) }
    }

    #[test]
    fn creates_updates_and_removes_its_own_icon() {
        let p = places("icon");
        let icon = p.icon().unwrap();
        p.desktop("uno").unwrap();
        assert_eq!(fs::read_to_string(&icon).unwrap(), "uno");
        assert_eq!(fs::metadata(&icon).unwrap().permissions().mode() & 0o777, 0o755);
        p.desktop("dos").unwrap();
        assert_eq!(fs::read_to_string(&icon).unwrap(), "dos");
        p.remove();
        assert!(!icon.exists() && !p.record().exists());
    }

    #[test]
    fn respects_what_the_person_deleted_or_wrote() {
        let p = places("person");
        let icon = p.icon().unwrap();
        p.desktop("uno").unwrap();
        fs::remove_file(&icon).unwrap();
        p.desktop("dos").unwrap();
        assert!(!icon.exists());
        p.remove();
        fs::write(&icon, "mío").unwrap();
        p.desktop("uno").unwrap();
        p.remove();
        assert_eq!(fs::read_to_string(&icon).unwrap(), "mío");
        let none = Places { data: p.data.clone(), desktop: None };
        none.desktop("uno").unwrap();
        assert!(!none.record().exists());
    }

    #[test]
    fn quotes_paths_for_the_menu() {
        assert_eq!(quoted("/home/a b/L.AppImage"), "\"/home/a b/L.AppImage\"");
        assert_eq!(quoted("/a$b%\"c\\"), "\"/a\\\\$b%%\\\\\"c\\\\\\\\\"");
    }
}
