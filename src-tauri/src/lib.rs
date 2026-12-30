mod brokers;
mod commands;
mod legal;
mod matcher;
mod postcode;
mod requests;
mod scanner;
mod store;
mod updater;
mod vault;

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::Manager;

pub struct AppState {
    pub data_dir: PathBuf,
    pub vault: Mutex<Option<vault::VaultSession>>,
    pub store: Mutex<store::Store>,
    pub http: reqwest::Client,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir().map_err(|e| {
                std::io::Error::new(
                    std::io::ErrorKind::Other,
                    format!("Could not find the app data folder: {e}"),
                )
            })?;
            std::fs::create_dir_all(&data_dir)?;
            let store = store::Store::open(&data_dir.join("unlisted.db"))
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            // Read the country site lists from the app's registry folder (restored from
            // the bundled copies on first run; refreshed from GitHub on demand).
            brokers::init_registry(&data_dir);
            app.manage(AppState {
                data_dir,
                vault: Mutex::new(None),
                store: Mutex::new(store),
                http: scanner::build_http_client(),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault_status,
            commands::create_vault,
            commands::unlock_vault,
            commands::lock_vault,
            commands::get_profile,
            commands::save_profile,
            commands::reset_all_data,
            commands::get_app_info,
            commands::list_brokers,
            commands::broker_registry_status,
            commands::update_broker_registry,
            commands::list_exposures,
            commands::list_broker_checks,
            commands::list_events,
            commands::get_dashboard,
            commands::run_auto_scan,
            commands::lookup_postcode,
            commands::build_search_url,
            commands::log_exposure,
            commands::mark_not_listed,
            commands::get_exposure_detail,
            commands::mark_submitted,
            commands::mark_removed,
            commands::mark_relisted,
            commands::update_exposure_note,
            commands::delete_exposure,
            commands::verify_exposure,
            commands::exposure_report_csv,
            commands::get_settings,
            commands::save_settings,
            commands::check_for_updates,
            commands::skip_version,
            commands::install_update,
            commands::open_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Unlisted");
}
