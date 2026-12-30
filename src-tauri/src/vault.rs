use std::fs;
use std::path::Path;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

pub const DEFAULT_M_COST: u32 = 19456;
pub const DEFAULT_T_COST: u32 = 2;
pub const DEFAULT_P_COST: u32 = 1;
const MIN_PASSWORD_LEN: usize = 8;

fn default_country() -> String {
    "US".to_string()
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Address {
    pub street: String,
    pub city: String,
    pub state: String,
    pub zip: String,
}

impl Address {
    pub fn is_empty(&self) -> bool {
        self.street.trim().is_empty()
            && self.city.trim().is_empty()
            && self.state.trim().is_empty()
            && self.zip.trim().is_empty()
    }

    pub fn one_line(&self) -> String {
        let street = self.street.trim();
        let city = self.city.trim();
        let state = self.state.trim();
        let zip = self.zip.trim();
        let mut out = String::new();
        if !street.is_empty() {
            out.push_str(street);
        }
        let region = match (city.is_empty(), state.is_empty()) {
            (false, false) => format!("{city}, {state}"),
            (false, true) => city.to_string(),
            (true, false) => state.to_string(),
            (true, true) => String::new(),
        };
        if !region.is_empty() {
            if !out.is_empty() {
                out.push_str(", ");
            }
            out.push_str(&region);
        }
        if !zip.is_empty() {
            if !out.is_empty() {
                out.push(' ');
            }
            out.push_str(zip);
        }
        out
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Profile {
    pub full_name: String,
    pub aliases: Vec<String>,
    pub date_of_birth: String,
    pub emails: Vec<String>,
    pub phones: Vec<String>,
    pub addresses: Vec<Address>,
    /// ISO 3166-1 alpha-2 country code (e.g. "US", "GB", "DE").
    pub country: String,
    /// Two-letter US state, only used when country is "US" (e.g. "CA").
    pub us_state: String,
    pub updated_at: String,
}

impl Default for Profile {
    fn default() -> Self {
        Self {
            full_name: String::new(),
            aliases: Vec::new(),
            date_of_birth: String::new(),
            emails: Vec::new(),
            phones: Vec::new(),
            addresses: Vec::new(),
            country: default_country(),
            us_state: String::new(),
            updated_at: String::new(),
        }
    }
}

impl Profile {
    pub fn normalized_country(&self) -> String {
        let c = self.country.trim().to_uppercase();
        if c.len() == 2 {
            c
        } else {
            "US".to_string()
        }
    }

    pub fn normalized_us_state(&self) -> String {
        self.us_state.trim().to_uppercase()
    }

    /// First word of the full name.
    pub fn first_name(&self) -> String {
        self.full_name
            .split_whitespace()
            .next()
            .unwrap_or("")
            .to_string()
    }

    /// Everything after the first word of the full name.
    pub fn last_name(&self) -> String {
        let mut parts = self.full_name.split_whitespace();
        parts.next();
        parts.collect::<Vec<_>>().join(" ")
    }

    /// First address that has at least one meaningful field.
    pub fn primary_address(&self) -> Option<&Address> {
        self.addresses.iter().find(|a| !a.is_empty())
    }

    pub fn formatted_addresses(&self) -> Vec<String> {
        self.addresses
            .iter()
            .filter(|a| !a.is_empty())
            .map(|a| a.one_line())
            .filter(|s| !s.is_empty())
            .collect()
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.full_name.trim().is_empty() {
            return Err("Add your full name first.".to_string());
        }
        if self.full_name.trim().len() < 2 {
            return Err("That full name looks too short.".to_string());
        }
        Ok(())
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct VaultFile {
    version: u32,
    kdf: String,
    salt: String,
    nonce: String,
    ciphertext: String,
    m_cost: u32,
    t_cost: u32,
    p_cost: u32,
}

/// An unlocked vault, held in memory only while the app is unlocked.
pub struct VaultSession {
    key: Zeroizing<[u8; 32]>,
    salt: [u8; 16],
    m_cost: u32,
    t_cost: u32,
    p_cost: u32,
    pub profile: Profile,
}

pub fn vault_path(dir: &Path) -> std::path::PathBuf {
    dir.join("vault.json")
}

pub fn vault_exists(dir: &Path) -> bool {
    vault_path(dir).exists()
}

fn derive_key(
    password: &str,
    salt: &[u8],
    m_cost: u32,
    t_cost: u32,
    p_cost: u32,
) -> Result<Zeroizing<[u8; 32]>, String> {
    let params = Params::new(m_cost, t_cost, p_cost, Some(32))
        .map_err(|e| format!("Could not set up encryption: {e}"))?;
    let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = Zeroizing::new([0u8; 32]);
    argon
        .hash_password_into(password.as_bytes(), salt, key.as_mut())
        .map_err(|e| format!("Could not derive encryption key: {e}"))?;
    Ok(key)
}

fn encrypt(key: &[u8; 32], plaintext: &[u8]) -> Result<(Vec<u8>, [u8; 12]), String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Invalid key.".to_string())?;
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce), plaintext)
        .map_err(|_| "Encryption failed.".to_string())?;
    Ok((ciphertext, nonce))
}

fn decrypt(key: &[u8; 32], nonce: &[u8], ciphertext: &[u8]) -> Result<Vec<u8>, String> {
    if nonce.len() != 12 {
        return Err("Vault file is damaged.".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Invalid key.".to_string())?;
    cipher
        .decrypt(Nonce::from_slice(nonce), ciphertext)
        .map_err(|_| "Incorrect password.".to_string())
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

fn write_file(dir: &Path, file: &VaultFile) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Could not create data folder: {e}"))?;
    let json = serde_json::to_string_pretty(file).map_err(|e| e.to_string())?;
    let path = vault_path(dir);
    let tmp = dir.join("vault.json.tmp");
    fs::write(&tmp, json).map_err(|e| format!("Could not write vault: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Could not save vault: {e}"))?;
    Ok(())
}

pub fn create_vault(dir: &Path, password: &str, profile: &Profile) -> Result<VaultSession, String> {
    if password.chars().count() < MIN_PASSWORD_LEN {
        return Err(format!(
            "Use a password with at least {MIN_PASSWORD_LEN} characters."
        ));
    }
    let mut profile = profile.clone();
    profile.validate()?;
    profile.country = profile.normalized_country();
    profile.us_state = profile.normalized_us_state();
    profile.updated_at = now_iso();

    let mut salt = [0u8; 16];
    OsRng.fill_bytes(&mut salt);
    let key = derive_key(password, &salt, DEFAULT_M_COST, DEFAULT_T_COST, DEFAULT_P_COST)?;
    let plaintext = serde_json::to_vec(&profile).map_err(|e| e.to_string())?;
    let (ciphertext, nonce) = encrypt(&key, &plaintext)?;

    let file = VaultFile {
        version: 1,
        kdf: "argon2id".to_string(),
        salt: B64.encode(salt),
        nonce: B64.encode(nonce),
        ciphertext: B64.encode(ciphertext),
        m_cost: DEFAULT_M_COST,
        t_cost: DEFAULT_T_COST,
        p_cost: DEFAULT_P_COST,
    };
    write_file(dir, &file)?;

    Ok(VaultSession {
        key,
        salt,
        m_cost: DEFAULT_M_COST,
        t_cost: DEFAULT_T_COST,
        p_cost: DEFAULT_P_COST,
        profile,
    })
}

pub fn unlock_vault(dir: &Path, password: &str) -> Result<VaultSession, String> {
    let path = vault_path(dir);
    let raw = fs::read_to_string(&path).map_err(|_| "No vault found on this computer.".to_string())?;
    let file: VaultFile =
        serde_json::from_str(&raw).map_err(|_| "Vault file is damaged.".to_string())?;
    if file.kdf != "argon2id" || file.version != 1 {
        return Err("This vault was created by a newer version of Unlisted.".to_string());
    }
    let salt_vec = B64
        .decode(&file.salt)
        .map_err(|_| "Vault file is damaged.".to_string())?;
    let nonce = B64
        .decode(&file.nonce)
        .map_err(|_| "Vault file is damaged.".to_string())?;
    let ciphertext = B64
        .decode(&file.ciphertext)
        .map_err(|_| "Vault file is damaged.".to_string())?;
    if salt_vec.len() != 16 {
        return Err("Vault file is damaged.".to_string());
    }
    let mut salt = [0u8; 16];
    salt.copy_from_slice(&salt_vec);

    let m_cost = file.m_cost.clamp(8 * 1024, 1024 * 1024);
    let t_cost = file.t_cost.clamp(1, 10);
    let p_cost = file.p_cost.clamp(1, 8);
    let key = derive_key(password, &salt, m_cost, t_cost, p_cost)?;
    let plaintext = decrypt(&key, &nonce, &ciphertext)?;
    let profile: Profile =
        serde_json::from_slice(&plaintext).map_err(|_| "Vault file is damaged.".to_string())?;

    Ok(VaultSession {
        key,
        salt,
        m_cost,
        t_cost,
        p_cost,
        profile,
    })
}

pub fn save_profile(
    dir: &Path,
    session: &mut VaultSession,
    mut profile: Profile,
) -> Result<Profile, String> {
    profile.validate()?;
    profile.country = profile.normalized_country();
    profile.us_state = profile.normalized_us_state();
    profile.updated_at = now_iso();

    let plaintext = serde_json::to_vec(&profile).map_err(|e| e.to_string())?;
    let (ciphertext, nonce) = encrypt(&session.key, &plaintext)?;
    let file = VaultFile {
        version: 1,
        kdf: "argon2id".to_string(),
        salt: B64.encode(session.salt),
        nonce: B64.encode(nonce),
        ciphertext: B64.encode(ciphertext),
        m_cost: session.m_cost,
        t_cost: session.t_cost,
        p_cost: session.p_cost,
    };
    write_file(dir, &file)?;
    session.profile = profile.clone();
    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir() -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("unlisted-vault-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_profile() -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            aliases: vec!["Alex J Morgan".into()],
            date_of_birth: "1988-04-12".into(),
            emails: vec!["alex@example.com".into()],
            phones: vec!["+1 512 555 0100".into()],
            addresses: vec![Address {
                street: "100 Congress Ave".into(),
                city: "Austin".into(),
                state: "TX".into(),
                zip: "78701".into(),
            }],
            ..Default::default()
        }
    }

    #[test]
    fn roundtrip_create_unlock_and_save() {
        let dir = temp_dir();
        let profile = sample_profile();
        let mut session = create_vault(&dir, "correct horse battery", &profile).unwrap();
        assert!(vault_exists(&dir));

        // Vault file must not contain the plaintext name.
        let raw = fs::read_to_string(vault_path(&dir)).unwrap();
        assert!(!raw.contains("Alex Morgan"));
        assert!(raw.contains("argon2id"));

        let mut unlocked = unlock_vault(&dir, "correct horse battery").unwrap();
        assert_eq!(unlocked.profile.full_name, "Alex Morgan");
        assert_eq!(unlocked.profile.addresses[0].city, "Austin");

        let mut updated = unlocked.profile.clone();
        updated.emails.push("alex.backup@example.com".into());
        save_profile(&dir, &mut unlocked, updated).unwrap();

        let reopened = unlock_vault(&dir, "correct horse battery").unwrap();
        assert_eq!(reopened.profile.emails.len(), 2);
        assert!(session.profile.full_name == "Alex Morgan");

        // Silence unused-mut warning for session.
        session.profile.full_name.clear();
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn wrong_password_is_rejected() {
        let dir = temp_dir();
        create_vault(&dir, "correct horse battery", &sample_profile()).unwrap();
        let err = unlock_vault(&dir, "wrong password").err().unwrap();
        assert_eq!(err, "Incorrect password.");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn short_password_and_missing_name_are_rejected() {
        let dir = temp_dir();
        let err = create_vault(&dir, "short", &sample_profile()).err().unwrap();
        assert!(err.contains("at least 8"));
        let err = create_vault(&dir, "long enough password", &Profile::default()).err().unwrap();
        assert!(err.contains("full name"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn tampered_ciphertext_is_rejected() {
        let dir = temp_dir();
        create_vault(&dir, "correct horse battery", &sample_profile()).unwrap();
        let path = vault_path(&dir);
        let raw = fs::read_to_string(&path).unwrap();
        let mut file: VaultFile = serde_json::from_str(&raw).unwrap();
        let mut bytes = B64.decode(&file.ciphertext).unwrap();
        bytes[0] ^= 0xff;
        file.ciphertext = B64.encode(bytes);
        fs::write(&path, serde_json::to_string(&file).unwrap()).unwrap();
        let err = unlock_vault(&dir, "correct horse battery").err().unwrap();
        assert_eq!(err, "Incorrect password.");
        let _ = fs::remove_dir_all(&dir);
    }
}
