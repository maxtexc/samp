#!/usr/bin/env node
/**
 * Generador automático de manifest.json con hashes SHA-256 para tu launcher SA-MP.
 *
 * Uso:
 *   npm run manifest -- --dir ./archivos-servidor --base-url https://cdn.tuservidor.com/samp/files --version 1.0.0
 *
 * Estructura recomendada de carpetas dentro de --dir:
 *   archivos-servidor/
 *     core/          -> se descarga siempre (ej. core/samp.dll o core/modloader.asi)
 *     radar/         -> opcional si el jugador activa "Radar y HUD personalizado"
 *     models/        -> opcional si activa "Vehículos y skins propios"
 *     optimization/  -> opcional si activa "Optimización y anti-crash"
 *     effects/       -> opcional si activa "Efectos gráficos mejorados"
 *
 * También puedes omitir subcarpetas de categoría y dejar archivos sueltos (se marcan como "core").
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KNOWN_CATEGORIES = new Set(['core', 'radar', 'models', 'optimization', 'effects']);

function parseArgs(argv) {
  const args = {
    dir: './server-files',
    baseUrl: 'https://cdn.tuservidor.com/samp/files',
    version: '1.0.0',
    out: './manifest.json',
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key === '--dir' && next) {
      args.dir = next;
      i++;
    } else if (key === '--base-url' && next) {
      args.baseUrl = next.replace(/\/+$/, '');
      i++;
    } else if (key === '--version' && next) {
      args.version = next;
      i++;
    } else if (key === '--out' && next) {
      args.out = next;
      i++;
    }
  }
  return args;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return { sha256: hash.digest('hex'), size: data.length };
}

function walk(dir, rootDir, list = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, rootDir, list);
    } else if (entry.isFile()) {
      list.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return list;
}

const args = parseArgs(process.argv.slice(2));
const resolvedDir = path.resolve(args.dir);

if (!fs.existsSync(resolvedDir)) {
  console.error(`Error: la carpeta "${resolvedDir}" no existe.`);
  console.error('Crea la carpeta y coloca tus archivos dentro, o indica --dir <ruta>.');
  process.exit(1);
}

const relFiles = walk(resolvedDir, resolvedDir).sort();
const files = relFiles.map((relPath) => {
  const fullPath = path.join(resolvedDir, relPath);
  const { sha256, size } = sha256File(fullPath);
  const firstSegment = relPath.split('/')[0];
  const category = KNOWN_CATEGORIES.has(firstSegment) ? firstSegment : 'core';
  const targetPath = KNOWN_CATEGORIES.has(firstSegment)
    ? relPath.split('/').slice(1).join('/')
    : relPath;
  const encodedUrlPath = relPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  return {
    path: targetPath,
    url: `${args.baseUrl}/${encodedUrlPath}`,
    sha256,
    size,
    category,
  };
});

const manifest = {
  version: args.version,
  generatedAt: new Date().toISOString(),
  files,
};

fs.writeFileSync(path.resolve(args.out), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Listo: ${args.out} generado con ${files.length} archivo(s) (versión ${args.version}).`);
