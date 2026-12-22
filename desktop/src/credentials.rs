use std::ptr;
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_NOT_FOUND},
    Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_MAX_CREDENTIAL_BLOB_SIZE,
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    },
};
use zeroize::{Zeroize, Zeroizing};

pub struct Credential(Vec<u16>);

impl Credential {
    pub fn for_provider(provider: &str) -> Result<Self, &'static str> {
        match provider {
            "openai" | "anthropic" => Ok(Self::new(provider)),
            _ => Err("provider"),
        }
    }

    fn new(name: &str) -> Self {
        Self(
            format!("dev.lexicon.companion/{name}\0")
                .encode_utf16()
                .collect(),
        )
    }

    pub fn read(&self) -> Result<Option<Zeroizing<String>>, &'static str> {
        let mut raw = ptr::null_mut();
        unsafe {
            if CredReadW(self.0.as_ptr(), CRED_TYPE_GENERIC, 0, &mut raw) == 0 {
                return if GetLastError() == ERROR_NOT_FOUND {
                    Ok(None)
                } else {
                    Err("storage")
                };
            }
            // CredReadW supplies one allocation, including the blob. Wipe it before freeing.
            let size = (*raw).CredentialBlobSize as usize;
            let key = if size > 0 && !(*raw).CredentialBlob.is_null() {
                let blob = std::slice::from_raw_parts_mut((*raw).CredentialBlob, size);
                let key = std::str::from_utf8(blob)
                    .map(|s| Zeroizing::new(s.to_owned()))
                    .ok();
                blob.zeroize();
                key
            } else {
                None
            };
            CredFree(raw.cast());
            key.map(Some).ok_or("storage")
        }
    }

    pub fn save(&self, key: &str) -> Result<(), &'static str> {
        if key.len() > CRED_MAX_CREDENTIAL_BLOB_SIZE as usize {
            return Err("invalid");
        }
        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: self.0.as_ptr().cast_mut(),
            CredentialBlobSize: key.len() as u32,
            CredentialBlob: key.as_ptr().cast_mut(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };
        if unsafe { CredWriteW(&credential, 0) } == 0 {
            return Err("storage");
        }
        Ok(())
    }

    pub fn remove(&self) -> Result<(), &'static str> {
        unsafe {
            if CredDeleteW(self.0.as_ptr(), CRED_TYPE_GENERIC, 0) == 0
                && GetLastError() != ERROR_NOT_FOUND
            {
                return Err("storage");
            }
        }
        Ok(())
    }
}

#[tauri::command]
pub fn saved_key(provider: &str) -> Result<bool, &'static str> {
    Ok(Credential::for_provider(provider)?.read()?.is_some())
}

#[test]
#[ignore = "uses temporary synthetic entries in Windows Credential Manager"]
fn persists_replaces_and_removes_separate_keys() {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let test = |provider: &str| Credential::new(&format!("qa-{nonce}/{provider}"));
    let first = test("openai");
    let other = test("anthropic");
    assert!(first.read().unwrap().is_none() && other.read().unwrap().is_none());
    first.save("synthetic-first").unwrap();
    other.save("synthetic-second").unwrap();
    let restored = test("openai").read().unwrap().unwrap();
    first.save("synthetic-replacement").unwrap();
    let replaced = test("openai").read().unwrap().unwrap();
    first.remove().unwrap();
    let separate = test("anthropic").read().unwrap().unwrap();
    other.remove().unwrap();
    assert!(restored.as_str() == "synthetic-first" && replaced.as_str() == "synthetic-replacement");
    assert!(separate.as_str() == "synthetic-second");
    assert!(first.read().unwrap().is_none() && other.read().unwrap().is_none());
}
