use serde::Serialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct SampRegistryInfo {
    pub player_name: Option<String>,
    pub gta_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DirValidation {
    pub valid: bool,
    pub has_gta_sa: bool,
    pub has_samp: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LaunchResult {
    pub launched: bool,
    pub command: String,
}

pub fn validate_directory(dir: &str) -> DirValidation {
    if dir.trim().is_empty() {
        return DirValidation {
            valid: false,
            has_gta_sa: false,
            has_samp: false,
        };
    }
    let path = Path::new(dir);
    let has_gta_sa = path.join("gta_sa.exe").exists();
    let has_samp = path.join("samp.exe").exists();
    DirValidation {
        valid: has_gta_sa && has_samp,
        has_gta_sa,
        has_samp,
    }
}

pub fn open_folder(dir: &str) -> Result<(), String> {
    let path = Path::new(dir);
    if !path.exists() {
        return Err("La carpeta indicada no existe.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
        Ok(())
    }
}

#[cfg(target_os = "windows")]
pub fn read_samp_registry() -> SampRegistryInfo {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = match hkcu.open_subkey("Software\\SAMP") {
        Ok(k) => k,
        Err(_) => {
            return SampRegistryInfo {
                player_name: None,
                gta_dir: None,
            }
        }
    };

    let player_name: Option<String> = key.get_value("PlayerName").ok();
    let gta_exe: Option<String> = key.get_value("gta_sa_exe").ok();
    let gta_dir = gta_exe.and_then(|p| {
        Path::new(&p)
            .parent()
            .map(|parent| parent.to_string_lossy().to_string())
    });

    SampRegistryInfo {
        player_name,
        gta_dir,
    }
}

#[cfg(not(target_os = "windows"))]
pub fn read_samp_registry() -> SampRegistryInfo {
    SampRegistryInfo {
        player_name: None,
        gta_dir: None,
    }
}

#[cfg(target_os = "windows")]
fn write_samp_registry(gta_dir: &Path, nickname: &str) -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey("Software\\SAMP")
        .map_err(|e| format!("No se pudo abrir el registro de Windows: {e}"))?;

    let gta_exe = gta_dir.join("gta_sa.exe");
    key.set_value("PlayerName", &nickname)
        .map_err(|e| format!("Error guardando PlayerName: {e}"))?;
    key.set_value("gta_sa_exe", &gta_exe.to_string_lossy().to_string())
        .map_err(|e| format!("Error guardando gta_sa_exe: {e}"))?;
    Ok(())
}

pub fn launch_game(gta_dir: &str, nickname: &str, host: &str, port: u16) -> Result<LaunchResult, String> {
    let dir = Path::new(gta_dir);
    let validation = validate_directory(gta_dir);
    if !validation.has_gta_sa || !validation.has_samp {
        return Err("Falta gta_sa.exe o samp.exe en la carpeta seleccionada.".to_string());
    }

    let nick = nickname.trim();
    if nick.len() < 3 || nick.len() > 24 {
        return Err("El nombre de jugador debe tener entre 3 y 24 caracteres.".to_string());
    }

    let endpoint = format!("{host}:{port}");

    #[cfg(target_os = "windows")]
    {
        write_samp_registry(dir, nick)?;
        let samp_exe = dir.join("samp.exe");
        Command::new(&samp_exe)
            .arg(&endpoint)
            .current_dir(dir)
            .spawn()
            .map_err(|e| format!("Error ejecutando samp.exe: {e}"))?;

        return Ok(LaunchResult {
            launched: true,
            command: format!("{} {endpoint}", samp_exe.display()),
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = dir;
        let _ = nick;
        Err(format!(
            "El lanzamiento directo de SA-MP solo funciona en Windows (comando: samp.exe {endpoint})."
        ))
    }
}
