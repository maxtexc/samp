/**
 * ============================================================================
 *  CONFIGURACIÓN PRINCIPAL DEL LAUNCHER (EDITA SOLO ESTE ARCHIVO PARA TU SV)
 * ============================================================================
 *  Cambia el nombre, colores, servidores, URLs de manifiesto/noticias y mods.
 *  Para cambiar las imágenes, reemplaza los archivos en: src/assets/
 */

import heroImage from '../assets/hero.jpg';
import logoImage from '../assets/logo.jpg';
import newsCarsImage from '../assets/news-cars.jpg';

export const LAUNCHER_CONFIG = {
  // Identidad de tu comunidad
  brand: {
    name: 'TU SERVIDOR',
    subtitle: 'ROLEPLAY',
    windowTitle: 'TuServidor RP — Launcher',
    version: '1.0.0',
    logo: logoImage,
    heroBackground: heroImage,
  },

  // Paleta de acento inicial (el usuario también puede probar otros en Ajustes)
  theme: {
    accent: '#f97316', // Naranja coral estilo atardecer
    accentSoft: 'rgba(249, 115, 22, 0.16)',
    accentGlow: 'rgba(249, 115, 22, 0.35)',
  },

  // Swatches disponibles en Ajustes > Personalización de color
  accentPresets: [
    { id: 'coral', label: 'Coral', hex: '#f97316' },
    { id: 'amber', label: 'Ámbar', hex: '#eab308' },
    { id: 'crimson', label: 'Carmesí', hex: '#ef4444' },
    { id: 'emerald', label: 'Esmeralda', hex: '#10b981' },
    { id: 'sky', label: 'Cielo', hex: '#0ea5e9' },
  ],

  // URL de tu manifest.json (generado con: npm run manifest)
  // Déjalo vacío "" para omitir la descarga remota mientras pruebas el diseño
  manifestUrl: 'https://cdn.tuservidor.com/samp/manifest.json',

  // URL remota de noticias en formato JSON (opcional)
  newsUrl: 'https://cdn.tuservidor.com/samp/news.json',

  // Enlaces rápidos en la barra superior
  socials: [
    { id: 'discord', label: 'Discord', url: 'https://discord.gg/tuinvitacion' },
    { id: 'web', label: 'Web', url: 'https://tuservidor.com' },
    { id: 'store', label: 'Tienda', url: 'https://tienda.tuservidor.com' },
  ],

  // Lista de servidores (puedes agregar o quitar los que necesites)
  servers: [
    {
      id: 's1',
      name: 'TuServidor #1',
      shortName: 'Servidor 1',
      tag: 'ROLEPLAY • LS / SF / LV',
      description:
        'Ciudad principal con economía equilibrada, facciones oficiales, radar personalizado y vehículos exclusivos.',
      ip: 's1.tuservidor.com',
      port: 7777,
      mode: 'Roleplay ES',
      version: '0.3.7-R2',
      fallbackPlayers: 342,
      fallbackMaxPlayers: 500,
      fallbackPing: 46,
    },
    {
      id: 's2',
      name: 'TuServidor #2',
      shortName: 'Servidor 2',
      tag: 'ROLEPLAY • NUEVA CIUDAD',
      description:
        'Servidor secundario optimizado para empezar tu historia desde cero con bonificaciones de apertura.',
      ip: 's2.tuservidor.com',
      port: 7777,
      mode: 'Roleplay ES',
      version: '0.3.7-R2',
      fallbackPlayers: 184,
      fallbackMaxPlayers: 400,
      fallbackPing: 54,
    },
    {
      id: 's3',
      name: 'TuServidor #3',
      shortName: 'Prácticas / DM',
      tag: 'ARENA • ENTRENAMIENTO',
      description:
        'Entrena puntería, organiza torneos de bandas y prueba las nuevas armas sin perder progreso en rol.',
      ip: 's3.tuservidor.com',
      port: 7777,
      mode: 'DM / Arena',
      version: '0.3.DL',
      fallbackPlayers: 67,
      fallbackMaxPlayers: 200,
      fallbackPing: 39,
    },
  ],

  // Paquetes de mods opcionales (coinciden con el campo "category" en manifest.json)
  // Los archivos con category: "core" (o sin category) se descargan siempre.
  modPacks: [
    {
      id: 'radar',
      name: 'Radar y HUD personalizado',
      description: 'Mapa minimalista, iconos HD y mira renovada.',
      defaultEnabled: true,
    },
    {
      id: 'models',
      name: 'Vehículos y skins propios',
      description: 'Modelos exclusivos sin afectar la estabilidad.',
      defaultEnabled: true,
    },
    {
      id: 'optimization',
      name: 'Optimización y anti-crash',
      description: 'Ajustes de memoria y fluidez para PCs humildes.',
      defaultEnabled: true,
    },
    {
      id: 'effects',
      name: 'Efectos gráficos mejorados',
      description: 'Texturas de noche, reflejos y partículas suaves.',
      defaultEnabled: false,
    },
  ],

  // Noticias locales de respaldo (se muestran si no hay newsUrl configurada o falla la red)
  fallbackNews: [
    {
      id: 'n1',
      featured: true,
      category: 'ACTUALIZACIÓN 2.4',
      date: '27 Dic 2026',
      title: 'Nuevos vehículos deportivos y sistema de garaje subterráneo',
      summary:
        'Añadimos 12 vehículos exclusivos para usuarios del launcher, mejoras en física de conducción y soporte completo para reparación rápida desde el panel de ajustes.',
      image: newsCarsImage,
      url: 'https://tuservidor.com/novedades/2-4',
    },
    {
      id: 'n2',
      featured: false,
      category: 'LAUNCHER',
      date: '20 Dic 2026',
      title: 'Verificación SHA-256 instantánea al iniciar',
      summary:
        'Ahora el launcher solo descarga los archivos modificados en lugar del paquete completo, reduciendo el tiempo de actualización en un 85%.',
      image: heroImage,
      url: 'https://tuservidor.com/novedades/updater',
    },
    {
      id: 'n3',
      featured: false,
      category: 'EVENTO',
      date: '15 Dic 2026',
      title: 'Doble experiencia y premios por racha de conexión',
      summary:
        'Conéctate durante el fin de semana a Servidor #1 o #2 para obtener multiplicador x2 en trabajos legales y sorteos en Discord.',
      image: newsCarsImage,
      url: 'https://discord.gg/tuinvitacion',
    },
  ],
};
