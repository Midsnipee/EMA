// -----------------------------------------------------------------------------
// The picture as an animated WebP. The first frame is the whole picture; the
// next ones only hold the rectangle where dots move, so the file stays small
// and the work fits the container Gladys gives an integration (half a CPU,
// 256 MB) at a width that is sharp in a wide card. Gladys shows the bytes as
// they are, 300 KB at most.
// -----------------------------------------------------------------------------

import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { FRAMES, FRAME_MS, SIZE, backgroundSvg, dotsSvg, foregroundSvg, movingBox } from './picture.js';

sharp.cache(false);
sharp.concurrency(1);

const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
const MAX_BYTES = 300 * 1024;
/** Output pixels per drawing unit: 1600 x 900. Boxes on multiples of 8 stay on even pixels. */
const SCALE = 1.25;
/** The size of the parts is known after a few: change quality early, not after a whole loop. */
const PROBE = 3;

/** One layer as premultiplied RGBA pixels. */
function raster(svg, withText) {
  const image = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: SCALE },
    font: withText
      ? { fontDirs: [FONT_DIR], loadSystemFonts: false, defaultFontFamily: 'IBM Plex Sans Medium' }
      : { loadSystemFonts: false },
    shapeRendering: 2,
    textRendering: 1,
  }).render();
  return { width: image.width, height: image.height, data: image.pixels };
}

/** `layers` over the opaque `base` (premultiplied source-over), as RGB. */
function flatten(base, ...layers) {
  const n = base.width * base.height;
  const out = Buffer.allocUnsafe(n * 3);
  for (let i = 0; i < n; i += 1) {
    const p = i * 4;
    let r = base.data[p];
    let g = base.data[p + 1];
    let b = base.data[p + 2];
    for (const { data } of layers) {
      const a = data[p + 3];
      if (a > 0) {
        const k = 1 - a / 255;
        r = data[p] + r * k;
        g = data[p + 1] + g * k;
        b = data[p + 2] + b * k;
      }
    }
    out[i * 3] = Math.min(255, r + 0.5);
    out[i * 3 + 1] = Math.min(255, g + 0.5);
    out[i * 3 + 2] = Math.min(255, b + 0.5);
  }
  return { width: base.width, height: base.height, data: out };
}

const webp = ({ width, height, data }, quality) =>
  sharp(data, { raw: { width, height, channels: 3 } }).webp({ quality, effort: 4, smartSubsample: true }).toBuffer();

// --- The WebP container (RIFF): still pictures in, one animation out ------------------

function chunk(id, payload) {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'ascii');
  head.writeUInt32LE(payload.length, 4);
  return Buffer.concat([head, payload, Buffer.alloc(payload.length % 2)]);
}

const riff = (body) => {
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'ascii');
  return Buffer.concat([head, body]);
};

/** The `VP8 ` chunk of an opaque still WebP. */
function bitstream(still) {
  for (let at = 12; at + 8 <= still.length; ) {
    const size = still.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (still.toString('ascii', at, at + 4) === 'VP8 ') {
      return still.subarray(at, end);
    }
    at = end;
  }
  throw new Error('no VP8 bitstream in the frame');
}

/** `frames`: { still, x, y, width, height }, x and y even; the first covers the canvas. */
export function animate(frames, { width, height, frameMs }) {
  const canvas = Buffer.alloc(10);
  canvas[0] = 0x02; // animation, no alpha
  canvas.writeUIntLE(width - 1, 4, 3);
  canvas.writeUIntLE(height - 1, 7, 3);
  const anim = Buffer.alloc(6); // background colour 0, loop count 0: for ever
  const body = frames.map((f) => {
    const head = Buffer.alloc(16);
    head.writeUIntLE(f.x / 2, 0, 3);
    head.writeUIntLE(f.y / 2, 3, 3);
    head.writeUIntLE(f.width - 1, 6, 3);
    head.writeUIntLE(f.height - 1, 9, 3);
    head.writeUIntLE(frameMs, 12, 3);
    head[15] = 0x02; // overwrite the rectangle, keep the rest
    return chunk('ANMF', Buffer.concat([head, bitstream(f.still)]));
  });
  return riff(Buffer.concat([chunk('VP8X', canvas), chunk('ANIM', anim), ...body]));
}

/** The picture of the flows, as raw base64. */
export async function renderPicture(flows, { theme, labels }) {
  const o = { theme, labels };
  const box = movingBox(flows);
  const layers = [raster(foregroundSvg(flows, o), true)];
  if (box) {
    layers.unshift(raster(dotsSvg(flows, { ...o, phase: 0 })));
  }
  const whole = flatten(raster(backgroundSvg(flows, o)), ...layers);
  if (!box) {
    return (await webp(whole, 92)).toString('base64');
  }

  const under = raster(backgroundSvg(flows, { ...o, box }));
  const over = raster(foregroundSvg(flows, { ...o, box }), true);
  for (const quality of [84, 70, 55]) {
    const { width, height } = whole;
    const frames = [{ still: await webp(whole, quality), x: 0, y: 0, width, height }];
    for (let i = 1; i < FRAMES; i += 1) {
      const dots = raster(dotsSvg(flows, { ...o, phase: i / FRAMES, box }));
      const part = flatten(under, dots, over);
      // The pixels live outside the JS heap, which does not know their weight: collect them.
      globalThis.gc?.();
      frames.push({
        still: await webp(part, quality),
        x: box[0] * SCALE,
        y: box[1] * SCALE,
        width: part.width,
        height: part.height,
      });
      if (i === PROBE && frames[0].still.length + frames[i].still.length * (FRAMES - 1) > MAX_BYTES) {
        break;
      }
    }
    if (frames.length < FRAMES) {
      continue;
    }
    const out = animate(frames, { width, height, frameMs: FRAME_MS });
    if (out.length <= MAX_BYTES) {
      return out.toString('base64');
    }
  }
  return (await webp(whole, 85)).toString('base64');
}

export { SIZE };
