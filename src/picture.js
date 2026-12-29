// -----------------------------------------------------------------------------
// The widget picture: the diagram (panels, house, Urban Solar virtual battery,
// dots moving along the active flows) on the left, six readings on the right,
// in the 16:9 frame the Gladys core gives an image. Drawn as three layers, so
// that only the dots are drawn again for each frame (see render.js).
// Pure: flows in, SVG out. Text uses the bundled fonts (fonts/, OFL).
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

export const SIZE = { width: 1280, height: 720 };

/** Each theme paints its own background: readable whatever the Gladys theme is. */
export const THEMES = {
  dark: {
    bg: ['#1b2740', '#111827'],
    disc: '#22304a',
    discEdge: '#33445f',
    tile: '#1f2b43',
    tileEdge: '#2e3d58',
    ink: '#f3f6fb',
    muted: '#a9b7cb',
    track: '#31415c',
    sun: '#ffb938',
    sunText: '#ffca66',
    home: '#35cfa9',
    homeText: '#5fe0c0',
    store: '#a78bfa',
    storeText: '#c0acff',
    pill: '#172136',
    wall: '#e9f1f7',
    shadow: 0.35,
    tint: 0.18,
  },
  light: {
    bg: ['#fbfcff', '#e9eefa'],
    disc: '#ffffff',
    discEdge: '#dbe3f1',
    tile: '#ffffff',
    tileEdge: '#dfe6f2',
    ink: '#16233a',
    muted: '#54637a',
    track: '#d5ddeb',
    sun: '#f59f0b',
    sunText: '#9a5b00',
    home: '#10a37f',
    homeText: '#0a7259',
    store: '#7c5ce6',
    storeText: '#5b3cc4',
    pill: '#ffffff',
    wall: '#f4f8fb',
    shadow: 0.13,
    tint: 0.13,
  },
};

const FONT = {
  display: "'Bricolage Grotesque 36pt', 'IBM Plex Sans Medium', sans-serif",
  body: "'IBM Plex Sans Medium', sans-serif",
};

/** The dots along an active flow: one every DOT_PERIOD px. */
export const DOT_PERIOD = 34;
export const FRAMES = 24;
export const FRAME_MS = 50;

/**
 * Whole periods moved per loop, so that the loop joins seamlessly: faster with
 * the power, and well under half a period per frame (beyond, it looks reversed).
 */
export const periodsPerLoop = (w) => (w < 5 ? 0 : Math.min(5, 1 + Math.round(w / 1200)));

const dotOf = (w) => Math.min(12, 7 + w / 800);

const fmtW = (w) => `${Math.round(w).toLocaleString('fr-FR').replace(/ | /g, ' ')} W`;
const fmtKwh = (k) =>
  `${k.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace(/ | /g, ' ')} kWh`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What the picture shows, as text: its key changes when any of it changes. */
export function labelsOf(f, { now = new Date(), timeZone = 'Europe/Paris' } = {}) {
  return {
    sun: fmtW(f.production),
    home: fmtW(f.consumption),
    battery: f.remaining === null ? '—' : fmtKwh(f.remaining),
    sh: f.solarToHome >= 5 ? fmtW(f.solarToHome) : '',
    sb: f.charge >= 5 ? fmtW(f.charge) : '',
    bh: f.discharge >= 5 ? fmtW(f.discharge) : '',
    production: fmtW(f.production),
    consumption: fmtW(f.consumption),
    // Two cards, no sign: what goes to the virtual battery, what the house takes from it.
    injection: fmtW(f.charge),
    fromBattery: fmtW(f.discharge),
    auto: f.selfConsumption === null ? '—' : `${f.selfConsumption} %`,
    time: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }),
  };
}

export function pictureKey(f, theme, labels) {
  const sig = JSON.stringify([theme, labels, f.solarToHome, f.charge, f.discharge]);
  return `flux2-${createHash('sha1').update(sig).digest('hex').slice(0, 16)}`;
}

/** Production is nil and the clock says evening or early morning. */
export function isNight(f, labels) {
  const hour = Number.parseInt(labels.time, 10);
  return f.production < 5 && (hour < 9 || hour >= 17);
}

// The three nodes of the diagram, and the flows between them. `box`: what the
// moving dots of a flow can touch, on multiples of 8 (whole, even output pixels).
const PANELS = { x: 415, y: 176 };
const HOME = { x: 175, y: 494 };
const BATTERY = { x: 655, y: 494 };
const R = 86;

function flowsToDraw(f, L, c) {
  return [
    { d: 'M344 224 C 262 276, 204 322, 187 408', w: f.solarToHome, color: c.sun, ink: c.sunText, text: L.sh, at: [246, 302], box: [168, 208, 192, 216] },
    { d: 'M486 224 C 568 276, 626 322, 643 408', w: f.charge, color: c.sun, ink: c.sunText, text: L.sb, at: [584, 302], box: [472, 208, 192, 216] },
    { d: 'M569 494 L 261 494', w: f.discharge, color: c.store, ink: c.storeText, text: L.bh, at: [415, 494], box: [248, 472, 336, 48] },
  ];
}

const svg = (box, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}"><defs>${defs}</defs>${body}</svg>`;
const FULL = [0, 0, SIZE.width, SIZE.height];

/** What the moving dots cover, as one box; null when nothing moves. */
export function movingBox(f) {
  const boxes = flowsToDraw(f, {}, THEMES.dark).filter((x) => x.w >= 5).map((x) => x.box);
  if (boxes.length === 0) {
    return null;
  }
  const x0 = Math.min(...boxes.map((b) => b[0]));
  const y0 = Math.min(...boxes.map((b) => b[1]));
  return [
    x0,
    y0,
    Math.max(...boxes.map((b) => b[0] + b[2])) - x0,
    Math.max(...boxes.map((b) => b[1] + b[3])) - y0,
  ];
}

/** Bottom layer: background and tracks. */
export function backgroundSvg(f, { theme, labels, box = FULL }) {
  const c = THEMES[theme] ?? THEMES.dark;
  const defs = `<linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="900" y2="720"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient>
<radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="${PANELS.x}" cy="${PANELS.y}" r="330"><stop offset="0" stop-color="${c.sun}" stop-opacity="0.15"/><stop offset="1" stop-color="${c.sun}" stop-opacity="0"/></radialGradient>`;
  const tracks = flowsToDraw(f, labels, c)
    .map((x) => {
      const track = `<path d="${x.d}" fill="none" stroke="${c.track}" stroke-width="${x.w >= 5 ? 20 : 8}" stroke-linecap="round"/>`;
      return x.w >= 5
        ? `${track}<path d="${x.d}" fill="none" stroke="${x.color}" stroke-opacity="0.28" stroke-width="20" stroke-linecap="round"/>`
        : track;
    })
    .join('');
  const halo = f.production >= 5 ? '<rect width="1280" height="720" fill="url(#halo)"/>' : '';
  return svg(box, `<rect width="1280" height="720" fill="url(#bg)"/>${halo}${tracks}`, defs);
}

/** Middle layer: the moving dots at `phase` in [0, 1). */
export function dotsSvg(f, { theme, labels, phase, box = FULL }) {
  const c = THEMES[theme] ?? THEMES.dark;
  const dots = flowsToDraw(f, labels, c)
    .filter((x) => x.w >= 5)
    .map((x) => {
      const offset = -(phase * periodsPerLoop(x.w) * DOT_PERIOD);
      return `<path d="${x.d}" fill="none" stroke="${x.color}" stroke-width="${dotOf(x.w).toFixed(2)}" stroke-linecap="round" stroke-dasharray="0.1 ${DOT_PERIOD - 0.1}" stroke-dashoffset="${offset.toFixed(2)}"/>`;
    })
    .join('');
  return svg(box, dots);
}

const text = (x, y, size, fill, s, { anchor = 'middle', font = FONT.body } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${font}" font-size="${size}" fill="${fill}">${esc(s)}</text>`;

function sunOrMoon(c, night, producing) {
  if (night) {
    return `<path d="M44 -58 a19 19 0 1 0 17 27 a15 15 0 0 1 -17 -27 Z" fill="#c9d6ee" stroke="#8fa3c6" stroke-width="1.5" stroke-linejoin="round"/>`;
  }
  const rays = Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="-21" x2="0" y2="-28" transform="rotate(${i * 45})"/>`).join('');
  return `<g transform="translate(38 -38)" opacity="${producing ? 1 : 0.45}"><circle r="15" fill="${c.sun}"/>${producing ? `<g stroke="${c.sun}" stroke-width="4" stroke-linecap="round">${rays}</g>` : ''}</g>`;
}

const PANEL_ICON = `<path d="M0 28 V46 M-20 47 H20" stroke="#8a9ab3" stroke-width="6" stroke-linecap="round"/>
<path d="M-54 30 L-38 -20 H38 L54 30 Z" fill="url(#cells)" stroke="#dce7f7" stroke-width="4" stroke-linejoin="round"/>
<path d="M-19 -20 L-27 30 M0 -20 V30 M19 -20 L27 30 M-43.5 -4 H43.5 M-49 13 H49" stroke="#a9c6f5" stroke-width="2"/>`;

const homeIcon = (c, night) => {
  const pane = night ? '#ffcf5c' : '#9fd0ee';
  return `<rect x="22" y="-42" width="12" height="26" fill="${c.home}"/>
<path d="M-38 -6 L0 -38 L38 -6 V42 H-38 Z" fill="${c.wall}" stroke="#b9c7d6" stroke-width="2"/>
<path d="M-50 0 L0 -43 L50 0" fill="none" stroke="${c.home}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M-9 42 V20 a4 4 0 0 1 4 -4 H5 a4 4 0 0 1 4 4 V42 Z" fill="${c.home}"/>
<rect x="-31" y="8" width="15" height="15" rx="2.5" fill="${pane}"/><rect x="16" y="8" width="15" height="15" rx="2.5" fill="${pane}"/>`;
};

// A virtual battery has no capacity: the bars are a drawing, not a level.
const batteryIcon = (c) => `<rect x="-13" y="-51" width="26" height="12" rx="4" fill="${c.store}"/>
<rect x="-32" y="-42" width="64" height="88" rx="13" fill="${c.disc}" stroke="${c.store}" stroke-width="6"/>
<g fill="${c.store}"><rect x="-22" y="-32" width="44" height="20" rx="5" opacity="0.45"/><rect x="-22" y="-8" width="44" height="20" rx="5" opacity="0.7"/><rect x="-22" y="16" width="44" height="20" rx="5"/></g>
<path d="M5 -25 L-15 6 H-2 L-6 29 L15 -3 H2 Z" fill="#ffffff" stroke="${c.storeText === '#5b3cc4' ? '#5b3cc4' : '#5a43b0'}" stroke-width="2.5" stroke-linejoin="round"/>`;

// 24 x 24 line icons of the tiles.
const GLYPH = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  home: '<path d="M3.5 11.5L12 4l8.500 7.500M6 9.800V20h12V9.800M10 20v-5.500h4V20"/>',
  inject: '<path d="M12 3v11M7.500 9.500L12 14l4.500-4.500M4 16v4h16v-4"/>',
  draw: '<path d="M12 14V3M7.500 7.500L12 3l4.500 4.500M4 16v4h16v-4"/>',
  auto: '<path d="M19.500 9A8 8 0 0 0 5 7.500M4.500 4v4h4M4.500 15A8 8 0 0 0 19 16.500M19.500 20v-4h-4"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2.500"/><path d="M22 10.500v3M7 10.500v3M11 10.500v3M15 10.500v3"/>',
};

/** Top layer: the nodes, the watts on the flows and the six readings. */
export function foregroundSvg(f, { theme, labels: L, box = FULL }) {
  const c = THEMES[theme] ?? THEMES.dark;
  const night = isNight(f, L);
  const defs = `<radialGradient id="soft"><stop offset="0.72" stop-color="#0b1730" stop-opacity="${c.shadow}"/><stop offset="1" stop-color="#0b1730" stop-opacity="0"/></radialGradient>
<linearGradient id="cells" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f7be0"/><stop offset="1" stop-color="#1c3f86"/></linearGradient>`;

  const node = (at, color, active, icon) => `<g transform="translate(${at.x} ${at.y})">
  <circle cy="9" r="${R + 18}" fill="url(#soft)"/>
  <circle r="${R - 2}" fill="${c.disc}" stroke="${active ? color : c.discEdge}" stroke-width="4"/>
  ${icon}
</g>`;
  const nodes = [
    node(PANELS, c.sun, f.production >= 5, `<g transform="translate(-2 6)">${sunOrMoon(c, night, f.production >= 5)}${PANEL_ICON}</g>`),
    node(HOME, c.home, f.consumption >= 5, homeIcon(c, night)),
    node(BATTERY, c.store, f.charge >= 5 || f.discharge >= 5, batteryIcon(c)),
  ].join('');

  const { display } = FONT;
  const names = [
    text(PANELS.x + R + 22, 132, 23, c.muted, 'Panneaux · 9 DS3', { anchor: 'start' }),
    text(PANELS.x + R + 22, 170, 34, c.ink, L.sun, { anchor: 'start', font: display }),
    text(HOME.x, 618, 23, c.muted, 'Maison'),
    text(HOME.x, 656, 34, c.ink, L.home, { font: display }),
    text(BATTERY.x, 618, 23, c.muted, 'Batterie virtuelle'),
    text(BATTERY.x, 656, 34, c.ink, L.battery, { font: display }),
  ].join('');

  const pills = flowsToDraw(f, L, c)
    .filter((x) => x.text)
    .map((x) => {
      const w = 34 + x.text.length * 13;
      return `<rect x="${x.at[0] - w / 2}" y="${x.at[1] - 21}" width="${w}" height="42" rx="21" fill="${c.pill}" stroke="${x.color}" stroke-width="2.5"/>${text(x.at[0], x.at[1] + 8, 23, x.ink, x.text)}`;
    })
    .join('');

  const cards = [
    { label: 'Production', value: L.production, color: c.sun, icon: 'sun', on: f.production >= 5 },
    { label: 'Consommation', value: L.consumption, color: c.home, icon: 'home', on: f.consumption >= 5 },
    { label: 'Injection Urban Solar', value: L.injection, color: c.sun, icon: 'inject', on: f.charge >= 5 },
    { label: 'Consommation sur batterie', value: L.fromBattery, color: c.store, icon: 'draw', on: f.discharge >= 5 },
    { label: 'Autoconsommation', value: L.auto, color: c.home, icon: 'auto', on: f.selfConsumption !== null },
    // The estimate kept by the flux-solaire service (the balance typed, + injected, - drawn).
    { label: 'Charge batterie virtuelle', value: L.battery, color: c.store, icon: 'battery', on: f.remaining !== null },
  ];
  const x = 868;
  const w = 384;
  const h = 100;
  const gap = 12;
  const top = (SIZE.height - (cards.length * h + (cards.length - 1) * gap)) / 2;
  const readings = cards
    .map((card, i) => {
      const color = card.on ? card.color : c.muted;
      return `<g transform="translate(${x} ${top + i * (h + gap)})">
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="20" fill="${c.tile}" stroke="${c.tileEdge}" stroke-width="2"/>
  <rect x="20" y="22" width="56" height="56" rx="16" fill="${color}" fill-opacity="${c.tint}"/>
  <g transform="translate(31.200 33.200) scale(1.400)" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[card.icon]}</g>
  ${text(96, 39, 20, c.muted, card.label, { anchor: 'start' })}
  ${text(96, 78, 36, card.on ? c.ink : c.muted, card.value, { anchor: 'start', font: display })}
</g>`;
    })
    .join('');

  const clock = text(32, 52, 20, c.muted, `Mis à jour ${L.time}`, { anchor: 'start' });
  return svg(box, `${nodes}${names}${pills}${readings}${clock}`, defs);
}
