# TuServidor RP — Launcher SA-MP (Tauri v2)

Base completa y personalizable de un launcher para **SA-MP / open.mp** hecha con **Tauri v2** (interfaz en HTML/CSS/JS + backend ligero en Rust).

## Qué incluye

- **Ventana moderna sin bordes** con barra superior personalizada (arrastrable, minimizar, maximizar, cerrar).
- **100% personalizable desde un solo archivo**: `src/config/launcher.config.js`.
- **Selector de servidores en un clic** con consulta real en vivo mediante **SA-MP UDP Query** (jugadores en línea, máximo, hostname, gamemode y ping).
- **Actualizador y botón "Reparar" con SHA-256**: compara archivos locales contra un `manifest.json` remoto, descarga solo lo que cambió/falta y valida el hash final antes de reemplazar.
- **Paquetes de mods opcionales** (Radar/HUD, Modelos y vehículos propios, Optimización, Efectos).
- **Integración nativa con Windows**: lee y escribe `HKCU\Software\SAMP` (`PlayerName` y `gta_sa_exe`), valida `gta_sa.exe` / `samp.exe` y lanza `samp.exe IP:PUERTO`.
- **Sección de Novedades** cargada desde JSON remoto (`newsUrl`) con respaldo local.
- **Generador de `manifest.json`** incluido (`tools/generate-manifest.mjs`).
- **Compilación automática a `.exe`** vía GitHub Actions (`.github/workflows/build-windows.yml`).

---

## 1. Personalizar tu launcher

1. **Nombre, colores, IPs, URLs y mods:** edita `src/config/launcher.config.js`.
2. **Fondo principal y logo:** reemplaza las imágenes en:
   - `src/assets/hero.jpg` (fondo 16:9)
   - `src/assets/logo.jpg` (logo cuadrado 1:1)
   - `src/assets/news-cars.jpg` (portada destacada de noticias)
3. **Nombre e ícono del `.exe`:** edita `productName`, `identifier` y `title` en `src-tauri/tauri.conf.json`, y reemplaza los íconos en `src-tauri/icons/`.

---

## 2. Probar la interfaz en desarrollo

```bash
npm install
npm run dev
```

Abre `http://localhost:1420` para editar y ver el diseño al instante (incluye modo de vista previa simulado en navegador).

Para abrirlo como ventana real de escritorio con Tauri:

```bash
npm run tauri dev
```

---

## 3. Configurar el auto-updater (`manifest.json`)

Crea una carpeta con los archivos que descargará tu launcher, organizados por categoría (opcional):

```text
archivos-servidor/
├── core/            (se descarga siempre)
├── radar/           (opcional: Radar y HUD)
├── models/          (opcional: Vehículos y skins propios)
├── optimization/    (opcional: Optimización y anti-crash)
└── effects/         (opcional: Efectos gráficos)
```

Genera el `manifest.json` automáticamente:

```bash
npm run manifest -- --dir ./archivos-servidor --base-url https://cdn.tuservidor.com/samp/files --version 1.0.0 --out ./manifest.json
```

Sube la carpeta `archivos-servidor/` y `manifest.json` a tu hosting/VPS/Cloudflare R2 y coloca el enlace en `manifestUrl` dentro de `src/config/launcher.config.js`.

---

## 4. Compilar `launcher.exe` para Windows

### Opción A — En tu PC con Windows
Requisitos: Node.js 20+, Rust (`rustup`) y Visual Studio Build Tools ("Desarrollo de escritorio con C++").

```bash
npm install
npm run tauri build
```

Los instaladores y ejecutables aparecerán en:
- `src-tauri/target/release/bundle/nsis/` (instalador `.exe`)
- `src-tauri/target/release/samp-custom-launcher.exe` (ejecutable directo)

### Opción B — En la nube (GitHub Actions)
Sube el proyecto a un repositorio de GitHub y crea un tag (por ejemplo `v1.0.0`) o ejecuta manualmente el workflow **Compilar Launcher Windows (.exe)** desde la pestaña *Actions*.
