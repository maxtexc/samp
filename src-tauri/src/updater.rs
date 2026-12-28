use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::time::Instant;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[derive(Debug, Clone, Deserialize)]
pub struct ManifestFile {
    pub path: String,
    pub url: String,
    pub sha256: String,
    #[serde(default)]
    pub size: u64,
    #[serde(default = "default_category")]
    pub category: String,
}

fn default_category() -> String {
    "core".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct Manifest {
    pub version: String,
    pub files: Vec<ManifestFile>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgressPayload {
    pub phase: String,
    pub current_file: String,
    pub files_done: usize,
    pub files_total: usize,
    pub percent: u8,
    pub speed_bps: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateSummary {
    pub version: String,
    pub checked_files: usize,
    pub downloaded_files: usize,
    pub up_to_date: bool,
}

/// Evita ataques de Path Traversal (ej. "../../Windows/System32/...").
fn safe_join_relative(base: &Path, rel: &str) -> Result<PathBuf, String> {
    let normalized = rel.replace('\\', "/");
    let rel_path = Path::new(&normalized);
    if rel_path.is_absolute() {
        return Err(format!("Ruta absoluta no permitida en el manifiesto: {rel}"));
    }
    let mut result = base.to_path_buf();
    for component in rel_path.components() {
        match component {
            Component::Normal(part) => result.push(part),
            Component::CurDir => {}
            _ => {
                return Err(format!("Ruta insegura en el manifiesto: {rel}"));
            }
        }
    }
    Ok(result)
}

async fn compute_file_sha256(path: &Path) -> Result<String, String> {
    let mut file = tokio::fs::File::open(path)
        .await
        .map_err(|e| format!("Error abriendo {}: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        let n = file
            .read(&mut buffer)
            .await
            .map_err(|e| format!("Error leyendo {}: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn emit_progress(app: &AppHandle, payload: UpdateProgressPayload) {
    let _ = app.emit("update-progress", payload);
}

pub async fn run_verify_and_update(
    app: &AppHandle,
    manifest_url: &str,
    gta_dir: &str,
    enabled_categories: &[String],
) -> Result<UpdateSummary, String> {
    if !manifest_url.starts_with("https://") && !manifest_url.starts_with("http://") {
        return Err("La URL del manifiesto debe comenzar con https:// o http://".to_string());
    }

    let base_dir = PathBuf::from(gta_dir);
    if !base_dir.exists() {
        return Err("La carpeta de GTA San Andreas no existe.".to_string());
    }

    emit_progress(
        app,
        UpdateProgressPayload {
            phase: "fetching_manifest".into(),
            current_file: String::new(),
            files_done: 0,
            files_total: 0,
            percent: 0,
            speed_bps: 0,
        },
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Error HTTP client: {e}"))?;

    let manifest: Manifest = client
        .get(manifest_url)
        .send()
        .await
        .map_err(|e| format!("No se pudo descargar manifest.json: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Error del servidor de archivos: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Formato de manifest.json inválido: {e}"))?;

    let allowed: HashSet<&str> = enabled_categories.iter().map(|s| s.as_str()).collect();
    let targets: Vec<&ManifestFile> = manifest
        .files
        .iter()
        .filter(|f| f.category == "core" || f.category.is_empty() || allowed.contains(f.category.as_str()))
        .collect();

    let total_to_check = targets.len();
    let mut to_download: Vec<(PathBuf, &ManifestFile)> = Vec::new();

    // Fase 1: Verificación SHA-256
    for (idx, item) in targets.iter().enumerate() {
        let local_path = safe_join_relative(&base_dir, &item.path)?;
        let expected_hash = item.sha256.trim().to_ascii_lowercase();

        let needs_download = if local_path.exists() {
            match compute_file_sha256(&local_path).await {
                Ok(local_hash) => local_hash != expected_hash,
                Err(_) => true,
            }
        } else {
            true
        };

        if needs_download {
            to_download.push((local_path, *item));
        }

        let percent = if total_to_check == 0 {
            100
        } else {
            (((idx + 1) as f64 / total_to_check as f64) * 40.0).round() as u8
        };

        emit_progress(
            app,
            UpdateProgressPayload {
                phase: "checking".into(),
                current_file: item.path.clone(),
                files_done: idx + 1,
                files_total: total_to_check,
                percent,
                speed_bps: 0,
            },
        );
    }

    // Fase 2: Descarga atómica con verificación final SHA-256
    let total_bytes: u64 = to_download.iter().map(|(_, f)| f.size).sum();
    let mut downloaded_bytes: u64 = 0;
    let total_downloads = to_download.len();
    let download_started = Instant::now();

    for (idx, (dest_path, item)) in to_download.iter().enumerate() {
        if !item.url.starts_with("https://") && !item.url.starts_with("http://") {
            return Err(format!("URL inválida para archivo {}", item.path));
        }

        if let Some(parent) = dest_path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| format!("No se pudo crear carpeta {}: {e}", parent.display()))?;
        }

        let part_path = PathBuf::from(format!("{}.part", dest_path.display()));
        let resp = client
            .get(&item.url)
            .send()
            .await
            .map_err(|e| format!("Error descargando {}: {e}", item.path))?
            .error_for_status()
            .map_err(|e| format!("Servidor rechazó {}: {e}", item.path))?;

        let mut file = tokio::fs::File::create(&part_path)
            .await
            .map_err(|e| format!("Error creando temporal {}: {e}", part_path.display()))?;

        let mut stream = resp.bytes_stream();
        let mut hasher = Sha256::new();

        while let Some(chunk_res) = stream.next().await {
            let chunk = chunk_res.map_err(|e| format!("Descarga interrumpida en {}: {e}", item.path))?;
            hasher.update(&chunk);
            file.write_all(&chunk)
                .await
                .map_err(|e| format!("Error escribiendo {}: {e}", item.path))?;

            downloaded_bytes += chunk.len() as u64;
            let elapsed = download_started.elapsed().as_secs_f64().max(0.1);
            let speed_bps = (downloaded_bytes as f64 / elapsed) as u64;
            let dl_ratio = if total_bytes > 0 {
                (downloaded_bytes as f64 / total_bytes as f64).min(1.0)
            } else {
                ((idx + 1) as f64 / total_downloads.max(1) as f64).min(1.0)
            };
            let percent = (40.0 + dl_ratio * 60.0).round() as u8;

            emit_progress(
                app,
                UpdateProgressPayload {
                    phase: "downloading".into(),
                    current_file: item.path.clone(),
                    files_done: idx + 1,
                    files_total: total_downloads,
                    percent: percent.min(99),
                    speed_bps,
                },
            );
        }

        file.flush()
            .await
            .map_err(|e| format!("Error cerrando {}: {e}", item.path))?;
        drop(file);

        let actual_hash = hex::encode(hasher.finalize());
        if actual_hash != item.sha256.trim().to_ascii_lowercase() {
            let _ = tokio::fs::remove_file(&part_path).await;
            return Err(format!(
                "El hash SHA-256 de {} no coincide con el manifiesto.",
                item.path
            ));
        }

        tokio::fs::rename(&part_path, dest_path)
            .await
            .map_err(|e| format!("Error instalando {}: {e}", item.path))?;
    }

    emit_progress(
        app,
        UpdateProgressPayload {
            phase: "done".into(),
            current_file: String::new(),
            files_done: total_to_check,
            files_total: total_to_check,
            percent: 100,
            speed_bps: 0,
        },
    );

    Ok(UpdateSummary {
        version: manifest.version,
        checked_files: total_to_check,
        downloaded_files: total_downloads,
        up_to_date: total_downloads == 0,
    })
}
