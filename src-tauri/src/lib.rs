mod samp_query;
mod updater;
mod windows_samp;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalConfig {
    pub nickname: String,
    pub gta_dir: String,
    pub auto_verify: bool,
    pub accent: String,
    pub enabled_mods: HashMap<String, bool>,
}

fn config_file_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "No se pudo localizar el directorio de configuración.".to_string())?;
    let dir = base.join("samp-custom-launcher");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Error creando carpeta config: {e}"))?;
    Ok(dir.join("config.json"))
}

#[tauri::command]
fn load_local_config() -> Result<Option<LocalConfig>, String> {
    let path = config_file_path()?;
    if !path.exists() {
        return Ok(None);
    }
    let data = std::fs::read_to_string(&path).map_err(|e| format!("Error leyendo config: {e}"))?;
    let cfg: LocalConfig =
        serde_json::from_str(&data).map_err(|e| format!("Config JSON inválido: {e}"))?;
    Ok(Some(cfg))
}

#[tauri::command]
fn save_local_config(config: LocalConfig) -> Result<(), String> {
    let path = config_file_path()?;
    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Error serializando config: {e}"))?;
    std::fs::write(&path, json).map_err(|e| format!("Error guardando config: {e}"))
}

#[tauri::command]
fn get_samp_registry() -> windows_samp::SampRegistryInfo {
    windows_samp::read_samp_registry()
}

#[tauri::command]
fn validate_gta_dir(path: String) -> windows_samp::DirValidation {
    windows_samp::validate_directory(&path)
}

#[tauri::command]
fn open_game_folder(path: String) -> Result<(), String> {
    windows_samp::open_folder(&path)
}

#[tauri::command]
async fn query_samp_server(host: String, port: u16) -> Result<samp_query::ServerQueryResult, String> {
    samp_query::query_info(&host, port).await
}

#[tauri::command]
async fn fetch_remote_json(url: String) -> Result<Value, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("URL inválida.".to_string());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("No se pudo obtener datos remotos: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Respuesta HTTP {}", resp.status()));
    }
    resp.json::<Value>()
        .await
        .map_err(|e| format!("JSON remoto inválido: {e}"))
}

#[tauri::command]
async fn verify_and_update(
    app: AppHandle,
    manifest_url: String,
    gta_dir: String,
    enabled_categories: Vec<String>,
) -> Result<updater::UpdateSummary, String> {
    updater::run_verify_and_update(&app, &manifest_url, &gta_dir, &enabled_categories).await
}

#[tauri::command]
fn launch_samp(
    gta_dir: String,
    nickname: String,
    host: String,
    port: u16,
) -> Result<windows_samp::LaunchResult, String> {
    windows_samp::launch_game(&gta_dir, &nickname, &host, port)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_local_config,
            save_local_config,
            get_samp_registry,
            validate_gta_dir,
            open_game_folder,
            query_samp_server,
            fetch_remote_json,
            verify_and_update,
            launch_samp,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar la aplicación Tauri");
}
