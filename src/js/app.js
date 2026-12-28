import { LAUNCHER_CONFIG } from '../config/launcher.config.js';
import { bridge } from './tauri-bridge.js';

const NICK_REGEX = /^[A-Za-z0-9_.[\]()@$]{3,24}$/;

const state = {
  activeView: 'play',
  selectedServerId: LAUNCHER_CONFIG.servers[0]?.id ?? null,
  busy: false,
  serverStatuses: {},
  dirCheck: { valid: false, has_gta_sa: false, has_samp: false },
  news: LAUNCHER_CONFIG.fallbackNews,
  settings: {
    nickname: '',
    gta_dir: '',
    auto_verify: true,
    accent: LAUNCHER_CONFIG.theme.accent,
    enabled_mods: Object.fromEntries(
      LAUNCHER_CONFIG.modPacks.map((m) => [m.id, m.defaultEnabled])
    ),
  },
};

/* ---------- Utilidades ---------- */
function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

function applyAccent(hex) {
  document.documentElement.style.setProperty('--accent', hex);
  document.documentElement.style.setProperty('--accent-rgb', hexToRgb(hex));
  state.settings.accent = hex;
  document.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.hex === hex);
  });
}

function formatSpeed(bps) {
  if (!bps || bps <= 0) return '';
  if (bps >= 1_048_576) return `${(bps / 1_048_576).toFixed(1)} MB/s`;
  return `${Math.round(bps / 1024)} KB/s`;
}

function showToast(message, type = 'info') {
  const region = $('toast-region');
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3400);
}

function getSelectedServer() {
  return (
    LAUNCHER_CONFIG.servers.find((s) => s.id === state.selectedServerId) ||
    LAUNCHER_CONFIG.servers[0]
  );
}

function getEnabledModCategories() {
  return LAUNCHER_CONFIG.modPacks
    .filter((m) => state.settings.enabled_mods[m.id] !== false)
    .map((m) => m.id);
}

async function persistSettings() {
  await bridge.saveConfig(state.settings);
}

/* ---------- Inicialización de Marca y Enlaces ---------- */
function initBranding() {
  const { brand } = LAUNCHER_CONFIG;
  document.title = brand.windowTitle;
  $('brand-name').textContent = brand.name;
  $('brand-sub').textContent = brand.subtitle;
  $('brand-logo').src = brand.logo;
  $('hero-backdrop').style.backgroundImage = `url("${brand.heroBackground}")`;
  $('settings-version-chip').textContent = `v${brand.version}`;

  const socialStrip = $('social-links');
  socialStrip.innerHTML = '';
  const icons = {
    discord:
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M13.5 3.3A11.4 11.4 0 0 0 10.6 2.4l-.35.7a10.4 10.4 0 0 0-4.5 0l-.35-.7a11.4 11.4 0 0 0-2.9.9C.7 6 .2 8.7.45 11.3a11.6 11.6 0 0 0 3.55 1.8l.75-1.2a7.5 7.5 0 0 1-1.2-.58l.28-.22a8.2 8.2 0 0 0 8.34 0l.28.22a7.5 7.5 0 0 1-1.2.58l.75 1.2a11.6 11.6 0 0 0 3.55-1.8c.3-3.1-.5-5.7-2.05-8zM5.7 9.7c-.7 0-1.25-.63-1.25-1.4s.55-1.4 1.25-1.4 1.25.63 1.25 1.4-.55 1.4-1.25 1.4zm4.6 0c-.7 0-1.25-.63-1.25-1.4s.55-1.4 1.25-1.4 1.25.63 1.25 1.4-.55 1.4-1.25 1.4z"/></svg>',
    web:
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.3"/><path d="M2.4 8h11.2M8 2a9.2 9.2 0 0 1 0 12M8 2a9.2 9.2 0 0 0 0 12" stroke="currentColor" stroke-width="1.2"/></svg>',
    store:
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="M2.5 6.2l1-3.4h9l1 3.4M3 6.2v6.6h10V6.2M6.2 6.2V5a1.8 1.8 0 0 1 3.6 0v1.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  for (const social of LAUNCHER_CONFIG.socials) {
    const btn = document.createElement('button');
    btn.className = 'social-link';
    btn.type = 'button';
    btn.title = social.label;
    btn.innerHTML = `${icons[social.id] || ''}<span>${social.label}</span>`;
    btn.addEventListener('click', () => bridge.openUrl(social.url));
    socialStrip.appendChild(btn);
  }
}

/* ---------- Navegación ---------- */
function switchView(viewId) {
  state.activeView = viewId;
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.view === viewId);
  });
  document.querySelectorAll('.view').forEach((view) => {
    view.classList.toggle('is-active', view.id === `view-${viewId}`);
  });
}

/* ---------- Renderizado de Servidores ---------- */
function renderHero() {
  const srv = getSelectedServer();
  if (!srv) return;
  const status = state.serverStatuses[srv.id];

  $('hero-title').textContent = srv.name;
  $('hero-description').textContent = srv.description;
  $('hero-server-tag').textContent = srv.tag;
  $('hero-mode').textContent = status?.gamemode || srv.mode;
  $('hero-version').textContent = srv.version;

  const dot = $('hero-status-dot');
  dot.classList.remove('is-online', 'is-offline');

  if (!status) {
    $('hero-status-text').textContent = 'Consultando...';
    $('hero-players').textContent = '-- / --';
    $('hero-ping').textContent = '-- ms';
  } else if (status.online) {
    dot.classList.add('is-online');
    $('hero-status-text').textContent = 'EN LÍNEA';
    $('hero-players').textContent = `${status.players} / ${status.max_players}`;
    $('hero-ping').textContent = `${status.ping_ms} ms`;
  } else {
    dot.classList.add('is-offline');
    $('hero-status-text').textContent = 'SIN RESPUESTA';
    $('hero-players').textContent = '0 / --';
    $('hero-ping').textContent = '--';
  }
}

function renderServerPicker() {
  const container = $('server-picker');
  container.innerHTML = '';

  for (const srv of LAUNCHER_CONFIG.servers) {
    const status = state.serverStatuses[srv.id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `picker-card ${srv.id === state.selectedServerId ? 'is-selected' : ''}`;

    const dotClass = !status ? '' : status.online ? 'is-online' : 'is-offline';
    const playersText = !status
      ? '...'
      : status.online
        ? `${status.players}/${status.max_players}`
        : 'Offline';
    const pingText = status?.online ? `${status.ping_ms} ms` : srv.version;

    card.innerHTML = `
      <div class="picker-card-top">
        <span class="picker-name">${escapeHtml(srv.shortName || srv.name)}</span>
        <span class="status-dot ${dotClass}"></span>
      </div>
      <div class="picker-meta">
        <span class="picker-players">${escapeHtml(playersText)}</span>
        <span>${escapeHtml(pingText)}</span>
      </div>
    `;
    card.addEventListener('click', () => {
      state.selectedServerId = srv.id;
      renderHero();
      renderServerPicker();
      renderServersList();
    });
    container.appendChild(card);
  }
}

function renderServersList() {
  const container = $('servers-list');
  container.innerHTML = '';

  for (const srv of LAUNCHER_CONFIG.servers) {
    const status = state.serverStatuses[srv.id];
    const online = status?.online;
    const players = online ? status.players : 0;
    const maxPlayers = online ? Math.max(1, status.max_players) : 1;
    const pct = online ? Math.min(100, Math.round((players / maxPlayers) * 100)) : 0;

    const row = document.createElement('div');
    row.className = `server-row ${srv.id === state.selectedServerId ? 'is-selected' : ''}`;
    row.innerHTML = `
      <div class="srv-info">
        <div class="srv-name-line">
          <span class="status-dot ${!status ? '' : online ? 'is-online' : 'is-offline'}"></span>
          <span class="srv-name">${escapeHtml(srv.name)}</span>
        </div>
        <span class="srv-host">${escapeHtml(status?.hostname || srv.description)}</span>
        <span class="srv-ip">${escapeHtml(srv.ip)}:${escapeHtml(srv.port)} • ${escapeHtml(srv.version)}</span>
      </div>
      <div class="srv-capacity">
        <div class="srv-cap-text">
          <span>${online ? `${players} jugadores` : status ? 'Sin conexión' : 'Consultando'}</span>
          <span>${online ? `/ ${status.max_players}` : ''}</span>
        </div>
        <div class="srv-cap-bar"><span style="width:${pct}%"></span></div>
      </div>
      <div class="srv-ping">${online ? `${status.ping_ms} ms` : '--'}</div>
      <div class="srv-actions">
        <button class="btn-ghost" data-copy="${escapeHtml(srv.ip)}:${escapeHtml(srv.port)}" type="button">Copiar IP</button>
        <button class="btn-row-play" data-select="${escapeHtml(srv.id)}" type="button">Conectar</button>
      </div>
    `;

    row.querySelector('[data-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`${srv.ip}:${srv.port}`);
        showToast(`IP copiada: ${srv.ip}:${srv.port}`, 'success');
      } catch {
        showToast(`${srv.ip}:${srv.port}`, 'info');
      }
    });

    row.querySelector('[data-select]').addEventListener('click', () => {
      state.selectedServerId = srv.id;
      renderHero();
      renderServerPicker();
      renderServersList();
      switchView('play');
      handlePlay();
    });

    container.appendChild(row);
  }
}

async function refreshAllServers() {
  const queries = LAUNCHER_CONFIG.servers.map(async (srv) => {
    try {
      const res = await bridge.queryServer(srv);
      state.serverStatuses[srv.id] = res;
    } catch {
      state.serverStatuses[srv.id] = { online: false };
    }
  });
  await Promise.all(queries);
  renderHero();
  renderServerPicker();
  renderServersList();
}

/* ---------- Novedades ---------- */
function renderNews() {
  const grid = $('news-grid');
  grid.innerHTML = '';
  const items = state.news?.length ? state.news : LAUNCHER_CONFIG.fallbackNews;

  if (items[0]) {
    $('hero-news-title').textContent = items[0].title;
  }

  for (const item of items) {
    const card = document.createElement('article');
    card.className = `news-card ${item.featured ? 'is-featured' : ''}`;
    const safeCover = item.image || LAUNCHER_CONFIG.brand.heroBackground;
    card.innerHTML = `
      <img class="news-cover" src="${escapeHtml(safeCover)}" alt="" />
      <div class="news-body">
        <div>
          <div class="news-meta">
            <span>${escapeHtml(item.category || 'NOVEDAD')}</span>
            <span class="news-date">${escapeHtml(item.date || '')}</span>
          </div>
          <h3 class="news-title">${escapeHtml(item.title)}</h3>
          <p class="news-summary">${escapeHtml(item.summary)}</p>
        </div>
        ${item.url ? `<button class="news-link" type="button">Leer más →</button>` : ''}
      </div>
    `;
    const linkBtn = card.querySelector('.news-link');
    if (linkBtn) {
      linkBtn.addEventListener('click', () => bridge.openUrl(item.url));
    }
    grid.appendChild(card);
  }
}

async function refreshNews() {
  try {
    const remote = await bridge.fetchNews(LAUNCHER_CONFIG.newsUrl);
    if (Array.isArray(remote) && remote.length > 0) {
      state.news = remote;
    } else {
      state.news = LAUNCHER_CONFIG.fallbackNews;
    }
  } catch {
    state.news = LAUNCHER_CONFIG.fallbackNews;
  }
  renderNews();
}

/* ---------- Ajustes ---------- */
function renderSettingsControls() {
  $('input-gta-path').value = state.settings.gta_dir || '';
  $('input-nickname').value = state.settings.nickname || '';
  $('toggle-auto-verify').checked = state.settings.auto_verify !== false;

  const modContainer = $('mod-toggles');
  modContainer.innerHTML = '';
  for (const pack of LAUNCHER_CONFIG.modPacks) {
    const label = document.createElement('label');
    label.className = 'switch-row';
    const checked = state.settings.enabled_mods[pack.id] !== false;
    label.innerHTML = `
      <div>
        <span class="switch-title">${pack.name}</span>
        <span class="switch-sub">${pack.description}</span>
      </div>
      <input type="checkbox" class="switch-input" ${checked ? 'checked' : ''} />
      <span class="switch-ui" aria-hidden="true"></span>
    `;
    label.querySelector('input').addEventListener('change', (e) => {
      state.settings.enabled_mods[pack.id] = e.target.checked;
      persistSettings();
    });
    modContainer.appendChild(label);
  }

  const swatches = $('accent-swatches');
  swatches.innerHTML = '';
  for (const preset of LAUNCHER_CONFIG.accentPresets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn ${state.settings.accent === preset.hex ? 'is-active' : ''}`;
    btn.dataset.hex = preset.hex;
    btn.style.setProperty('--swatch-color', preset.hex);
    btn.innerHTML = `<span class="swatch-dot"></span><span>${preset.label}</span>`;
    btn.addEventListener('click', () => {
      applyAccent(preset.hex);
      persistSettings();
    });
    swatches.appendChild(btn);
  }
}

function renderDirChecks() {
  const gta = $('check-gta-exe');
  const samp = $('check-samp-exe');
  gta.className = `check-item ${state.dirCheck.has_gta_sa ? 'is-ok' : 'is-missing'}`;
  gta.textContent = state.dirCheck.has_gta_sa ? '✓ gta_sa.exe' : '✗ gta_sa.exe no encontrado';

  samp.className = `check-item ${state.dirCheck.has_samp ? 'is-ok' : 'is-missing'}`;
  samp.textContent = state.dirCheck.has_samp ? '✓ samp.exe' : '✗ samp.exe no encontrado';
}

async function revalidateGtaDir() {
  state.dirCheck = await bridge.validateGtaDir(state.settings.gta_dir);
  renderDirChecks();
}

/* ---------- Barra de progreso / Actualizador ---------- */
function setProgressUI({ phase, detail, percent = 100, indeterminate = false }) {
  $('status-phase').textContent = phase;
  $('status-detail').textContent = detail;
  const fill = $('progress-fill');
  fill.classList.toggle('is-indeterminate', indeterminate);
  if (!indeterminate) {
    fill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  }
}

function setBusy(busy, label = 'JUGAR') {
  state.busy = busy;
  $('btn-play').disabled = busy;
  $('btn-verify').disabled = busy;
  $('btn-settings-verify').disabled = busy;
  $('btn-play-label').textContent = label;
}

function handleProgressEvent(payload) {
  if (!payload) return;
  if (payload.phase === 'fetching_manifest') {
    setProgressUI({
      phase: 'Buscando actualizaciones...',
      detail: 'Conectando',
      indeterminate: true,
    });
    return;
  }
  if (payload.phase === 'checking') {
    setProgressUI({
      phase: `Verificando ${payload.current_file || 'archivos'}`,
      detail: `${payload.files_done}/${payload.files_total}`,
      percent: payload.percent ?? 0,
    });
    return;
  }
  if (payload.phase === 'downloading') {
    const speed = formatSpeed(payload.speed_bps);
    setProgressUI({
      phase: `Descargando ${payload.current_file || 'archivo'}`,
      detail: `${payload.percent ?? 0}%${speed ? ` · ${speed}` : ''}`,
      percent: payload.percent ?? 0,
    });
    return;
  }
  if (payload.phase === 'done') {
    setProgressUI({
      phase: 'Listo para conectar',
      detail: 'Archivos verificados',
      percent: 100,
    });
  }
}

async function runVerify({ silentIfEmptyUrl = false } = {}) {
  if (!LAUNCHER_CONFIG.manifestUrl) {
    if (!silentIfEmptyUrl) {
      showToast('Configura manifestUrl en src/config/launcher.config.js', 'info');
    }
    return true;
  }
  if (!state.settings.gta_dir) {
    switchView('settings');
    showToast('Primero selecciona tu carpeta de GTA San Andreas', 'error');
    return false;
  }

  setBusy(true, 'VERIFICANDO...');
  setProgressUI({
    phase: 'Comprobando manifiesto...',
    detail: 'SHA-256',
    indeterminate: true,
  });

  try {
    const res = await bridge.verifyAndUpdate({
      manifestUrl: LAUNCHER_CONFIG.manifestUrl,
      gtaDir: state.settings.gta_dir,
      enabledCategories: getEnabledModCategories(),
      onSimulatedProgress: handleProgressEvent,
    });
    setProgressUI({
      phase: 'Listo para conectar',
      detail: res.downloaded_files
        ? `${res.downloaded_files} archivo(s) actualizados`
        : 'Todo al día',
      percent: 100,
    });
    if (!silentIfEmptyUrl) {
      showToast(
        res.downloaded_files
          ? `Actualización completada (${res.downloaded_files} archivos)`
          : `Todo verificado (${res.checked_files} archivos al día)`,
        'success'
      );
    }
    await revalidateGtaDir();
    return true;
  } catch (err) {
    setProgressUI({
      phase: 'No se pudo verificar el manifiesto',
      detail: 'Revisa la URL o conexión',
      percent: 0,
    });
    showToast(`Error de verificación: ${String(err)}`, 'error');
    return false;
  } finally {
    setBusy(false, 'JUGAR');
  }
}

async function handlePlay() {
  if (state.busy) return;
  const nickname = $('input-nickname').value.trim();
  if (!NICK_REGEX.test(nickname)) {
    $('input-nickname').focus();
    showToast('El nombre debe tener entre 3 y 24 caracteres válidos (ej. Carlos_Mendez)', 'error');
    return;
  }

  state.settings.nickname = nickname;
  await persistSettings();

  if (!state.settings.gta_dir) {
    switchView('settings');
    showToast('Selecciona tu carpeta de GTA San Andreas en Ajustes', 'error');
    return;
  }

  if (state.settings.auto_verify && LAUNCHER_CONFIG.manifestUrl) {
    const ok = await runVerify({ silentIfEmptyUrl: true });
    if (!ok && bridge.isTauri) return;
  }

  const srv = getSelectedServer();
  if (!srv) return;

  setBusy(true, 'INICIANDO...');
  setProgressUI({
    phase: `Conectando a ${srv.name}`,
    detail: `${srv.ip}:${srv.port}`,
    indeterminate: true,
  });

  try {
    const res = await bridge.launchSamp({
      gtaDir: state.settings.gta_dir,
      nickname,
      host: srv.ip,
      port: srv.port,
    });
    setProgressUI({
      phase: 'Juego iniciado',
      detail: `${srv.name} · ${nickname}`,
      percent: 100,
    });
    showToast(
      bridge.isTauri
        ? `Conectando a ${srv.name} como ${nickname}...`
        : `Vista previa: ejecutaría ${res.command}`,
      'success'
    );
  } catch (err) {
    setProgressUI({
      phase: 'Error al iniciar SA-MP',
      detail: 'Verifica gta_sa.exe y samp.exe',
      percent: 0,
    });
    showToast(String(err), 'error');
  } finally {
    setBusy(false, 'JUGAR');
  }
}

/* ---------- Eventos ---------- */
function bindEvents() {
  $('win-min').addEventListener('click', () => bridge.minimize());
  $('win-max').addEventListener('click', () => bridge.toggleMaximize());
  $('win-close').addEventListener('click', () => bridge.close());

  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  $('hero-news-peek').addEventListener('click', () => switchView('news'));
  $('btn-refresh-hero').addEventListener('click', refreshAllServers);
  $('btn-refresh-servers').addEventListener('click', refreshAllServers);
  $('btn-refresh-news').addEventListener('click', refreshNews);

  $('input-nickname').addEventListener('change', (e) => {
    state.settings.nickname = e.target.value.trim();
    persistSettings();
  });

  $('input-gta-path').addEventListener('change', async (e) => {
    state.settings.gta_dir = e.target.value.trim();
    await persistSettings();
    await revalidateGtaDir();
  });

  $('btn-browse-gta').addEventListener('click', async () => {
    const picked = await bridge.pickFolder(state.settings.gta_dir);
    if (picked) {
      state.settings.gta_dir = picked;
      $('input-gta-path').value = picked;
      await persistSettings();
      await revalidateGtaDir();
    }
  });

  $('btn-autodetect').addEventListener('click', async () => {
    const reg = await bridge.detectSampRegistry();
    if (reg?.gta_dir) {
      state.settings.gta_dir = reg.gta_dir;
      $('input-gta-path').value = reg.gta_dir;
      if (reg.player_name && !state.settings.nickname) {
        state.settings.nickname = reg.player_name;
        $('input-nickname').value = reg.player_name;
      }
      await persistSettings();
      await revalidateGtaDir();
      showToast('Ruta detectada desde el registro de SA-MP', 'success');
    } else {
      showToast('No se encontró una instalación previa en el registro', 'info');
    }
  });

  $('btn-open-folder').addEventListener('click', async () => {
    const opened = await bridge.openFolder(state.settings.gta_dir);
    if (!opened) {
      showToast('Disponible al ejecutar el launcher compilado (.exe)', 'info');
    }
  });

  $('toggle-auto-verify').addEventListener('change', (e) => {
    state.settings.auto_verify = e.target.checked;
    persistSettings();
  });

  $('btn-verify').addEventListener('click', () => runVerify({ silentIfEmptyUrl: false }));
  $('btn-settings-verify').addEventListener('click', () => {
    switchView('play');
    runVerify({ silentIfEmptyUrl: false });
  });

  $('btn-reset-settings').addEventListener('click', async () => {
    state.settings.auto_verify = true;
    state.settings.accent = LAUNCHER_CONFIG.theme.accent;
    state.settings.enabled_mods = Object.fromEntries(
      LAUNCHER_CONFIG.modPacks.map((m) => [m.id, m.defaultEnabled])
    );
    applyAccent(state.settings.accent);
    renderSettingsControls();
    await persistSettings();
    showToast('Ajustes restablecidos a los valores por defecto', 'success');
  });

  $('btn-play').addEventListener('click', handlePlay);
}

/* ---------- Arranque ---------- */
async function bootstrap() {
  initBranding();
  bindEvents();

  const saved = await bridge.loadConfig();
  if (saved) {
    state.settings = {
      ...state.settings,
      ...saved,
      enabled_mods: {
        ...state.settings.enabled_mods,
        ...(saved.enabled_mods || {}),
      },
    };
  } else {
    const reg = await bridge.detectSampRegistry().catch(() => null);
    if (reg?.player_name) state.settings.nickname = reg.player_name;
    if (reg?.gta_dir) state.settings.gta_dir = reg.gta_dir;
  }

  applyAccent(state.settings.accent || LAUNCHER_CONFIG.theme.accent);
  renderSettingsControls();
  renderHero();
  renderServerPicker();
  renderServersList();
  renderNews();

  await bridge.onUpdateProgress(handleProgressEvent);
  await revalidateGtaDir();
  refreshAllServers();
  refreshNews();

  // Refresco periódico de jugadores cada 30 segundos
  setInterval(refreshAllServers, 30_000);
}

bootstrap();
