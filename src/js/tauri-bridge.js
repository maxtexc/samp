/**
 * Puente entre el frontend y el backend Rust de Tauri v2.
 * Si abres la interfaz en un navegador normal (sin Tauri), activa un modo
 * de vista previa interactiva para que puedas probar el diseño al instante.
 */

const isTauriEnv = () =>
  typeof window !== 'undefined' &&
  (Boolean(window.__TAURI_INTERNALS__) || Boolean(window.__TAURI__));

async function invokeTauri(cmd, args = {}) {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(cmd, args);
}

async function getAppWindow() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow();
}

export const bridge = {
  isTauri: isTauriEnv(),

  async minimize() {
    if (!isTauriEnv()) return;
    const win = await getAppWindow();
    await win.minimize();
  },

  async toggleMaximize() {
    if (!isTauriEnv()) return;
    const win = await getAppWindow();
    await win.toggleMaximize();
  },

  async close() {
    if (!isTauriEnv()) return;
    const win = await getAppWindow();
    await win.close();
  },

  async openUrl(url) {
    if (isTauriEnv()) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      return openUrl(url);
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  async openFolder(path) {
    if (!path) return false;
    if (isTauriEnv()) {
      await invokeTauri('open_game_folder', { path });
      return true;
    }
    return false;
  },

  async pickFolder(defaultPath) {
    if (isTauriEnv()) {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Selecciona tu carpeta de GTA San Andreas',
        defaultPath: defaultPath || undefined,
      });
      return typeof selected === 'string' ? selected : null;
    }
    return 'C:\\Juegos\\GTA San Andreas';
  },

  async loadConfig() {
    if (isTauriEnv()) {
      return invokeTauri('load_local_config');
    }
    try {
      const raw = localStorage.getItem('samp_launcher_preview_cfg');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async saveConfig(config) {
    if (isTauriEnv()) {
      return invokeTauri('save_local_config', { config });
    }
    try {
      localStorage.setItem('samp_launcher_preview_cfg', JSON.stringify(config));
    } catch {
      // Ignorar errores de almacenamiento en vista previa
    }
  },

  async detectSampRegistry() {
    if (isTauriEnv()) {
      return invokeTauri('get_samp_registry');
    }
    return {
      player_name: 'Jugador_RP',
      gta_dir: 'C:\\Juegos\\GTA San Andreas',
    };
  },

  async validateGtaDir(path) {
    if (isTauriEnv()) {
      return invokeTauri('validate_gta_dir', { path });
    }
    const ok = Boolean(path && path.trim().length > 3);
    return { valid: ok, has_gta_sa: ok, has_samp: ok };
  },

  async queryServer(server) {
    if (isTauriEnv()) {
      return invokeTauri('query_samp_server', {
        host: server.ip,
        port: server.port,
      });
    }
    // Simulación realista en navegador
    await new Promise((r) => setTimeout(r, 180 + Math.random() * 240));
    const jitter = Math.floor(Math.random() * 11) - 5;
    return {
      online: true,
      passworded: false,
      players: Math.max(0, (server.fallbackPlayers ?? 120) + jitter),
      max_players: server.fallbackMaxPlayers ?? 500,
      hostname: `${server.name} | ${server.tag}`,
      gamemode: server.mode,
      language: 'Español',
      ping_ms: Math.max(18, (server.fallbackPing ?? 45) + Math.floor(Math.random() * 8 - 4)),
    };
  },

  async fetchNews(newsUrl) {
    if (!newsUrl) return null;
    if (isTauriEnv()) {
      return invokeTauri('fetch_remote_json', { url: newsUrl });
    }
    return null;
  },

  async onUpdateProgress(callback) {
    if (isTauriEnv()) {
      const { listen } = await import('@tauri-apps/api/event');
      return listen('update-progress', (event) => callback(event.payload));
    }
    return () => {};
  },

  async verifyAndUpdate({ manifestUrl, gtaDir, enabledCategories, onSimulatedProgress }) {
    if (isTauriEnv()) {
      return invokeTauri('verify_and_update', {
        manifestUrl,
        gtaDir,
        enabledCategories,
      });
    }
    // Simulación visual paso a paso en navegador
    const files = [
      'modloader/radar/hud.txd',
      'modloader/radar/radar.asi',
      'models/custom_vehicles.img',
      'models/custom_skins.txd',
      'scripts/anticrash.asi',
    ];
    for (let i = 0; i < files.length; i++) {
      onSimulatedProgress?.({
        phase: 'checking',
        current_file: files[i],
        files_done: i + 1,
        files_total: files.length,
        percent: Math.round(((i + 1) / files.length) * 45),
        speed_bps: 0,
      });
      await new Promise((r) => setTimeout(r, 170));
    }
    for (let i = 0; i < 2; i++) {
      for (let p = 1; p <= 4; p++) {
        const pct = 45 + Math.round(((i * 4 + p) / 8) * 55);
        onSimulatedProgress?.({
          phase: 'downloading',
          current_file: files[i + 2],
          files_done: i + 1,
          files_total: 2,
          percent: pct,
          speed_bps: 8_400_000 + Math.floor(Math.random() * 2_200_000),
        });
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    return {
      version: '2.4.0',
      checked_files: files.length,
      downloaded_files: 2,
      up_to_date: false,
    };
  },

  async launchSamp({ gtaDir, nickname, host, port }) {
    if (isTauriEnv()) {
      return invokeTauri('launch_samp', {
        gtaDir,
        nickname,
        host,
        port,
      });
    }
    await new Promise((r) => setTimeout(r, 450));
    return { launched: true, command: `samp.exe ${host}:${port} (vista previa)` };
  },
};
