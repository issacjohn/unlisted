use std::sync::MutexGuard;

use chrono::{Duration, SecondsFormat, Utc};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::brokers::{self, Broker, RegistryStatus};
use crate::legal::{self, Jurisdiction};
use crate::matcher::MatchResult;
use crate::postcode::{self, PostcodeLookup};
use crate::requests::{self, RemovalKit};
use crate::scanner::{self, ScanOutcome};
use crate::store::{self, now_iso, BrokerCheck, Event, Exposure, Settings, Store};
use crate::updater::{self, UpdateInfo};
use crate::vault::{self, Profile, VaultSession};
use crate::AppState;

const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

fn vault_guard<'a>(
    state: &'a AppState,
) -> Result<MutexGuard<'a, Option<VaultSession>>, String> {
    state
        .vault
        .lock()
        .map_err(|_| "Vault state is unavailable.".to_string())
}

fn lock_store<'a>(state: &'a AppState) -> Result<MutexGuard<'a, Store>, String> {
    state
        .store
        .lock()
        .map_err(|_| "Database is unavailable.".to_string())
}

fn require_profile(state: &AppState) -> Result<Profile, String> {
    let guard = vault_guard(state)?;
    guard
        .as_ref()
        .map(|s| s.profile.clone())
        .ok_or_else(|| "Unlock your vault first.".to_string())
}

fn add_days_iso(base_iso: &str, days: i64) -> String {
    let target = chrono::DateTime::parse_from_rfc3339(base_iso)
        .map(|d| d.with_timezone(&Utc) + Duration::days(days))
        .unwrap_or_else(|_| Utc::now() + Duration::days(days));
    target.to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn add_days_from_now(days: u32) -> String {
    (Utc::now() + Duration::days(days as i64)).to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn broker_or_err(id: &str) -> Result<Broker, String> {
    brokers::get_broker(id).ok_or_else(|| "Unknown broker.".to_string())
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub exists: bool,
    pub unlocked: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub data_dir: String,
    pub platform: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NextAction {
    pub kind: String,
    pub title: String,
    pub body: String,
    pub cta: String,
    /// scan | exposures | brokers
    pub target: String,
    pub exposure_id: Option<String>,
    pub broker_id: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Dashboard {
    pub first_name: String,
    pub score: u32,
    pub score_label: String,
    pub score_note: String,
    pub exposed: u32,
    pub submitted: u32,
    pub removed: u32,
    pub relisted: u32,
    pub total_exposures: u32,
    pub due_followups: u32,
    pub brokers_total: u32,
    pub recommended_total: u32,
    pub brokers_checked: u32,
    pub auto_brokers: u32,
    pub last_scan_at: Option<String>,
    pub next_action: NextAction,
    pub recent_events: Vec<Event>,
    pub jurisdiction: Jurisdiction,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BrokerScanResult {
    pub broker_id: String,
    pub outcome: String,
    pub found_count: u32,
    pub message: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummary {
    pub started_at: String,
    pub finished_at: String,
    pub checked: u32,
    pub found: u32,
    pub blocked: u32,
    pub results: Vec<BrokerScanResult>,
    pub message: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExposureDetail {
    pub exposure: Exposure,
    pub events: Vec<Event>,
    pub kit: RemovalKit,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct VerifyResult {
    pub exposure: Exposure,
    pub outcome: String,
    pub message: String,
}

// ---------------------------------------------------------------------------
// Vault
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn vault_status(state: State<'_, AppState>) -> VaultStatus {
    let exists = vault::vault_exists(&state.data_dir);
    let unlocked = state
        .vault
        .lock()
        .map(|g| g.is_some())
        .unwrap_or(false);
    VaultStatus { exists, unlocked }
}

#[tauri::command]
pub fn create_vault(
    state: State<'_, AppState>,
    password: String,
    profile: Profile,
) -> Result<VaultStatus, String> {
    if vault::vault_exists(&state.data_dir) {
        return Err("A vault already exists on this computer. Unlock it instead.".to_string());
    }
    let session = vault::create_vault(&state.data_dir, &password, &profile)?;
    {
        let mut guard = vault_guard(&state)?;
        *guard = Some(session);
    }
    {
        let store = lock_store(&state)?;
        store.add_event(None, None, "vault", "Vault created on this computer.")?;
    }
    Ok(VaultStatus {
        exists: true,
        unlocked: true,
    })
}

#[tauri::command]
pub fn unlock_vault(
    state: State<'_, AppState>,
    password: String,
) -> Result<VaultStatus, String> {
    if !vault::vault_exists(&state.data_dir) {
        return Err("No vault found on this computer.".to_string());
    }
    let session = vault::unlock_vault(&state.data_dir, &password)?;
    {
        let mut guard = vault_guard(&state)?;
        *guard = Some(session);
    }
    Ok(VaultStatus {
        exists: true,
        unlocked: true,
    })
}

#[tauri::command]
pub fn lock_vault(state: State<'_, AppState>) -> Result<(), String> {
    let mut guard = vault_guard(&state)?;
    *guard = None;
    Ok(())
}

#[tauri::command]
pub fn get_profile(state: State<'_, AppState>) -> Result<Profile, String> {
    require_profile(&state)
}

#[tauri::command]
pub fn save_profile(state: State<'_, AppState>, profile: Profile) -> Result<Profile, String> {
    let mut guard = vault_guard(&state)?;
    let session = guard
        .as_mut()
        .ok_or_else(|| "Unlock your vault first.".to_string())?;
    vault::save_profile(&state.data_dir, session, profile)
}

#[tauri::command]
pub fn reset_all_data(state: State<'_, AppState>) -> Result<(), String> {
    {
        let mut guard = vault_guard(&state)?;
        *guard = None;
    }
    let path = vault::vault_path(&state.data_dir);
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| format!("Could not remove the vault: {e}"))?;
    }
    let store = lock_store(&state)?;
    store.reset()?;
    Ok(())
}

#[tauri::command]
pub fn get_app_info(state: State<'_, AppState>) -> AppInfo {
    AppInfo {
        version: CURRENT_VERSION.to_string(),
        data_dir: state.data_dir.display().to_string(),
        platform: std::env::consts::OS.to_string(),
    }
}

// ---------------------------------------------------------------------------
// Brokers & dashboard
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn list_brokers() -> Vec<Broker> {
    brokers::all_brokers()
}

fn registry_status_with_settings(state: &AppState) -> RegistryStatus {
    let folder = brokers::registry_dir(&state.data_dir);
    let mut status = brokers::snapshot(&folder);
    if let Ok(store) = lock_store(state) {
        let settings = store.get_settings();
        status.last_checked_at = settings.last_registry_check;
        if status.message.is_empty() {
            status.message = if status.last_checked_at.is_some() {
                "Site list is loaded from your registry folder.".to_string()
            } else {
                "Using the bundled site list.".to_string()
            };
        }
    }
    status
}

#[tauri::command]
pub fn broker_registry_status(state: State<'_, AppState>) -> RegistryStatus {
    registry_status_with_settings(&state)
}

/// Check GitHub for an updated `registry/` folder (daily automatically, or when forced).
/// On any failure the saved list stays active.
#[tauri::command]
pub async fn update_broker_registry(
    state: State<'_, AppState>,
    force: Option<bool>,
) -> Result<RegistryStatus, String> {
    let force = force.unwrap_or(false);
    let settings = {
        let store = lock_store(&state)?;
        store.get_settings()
    };
    if !force {
        if let Some(last) = settings.last_registry_check.as_deref() {
            if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(last) {
                if Utc::now().signed_duration_since(dt.with_timezone(&Utc)) < Duration::hours(24) {
                    let mut status = registry_status_with_settings(&state);
                    status.message = "Site list is up to date.".to_string();
                    return Ok(status);
                }
            }
        }
    }

    let now = now_iso();
    let folder = brokers::registry_dir(&state.data_dir);
    let fetched = brokers::fetch_registry(&state.http, &settings.update_repo).await;
    match fetched {
        Ok(fetched) => {
            let count = fetched.brokers.len();
            brokers::apply_fetched(&folder, fetched)?;
            {
                let store = lock_store(&state)?;
                store.add_event(
                    None,
                    None,
                    "registry",
                    &format!("Site list updated from GitHub ({count} entries)."),
                )?;
            }
            let mut settings = {
                let store = lock_store(&state)?;
                store.get_settings()
            };
            settings.last_registry_check = Some(now.clone());
            {
                let store = lock_store(&state)?;
                store.save_settings(&settings)?;
            }
            let mut status = brokers::snapshot(&folder);
            status.last_checked_at = Some(now);
            status.updated = true;
            status.message = format!("Site list updated from GitHub: {count} sites.");
            Ok(status)
        }
        Err(e) => {
            {
                let store = lock_store(&state)?;
                let mut s = store.get_settings();
                s.last_registry_check = Some(now.clone());
                store.save_settings(&s)?;
            }
            if force {
                return Err(e);
            }
            let mut status = registry_status_with_settings(&state);
            status.last_checked_at = Some(now);
            status.message = format!("Using the saved site list ({e})");
            Ok(status)
        }
    }
}

#[tauri::command]
pub fn list_exposures(state: State<'_, AppState>) -> Result<Vec<Exposure>, String> {
    let store = lock_store(&state)?;
    store.list_exposures()
}

#[tauri::command]
pub fn list_broker_checks(state: State<'_, AppState>) -> Result<Vec<BrokerCheck>, String> {
    let store = lock_store(&state)?;
    store.list_broker_checks()
}

#[tauri::command]
pub fn list_events(state: State<'_, AppState>, limit: Option<u32>) -> Result<Vec<Event>, String> {
    let store = lock_store(&state)?;
    store.list_events(limit.unwrap_or(30).min(200))
}

fn describe_event(event: &Event) -> String {
    event.message.clone()
}

#[tauri::command]
pub fn get_dashboard(state: State<'_, AppState>) -> Result<Dashboard, String> {
    let profile = require_profile(&state)?;
    let (exposures, recent_events, checks, settings) = {
        let store = lock_store(&state)?;
        let exposures = store.list_exposures()?;
        let mut events = store.list_events(8)?;
        for e in events.iter_mut() {
            e.message = describe_event(e);
        }
        (exposures, events, store.list_broker_checks()?, store.get_settings())
    };

    let now = now_iso();
    let exposed = exposures.iter().filter(|e| e.status == "exposed").count() as u32;
    let submitted = exposures.iter().filter(|e| e.status == "submitted").count() as u32;
    let removed = exposures.iter().filter(|e| e.status == "removed").count() as u32;
    let relisted = exposures.iter().filter(|e| e.status == "relisted").count() as u32;
    let total_exposures = exposures.len() as u32;
    let due_followups = exposures
        .iter()
        .filter(|e| {
            e.status == "submitted"
                && e.follow_up_at
                    .as_deref()
                    .map(|d| d <= now.as_str())
                    .unwrap_or(false)
        })
        .count() as u32;

    let country = profile.normalized_country();
    let us_state = profile.normalized_us_state();
    let jurisdiction = legal::jurisdiction(&country, &us_state);
    let all_brokers = brokers::all_brokers();
    let brokers_total = all_brokers.len() as u32;
    let recommended_total = brokers::recommended_count(&profile) as u32;
    let brokers_checked = checks.len() as u32;
    let auto_brokers = all_brokers.iter().filter(|b| b.auto_scan).count() as u32;
    let has_scan = settings.last_scan_at.is_some();
    let any_activity = !exposures.is_empty() || !checks.is_empty() || has_scan;

    let (score, score_label, score_note) = if !any_activity {
        (
            50u32,
            "Unscanned".to_string(),
            "Run your first scan to see where you stand.".to_string(),
        )
    } else {
        let open = exposed + relisted;
        let mut s: i32 = 100;
        s -= (open * 12).min(60) as i32;
        s -= (submitted * 4).min(16) as i32;
        let s = s.clamp(5, 100) as u32;
        let label = if s >= 90 {
            "Off the radar"
        } else if s >= 75 {
            "Mostly private"
        } else if s >= 50 {
            "Still exposed"
        } else {
            "Wide open"
        };
        let note = if total_exposures == 0 {
            "Nothing matched your profile on the sites checked so far.".to_string()
        } else if open == 0 && submitted == 0 {
            "Every listing you found has been removed. Re-check regularly for re-listings."
                .to_string()
        } else {
            format!(
                "Based on {total_exposures} listing(s) found and {submitted} request(s) in progress."
            )
        };
        (s, label.to_string(), note)
    };

    let unchecked_recommended = all_brokers
        .iter()
        .filter(|b| {
            brokers::recommended_for(b, &country, &us_state)
                && !checks.iter().any(|c| c.broker_id == b.id)
                && !exposures.iter().any(|e| e.broker_id == b.id)
        })
        .count() as u32;

    let first_relisted = exposures.iter().find(|e| e.status == "relisted");
    let first_exposed = exposures.iter().find(|e| e.status == "exposed");
    let due_exposure = exposures
        .iter()
        .filter(|e| {
            e.status == "submitted"
                && e.follow_up_at
                    .as_deref()
                    .map(|d| d <= now.as_str())
                    .unwrap_or(false)
        })
        .min_by(|a, b| a.follow_up_at.cmp(&b.follow_up_at));

    let next_action = if !any_activity {
        NextAction {
            kind: "scan".into(),
            title: "Find out where you're listed".into(),
            body: format!(
                "Run an automatic check on the sites that allow it, then use guided browser checks for the rest. {} brokers are recommended for {}.",
                recommended_total, jurisdiction.country_name
            ),
            cta: "Run auto-scan".into(),
            target: "scan".into(),
            exposure_id: None,
            broker_id: None,
        }
    } else if let Some(e) = first_relisted {
        let name = broker_or_err(&e.broker_id).map(|b| b.name.clone()).unwrap_or_else(|_| e.broker_id.clone());
        NextAction {
            kind: "refile".into(),
            title: format!("{name} has listed you again"),
            body: "A profile you removed has re-appeared. The removal kit is ready — file it again and keep the confirmation."
                .into(),
            cta: "File again".into(),
            target: "exposures".into(),
            exposure_id: Some(e.id.clone()),
            broker_id: Some(e.broker_id.clone()),
        }
    } else if let Some(e) = first_exposed {
        let name = broker_or_err(&e.broker_id).map(|b| b.name.clone()).unwrap_or_else(|_| e.broker_id.clone());
        let more = if exposed > 1 {
            format!(" There {} {} more waiting.", if exposed - 1 == 1 { "is" } else { "are" }, exposed - 1)
        } else {
            String::new()
        };
        NextAction {
            kind: "file".into(),
            title: if submitted == 0 {
                "Your first opt-out is ready".into()
            } else {
                format!("{name} still needs a removal request")
            },
            body: format!(
                "Your profile is listed on {name}. Open the removal kit, submit their form and mark it done.{more}"
            ),
            cta: "Open removal kit".into(),
            target: "exposures".into(),
            exposure_id: Some(e.id.clone()),
            broker_id: Some(e.broker_id.clone()),
        }
    } else if let Some(e) = due_exposure {
        let name = broker_or_err(&e.broker_id).map(|b| b.name.clone()).unwrap_or_else(|_| e.broker_id.clone());
        NextAction {
            kind: "followup".into(),
            title: format!("Time to follow up with {name}"),
            body: "The follow-up date for this request has passed. Check whether the listing is gone, then send the prepared follow-up email if not."
                .into(),
            cta: "Review request".into(),
            target: "exposures".into(),
            exposure_id: Some(e.id.clone()),
            broker_id: Some(e.broker_id.clone()),
        }
    } else if submitted > 0 {
        NextAction {
            kind: "waiting".into(),
            title: format!(
                "{} request{} in flight",
                submitted,
                if submitted == 1 { "" } else { "s" }
            ),
            body: "Your requests are with the brokers now. Unlisted keeps track of when to check back so nothing gets forgotten."
                .into(),
            cta: "View requests".into(),
            target: "exposures".into(),
            exposure_id: None,
            broker_id: None,
        }
    } else if unchecked_recommended > 0 {
        NextAction {
            kind: "check".into(),
            title: "There are more places to check".into(),
            body: format!(
                "{unchecked_recommended} broker{} recommended for {} haven't been checked yet. Guided browser checks take about a minute each.",
                if unchecked_recommended == 1 { "" } else { "s" },
                jurisdiction.country_name
            ),
            cta: "Open Find me".into(),
            target: "brokers".into(),
            exposure_id: None,
            broker_id: None,
        }
    } else {
        NextAction {
            kind: "rescan".into(),
            title: "You're clear on the sites checked so far".into(),
            body: "Brokers refresh their databases all the time and removed listings can return. Re-check now and then to keep it that way."
                .into(),
            cta: "Review brokers".into(),
            target: "brokers".into(),
            exposure_id: None,
            broker_id: None,
        }
    };

    Ok(Dashboard {
        first_name: profile.first_name(),
        score,
        score_label,
        score_note,
        exposed,
        submitted,
        removed,
        relisted,
        total_exposures,
        due_followups,
        brokers_total,
        recommended_total,
        brokers_checked,
        auto_brokers,
        last_scan_at: settings.last_scan_at,
        next_action,
        recent_events,
        jurisdiction,
    })
}

// ---------------------------------------------------------------------------
// Scanning
// ---------------------------------------------------------------------------

fn apply_findings(
    store: &Store,
    broker_id: &str,
    broker_name: &str,
    matches: &[MatchResult],
) -> Result<u32, String> {
    let now = now_iso();
    let mut added = 0u32;
    for m in matches.iter().filter(|m| m.strong) {
        if m.url.trim().is_empty() {
            continue;
        }
        match store.find_exposure_by_url(broker_id, &m.url)? {
            Some(mut existing) => {
                existing.matched_fields = m.matched_fields.clone();
                existing.confidence = m.score;
                existing.updated_at = now.clone();
                match existing.status.as_str() {
                    "removed" => {
                        existing.status = "relisted".into();
                        existing.resolved_at = None;
                        existing.submitted_at = None;
                        existing.follow_up_at = None;
                        store.update_exposure(&existing)?;
                        store.add_event(
                            Some(&existing.id),
                            Some(broker_id),
                            "relisted",
                            &format!("Profile re-appeared on {broker_name}."),
                        )?;
                    }
                    "blocked" => {
                        existing.status = "exposed".into();
                        store.update_exposure(&existing)?;
                        store.add_event(
                            Some(&existing.id),
                            Some(broker_id),
                            "found",
                            &format!("Profile found on {broker_name}."),
                        )?;
                        added += 1;
                    }
                    _ => {
                        store.update_exposure(&existing)?;
                    }
                }
            }
            None => {
                let exposure = Exposure {
                    id: uuid::Uuid::new_v4().to_string(),
                    broker_id: broker_id.to_string(),
                    profile_url: Some(m.url.clone()),
                    status: "exposed".into(),
                    confidence: m.score,
                    matched_fields: m.matched_fields.clone(),
                    source: "auto".into(),
                    note: String::new(),
                    confirmation_ref: String::new(),
                    found_at: now.clone(),
                    submitted_at: None,
                    follow_up_at: None,
                    resolved_at: None,
                    updated_at: now.clone(),
                };
                store.insert_exposure(&exposure)?;
                store.add_event(
                    Some(&exposure.id),
                    Some(broker_id),
                    "found",
                    &format!(
                        "Profile found on {broker_name} (matched {}).",
                        m.matched_fields.join(", ")
                    ),
                )?;
                added += 1;
            }
        }
    }
    Ok(added)
}

#[tauri::command]
pub async fn run_auto_scan(state: State<'_, AppState>) -> Result<ScanSummary, String> {
    let profile = require_profile(&state)?;
    let auto_brokers: Vec<Broker> = brokers::all_brokers()
        .into_iter()
        .filter(|b| b.auto_scan && b.adapter.is_some())
        .collect();
    let started_at = now_iso();
    let mut results: Vec<BrokerScanResult> = Vec::new();
    let mut total_checked = 0u32;
    let mut total_found = 0u32;
    let mut total_blocked = 0u32;

    for broker in &auto_brokers {
        total_checked += 1;
        let outcome = scanner::scan_broker(&state.http, broker, &profile).await;
        let store = lock_store(&state)?;
        match outcome {
            ScanOutcome::Found(matches) => {
                let strong: Vec<MatchResult> = matches.iter().filter(|m| m.strong).cloned().collect();
                if strong.is_empty() {
                    store.set_broker_check(&broker.id, "clear", "No confident match found")?;
                    results.push(BrokerScanResult {
                        broker_id: broker.id.clone(),
                        outcome: "clear".into(),
                        found_count: 0,
                        message: "No confident match found".into(),
                    });
                } else {
                    let added = apply_findings(&store, &broker.id, &broker.name, &strong)?;
                    store.set_broker_check(
                        &broker.id,
                        "found",
                        &format!("{} matching profile(s)", strong.len()),
                    )?;
                    total_found += added;
                    results.push(BrokerScanResult {
                        broker_id: broker.id.clone(),
                        outcome: "found".into(),
                        found_count: strong.len() as u32,
                        message: format!("{} matching profile(s) found", strong.len()),
                    });
                }
            }
            ScanOutcome::Clear => {
                store.set_broker_check(&broker.id, "clear", "No matching profile found")?;
                results.push(BrokerScanResult {
                    broker_id: broker.id.clone(),
                    outcome: "clear".into(),
                    found_count: 0,
                    message: "No matching profile found".into(),
                });
            }
            ScanOutcome::Blocked(msg) => {
                total_blocked += 1;
                store.set_broker_check(&broker.id, "blocked", &msg)?;
                results.push(BrokerScanResult {
                    broker_id: broker.id.clone(),
                    outcome: "blocked".into(),
                    found_count: 0,
                    message: msg,
                });
            }
            ScanOutcome::Error(msg) => {
                store.set_broker_check(&broker.id, "error", &msg)?;
                results.push(BrokerScanResult {
                    broker_id: broker.id.clone(),
                    outcome: "error".into(),
                    found_count: 0,
                    message: msg,
                });
            }
        }
    }

    let finished_at = now_iso();
    let message = if auto_brokers.is_empty() {
        "No automatic scanners are available yet.".to_string()
    } else if total_blocked == total_checked {
        "The automatic scanner was blocked. Use guided browser checks on the Find me page.".to_string()
    } else if total_found > 0 {
        format!(
            "Scan finished: {total_found} new listing(s) found across {total_checked} site(s)."
        )
    } else {
        format!("Scan finished: nothing new found across {total_checked} site(s).")
    };

    {
        let store = lock_store(&state)?;
        store.insert_scan_run(
            &started_at,
            &finished_at,
            total_checked,
            total_found,
            total_blocked,
            &message,
        )?;
        store.add_event(None, None, "scan", &message)?;
        let mut settings = store.get_settings();
        settings.last_scan_at = Some(finished_at.clone());
        store.save_settings(&settings)?;
    }

    Ok(ScanSummary {
        started_at,
        finished_at,
        checked: total_checked,
        found: total_found,
        blocked: total_blocked,
        results,
        message,
    })
}

/// Resolve a ZIP / postal code into a city and state/region for auto-fill.
/// Works during onboarding, so it does not require an unlocked vault.
#[tauri::command]
pub async fn lookup_postcode(
    state: State<'_, AppState>,
    country: String,
    postcode: String,
) -> Result<PostcodeLookup, String> {
    postcode::lookup_postcode(&state.http, &country, &postcode).await
}

#[tauri::command]
pub fn build_search_url(state: State<'_, AppState>, broker_id: String) -> Result<String, String> {
    let broker = broker_or_err(&broker_id)?;
    let profile = require_profile(&state)?;
    brokers::build_search_url(&broker, &profile)
}

// ---------------------------------------------------------------------------
// Exposures & removal tracker
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn log_exposure(
    state: State<'_, AppState>,
    broker_id: String,
    profile_url: Option<String>,
    note: Option<String>,
    matched_fields: Option<Vec<String>>,
    confidence: Option<u32>,
    source: Option<String>,
) -> Result<Exposure, String> {
    let broker = broker_or_err(&broker_id)?;
    let _profile = require_profile(&state)?;
    let store = lock_store(&state)?;
    let now = now_iso();
    let url = profile_url
        .map(|u| u.trim().to_string())
        .filter(|u| !u.is_empty());
    if let Some(u) = &url {
        if !(u.starts_with("http://") || u.starts_with("https://")) {
            return Err("A profile link must start with http:// or https://.".to_string());
        }
        if let Some(mut existing) = store.find_exposure_by_url(&broker_id, u)? {
            match existing.status.as_str() {
                "removed" => {
                    existing.status = "relisted".into();
                    existing.resolved_at = None;
                    existing.submitted_at = None;
                    existing.follow_up_at = None;
                    existing.updated_at = now.clone();
                    store.update_exposure(&existing)?;
                    store.add_event(
                        Some(&existing.id),
                        Some(&broker_id),
                        "relisted",
                        &format!("Profile re-appeared on {}.", broker.name),
                    )?;
                }
                _ => {
                    if let Some(n) = note.filter(|n| !n.trim().is_empty()) {
                        if existing.note.trim().is_empty() {
                            existing.note = n.trim().to_string();
                            existing.updated_at = now.clone();
                            store.update_exposure(&existing)?;
                        }
                    }
                }
            }
            return Ok(existing);
        }
    }

    let fields = matched_fields
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| vec!["You confirmed this profile".to_string()]);
    let exposure = Exposure {
        id: uuid::Uuid::new_v4().to_string(),
        broker_id: broker_id.clone(),
        profile_url: url,
        status: "exposed".into(),
        confidence: confidence.unwrap_or(100).clamp(1, 100),
        matched_fields: fields,
        source: source.unwrap_or_else(|| "guided".into()),
        note: note.unwrap_or_default().trim().to_string(),
        confirmation_ref: String::new(),
        found_at: now.clone(),
        submitted_at: None,
        follow_up_at: None,
        resolved_at: None,
        updated_at: now,
    };
    store.insert_exposure(&exposure)?;
    store.set_broker_check(&broker_id, "found", "Listing logged by you")?;
    store.add_event(
        Some(&exposure.id),
        Some(&broker_id),
        "found",
        &format!("You logged a listing on {}.", broker.name),
    )?;
    Ok(exposure)
}

#[tauri::command]
pub fn mark_not_listed(
    state: State<'_, AppState>,
    broker_id: String,
) -> Result<BrokerCheck, String> {
    let broker = broker_or_err(&broker_id)?;
    let store = lock_store(&state)?;
    store.set_broker_check(&broker_id, "clear", "Checked in browser - not listed")?;
    store.add_event(
        None,
        Some(&broker_id),
        "clear",
        &format!("Checked {} in your browser - no listing found.", broker.name),
    )?;
    Ok(BrokerCheck {
        broker_id,
        last_checked_at: now_iso(),
        result: "clear".into(),
        detail: "Checked in browser - not listed".into(),
    })
}

#[tauri::command]
pub fn get_exposure_detail(
    state: State<'_, AppState>,
    id: String,
) -> Result<ExposureDetail, String> {
    let profile = require_profile(&state)?;
    let store = lock_store(&state)?;
    let exposure = store
        .get_exposure(&id)?
        .ok_or_else(|| "That exposure no longer exists.".to_string())?;
    let broker = broker_or_err(&exposure.broker_id)?;
    let events = store.list_exposure_events(&id)?;
    let kit = requests::build_kit(&broker, &profile, &exposure);
    Ok(ExposureDetail {
        exposure,
        events,
        kit,
    })
}

#[tauri::command]
pub fn mark_submitted(
    state: State<'_, AppState>,
    id: String,
    confirmation_ref: Option<String>,
    note: Option<String>,
) -> Result<Exposure, String> {
    let broker_id;
    let broker_name;
    let mut exposure;
    {
        let store = lock_store(&state)?;
        exposure = store
            .get_exposure(&id)?
            .ok_or_else(|| "That exposure no longer exists.".to_string())?;
        let broker = broker_or_err(&exposure.broker_id)?;
        broker_id = broker.id.clone();
        broker_name = broker.name.clone();
        if exposure.status == "removed" {
            return Err(
                "This profile is already removed. Use 'It's back' first if it has been re-listed."
                    .to_string(),
            );
        }
        let now = now_iso();
        exposure.status = "submitted".into();
        exposure.submitted_at = Some(now.clone());
        exposure.follow_up_at = Some(add_days_iso(&now, broker.follow_up_days as i64));
        exposure.resolved_at = None;
        exposure.updated_at = now;
        if let Some(r) = confirmation_ref {
            exposure.confirmation_ref = r.trim().to_string();
        }
        if let Some(n) = note {
            exposure.note = n.trim().to_string();
        }
        store.update_exposure(&exposure)?;
        let ref_suffix = if exposure.confirmation_ref.is_empty() {
            String::new()
        } else {
            format!(" (ref: {})", exposure.confirmation_ref)
        };
        store.add_event(
            Some(&id),
            Some(&broker_id),
            "submitted",
            &format!("Opt-out submitted to {broker_name}{ref_suffix}."),
        )?;
    }
    Ok(exposure)
}

#[tauri::command]
pub fn mark_removed(
    state: State<'_, AppState>,
    id: String,
    note: Option<String>,
) -> Result<Exposure, String> {
    let store = lock_store(&state)?;
    let mut exposure = store
        .get_exposure(&id)?
        .ok_or_else(|| "That exposure no longer exists.".to_string())?;
    let broker = broker_or_err(&exposure.broker_id)?;
    let now = now_iso();
    exposure.status = "removed".into();
    exposure.resolved_at = Some(now.clone());
    exposure.follow_up_at = None;
    exposure.updated_at = now;
    if let Some(n) = note {
        if !n.trim().is_empty() {
            exposure.note = n.trim().to_string();
        }
    }
    store.update_exposure(&exposure)?;
    store.add_event(
        Some(&id),
        Some(&broker.id),
        "removed",
        &format!("Removal confirmed for {}.", broker.name),
    )?;
    Ok(exposure)
}

#[tauri::command]
pub fn mark_relisted(
    state: State<'_, AppState>,
    id: String,
    note: Option<String>,
) -> Result<Exposure, String> {
    let store = lock_store(&state)?;
    let mut exposure = store
        .get_exposure(&id)?
        .ok_or_else(|| "That exposure no longer exists.".to_string())?;
    let broker = broker_or_err(&exposure.broker_id)?;
    let now = now_iso();
    exposure.status = "relisted".into();
    exposure.resolved_at = None;
    exposure.submitted_at = None;
    exposure.follow_up_at = None;
    exposure.updated_at = now;
    if let Some(n) = note {
        if !n.trim().is_empty() {
            exposure.note = n.trim().to_string();
        }
    }
    store.update_exposure(&exposure)?;
    store.add_event(
        Some(&id),
        Some(&broker.id),
        "relisted",
        &format!("{} is listing this profile again.", broker.name),
    )?;
    Ok(exposure)
}

#[tauri::command]
pub fn update_exposure_note(
    state: State<'_, AppState>,
    id: String,
    note: String,
) -> Result<Exposure, String> {
    let store = lock_store(&state)?;
    let mut exposure = store
        .get_exposure(&id)?
        .ok_or_else(|| "That exposure no longer exists.".to_string())?;
    exposure.note = note.trim().to_string();
    exposure.updated_at = now_iso();
    store.update_exposure(&exposure)?;
    Ok(exposure)
}

#[tauri::command]
pub fn delete_exposure(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let store = lock_store(&state)?;
    let exposure = store
        .get_exposure(&id)?
        .ok_or_else(|| "That exposure no longer exists.".to_string())?;
    store.delete_exposure(&id)?;
    if let Some(b) = brokers::get_broker(&exposure.broker_id) {
        store.add_event(
            None,
            Some(&b.id),
            "deleted",
            &format!("Removed a {} entry from your list.", b.name),
        )?;
    }
    Ok(())
}

#[tauri::command]
pub async fn verify_exposure(
    state: State<'_, AppState>,
    id: String,
) -> Result<VerifyResult, String> {
    let (exposure, broker, profile) = {
        let exposure = {
            let store = lock_store(&state)?;
            store
                .get_exposure(&id)?
                .ok_or_else(|| "That exposure no longer exists.".to_string())?
        };
        let broker = broker_or_err(&exposure.broker_id)?;
        let profile = require_profile(&state)?;
        (exposure, broker, profile)
    };
    if !broker.auto_scan {
        return Err(format!(
            "{} does not allow automated checks. Use 'Check in browser' to look for your profile, then mark it removed or re-listed.",
            broker.name
        ));
    }
    let outcome = scanner::scan_broker(&state.http, &broker, &profile).await;
    let store = lock_store(&state)?;
    let now = now_iso();
    let mut exposure = exposure;

    match outcome {
        ScanOutcome::Blocked(msg) | ScanOutcome::Error(msg) => Err(msg),
        ScanOutcome::Found(matches) => {
            let relevant = matches
                .iter()
                .filter(|m| {
                    m.strong || Some(m.url.as_str()) == exposure.profile_url.as_deref()
                })
                .cloned()
                .collect::<Vec<_>>();
            if relevant.is_empty() {
                return finish_clear(&store, exposure, &broker, &now);
            }
            let message;
            match exposure.status.as_str() {
                "removed" | "relisted" => {
                    exposure.status = "relisted".into();
                    exposure.resolved_at = None;
                    exposure.submitted_at = None;
                    exposure.follow_up_at = None;
                    exposure.updated_at = now.clone();
                    store.update_exposure(&exposure)?;
                    store.add_event(
                        Some(&exposure.id),
                        Some(&broker.id),
                        "relisted",
                        &format!("Profile is live again on {}.", broker.name),
                    )?;
                    message = format!("Still listed on {}. Marked as re-listed.", broker.name);
                }
                "submitted" => {
                    exposure.follow_up_at = Some(add_days_from_now(7));
                    exposure.updated_at = now.clone();
                    if let Some(m) = relevant
                        .iter()
                        .find(|m| Some(m.url.as_str()) == exposure.profile_url.as_deref())
                    {
                        exposure.matched_fields = m.matched_fields.clone();
                        exposure.confidence = m.score;
                    }
                    store.update_exposure(&exposure)?;
                    store.add_event(
                        Some(&exposure.id),
                        Some(&broker.id),
                        "still_listed",
                        &format!(
                            "Still listed on {} as of today. Check again in a week.",
                            broker.name
                        ),
                    )?;
                    message = format!(
                        "Still listed on {}. The request stays marked as submitted.",
                        broker.name
                    );
                }
                _ => {
                    if let Some(m) = relevant
                        .iter()
                        .find(|m| Some(m.url.as_str()) == exposure.profile_url.as_deref())
                    {
                        exposure.matched_fields = m.matched_fields.clone();
                        exposure.confidence = m.score;
                    }
                    exposure.updated_at = now.clone();
                    store.update_exposure(&exposure)?;
                    store.add_event(
                        Some(&exposure.id),
                        Some(&broker.id),
                        "still_listed",
                        &format!("Still listed on {}.", broker.name),
                    )?;
                    message = format!("Still listed on {}.", broker.name);
                }
            }
            store.set_broker_check(&broker.id, "found", "Verified by automated check")?;
            Ok(VerifyResult {
                exposure,
                outcome: "found".into(),
                message,
            })
        }
        ScanOutcome::Clear => finish_clear(&store, exposure, &broker, &now),
    }
}

fn finish_clear(
    store: &Store,
    mut exposure: Exposure,
    broker: &Broker,
    now: &str,
) -> Result<VerifyResult, String> {
    let message;
    match exposure.status.as_str() {
        "submitted" | "exposed" | "relisted" => {
            exposure.status = "removed".into();
            exposure.resolved_at = Some(now.to_string());
            exposure.follow_up_at = None;
            exposure.updated_at = now.to_string();
            store.update_exposure(&exposure)?;
            store.add_event(
                Some(&exposure.id),
                Some(&broker.id),
                "removed",
                &format!("Verified: no longer listed on {}.", broker.name),
            )?;
            message = format!("No longer listed on {}. Marked as removed.", broker.name);
        }
        _ => {
            exposure.updated_at = now.to_string();
            store.update_exposure(&exposure)?;
            store.add_event(
                Some(&exposure.id),
                Some(&broker.id),
                "verified",
                &format!("Verified still clear on {}.", broker.name),
            )?;
            message = format!("Still clear on {}.", broker.name);
        }
    }
    store.set_broker_check(&broker.id, "clear", "Verified by automated check")?;
    Ok(VerifyResult {
        exposure,
        outcome: "clear".into(),
        message,
    })
}

fn csv_escape(value: &str) -> String {
    if value.contains(',') || value.contains('"') || value.contains('\n') || value.contains('\r') {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

#[tauri::command]
pub fn exposure_report_csv(state: State<'_, AppState>) -> Result<String, String> {
    let store = lock_store(&state)?;
    let exposures = store.list_exposures()?;
    let mut out = String::from(
        "Broker,Status,Profile URL,Matched info,Found,Submitted,Follow up,Removed,Confirmation ref,Note\n",
    );
    for e in exposures {
        let broker_name = brokers::get_broker(&e.broker_id)
            .map(|b| b.name.clone())
            .unwrap_or_else(|| e.broker_id.clone());
        let row = [
            broker_name,
            e.status.clone(),
            e.profile_url.clone().unwrap_or_default(),
            e.matched_fields.join("; "),
            e.found_at.clone(),
            e.submitted_at.clone().unwrap_or_default(),
            e.follow_up_at.clone().unwrap_or_default(),
            e.resolved_at.clone().unwrap_or_default(),
            e.confirmation_ref.clone(),
            e.note.clone(),
        ]
        .iter()
        .map(|v| csv_escape(v))
        .collect::<Vec<_>>()
        .join(",");
        out.push_str(&row);
        out.push('\n');
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// Settings & updates
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, String> {
    let store = lock_store(&state)?;
    Ok(store.get_settings())
}

#[tauri::command]
pub fn save_settings(
    state: State<'_, AppState>,
    settings: Settings,
) -> Result<Settings, String> {
    let store = lock_store(&state)?;
    let mut current = store.get_settings();
    let repo = settings.update_repo.trim().to_string();
    let valid_repo = repo
        .split_once('/')
        .map(|(a, b)| {
            !a.is_empty()
                && !b.is_empty()
                && !b.contains('/')
                && a.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
                && b.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        })
        .unwrap_or(false);
    if !valid_repo {
        return Err("Release source must look like owner/repo (for example issacjohn/unlisted).".to_string());
    }
    current.rescan_days = settings.rescan_days.clamp(1, 365);
    current.auto_check_updates = settings.auto_check_updates;
    current.update_repo = repo;
    current.skipped_version = settings
        .skipped_version
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    store.save_settings(&current)?;
    Ok(current)
}

fn check_is_stale(last: &Option<String>) -> bool {
    match last.as_deref().and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok()) {
        Some(dt) => {
            Utc::now().signed_duration_since(dt.with_timezone(&Utc)) >= Duration::hours(24)
        }
        None => true,
    }
}

#[tauri::command]
pub async fn check_for_updates(
    state: State<'_, AppState>,
    force: Option<bool>,
) -> Result<UpdateInfo, String> {
    let force = force.unwrap_or(false);
    let settings = {
        let store = lock_store(&state)?;
        store.get_settings()
    };
    if !force {
        if !settings.auto_check_updates || !check_is_stale(&settings.last_update_check) {
            return Ok(UpdateInfo::not_checked(CURRENT_VERSION));
        }
    }
    let mut info = updater::fetch_latest(&state.http, &settings.update_repo, CURRENT_VERSION).await?;
    let latest = info.latest.clone();
    info.skipped = latest.is_some() && settings.skipped_version == latest;
    {
        let store = lock_store(&state)?;
        let mut s = store.get_settings();
        s.last_update_check = Some(now_iso());
        store.save_settings(&s)?;
    }
    Ok(info)
}

#[tauri::command]
pub fn skip_version(
    state: State<'_, AppState>,
    version: Option<String>,
) -> Result<Settings, String> {
    let store = lock_store(&state)?;
    let mut settings = store.get_settings();
    settings.skipped_version = version
        .map(|v| v.trim().trim_start_matches(['v', 'V']).to_string())
        .filter(|v| !v.is_empty());
    store.save_settings(&settings)?;
    Ok(settings)
}

#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    state: State<'_, AppState>,
    url: String,
    filename: String,
) -> Result<(), String> {
    let path = updater::download_installer(&state.http, &url, &filename).await?;
    updater::launch_installer(&path)?;
    // Give the installer a moment to start before closing Unlisted.
    std::thread::sleep(std::time::Duration::from_millis(600));
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    let trimmed = url.trim();
    let allowed = trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("mailto:");
    if !allowed {
        return Err("Only web and email links can be opened.".to_string());
    }
    app.opener()
        .open_url(trimmed, None::<&str>)
        .map_err(|e| format!("Could not open your browser: {e}"))
}

// Keep unused import warning away for `store` helpers used in tests only.
#[allow(dead_code)]
fn _unused(_: store::ScanRun) {}
