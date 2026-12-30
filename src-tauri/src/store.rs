use std::collections::HashMap;
use std::path::Path;

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};

pub fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn default_rescan_days() -> u32 {
    14
}

fn default_true() -> bool {
    true
}

fn default_repo() -> String {
    "issacjohn/unlisted".to_string()
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    #[serde(default = "default_rescan_days")]
    pub rescan_days: u32,
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
    #[serde(default = "default_repo")]
    pub update_repo: String,
    #[serde(default)]
    pub skipped_version: Option<String>,
    #[serde(default)]
    pub last_update_check: Option<String>,
    #[serde(default)]
    pub last_scan_at: Option<String>,
    /// Last time the GitHub site list was checked (or an update attempt finished).
    #[serde(default)]
    pub last_registry_check: Option<String>,
    /// Last time the linked inbox was scanned for subscriptions.
    #[serde(default)]
    pub last_mail_scan_at: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            rescan_days: default_rescan_days(),
            auto_check_updates: true,
            update_repo: default_repo(),
            skipped_version: None,
            last_update_check: None,
            last_scan_at: None,
            last_registry_check: None,
            last_mail_scan_at: None,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Exposure {
    pub id: String,
    pub broker_id: String,
    pub profile_url: Option<String>,
    /// exposed | submitted | removed | relisted
    pub status: String,
    pub confidence: u32,
    pub matched_fields: Vec<String>,
    pub source: String,
    pub note: String,
    pub confirmation_ref: String,
    pub found_at: String,
    pub submitted_at: Option<String>,
    pub follow_up_at: Option<String>,
    pub resolved_at: Option<String>,
    pub updated_at: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub id: i64,
    pub exposure_id: Option<String>,
    pub broker_id: Option<String>,
    pub ts: String,
    pub kind: String,
    pub message: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BrokerCheck {
    pub broker_id: String,
    pub last_checked_at: String,
    /// found | clear | blocked | error
    pub result: String,
    pub detail: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanRun {
    pub id: i64,
    pub started_at: String,
    pub finished_at: String,
    pub checked: u32,
    pub found: u32,
    pub blocked: u32,
    pub summary: String,
}

pub struct Store {
    conn: Connection,
}

fn row_to_exposure(row: &Row<'_>) -> rusqlite::Result<Exposure> {
    let matched_json: String = row.get(5)?;
    let matched_fields: Vec<String> = serde_json::from_str(&matched_json).unwrap_or_default();
    Ok(Exposure {
        id: row.get(0)?,
        broker_id: row.get(1)?,
        profile_url: row.get(2)?,
        status: row.get(3)?,
        confidence: row.get(4)?,
        matched_fields,
        source: row.get(6)?,
        note: row.get(7)?,
        confirmation_ref: row.get(8)?,
        found_at: row.get(9)?,
        submitted_at: row.get(10)?,
        follow_up_at: row.get(11)?,
        resolved_at: row.get(12)?,
        updated_at: row.get(13)?,
    })
}

const EXPOSURE_COLS: &str = "id, broker_id, profile_url, status, confidence, matched_fields, source, note, confirmation_ref, found_at, submitted_at, follow_up_at, resolved_at, updated_at";

impl Store {
    pub fn open(path: &Path) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| format!("Could not open database: {e}"))?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS exposures (
                id TEXT PRIMARY KEY,
                broker_id TEXT NOT NULL,
                profile_url TEXT,
                status TEXT NOT NULL,
                confidence INTEGER NOT NULL DEFAULT 0,
                matched_fields TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT 'guided',
                note TEXT NOT NULL DEFAULT '',
                confirmation_ref TEXT NOT NULL DEFAULT '',
                found_at TEXT NOT NULL,
                submitted_at TEXT,
                follow_up_at TEXT,
                resolved_at TEXT,
                updated_at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exposure_id TEXT,
                broker_id TEXT,
                ts TEXT NOT NULL,
                kind TEXT NOT NULL,
                message TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS broker_checks (
                broker_id TEXT PRIMARY KEY,
                last_checked_at TEXT NOT NULL,
                result TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT ''
             );
             CREATE TABLE IF NOT EXISTS scan_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                started_at TEXT NOT NULL,
                finished_at TEXT NOT NULL,
                checked INTEGER NOT NULL DEFAULT 0,
                found INTEGER NOT NULL DEFAULT 0,
                blocked INTEGER NOT NULL DEFAULT 0,
                summary TEXT NOT NULL DEFAULT ''
             );",
        )
        .map_err(|e| format!("Could not prepare database: {e}"))?;
        Ok(Self { conn })
    }

    pub fn get_settings(&self) -> Settings {
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'settings'",
                [],
                |r| r.get(0),
            )
            .optional()
            .ok()
            .flatten();
        match raw {
            Some(json) => serde_json::from_str(&json).unwrap_or_default(),
            None => Settings::default(),
        }
    }

    pub fn save_settings(&self, settings: &Settings) -> Result<(), String> {
        let json = serde_json::to_string(settings).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO settings (key, value) VALUES ('settings', ?1)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![json],
            )
            .map_err(|e| format!("Could not save settings: {e}"))?;
        Ok(())
    }

    pub fn list_exposures(&self) -> Result<Vec<Exposure>, String> {
        let sql = format!("SELECT {EXPOSURE_COLS} FROM exposures ORDER BY updated_at DESC");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], row_to_exposure)
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }

    pub fn get_exposure(&self, id: &str) -> Result<Option<Exposure>, String> {
        let sql = format!("SELECT {EXPOSURE_COLS} FROM exposures WHERE id = ?1");
        self.conn
            .query_row(&sql, params![id], row_to_exposure)
            .optional()
            .map_err(|e| e.to_string())
    }

    pub fn find_exposure_by_url(
        &self,
        broker_id: &str,
        profile_url: &str,
    ) -> Result<Option<Exposure>, String> {
        let sql = format!(
            "SELECT {EXPOSURE_COLS} FROM exposures WHERE broker_id = ?1 AND profile_url = ?2 LIMIT 1"
        );
        self.conn
            .query_row(&sql, params![broker_id, profile_url], row_to_exposure)
            .optional()
            .map_err(|e| e.to_string())
    }

    pub fn insert_exposure(&self, e: &Exposure) -> Result<(), String> {
        let matched = serde_json::to_string(&e.matched_fields).map_err(|err| err.to_string())?;
        self.conn
            .execute(
                "INSERT INTO exposures (id, broker_id, profile_url, status, confidence, matched_fields, source, note, confirmation_ref, found_at, submitted_at, follow_up_at, resolved_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
                params![
                    e.id,
                    e.broker_id,
                    e.profile_url,
                    e.status,
                    e.confidence,
                    matched,
                    e.source,
                    e.note,
                    e.confirmation_ref,
                    e.found_at,
                    e.submitted_at,
                    e.follow_up_at,
                    e.resolved_at,
                    e.updated_at
                ],
            )
            .map_err(|err| format!("Could not save exposure: {err}"))?;
        Ok(())
    }

    pub fn update_exposure(&self, e: &Exposure) -> Result<(), String> {
        let matched = serde_json::to_string(&e.matched_fields).map_err(|err| err.to_string())?;
        self.conn
            .execute(
                "UPDATE exposures SET broker_id = ?2, profile_url = ?3, status = ?4, confidence = ?5, matched_fields = ?6, source = ?7, note = ?8, confirmation_ref = ?9, found_at = ?10, submitted_at = ?11, follow_up_at = ?12, resolved_at = ?13, updated_at = ?14 WHERE id = ?1",
                params![
                    e.id,
                    e.broker_id,
                    e.profile_url,
                    e.status,
                    e.confidence,
                    matched,
                    e.source,
                    e.note,
                    e.confirmation_ref,
                    e.found_at,
                    e.submitted_at,
                    e.follow_up_at,
                    e.resolved_at,
                    e.updated_at
                ],
            )
            .map_err(|err| format!("Could not update exposure: {err}"))?;
        Ok(())
    }

    pub fn delete_exposure(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM exposures WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        self.conn
            .execute("DELETE FROM events WHERE exposure_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_event(
        &self,
        exposure_id: Option<&str>,
        broker_id: Option<&str>,
        kind: &str,
        message: &str,
    ) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO events (exposure_id, broker_id, ts, kind, message) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![exposure_id, broker_id, now_iso(), kind, message],
            )
            .map_err(|e| format!("Could not record event: {e}"))?;
        Ok(())
    }

    fn row_to_event(row: &Row<'_>) -> rusqlite::Result<Event> {
        Ok(Event {
            id: row.get(0)?,
            exposure_id: row.get(1)?,
            broker_id: row.get(2)?,
            ts: row.get(3)?,
            kind: row.get(4)?,
            message: row.get(5)?,
        })
    }

    pub fn list_events(&self, limit: u32) -> Result<Vec<Event>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, exposure_id, broker_id, ts, kind, message FROM events ORDER BY id DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit], Self::row_to_event)
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }

    pub fn list_exposure_events(&self, exposure_id: &str) -> Result<Vec<Event>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, exposure_id, broker_id, ts, kind, message FROM events WHERE exposure_id = ?1 ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![exposure_id], Self::row_to_event)
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }

    pub fn set_broker_check(
        &self,
        broker_id: &str,
        result: &str,
        detail: &str,
    ) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO broker_checks (broker_id, last_checked_at, result, detail) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(broker_id) DO UPDATE SET last_checked_at = excluded.last_checked_at, result = excluded.result, detail = excluded.detail",
                params![broker_id, now_iso(), result, detail],
            )
            .map_err(|e| format!("Could not save check: {e}"))?;
        Ok(())
    }

    pub fn list_broker_checks(&self) -> Result<Vec<BrokerCheck>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT broker_id, last_checked_at, result, detail FROM broker_checks ORDER BY last_checked_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(BrokerCheck {
                    broker_id: row.get(0)?,
                    last_checked_at: row.get(1)?,
                    result: row.get(2)?,
                    detail: row.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }

    pub fn checks_map(&self) -> Result<HashMap<String, BrokerCheck>, String> {
        Ok(self
            .list_broker_checks()?
            .into_iter()
            .map(|c| (c.broker_id.clone(), c))
            .collect())
    }

    pub fn insert_scan_run(
        &self,
        started_at: &str,
        finished_at: &str,
        checked: u32,
        found: u32,
        blocked: u32,
        summary: &str,
    ) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO scan_runs (started_at, finished_at, checked, found, blocked, summary) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![started_at, finished_at, checked, found, blocked, summary],
            )
            .map_err(|e| format!("Could not save scan run: {e}"))?;
        Ok(())
    }

    pub fn list_scan_runs(&self, limit: u32) -> Result<Vec<ScanRun>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, started_at, finished_at, checked, found, blocked, summary FROM scan_runs ORDER BY id DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit], |row| {
                Ok(ScanRun {
                    id: row.get(0)?,
                    started_at: row.get(1)?,
                    finished_at: row.get(2)?,
                    checked: row.get(3)?,
                    found: row.get(4)?,
                    blocked: row.get(5)?,
                    summary: row.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())
    }

    /// Wipe all user data. Schema is kept so the app can start fresh immediately.
    pub fn reset(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "DELETE FROM exposures;
                 DELETE FROM events;
                 DELETE FROM broker_checks;
                 DELETE FROM scan_runs;
                 DELETE FROM settings;",
            )
            .map_err(|e| format!("Could not reset data: {e}"))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mem_store() -> Store {
        let dir = std::env::temp_dir().join(format!("unlisted-store-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        Store::open(&dir.join("test.db")).unwrap()
    }

    fn sample_exposure(id: &str) -> Exposure {
        Exposure {
            id: id.into(),
            broker_id: "spokeo".into(),
            profile_url: Some("https://www.spokeo.com/John-Smith/CA/Los-Angeles/p1".into()),
            status: "exposed".into(),
            confidence: 95,
            matched_fields: vec!["Full name".into(), "ZIP 90001".into()],
            source: "auto".into(),
            note: String::new(),
            confirmation_ref: String::new(),
            found_at: now_iso(),
            submitted_at: None,
            follow_up_at: None,
            resolved_at: None,
            updated_at: now_iso(),
        }
    }

    #[test]
    fn exposure_roundtrip_and_updates() {
        let store = mem_store();
        let e = sample_exposure("e1");
        store.insert_exposure(&e).unwrap();
        let loaded = store.get_exposure("e1").unwrap().unwrap();
        assert_eq!(loaded, e);
        assert!(store.find_exposure_by_url("spokeo", e.profile_url.as_deref().unwrap()).unwrap().is_some());

        let mut updated = loaded.clone();
        updated.status = "submitted".into();
        updated.submitted_at = Some(now_iso());
        store.update_exposure(&updated).unwrap();
        assert_eq!(store.get_exposure("e1").unwrap().unwrap().status, "submitted");

        store.delete_exposure("e1").unwrap();
        assert!(store.get_exposure("e1").unwrap().is_none());
    }

    #[test]
    fn settings_defaults_and_persistence() {
        let store = mem_store();
        let defaults = store.get_settings();
        assert_eq!(defaults.rescan_days, 14);
        assert!(defaults.auto_check_updates);
        assert_eq!(defaults.update_repo, "issacjohn/unlisted");

        let mut s = defaults.clone();
        s.rescan_days = 30;
        s.skipped_version = Some("0.2.0".into());
        store.save_settings(&s).unwrap();
        assert_eq!(store.get_settings(), s);
    }

    #[test]
    fn events_checks_and_reset() {
        let store = mem_store();
        store.add_event(Some("e1"), Some("spokeo"), "found", "Found on Spokeo").unwrap();
        store.add_event(None, Some("192"), "clear", "Marked clear").unwrap();
        assert_eq!(store.list_events(10).unwrap().len(), 2);
        assert_eq!(store.list_exposure_events("e1").unwrap().len(), 1);

        store.set_broker_check("spokeo", "found", "1 match").unwrap();
        store.set_broker_check("spokeo", "clear", "none").unwrap();
        let checks = store.checks_map().unwrap();
        assert_eq!(checks.get("spokeo").unwrap().result, "clear");

        store.insert_scan_run("t0", "t1", 1, 0, 0, "Checked 1").unwrap();
        assert_eq!(store.list_scan_runs(5).unwrap().len(), 1);

        store.reset().unwrap();
        assert!(store.list_exposures().unwrap().is_empty());
        assert!(store.list_events(10).unwrap().is_empty());
        assert!(store.list_broker_checks().unwrap().is_empty());
        assert_eq!(store.get_settings().rescan_days, 14);
    }
}
