use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, RwLock, RwLockReadGuard, RwLockWriteGuard};

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::matcher::state_abbr;
use crate::vault::Profile;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Broker {
    pub id: String,
    pub name: String,
    /// people-search | background-checks | marketing-data | portal
    pub category: String,
    /// Region buckets: US, UK, EU, CA, AU, GLOBAL
    pub regions: Vec<String>,
    #[serde(default)]
    pub us_states: Vec<String>,
    pub website: String,
    #[serde(default)]
    pub search_url: Option<String>,
    pub opt_out_url: String,
    /// form | email | form_or_email
    pub method: String,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub auto_scan: bool,
    #[serde(default)]
    pub adapter: Option<String>,
    pub avg_days: u32,
    pub follow_up_days: u32,
    /// easy | moderate | hard
    pub difficulty: String,
    #[serde(default)]
    pub requirements: Vec<String>,
    #[serde(default)]
    pub steps: Vec<String>,
    #[serde(default)]
    pub notes: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RegistryIndex {
    pub version: u32,
    pub updated_at: String,
    pub files: Vec<String>,
}

/// What the UI shows about the active site list.
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RegistryStatus {
    /// "github" when the folder was last refreshed from GitHub, otherwise "bundled"
    pub source: String,
    pub version: u32,
    pub updated_at: String,
    pub count: usize,
    /// The folder on this computer that the app reads the lists from
    pub folder: String,
    pub files: Vec<String>,
    pub last_checked_at: Option<String>,
    /// True only when an update call actually replaced the list
    pub updated: bool,
    pub message: String,
}

/// A validated site list downloaded from GitHub, ready to be written to the registry folder.
pub struct FetchedRegistry {
    pub index: RegistryIndex,
    pub index_raw: String,
    pub brokers: Vec<Broker>,
    pub files: Vec<(String, String)>,
}

pub const REGION_BUCKETS: &[&str] = &["US", "UK", "EU", "CA", "AU", "GLOBAL"];
const MAX_REGISTRY_BYTES: usize = 2 * 1024 * 1024;
const MAX_INDEX_BYTES: usize = 128 * 1024;
const MAX_BROKERS: usize = 5000;

// The same files that live in the repo's registry/ folder are embedded as the offline fallback.
const EMBEDDED_INDEX: &str = include_str!("../../registry/index.json");
const EMBEDDED_FILES: &[(&str, &str)] = &[
    ("US.json", include_str!("../../registry/US.json")),
    ("US-registered.json", include_str!("../../registry/US-registered.json")),
    ("UK.json", include_str!("../../registry/UK.json")),
    ("EU.json", include_str!("../../registry/EU.json")),
    ("CA.json", include_str!("../../registry/CA.json")),
    ("AU.json", include_str!("../../registry/AU.json")),
    ("IN.json", include_str!("../../registry/IN.json")),
    ("GLOBAL.json", include_str!("../../registry/GLOBAL.json")),
];

struct Cache {
    brokers: Vec<Broker>,
    index: RegistryIndex,
    source: String,
}

static CACHE: LazyLock<RwLock<Cache>> = LazyLock::new(|| {
    let (index, brokers) = load_embedded().expect("embedded registry files must be valid");
    RwLock::new(Cache {
        brokers,
        index,
        source: "bundled".to_string(),
    })
});

fn cache_read() -> RwLockReadGuard<'static, Cache> {
    CACHE.read().unwrap_or_else(|e| e.into_inner())
}

fn cache_write() -> RwLockWriteGuard<'static, Cache> {
    CACHE.write().unwrap_or_else(|e| e.into_inner())
}

fn set_cache(index: RegistryIndex, brokers: Vec<Broker>, source: String) {
    let mut cache = cache_write();
    cache.index = index;
    cache.brokers = brokers;
    cache.source = source;
}

/// The folder on this computer where the country JSON files are stored and read from.
pub fn registry_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("registry")
}

fn load_embedded() -> Result<(RegistryIndex, Vec<Broker>), String> {
    let files: HashMap<String, String> = EMBEDDED_FILES
        .iter()
        .map(|(name, raw)| (name.to_string(), raw.to_string()))
        .collect();
    parse_registry(EMBEDDED_INDEX, &files)
}

fn valid_repo_part(part: &str) -> bool {
    !part.is_empty()
        && part
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn validate_file_name(name: &str) -> Result<(), String> {
    let Some(stem) = name.strip_suffix(".json") else {
        return Err(format!("Registry file '{name}' must end in .json."));
    };
    if name == "index.json" {
        return Err("The index file cannot list itself.".to_string());
    }
    if stem.is_empty()
        || stem.len() > 40
        || !stem
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("Registry file name '{name}' is not allowed."));
    }
    Ok(())
}

/// Validate a single broker entry. Used for both bundled and downloaded lists.
pub fn validate_broker(b: &Broker) -> Result<(), String> {
    let label = if b.id.is_empty() { "?" } else { b.id.as_str() };
    let err = |m: &str| Err(format!("entry '{label}': {m}"));
    if b.id.is_empty()
        || b.id.len() > 64
        || !b
            .id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
    {
        return err("id must be lowercase letters, digits and hyphens");
    }
    if b.name.trim().is_empty() || b.name.len() > 140 {
        return err("name is required");
    }
    if ![
        "people-search",
        "background-checks",
        "marketing-data",
        "portal",
        "data-broker",
    ]
    .contains(&b.category.as_str())
    {
        return err(
            "category must be people-search, background-checks, marketing-data, portal or data-broker",
        );
    }
    // Regions are either one of the shared buckets or a two-letter country code
    // (for example "IN" for India) so new country files can ship without an app update.
    let valid_region = |r: &String| {
        REGION_BUCKETS.contains(&r.as_str())
            || (r.len() == 2 && r.chars().all(|c| c.is_ascii_uppercase()))
    };
    if b.regions.is_empty() || b.regions.iter().any(|r| !valid_region(r)) {
        return err("regions must be US, UK, EU, CA, AU, GLOBAL or a two-letter country code");
    }
    if b.us_states
        .iter()
        .any(|s| s.len() != 2 || !s.chars().all(|c| c.is_ascii_uppercase()))
    {
        return err("usStates must be two-letter uppercase state codes");
    }
    if !b.website.starts_with("https://") {
        return err("website must start with https://");
    }
    if !b.opt_out_url.starts_with("https://") {
        return err("optOutUrl must start with https://");
    }
    if let Some(url) = &b.search_url {
        if !url.starts_with("https://") {
            return err("searchUrl must start with https://");
        }
    }
    if !["form", "email", "form_or_email"].contains(&b.method.as_str()) {
        return err("method must be form, email or form_or_email");
    }
    if b.method != "form" {
        match &b.email {
            Some(e) if e.contains('@') => {}
            _ => return err("email is required when method is not form"),
        }
    }
    if b.steps.is_empty() || b.steps.iter().any(|s| s.trim().is_empty()) {
        return err("steps are required");
    }
    if b.requirements.is_empty() || b.requirements.iter().any(|s| s.trim().is_empty()) {
        return err("requirements are required");
    }
    if b.avg_days == 0 || b.avg_days > 365 {
        return err("avgDays must be between 1 and 365");
    }
    if b.follow_up_days == 0 || b.follow_up_days > 365 {
        return err("followUpDays must be between 1 and 365");
    }
    if !["easy", "moderate", "hard"].contains(&b.difficulty.as_str()) {
        return err("difficulty must be easy, moderate or hard");
    }
    if b.notes.len() > 2000 {
        return err("notes are too long");
    }
    if b.auto_scan && (b.adapter.is_none() || b.search_url.is_none()) {
        return err("autoScan entries need both adapter and searchUrl");
    }
    Ok(())
}

fn parse_registry(
    index_raw: &str,
    files: &HashMap<String, String>,
) -> Result<(RegistryIndex, Vec<Broker>), String> {
    let index: RegistryIndex = serde_json::from_str(index_raw)
        .map_err(|_| "The site list index is not valid JSON.".to_string())?;
    if index.version == 0 {
        return Err("The site list index has no version.".to_string());
    }
    if index.updated_at.trim().is_empty() {
        return Err("The site list index has no updatedAt date.".to_string());
    }
    if index.files.is_empty() || index.files.len() > 20 {
        return Err("The site list index must list between 1 and 20 files.".to_string());
    }

    let mut seen = HashSet::new();
    let mut brokers: Vec<Broker> = Vec::new();
    for file in &index.files {
        validate_file_name(file)?;
        let raw = files
            .get(file)
            .ok_or_else(|| format!("The site list file {file} is missing."))?;
        if raw.len() > MAX_REGISTRY_BYTES {
            return Err(format!("The site list file {file} is too large."));
        }
        let list: Vec<Broker> = serde_json::from_str(raw)
            .map_err(|e| format!("The site list file {file} is not valid: {e}"))?;
        for b in list {
            validate_broker(&b).map_err(|e| format!("{file}: {e}"))?;
            if !seen.insert(b.id.clone()) {
                return Err(format!("The site list has a duplicate id '{}'.", b.id));
            }
            if brokers.len() >= MAX_BROKERS {
                return Err("The site list has too many entries.".to_string());
            }
            brokers.push(b);
        }
    }
    if brokers.is_empty() {
        return Err("The site list is empty.".to_string());
    }
    Ok((index, brokers))
}

fn write_registry_files(
    dir: &Path,
    index_raw: &str,
    files: &[(String, String)],
    source: &str,
) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Could not create the site list folder: {e}"))?;

    // Remove stale country files that are no longer part of the index.
    let keep: HashSet<&str> = files.iter().map(|(n, _)| n.as_str()).collect();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".json") && name != "index.json" && !keep.contains(name.as_str()) {
                let _ = fs::remove_file(entry.path());
            }
        }
    }

    for (name, content) in files {
        let tmp = dir.join(format!("{name}.tmp"));
        let dest = dir.join(name);
        fs::write(&tmp, content).map_err(|e| format!("Could not write {name}: {e}"))?;
        fs::rename(&tmp, &dest).map_err(|e| format!("Could not save {name}: {e}"))?;
    }
    let tmp = dir.join("index.json.tmp");
    fs::write(&tmp, index_raw).map_err(|e| format!("Could not write index.json: {e}"))?;
    fs::rename(&tmp, dir.join("index.json")).map_err(|e| format!("Could not save index.json: {e}"))?;
    fs::write(dir.join(".source"), source).map_err(|e| format!("Could not save registry source: {e}"))?;
    Ok(())
}

fn load_from_dir(dir: &Path) -> Result<(RegistryIndex, Vec<Broker>, String), String> {
    let index_raw = fs::read_to_string(dir.join("index.json"))
        .map_err(|_| "No site list folder exists yet.".to_string())?;
    if index_raw.len() > MAX_INDEX_BYTES {
        return Err("The site list index is too large.".to_string());
    }
    let preview: RegistryIndex = serde_json::from_str(&index_raw)
        .map_err(|_| "index.json is not valid JSON.".to_string())?;
    if preview.files.len() > 20 {
        return Err("The site list index lists too many files.".to_string());
    }
    let mut files = HashMap::new();
    for name in &preview.files {
        validate_file_name(name)?;
        let raw = fs::read_to_string(dir.join(name))
            .map_err(|_| format!("The site list file {name} is missing."))?;
        if raw.len() > MAX_REGISTRY_BYTES {
            return Err(format!("The site list file {name} is too large."));
        }
        files.insert(name.clone(), raw);
    }
    let (index, brokers) = parse_registry(&index_raw, &files)?;
    let source = fs::read_to_string(dir.join(".source"))
        .unwrap_or_else(|_| "bundled".to_string())
        .trim()
        .to_string();
    let source = if source == "github" { source } else { "bundled".to_string() };
    Ok((index, brokers, source))
}

/// Load the registry from the app's registry folder, restoring the bundled files if needed.
/// Called once at startup.
pub fn init_registry(data_dir: &Path) -> RegistryStatus {
    let dir = registry_dir(data_dir);
    let embedded_version = serde_json::from_str::<RegistryIndex>(EMBEDDED_INDEX)
        .map(|i| i.version)
        .unwrap_or(0);
    if dir.join("index.json").exists() {
        if let Ok((index, brokers, source)) = load_from_dir(&dir) {
            // If this app build ships a newer bundled list than the folder copy left by an
            // older version, upgrade the folder automatically (a newer GitHub copy is kept).
            if embedded_version > index.version {
                if let Ok((eidx, ebrokers)) = load_embedded() {
                    let files: Vec<(String, String)> = EMBEDDED_FILES
                        .iter()
                        .map(|(name, raw)| (name.to_string(), raw.to_string()))
                        .collect();
                    let _ = write_registry_files(&dir, EMBEDDED_INDEX, &files, "bundled");
                    set_cache(eidx, ebrokers, "bundled".to_string());
                    return snapshot(&dir);
                }
            }
            set_cache(index, brokers, source);
            return snapshot(&dir);
        }
    }
    let files: Vec<(String, String)> = EMBEDDED_FILES
        .iter()
        .map(|(name, raw)| (name.to_string(), raw.to_string()))
        .collect();
    if let Ok((index, brokers)) = load_embedded() {
        let _ = write_registry_files(&dir, EMBEDDED_INDEX, &files, "bundled");
        set_cache(index, brokers, "bundled".to_string());
    }
    snapshot(&dir)
}

/// Status of the active registry (without the last-checked timestamp, which comes from settings).
pub fn snapshot(folder: &Path) -> RegistryStatus {
    let cache = cache_read();
    RegistryStatus {
        source: cache.source.clone(),
        version: cache.index.version,
        updated_at: cache.index.updated_at.clone(),
        count: cache.brokers.len(),
        folder: folder.display().to_string(),
        files: cache.index.files.clone(),
        last_checked_at: None,
        updated: false,
        message: String::new(),
    }
}

/// Write a validated download into the registry folder and make it the active list.
pub fn apply_fetched(dir: &Path, fetched: FetchedRegistry) -> Result<(), String> {
    write_registry_files(dir, &fetched.index_raw, &fetched.files, "github")?;
    set_cache(fetched.index, fetched.brokers, "github".to_string());
    Ok(())
}

async fn fetch_registry_text(
    client: &reqwest::Client,
    url: &str,
    max_bytes: usize,
) -> Result<String, String> {
    let resp = client
        .get(url)
        .header("Accept", "application/json")
        .header("User-Agent", format!("Unlisted/{}", env!("CARGO_PKG_VERSION")))
        .send()
        .await
        .map_err(|_| {
            "Could not reach GitHub for the site list. Check your internet connection.".to_string()
        })?;
    let status = resp.status();
    if status.as_u16() == 404 {
        return Err("The site list was not found on GitHub yet.".to_string());
    }
    if !status.is_success() {
        return Err(format!(
            "GitHub returned HTTP {} for the site list.",
            status.as_u16()
        ));
    }
    if let Some(len) = resp.content_length() {
        if len as usize > max_bytes {
            return Err("The site list file from GitHub is too large.".to_string());
        }
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|_| "Could not read the site list from GitHub.".to_string())?;
    if bytes.len() > max_bytes {
        return Err("The site list file from GitHub is too large.".to_string());
    }
    String::from_utf8(bytes.to_vec())
        .map_err(|_| "The site list from GitHub is not valid UTF-8.".to_string())
}

/// Download and fully validate `registry/` from the repository's main branch.
pub async fn fetch_registry(
    client: &reqwest::Client,
    repo: &str,
) -> Result<FetchedRegistry, String> {
    let repo = repo.trim();
    let (owner, name) = repo
        .split_once('/')
        .ok_or_else(|| "Release source must look like owner/repo.".to_string())?;
    if !valid_repo_part(owner) || !valid_repo_part(name) || name.contains('/') {
        return Err("Release source contains invalid characters.".to_string());
    }
    let base = format!("https://raw.githubusercontent.com/{repo}/main/registry");
    let index_raw = fetch_registry_text(client, &format!("{base}/index.json"), MAX_INDEX_BYTES).await?;
    let preview: RegistryIndex = serde_json::from_str(&index_raw)
        .map_err(|_| "The site list index from GitHub is not valid JSON.".to_string())?;
    if preview.version == 0 || preview.files.is_empty() || preview.files.len() > 20 {
        return Err("The site list index from GitHub is not valid.".to_string());
    }

    let mut map: HashMap<String, String> = HashMap::new();
    let mut files: Vec<(String, String)> = Vec::new();
    for file in &preview.files {
        validate_file_name(file)?;
        let raw = fetch_registry_text(client, &format!("{base}/{file}"), MAX_REGISTRY_BYTES).await?;
        map.insert(file.clone(), raw.clone());
        files.push((file.clone(), raw));
    }
    let (index, brokers) =
        parse_registry(&index_raw, &map).map_err(|e| format!("The site list from GitHub was rejected: {e}"))?;
    Ok(FetchedRegistry {
        index,
        index_raw,
        brokers,
        files,
    })
}

// ---------------------------------------------------------------------------
// Read access (used by commands, scanner and the UI)
// ---------------------------------------------------------------------------

pub fn all_brokers() -> Vec<Broker> {
    cache_read().brokers.clone()
}

pub fn count() -> usize {
    cache_read().brokers.len()
}

pub fn get_broker(id: &str) -> Option<Broker> {
    cache_read().brokers.iter().find(|b| b.id == id).cloned()
}

/// EU member states plus EEA countries that apply the GDPR.
pub const GDPR_COUNTRIES: &[&str] = &[
    "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
    "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "NO", "IS", "LI",
];

/// Map an ISO country code to the broker region bucket used in the registry.
/// Countries with their own file (for example "IN") map to their own code.
pub fn region_for_country(country: &str) -> String {
    let c = country.trim().to_uppercase();
    match c.as_str() {
        "US" => "US".to_string(),
        "GB" => "UK".to_string(),
        "CA" => "CA".to_string(),
        "AU" | "NZ" => "AU".to_string(),
        _ if GDPR_COUNTRIES.contains(&c.as_str()) => "EU".to_string(),
        _ if c.len() == 2 && c.chars().all(|ch| ch.is_ascii_uppercase()) => c,
        _ => "GLOBAL".to_string(),
    }
}

/// Whether this broker is recommended for a person living in the given country.
pub fn recommended_for(broker: &Broker, country: &str, us_state: &str) -> bool {
    let c = country.trim().to_uppercase();
    if !broker.us_states.is_empty() {
        return c == "US"
            && broker
                .us_states
                .iter()
                .any(|s| s.eq_ignore_ascii_case(us_state.trim()));
    }
    let bucket = region_for_country(&c);
    if bucket == "GLOBAL" {
        broker.regions.iter().any(|r| r == "GLOBAL")
    } else {
        broker
            .regions
            .iter()
            .any(|r| r == &bucket || r == "GLOBAL")
    }
}

pub fn recommended_count(profile: &Profile) -> usize {
    let country = profile.normalized_country();
    let state = profile.normalized_us_state();
    cache_read()
        .brokers
        .iter()
        .filter(|b| recommended_for(b, &country, &state))
        .count()
}

fn unresolved_message(token: &str, broker_name: &str) -> String {
    match token {
        "Phone" => "Add a phone number in Vault so this search link can be pre-filled.".to_string(),
        "Email" => "Add an email address in Vault so this search link can be pre-filled.".to_string(),
        "Zip" | "City" | "CityState" | "CityStateZip" | "CityStateHyphen" | "CityStateLowerHyphen"
        | "State" | "StateAbbr" | "StateAbbrLower" | "CityHyphen" | "CityLower" => format!(
            "Add your city, state and ZIP (or postcode) in Vault so {broker_name} searches can be pre-filled."
        ),
        _ => format!("Add your full name and address in Vault so {broker_name} searches can be pre-filled."),
    }
}

/// Fill a broker's search URL template with the profile's details.
pub fn build_search_url(broker: &Broker, profile: &Profile) -> Result<String, String> {
    let tpl = broker.search_url.as_deref().ok_or_else(|| {
        format!(
            "{} does not offer a direct search link. Open their website and search there.",
            broker.name
        )
    })?;
    let first = profile.first_name();
    let last = profile.last_name();
    if first.is_empty() || last.is_empty() {
        return Err("Add your full name in Vault first.".to_string());
    }
    let addr = profile.primary_address();
    let city = addr.map(|a| a.city.trim().to_string()).unwrap_or_default();
    let state = addr.map(|a| a.state.trim().to_string()).unwrap_or_default();
    let abbr = state_abbr(&state);
    let zip = addr.map(|a| a.zip.trim().to_string()).unwrap_or_default();

    let city_state = match (city.is_empty(), abbr.is_empty()) {
        (false, false) => format!("{city}, {abbr}"),
        (false, true) => city.clone(),
        (true, false) => abbr.clone(),
        (true, true) => String::new(),
    };
    let name = format!("{first} {last}");
    let name_hyphen = format!("{}-{}", first.replace(' ', "-"), last.replace(' ', "-"));
    let city_hyphen = city.replace(' ', "-");
    let phone = profile
        .phones
        .first()
        .map(|p| p.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect::<String>())
        .unwrap_or_default();
    let email = profile.emails.first().cloned().unwrap_or_default();

    let pairs: Vec<(&str, String)> = vec![
        ("First", first.clone()),
        ("Last", last.clone()),
        ("Name", name.clone()),
        ("NameLower", name.to_lowercase()),
        ("NameHyphen", name_hyphen.clone()),
        ("NameHyphenLower", name_hyphen.to_lowercase()),
        ("City", city.clone()),
        ("CityLower", city.to_lowercase()),
        ("CityHyphen", city_hyphen.clone()),
        ("CityHyphenLower", city_hyphen.to_lowercase()),
        ("CityState", city_state.clone()),
        ("CityStateZip", format!("{city_state} {zip}").trim().to_string()),
        ("CityStateHyphen", format!("{city_hyphen}-{abbr}")),
        ("CityStateLowerHyphen", format!("{city_hyphen}-{abbr}").to_lowercase()),
        ("State", state.clone()),
        ("StateAbbr", abbr.clone()),
        ("StateAbbrLower", abbr.to_lowercase()),
        ("Zip", zip.clone()),
        ("Phone", phone.clone()),
        ("Email", email.clone()),
    ];

    // Refuse to build a half-empty search link: tell the user which detail is missing.
    let re = Regex::new(r"\{([A-Za-z]+)\}").expect("valid token regex");
    for caps in re.captures_iter(tpl) {
        let token = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let missing = match token {
            "City" | "CityLower" | "CityHyphen" | "CityHyphenLower" => city.is_empty(),
            "State" | "StateAbbr" | "StateAbbrLower" => abbr.is_empty(),
            "Zip" => zip.is_empty(),
            "CityState" | "CityStateHyphen" | "CityStateLowerHyphen" => {
                city.is_empty() || abbr.is_empty()
            }
            "CityStateZip" => city_state.trim().is_empty() && zip.is_empty(),
            "Phone" => phone.is_empty(),
            "Email" => email.is_empty(),
            _ => false,
        };
        if missing {
            return Err(unresolved_message(token, &broker.name));
        }
    }

    let mut out = tpl.to_string();
    for (key, value) in &pairs {
        out = out.replace(&format!("{{{key}}}"), &urlencoding::encode(value));
    }

    if let Some(caps) = re.captures(&out) {
        let token = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        return Err(unresolved_message(token, &broker.name));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile() -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            addresses: vec![crate::vault::Address {
                street: "100 Congress Ave".into(),
                city: "Austin".into(),
                state: "Texas".into(),
                zip: "78701".into(),
            }],
            country: "US".into(),
            us_state: "TX".into(),
            ..Default::default()
        }
    }

    #[test]
    fn registry_is_valid_and_complete() {
        let reg = all_brokers();
        assert!(reg.len() >= 30, "expected a broad registry, got {}", reg.len());
        let mut ids = HashSet::new();
        for b in &reg {
            validate_broker(b).unwrap_or_else(|e| panic!("invalid broker: {e}"));
            assert!(ids.insert(b.id.clone()), "duplicate id {}", b.id);
            assert!(!b.name.is_empty());
        }
        for region in REGION_BUCKETS {
            assert!(
                reg.iter().any(|b| b.regions.iter().any(|r| r == region)),
                "no brokers for region {region}"
            );
        }
        // Every region bucket has its own file in the folder layout.
        for region in REGION_BUCKETS {
            let file = format!("{region}.json");
            assert!(
                EMBEDDED_FILES.iter().any(|(name, _)| *name == file),
                "missing embedded file {file}"
            );
        }
        let index: RegistryIndex = serde_json::from_str(EMBEDDED_INDEX).unwrap();
        assert!(index.files.len() >= REGION_BUCKETS.len());
        for file in &index.files {
            assert!(
                EMBEDDED_FILES.iter().any(|(name, _)| name == file),
                "index lists {file} but it is not embedded"
            );
        }
        // The imported California registry adds hundreds of legitimate data brokers.
        assert!(
            reg.iter().filter(|b| b.category == "data-broker").count() >= 500,
            "expected imported registered data brokers"
        );
        // India has its own country file with real India-specific platforms.
        assert!(
            reg.iter().any(|b| b.regions == vec!["IN".to_string()]),
            "expected India-specific entries"
        );
    }

    #[test]
    fn auto_scan_brokers_have_adapters() {
        for b in all_brokers().iter().filter(|b| b.auto_scan) {
            assert!(b.adapter.is_some(), "{} auto_scan without adapter", b.id);
            assert!(b.search_url.is_some(), "{} auto_scan without search url", b.id);
        }
    }

    #[test]
    fn builds_spokeo_search_url() {
        let b = get_broker("spokeo").unwrap();
        let url = build_search_url(&b, &profile()).unwrap();
        assert_eq!(url, "https://www.spokeo.com/Alex-Morgan/TX/Austin");
    }

    #[test]
    fn builds_query_search_url_and_reports_missing_address() {
        let b = get_broker("truepeoplesearch").unwrap();
        let url = build_search_url(&b, &profile()).unwrap();
        assert_eq!(
            url,
            "https://www.truepeoplesearch.com/results?name=Alex%20Morgan&citystatezip=Austin%2C%20TX%2078701"
        );

        let empty = Profile {
            full_name: "Alex Morgan".into(),
            ..Default::default()
        };
        let err = build_search_url(&b, &empty).unwrap_err();
        assert!(err.contains("city, state and ZIP"), "{err}");
    }

    #[test]
    fn regions_are_recommended_by_country() {
        let us = profile();
        assert!(recommended_for(&get_broker("spokeo").unwrap(), "US", "TX"));
        assert!(!recommended_for(&get_broker("192-com").unwrap(), "US", "TX"));
        assert!(recommended_for(&get_broker("california-drop").unwrap(), "US", "CA"));
        assert!(!recommended_for(&get_broker("california-drop").unwrap(), "US", "TX"));
        assert!(!recommended_for(&get_broker("california-drop").unwrap(), "CA", ""));
        assert!(recommended_for(&get_broker("192-com").unwrap(), "GB", ""));

        // A German resident gets EU + global entries, not US people-search sites.
        assert!(recommended_for(&get_broker("your-online-choices").unwrap(), "DE", ""));
        assert!(recommended_for(&get_broker("google-results-about-you").unwrap(), "DE", ""));
        assert!(!recommended_for(&get_broker("spokeo").unwrap(), "DE", ""));

        // Country with no specific brokers still gets global entries.
        assert!(recommended_for(&get_broker("google-results-about-you").unwrap(), "JP", ""));
        assert!(recommended_for(&get_broker("zoominfo").unwrap(), "JP", ""));
        assert!(recommended_count(&us) > 15);
    }

    #[test]
    fn india_gets_its_own_country_file_plus_globals() {
        assert_eq!(region_for_country("IN"), "IN");
        assert_eq!(region_for_country("in"), "IN");
        assert_eq!(region_for_country("US"), "US");
        assert_eq!(region_for_country("GB"), "UK");

        let all = all_brokers();
        let india_only: Vec<&Broker> = all
            .iter()
            .filter(|b| b.regions.iter().any(|r| r == "IN"))
            .collect();
        assert!(india_only.len() >= 20, "expected India entries, got {}", india_only.len());
        for b in &india_only {
            assert!(b.website.starts_with("https://"), "{}", b.id);
            assert!(b.opt_out_url.starts_with("https://"), "{}", b.id);
            assert!(b.steps.len() >= 3, "{}", b.id);
        }
        // India-specific entries show for India and never for other countries.
        assert!(recommended_for(&get_broker("justdial").unwrap(), "IN", ""));
        assert!(recommended_for(&get_broker("justdial").unwrap(), "in", ""));
        assert!(!recommended_for(&get_broker("justdial").unwrap(), "US", "CA"));
        assert!(!recommended_for(&get_broker("justdial").unwrap(), "GB", ""));
        // Global entries appear for India too.
        assert!(recommended_for(&get_broker("truecaller").unwrap(), "IN", ""));
        assert!(recommended_for(&get_broker("apollo").unwrap(), "IN", ""));
        // A country with its own file no longer receives unrelated buckets.
        assert!(!recommended_for(&get_broker("spokeo").unwrap(), "IN", ""));
        assert!(!recommended_for(&get_broker("192-com").unwrap(), "IN", ""));
    }

    #[test]
    fn search_url_none_explains_itself() {
        let b = get_broker("nuwber").unwrap();
        assert!(b.search_url.is_none());
        let err = build_search_url(&b, &profile()).unwrap_err();
        assert!(err.contains("does not offer a direct search link"));
    }

    #[test]
    fn validation_rejects_dangerous_or_broken_entries() {
        let base = get_broker("spokeo").unwrap();
        validate_broker(&base).unwrap();

        let mut b = base.clone();
        b.website = "http://insecure.example".into();
        assert!(validate_broker(&b).unwrap_err().contains("https://"));

        let mut b = base.clone();
        b.opt_out_url = "javascript:alert(1)".into();
        assert!(validate_broker(&b).unwrap_err().contains("optOutUrl"));

        let mut b = base.clone();
        b.category = "spam".into();
        assert!(validate_broker(&b).unwrap_err().contains("category"));

        let mut b = base.clone();
        b.regions = vec!["MARS".into()];
        assert!(validate_broker(&b).unwrap_err().contains("regions"));

        let mut b = base.clone();
        b.method = "email".into();
        b.email = None;
        assert!(validate_broker(&b).unwrap_err().contains("email"));

        let mut b = base.clone();
        b.steps = vec![];
        assert!(validate_broker(&b).unwrap_err().contains("steps"));

        let mut b = base.clone();
        b.id = "Bad ID!".into();
        assert!(validate_broker(&b).unwrap_err().contains("id"));

        let mut b = base.clone();
        b.search_url = None;
        assert!(validate_broker(&b).unwrap_err().contains("autoScan"));
    }

    #[test]
    fn registry_file_names_are_restricted() {
        assert!(validate_file_name("US.json").is_ok());
        assert!(validate_file_name("eu-extra_1.json").is_ok());
        assert!(validate_file_name("index.json").is_err());
        assert!(validate_file_name("../evil.json").is_err());
        assert!(validate_file_name("sub/dir.json").is_err());
        assert!(validate_file_name("US.txt").is_err());
        assert!(validate_file_name(".json").is_err());
    }

    #[test]
    fn imported_registered_brokers_use_https_and_generic_steps() {
        // The 600 brokers imported from the California registry are the category "data-broker"
        // entries restricted to California (India entries also use "data-broker" but have no usStates).
        let ca_registered: Vec<Broker> = all_brokers()
            .into_iter()
            .filter(|b| b.category == "data-broker" && b.us_states.contains(&"CA".to_string()))
            .collect();
        assert!(ca_registered.len() >= 500, "got {}", ca_registered.len());
        for b in &ca_registered {
            assert!(b.website.starts_with("https://"), "{}", b.id);
            assert!(b.opt_out_url.starts_with("https://"), "{}", b.id);
            assert!(b.steps.len() >= 3, "{}", b.id);
            assert!(b.requirements.len() >= 2, "{}", b.id);
        }
    }

    #[test]
    fn parse_registry_catches_duplicates_and_empties() {
        let index = r#"{"version":2,"updatedAt":"2026-12-31","files":["US.json"]}"#;
        let mut files = HashMap::new();
        files.insert("US.json".to_string(), "[]".to_string());
        assert!(parse_registry(index, &files).unwrap_err().contains("empty"));

        let one = serde_json::to_string(&vec![get_broker("spokeo").unwrap()]).unwrap();
        let dup = format!("[{},{}]", &one[1..one.len() - 1], &one[1..one.len() - 1]);
        files.insert("US.json".to_string(), dup);
        assert!(parse_registry(index, &files).unwrap_err().contains("duplicate"));

        files.remove("US.json");
        assert!(parse_registry(index, &files).unwrap_err().contains("missing"));
    }

    #[test]
    fn folder_roundtrip_reads_country_files() {
        let dir = std::env::temp_dir().join(format!("unlisted-registry-test-{}", uuid::Uuid::new_v4()));
        let files: Vec<(String, String)> = EMBEDDED_FILES
            .iter()
            .map(|(name, raw)| (name.to_string(), raw.to_string()))
            .collect();
        write_registry_files(&dir, EMBEDDED_INDEX, &files, "github").unwrap();

        let (index, brokers, source) = load_from_dir(&dir).unwrap();
        assert!(index.version >= 2);
        assert_eq!(brokers.len(), all_brokers().len());
        assert_eq!(source, "github");

        // A corrupt folder is rejected so the caller can fall back to the bundled list.
        fs::write(dir.join("US.json"), "{ not json").unwrap();
        assert!(load_from_dir(&dir).is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}
