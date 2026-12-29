// -----------------------------------------------------------------------------
// The picture as an animated WebP, joined in a seamless loop. The drawing is
// rendered once; each frame is a copy of it with the dots painted on top, so a
// full-size picture stays light for the container (512 MB, half a CPU). The
// Gladys core shows the bytes as they are (300 KB at most): checked here, with
// the still picture as a PNG when the animation does not fit.
// -----------------------------------------------------------------------------

import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { FRAMES, FRAME_MS, SIZE, dotsOf, pictureSvg } from './picture.js';

sharp.cache(false);
sharp.concurrency(1);

const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
const MAX_BYTES = 300 * 1024;
/** Wider than the card on a computer: the text stays sharp. */
const WIDTH = SIZE.width;

const OPTIONS = {
  fitTo: { mode: 'width', value: WIDTH },
  font: { fontDirs: [FONT_DIR], loadSystemFonts: false, defaultFontFamily: 'IBM Plex Sans Medium' },
  shapeRendering: 2,
  textRendering: 1,
};

/** Paint an antialiased dot on an RGBA frame starting at byte `base`. */
function paintDot(buffer, base, width, height, { x, y, r, alpha, color }) {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let py = Math.max(0, Math.floor(y - r - 1)); py <= Math.min(height - 1, y + r + 1); py += 1) {
    for (let px = Math.max(0, Math.floor(x - r - 1)); px <= Math.min(width - 1, x + r + 1); px += 1) {
      const cover = alpha * Math.min(1, Math.max(0, r + 0.5 - Math.hypot(px + 0.5 - x, py + 0.5 - y)));
      if (cover > 0) {
        const o = base + (py * width + px) * 4;
        for (let i = 0; i < 3; i += 1) {
          buffer[o + i] = Math.round(buffer[o + i] * (1 - cover) + rgb[i] * cover);
        }
      }
    }
  }
}

export async function renderPicture(flows, { theme, labels }) {
  const still = new Resvg(pictureSvg(flows, { theme, labels }), OPTIONS).render();
  const moving = flows.solarToHome >= 5 || flows.charge >= 5 || flows.discharge >= 5;
  if (!moving) {
    return Buffer.from(still.asPng()).toString('base64');
  }
  const { width, height } = still;
  const scale = width / SIZE.width;
  const background = still.pixels;
  const frames = Buffer.allocUnsafe(background.length * FRAMES);
  for (let i = 0; i < FRAMES; i += 1) {
    const base = i * background.length;
    frames.set(background, base);
    for (const dot of dotsOf(flows, { theme, phase: i / FRAMES })) {
      paintDot(frames, base, width, height, { ...dot, x: dot.x * scale, y: dot.y * scale, r: dot.r * scale });
    }
  }
  for (const quality of [88, 75, 60]) {
    const webp = await sharp(frames, { raw: { width, height: height * FRAMES, channels: 4, pageHeight: height } })
      .webp({ loop: 0, delay: Array(FRAMES).fill(FRAME_MS), quality, alphaQuality: 90, effort: 2, smartSubsample: true })
      .toBuffer();
    if (webp.length <= MAX_BYTES) {
      return webp.toString('base64');
    }
  }
  return Buffer.from(still.asPng()).toString('base64');
}

export { SIZE };
