use secret_service::{blocking::SecretService, EncryptionType};
use std::{collections::HashMap, sync::mpsc, sync::Mutex, time::Duration};
use zeroize::Zeroizing;

// Used only when no Secret Service is available. It never reaches a file.
static SESSION: Mutex<Vec<(&'static str, Zeroizing<String>)>> = Mutex::new(Vec::new());

pub struct Credential {
    provider: &'static str,
    variable: &'static str,
    service: String,
}

// The keyring may show an unlock prompt. Its blocking client also needs a
// thread that does not belong to Tauri's async runtime.
fn keyring<T: Send + 'static>(
    work: impl FnOnce(&SecretService) -> Result<T, secret_service::Error> + Send + 'static,
) -> Result<T, &'static str> {
    let (send, receive) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = send.send(SecretService::connect(EncryptionType::Dh).and_then(|s| work(&s)));
    });
    receive
        .recv_timeout(Duration::from_secs(90))
        .map_err(|_| "storage")?
        .map_err(|_| "storage")
}

fn attributes(service: &str, provider: &'static str) -> HashMap<String, String> {
    HashMap::from([
        ("application".into(), service.into()),
        ("provider".into(), provider.into()),
    ])
}

fn borrowed(map: &HashMap<String, String>) -> HashMap<&str, &str> {
    map.iter().map(|(k, v)| (k.as_str(), v.as_str())).collect()
}

impl Credential {
    pub fn for_provider(provider: &str) -> Result<Self, &'static str> {
        Self::new(provider, "dev.lexicon.companion")
    }

    fn new(provider: &str, service: &str) -> Result<Self, &'static str> {
        let (provider, variable) = match provider {
            "openai" => ("openai", "OPENAI_API_KEY"),
            "anthropic" => ("anthropic", "ANTHROPIC_API_KEY"),
            _ => return Err("provider"),
        };
        Ok(Self { provider, variable, service: service.into() })
    }

    fn session(&self) -> Option<Zeroizing<String>> {
        let keys = SESSION.lock().ok()?;
        keys.iter().find(|(p, _)| *p == self.provider).map(|(_, k)| k.clone())
    }

    fn variable(&self) -> Option<Zeroizing<String>> {
        let value = std::env::var(self.variable).ok()?;
        let key = value.trim();
        (!key.is_empty()).then(|| Zeroizing::new(key.to_owned()))
    }

    fn stored(&self) -> Result<Option<Zeroizing<String>>, &'static str> {
        let search = attributes(&self.service, self.provider);
        keyring(move |service| {
            let found = service.search_items(borrowed(&search))?;
            let Some(item) = found.unlocked.first().or(found.locked.first()) else {
                return Ok(None);
            };
            item.unlock()?;
            Ok(Some(Zeroizing::new(item.get_secret()?)))
        })?
        .map(|bytes| {
            std::str::from_utf8(&bytes)
                .map(|s| Zeroizing::new(s.to_owned()))
                .map_err(|_| "storage")
        })
        .transpose()
    }

    // Look the item up without unlocking the keyring or reading its secret.
    fn exists(&self) -> Result<bool, &'static str> {
        let search = attributes(&self.service, self.provider);
        keyring(move |service| {
            let found = service.search_items(borrowed(&search))?;
            Ok(!found.unlocked.is_empty() || !found.locked.is_empty())
        })
    }

    pub fn read(&self) -> Result<Option<Zeroizing<String>>, &'static str> {
        if let Some(key) = self.session() {
            return Ok(Some(key));
        }
        match self.stored() {
            Ok(Some(key)) => Ok(Some(key)),
            other => self.variable().map_or(other, |key| Ok(Some(key))),
        }
    }

    fn store(&self, key: &str) -> Result<(), &'static str> {
        let attributes = attributes(&self.service, self.provider);
        let label = format!("LexiCon · {}", self.provider);
        let key = Zeroizing::new(key.to_owned());
        keyring(move |service| {
            let collection = service.get_default_collection()?;
            collection.unlock()?;
            collection
                .create_item(&label, borrowed(&attributes), key.as_bytes(), true, "text/plain")
                .map(drop)
        })
    }

    pub fn save(&self, key: &str) -> Result<(), &'static str> {
        let stored = self.store(key).is_ok();
        let mut keys = SESSION.lock().map_err(|_| "storage")?;
        keys.retain(|(p, _)| *p != self.provider);
        if !stored {
            keys.push((self.provider, Zeroizing::new(key.to_owned())));
        }
        Ok(())
    }

    pub fn remove(&self) -> Result<(), &'static str> {
        let session = {
            let mut keys = SESSION.lock().map_err(|_| "storage")?;
            let before = keys.len();
            keys.retain(|(p, _)| *p != self.provider);
            keys.len() != before
        };
        let search = attributes(&self.service, self.provider);
        let removed = keyring(move |service| {
            let found = service.search_items(borrowed(&search))?;
            for item in found.unlocked.iter().chain(&found.locked) {
                item.unlock()?;
                item.delete()?;
            }
            Ok(())
        });
        if session { Ok(()) } else { removed }
    }

    fn place(&self) -> Option<&'static str> {
        if self.session().is_some() {
            Some("session")
        } else if self.exists() == Ok(true) {
            Some("vault")
        } else {
            self.variable().map(|_| "env")
        }
    }
}

/// Where the key comes from. The key itself never crosses the bridge.
#[tauri::command(async)]
pub fn saved_key(provider: &str) -> Result<Option<&'static str>, &'static str> {
    Ok(Credential::for_provider(provider)?.place())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Run inside `dbus-run-session` with an unlocked keyring. See test.sh.
    #[test]
    #[ignore = "needs a disposable Secret Service"]
    fn persists_replaces_and_removes_separate_keys() {
        let service = format!("dev.lexicon.qa-{}", std::process::id());
        let entry = |provider| Credential::new(provider, &service).unwrap();
        let (first, other) = (entry("openai"), entry("anthropic"));
        assert!(first.stored().unwrap().is_none() && other.stored().unwrap().is_none());
        first.store("synthetic-first").unwrap();
        other.store("synthetic-second").unwrap();
        assert_eq!(entry("openai").stored().unwrap().unwrap().as_str(), "synthetic-first");
        assert_eq!(first.place(), Some("vault"));
        first.store("synthetic-replacement").unwrap();
        assert_eq!(first.read().unwrap().unwrap().as_str(), "synthetic-replacement");
        first.remove().unwrap();
        assert!(first.stored().unwrap().is_none());
        assert_eq!(other.stored().unwrap().unwrap().as_str(), "synthetic-second");
        other.remove().unwrap();
        assert!(!other.exists().unwrap());
    }

    // Run with an unreachable session bus. See test.sh.
    #[test]
    #[ignore = "needs DBUS_SESSION_BUS_ADDRESS to point nowhere"]
    fn without_a_keyring_keys_live_in_memory_or_the_environment() {
        let entry = Credential::new("anthropic", "dev.lexicon.qa").unwrap();
        std::env::remove_var("ANTHROPIC_API_KEY");
        assert_eq!(entry.place(), None);
        assert!(entry.read().is_err());
        std::env::set_var("ANTHROPIC_API_KEY", " sk-ant-synthetic-env\n");
        assert_eq!(entry.place(), Some("env"));
        assert_eq!(entry.read().unwrap().unwrap().as_str(), "sk-ant-synthetic-env");
        entry.save("sk-ant-synthetic-session").unwrap();
        assert_eq!(entry.place(), Some("session"));
        assert_eq!(entry.read().unwrap().unwrap().as_str(), "sk-ant-synthetic-session");
        entry.remove().unwrap();
        assert_eq!(entry.place(), Some("env"));
    }
}
