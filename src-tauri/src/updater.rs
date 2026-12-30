use chrono::SecondsFormat;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    /// false when the check was skipped (auto-check disabled, throttled, or not run)
    pub checked: bool,
    pub current: String,
    pub latest: Option<String>,
    pub available: bool,
    pub notes: String,
    pub published_at: Option<String>,
    pub html_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_url: Option<String>,
    pub skipped: bool,
    pub error: Option<String>,
    pub checked_at: String,
}

impl UpdateInfo {
    pub fn not_checked(current: &str) -> Self {
        Self {
            checked: false,
            current: current.to_string(),
            latest: None,
            available: false,
            notes: String::new(),
            published_at: None,
            html_url: None,
            asset_name: None,
            asset_url: None,
            skipped: false,
            error: None,
            checked_at: String::new(),
        }
    }
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn parse_version(v: &str) -> Vec<u64> {
    let trimmed = v.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next().unwrap_or(trimmed);
    let parts: Vec<u64> = core
        .split('.')
        .map(|p| {
            p.chars()
                .take_while(|c| c.is_ascii_digit())
                .collect::<String>()
                .parse::<u64>()
                .unwrap_or(0)
        })
        .collect();
    if parts.is_empty() {
        vec![0]
    } else {
        parts
    }
}

/// True when `latest` is a strictly newer numeric version than `current`.
/// Pre-release suffixes are ignored; equal numeric versions are not an update.
pub fn is_newer(latest: &str, current: &str) -> bool {
    let a = parse_version(latest);
    let b = parse_version(current);
    let len = a.len().max(b.len());
    for i in 0..len {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    false
}

fn pick_asset(assets: &[Value]) -> Option<(String, String)> {
    let mut candidates: Vec<(String, String, u8)> = Vec::new();
    for a in assets {
        let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let url = a
            .get("browser_download_url")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if name.is_empty() || url.is_empty() {
            continue;
        }
        let lower = name.to_lowercase();
        let is_exe = lower.ends_with(".exe");
        let is_msi = lower.ends_with(".msi");
        if !is_exe && !is_msi {
            continue;
        }
        // Prefer an x64 NSIS setup executable.
        let mut priority: u8 = 1;
        if is_exe {
            priority = 2;
            if lower.contains("setup") || lower.contains("x64") || lower.contains("installer") {
                priority = 3;
            }
            if lower.contains("arm") || lower.contains("aarch64") {
                priority = 0;
            }
        }
        candidates.push((name.to_string(), url.to_string(), priority));
    }
    candidates
        .into_iter()
        .max_by_key(|(_, _, p)| *p)
        .map(|(n, u, _)| (n, u))
}

/// Check the latest GitHub release for `org/repo`.
pub async fn fetch_latest(
    client: &reqwest::Client,
    repo: &str,
    current_version: &str,
) -> Result<UpdateInfo, String> {
    let repo = repo.trim();
    let (owner, name) = repo
        .split_once('/')
        .ok_or_else(|| "Release source must look like owner/repo.".to_string())?;
    if owner.is_empty() || name.is_empty() || name.contains('/') {
        return Err("Release source must look like owner/repo.".to_string());
    }
    if !owner
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
    {
        return Err("Release source contains invalid characters.".to_string());
    }

    let url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let resp = client
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .header("User-Agent", format!("Unlisted/{current_version}"))
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "GitHub took too long to respond. Try again in a moment.".to_string()
            } else {
                "Could not reach GitHub. Check your internet connection.".to_string()
            }
        })?;

    let status = resp.status();
    if status.as_u16() == 404 {
        return Ok(UpdateInfo {
            checked: true,
            current: current_version.to_string(),
            latest: None,
            available: false,
            notes: String::new(),
            published_at: None,
            html_url: None,
            asset_name: None,
            asset_url: None,
            skipped: false,
            error: Some(format!("No releases have been published for {repo} yet.")),
            checked_at: now_iso(),
        });
    }
    if status.as_u16() == 403 || status.as_u16() == 429 {
        return Err("GitHub's rate limit was reached. Try again later.".to_string());
    }
    if !status.is_success() {
        return Err(format!("GitHub returned HTTP {}.", status.as_u16()));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|_| "GitHub's response could not be read.".to_string())?;

    let tag = json
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if tag.is_empty() {
        return Err("The latest release has no version tag.".to_string());
    }
    let latest = tag.trim_start_matches(['v', 'V']).to_string();
    let notes = json
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let notes = if notes.is_empty() {
        "No release notes were provided for this version.".to_string()
    } else {
        notes
    };
    let html_url = json
        .get("html_url")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let published_at = json
        .get("published_at")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let assets = json
        .get("assets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let asset = pick_asset(&assets);

    Ok(UpdateInfo {
        checked: true,
        current: current_version.to_string(),
        available: is_newer(&latest, current_version),
        latest: Some(latest),
        notes,
        published_at,
        html_url,
        asset_name: asset.as_ref().map(|(n, _)| n.clone()),
        asset_url: asset.map(|(_, u)| u),
        skipped: false,
        error: None,
        checked_at: now_iso(),
    })
}

fn safe_filename(filename: &str) -> Result<String, String> {
    let base = filename
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .trim()
        .to_string();
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let lower = cleaned.to_lowercase();
    if cleaned.is_empty()
        || cleaned.starts_with('.')
        || !(lower.ends_with(".exe") || lower.ends_with(".msi"))
    {
        return Err("The update asset is not a Windows installer.".to_string());
    }
    Ok(cleaned)
}

fn allowed_update_url(url: &str) -> bool {
    let parsed = match reqwest::Url::parse(url) {
        Ok(u) => u,
        Err(_) => return false,
    };
    if parsed.scheme() != "https" {
        return false;
    }
    match parsed.host_str() {
        Some(host) => {
            host == "github.com"
                || host == "objects.githubusercontent.com"
                || host == "release-assets.githubusercontent.com"
        }
        None => false,
    }
}

/// Download the installer to a temp folder and return its path.
pub async fn download_installer(
    client: &reqwest::Client,
    url: &str,
    filename: &str,
) -> Result<std::path::PathBuf, String> {
    if !allowed_update_url(url) {
        return Err("The update download link is not from GitHub.".to_string());
    }
    let safe_name = safe_filename(filename)?;
    let resp = client
        .get(url)
        .header("Accept", "application/octet-stream")
        .header("User-Agent", "Unlisted-Updater")
        .send()
        .await
        .map_err(|_| "Could not download the update. Check your internet connection.".to_string())?;
    if !resp.status().is_success() {
        return Err(format!("The update download failed (HTTP {}).", resp.status().as_u16()));
    }
    if let Some(len) = resp.content_length() {
        if len > 300 * 1024 * 1024 {
            return Err("The update file is unexpectedly large.".to_string());
        }
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|_| "The update download was interrupted.".to_string())?;
    let dir = std::env::temp_dir().join("unlisted-update");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not prepare the update folder: {e}"))?;
    let path = dir.join(safe_name);
    std::fs::write(&path, &bytes).map_err(|e| format!("Could not save the update: {e}"))?;
    Ok(path)
}

/// Launch a downloaded installer silently.
pub fn launch_installer(path: &std::path::Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();
        let mut cmd = if ext == "msi" {
            let mut c = std::process::Command::new("msiexec");
            c.arg("/i").arg(path).args(["/qb", "/norestart"]);
            c
        } else {
            let mut c = std::process::Command::new(path);
            c.arg("/S");
            c
        };
        cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
        cmd.spawn()
            .map_err(|e| format!("Could not start the installer: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Automatic install is only supported on Windows. Download the release from GitHub instead.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_comparison() {
        assert!(is_newer("0.2.0", "0.1.0"));
        assert!(is_newer("v0.1.1", "0.1.0"));
        assert!(is_newer("1.0.0", "0.9.9"));
        assert!(is_newer("0.10.0", "0.9.0"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("v0.1", "0.1.0"));
        assert!(!is_newer("0.1.0-beta.1", "0.1.0"));
        assert!(is_newer("0.1.1-beta.1", "0.1.0"));
        assert!(!is_newer("0.0.9", "0.1.0"));
        assert!(is_newer("2.0", "1.99.99"));
        assert!(!is_newer("garbage", "0.1.0"));
    }

    #[test]
    fn picks_windows_installer_asset() {
        let assets = vec![
            serde_json::json!({"name": "Unlisted_0.2.0_x64-setup.exe", "browser_download_url": "https://github.com/x/y/releases/download/v0.2.0/setup.exe"}),
            serde_json::json!({"name": "unlisted.AppImage", "browser_download_url": "https://github.com/x/y/releases/download/v0.2.0/app.AppImage"}),
            serde_json::json!({"name": "Unlisted_0.2.0_arm64-setup.exe", "browser_download_url": "https://github.com/x/y/releases/download/v0.2.0/arm.exe"}),
            serde_json::json!({"name": "Unlisted_0.2.0_x64_en-US.msi", "browser_download_url": "https://github.com/x/y/releases/download/v0.2.0/x64.msi"}),
        ];
        let (name, url) = pick_asset(&assets).unwrap();
        assert_eq!(name, "Unlisted_0.2.0_x64-setup.exe");
        assert!(url.ends_with("setup.exe"));
        assert!(pick_asset(&[]).is_none());
    }

    #[test]
    fn only_github_https_installers_are_allowed() {
        assert!(allowed_update_url("https://github.com/a/b/releases/download/v1/x.exe"));
        assert!(allowed_update_url("https://objects.githubusercontent.com/x"));
        assert!(!allowed_update_url("http://github.com/a/b/x.exe"));
        assert!(!allowed_update_url("https://evil.example.com/x.exe"));
        assert!(!allowed_update_url("https://github.com.evil.com/x.exe"));
        assert!(!allowed_update_url("not a url"));
    }

    #[test]
    fn filenames_are_sanitised() {
        assert_eq!(safe_filename("Unlisted_0.2.0_x64-setup.exe").unwrap(), "Unlisted_0.2.0_x64-setup.exe");
        assert_eq!(safe_filename("../../evil name.exe").unwrap(), "evil_name.exe");
        assert!(safe_filename("payload.bat").is_err());
        assert!(safe_filename(".hidden.exe").is_err());
        assert!(safe_filename("").is_err());
    }
}
