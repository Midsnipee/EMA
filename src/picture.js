// -----------------------------------------------------------------------------
// The widget picture: the energy diagram (panels, house, Urban Solar virtual
// battery) on the left, the six readings on the right, in a 16:9 frame (the
// frame the Gladys core gives an image). It paints its own background, so it
// stays readable whatever the theme of the dashboard behind it.
// Pure: flows in, static SVG and moving dots out (src/render.js draws the dots).
// Text uses the bundled fonts (fonts/, OFL).
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

export const SIZE = { width: 1280, height: 720 };

/** Changes with the drawing: the core caches a picture one hour by key. */
const STYLE = 2;

export const THEMES = {
  light: {
    bg: ['#ffffff', '#f3f6fc'],
    surface: '#ffffff',
    ink: '#172230',
    muted: '#5b6878',
    line: '#dfe5ee',
    off: '#a3aebc',
    sun: '#e8930c',
    sunText: '#a86200',
    home: '#12957f',
    store: '#7150e0',
    grid: '#3478d8',
    tint: 0.13,
  },
  dark: {
    bg: ['#141e2b', '#0e1620'],
    surface: '#1b2736',
    ink: '#eef3f9',
    muted: '#a3b1c2',
    line: '#2d3b4d',
    off: '#66758a',
    sun: '#f7b93e',
    sunText: '#f7b93e',
    home: '#3fd0b4',
    store: '#a68ffa',
    grid: '#6aa8f7',
    tint: 0.18,
  },
};

const FONT = {
  display: "'Bricolage Grotesque 36pt', 'IBM Plex Sans Medium', sans-serif",
  body: "'IBM Plex Sans Medium', sans-serif",
};

/** One dot every 30 px of track. */
export const DOT_PERIOD = 30;
export const FRAMES = 24;
export const FRAME_MS = 60;
const LOOP_S = (FRAMES * FRAME_MS) / 1000;

const fmtW = (w) => `${Math.round(w).toLocaleString('fr-FR').replace(/ | /g, ' ')} W`;
const fmtKwh = (k) =>
  `${k.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace(/ | /g, ' ')} kWh`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A dot moves (18 + W / 25) px per second. A loop must move whole periods to
 * join seamlessly: the nearest whole number of periods per loop, few enough
 * for the eye to follow the direction.
 */
export const periodsPerLoop = (w) =>
  w < 5 ? 0 : Math.min(9, Math.max(1, Math.round(((18 + w / 25) * LOOP_S) / DOT_PERIOD)));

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
  const sig = JSON.stringify([STYLE, theme, labels, f.solarToHome, f.charge, f.discharge]);
  return `flux-${createHash('sha1').update(sig).digest('hex').slice(0, 16)}`;
}

const NODE = { sun: [400, 186], home: [166, 500], store: [634, 500], r: 98 };

/** The three tracks, as cubic Béziers from the source to the destination. */
const tracksOf = (f, c) => [
  { p: [[292, 186], [204, 186], [166, 236], [166, 392]], w: f.solarToHome, color: c.sun },
  { p: [[508, 186], [596, 186], [634, 236], [634, 392]], w: f.charge, color: c.sun },
  { p: [[526, 500], [442, 500], [358, 500], [274, 500]], w: f.discharge, color: c.store },
];

const at = (p, t) => {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => k.reduce((sum, v, j) => sum + v * p[j][i], 0));
};

/** Points every pixel or so along a track, with the distance from its start. */
function measure(p) {
  const points = [{ d: 0, x: p[0][0], y: p[0][1] }];
  for (let i = 1; i <= 400; i += 1) {
    const [x, y] = at(p, i / 400);
    const last = points[points.length - 1];
    points.push({ d: last.d + Math.hypot(x - last.x, y - last.y), x, y });
  }
  return points;
}

/** The dots of one frame (`phase` in [0, 1)), in drawing pixels. */
export function dotsOf(f, { theme = 'light', phase = 0 } = {}) {
  const c = THEMES[theme] ?? THEMES.light;
  return tracksOf(f, c)
    .filter((t) => t.w >= 5)
    .flatMap((t) => {
      const points = measure(t.p);
      const length = points[points.length - 1].d;
      const r = Math.min(7.5, 4.5 + t.w / 1000);
      const dots = [];
      for (let d = (phase * periodsPerLoop(t.w) * DOT_PERIOD) % DOT_PERIOD; d < length; d += DOT_PERIOD) {
        const { x, y } = points.find((q) => q.d >= d);
        // Fade in at the source and out at the destination: no dot pops.
        const alpha = Math.min(1, d / 24, (length - d) / 24);
        dots.push({ x, y, r, alpha, color: t.color });
      }
      return dots;
    });
}

/** 24 x 24 line icons for the readings. */
const ICON = {
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V21H3Z"/><path d="M9.5 21v-7h5v7"/>',
  inject: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 14v7h16v-7"/>',
  draw: '<path d="M13 2 4 14h7l-1 8 10-13h-7Z"/>',
  auto: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M21 2.5V7h-4.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2.5"/><path d="M22 10.5v3M6 10.5v3M9.5 10.5v3M13 10.5v3"/>',
};

const text = (x, y, size, fill, content, { anchor = 'start', font = FONT.display } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${font}" font-size="${size}" fill="${fill}">${esc(content)}</text>`;

/** Everything that does not move. */
export function pictureSvg(f, { theme = 'light', labels: L } = {}) {
  const c = THEMES[theme] ?? THEMES.light;
  const lit = f.production >= 5;

  const tracks = tracksOf(f, c)
    .map(({ p, w, color }) => {
      const d = `M${p[0]} C${p[1]} ${p[2]} ${p[3]}`;
      const line = (stroke, opacity) =>
        `<path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="18" stroke-linecap="round"/>`;
      return line(c.line, w >= 5 ? 0.45 : 0.7) + (w >= 5 ? line(color, 0.2) : '');
    })
    .join('');

  const disc = ([x, y], color, active, icon, value) => `<g transform="translate(${x} ${y})">
  <circle r="${NODE.r + 9}" fill="${color}" opacity="${active ? c.tint : 0}"/>
  <circle r="${NODE.r}" fill="${c.surface}" stroke="${active ? color : c.line}" stroke-width="5"/>
  ${icon}
  ${text(0, 56, value.length > 8 ? 26 : 30, active ? c.ink : c.muted, value, { anchor: 'middle' })}
</g>`;

  const sunColor = lit ? c.sun : c.off;
  const panels = `<g transform="translate(-3 -18) scale(0.94)">
  <circle cx="40" cy="-30" r="14" fill="${sunColor}"/>
  <g stroke="${sunColor}" stroke-width="4" stroke-linecap="round"><path d="M40 -56v-3M58.4 -48.4l2.1 -2.1M66 -30h3M21.6 -48.4l-2.1 -2.1"/></g>
  <path d="M-34 -22 H30 L46 30 H-50 Z" fill="${c.surface}" stroke="${c.surface}" stroke-width="12" stroke-linejoin="round"/>
  <path d="M-34 -22 H30 L46 30 H-50 Z" fill="${sunColor}" fill-opacity="0.2" stroke="${sunColor}" stroke-width="4.5" stroke-linejoin="round"/>
  <path d="M-13 -22 L-18 30 M9 -22 L14 30 M-42 4 H38" stroke="${sunColor}" stroke-width="3.5" fill="none"/>
</g>`;
  const house = `<g transform="translate(0 -26)" stroke="${c.home}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-32 -6 V36 H32 V-6 L0 -34 Z" fill="${c.home}" fill-opacity="0.2" stroke="none"/>
  <path d="M-32 -4 V36 H32 V-4 M-44 5 L0 -34 L44 5" fill="none"/>
  <path d="M-9 36 V14 H9 V36 Z" fill="${c.home}"/>
</g>`;
  // The virtual battery has no capacity: the level is a sign that it holds something.
  const fill = 58 * (f.remaining === null ? 0 : Math.min(1, Math.max(0, f.remaining / 500)));
  const battery = `<g transform="translate(0 -24)">
  <rect x="-11" y="-42" width="22" height="9" rx="3" fill="${c.store}"/>
  <rect x="-27" y="-34" width="54" height="70" rx="10" fill="${c.surface}" stroke="${c.store}" stroke-width="5"/>
  <rect x="-21" y="${(30 - fill).toFixed(1)}" width="42" height="${fill.toFixed(1)}" rx="5" fill="${c.store}" opacity="0.28"/>
  <path d="M4 -20 L-13 5 H-1 L-4 23 L13 -3 H1 Z" fill="${c.store}"/>
</g>`;

  const pill = (x, y, color, label, ink = color) => {
    if (!label) {
      return '';
    }
    const w = label.length * 13.5 + 30;
    return `<rect x="${x - w / 2}" y="${y - 21}" width="${w}" height="42" rx="21" fill="${color}" opacity="${c.tint}"/>${text(x, y + 8.5, 25, ink, label, { anchor: 'middle' })}`;
  };

  const diagram = `${tracks}
${disc(NODE.sun, c.sun, lit, panels, L.sun)}
${disc(NODE.home, c.home, true, house, L.home)}
${disc(NODE.store, c.store, true, battery, L.battery.replace(/,\d+ kWh$/, ' kWh'))}
${text(400, 56, 26, c.ink, 'Panneaux · 9 DS3', { anchor: 'middle' })}
${text(166, 646, 26, c.ink, 'Maison', { anchor: 'middle' })}
${text(634, 646, 26, c.ink, 'Batterie virtuelle', { anchor: 'middle' })}
${text(634, 676, 20, c.muted, 'Urban Solar', { anchor: 'middle', font: FONT.body })}
${pill(268, 330, c.sun, L.sh, c.sunText)}${pill(532, 330, c.sun, L.sb, c.sunText)}${pill(400, 456, c.store, L.bh)}
${text(32, 50, 19, c.muted, `Mis à jour ${L.time}`, { font: FONT.body })}`;

  const cards = [
    { label: 'Production', value: L.production, color: c.sun, icon: ICON.sun, on: lit },
    { label: 'Consommation', value: L.consumption, color: c.home, icon: ICON.home, on: f.consumption >= 5 },
    { label: 'Injection Urban Solar', value: L.injection, color: c.grid, icon: ICON.inject, on: f.charge >= 5 },
    { label: 'Consommation sur batterie', value: L.fromBattery, color: c.store, icon: ICON.draw, on: f.discharge >= 5 },
    { label: 'Autoconsommation', value: L.auto, color: c.home, icon: ICON.auto, on: f.selfConsumption > 0 },
    // The estimate kept by the flux-solaire service (the balance typed, + injected, - drawn).
    { label: 'Charge batterie virtuelle', value: L.battery, color: c.store, icon: ICON.battery, on: f.remaining !== null },
  ];
  const x = 836;
  const w = 416;
  const h = 100;
  const gap = 12;
  const top = (SIZE.height - (cards.length * h + (cards.length - 1) * gap)) / 2;
  const readings = cards
    .map(
      (card, i) => `<g transform="translate(${x} ${top + i * (h + gap)})">
  <rect width="${w}" height="${h}" rx="20" fill="${c.surface}" stroke="${c.line}" stroke-width="2"/>
  <rect x="20" y="20" width="60" height="60" rx="17" fill="${card.on ? card.color : c.off}" opacity="${c.tint}"/>
  <g transform="translate(33 33) scale(1.42)" fill="none" stroke="${card.on ? card.color : c.off}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${card.icon}</g>
  ${text(100, 39, 21, c.muted, card.label, { font: FONT.body })}
  ${text(100, 80, 37, card.on ? c.ink : c.muted, card.value)}
</g>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE.width} ${SIZE.height}" width="${SIZE.width}" height="${SIZE.height}"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient></defs><rect width="${SIZE.width}" height="${SIZE.height}" rx="24" fill="url(#bg)"/>${diagram}${readings}</svg>`;
}
