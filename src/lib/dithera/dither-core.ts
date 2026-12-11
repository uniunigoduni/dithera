import type { CanvasPattern, DitherCanvasConfig } from './types';
import {
  LIVING_ASCII_ANGLE_BINS,
  LIVING_ASCII_CELL_H,
  LIVING_ASCII_CELL_W,
  LIVING_ASCII_GLYPHS,
  LIVING_ASCII_RAMP_COUNT,
  LIVING_ASCII_WEIGHT_LEVELS,
} from './living-ascii-glyphs';

const BAYER4 = new Uint8Array([
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
]);

const BAYER8 = new Uint8Array([
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
]);

const IS_LITTLE_ENDIAN = (() => {
  const b = new ArrayBuffer(4);
  new Uint32Array(b)[0] = 0x0a0b0c0d;
  return new Uint8Array(b)[0] === 0x0d;
})();

function packRgba(r: number, g: number, b: number): number {
  return IS_LITTLE_ENDIAN
    ? (255 << 24) | (b << 16) | (g << 8) | r
    : (r << 24) | (g << 16) | (b << 8) | 255;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hash2d(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >> 13), 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function fillField(
  field: Float32Array,
  w: number,
  h: number,
  pattern: CanvasPattern,
  t: number,
): void {
  const invW = 1 / w;
  const invH = 1 / h;

  switch (pattern) {
    case 'waves': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const cosNy = Math.cos(ny * 4.2 - t * 0.7);
        const ny7 = ny * 7.0 + t * 0.6;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const v =
            0.5 +
            0.28 * Math.sin(nx * 6.5 + t * 1.1 + cosNy) +
            0.22 * Math.cos(ny7 - nx * 2.5);
          field[row + x] = clamp01(v);
        }
      }
      return;
    }
    case 'radial': {
      for (let y = 0; y < h; y++) {
        const dy = (y * invH - 0.44) * 0.72;
        const dy2 = dy * dy;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const dx = x * invW - 0.52;
          const d = Math.sqrt(dx * dx + dy2);
          field[row + x] = clamp01(0.55 + 0.45 * Math.cos(d * 13.0 - t * 1.4) * Math.exp(-d * 1.3));
        }
      }
      return;
    }
    case 'diagonal': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const v =
            0.5 +
            0.35 * Math.sin((nx * 1.2 + ny * 0.9) * 8.0 + t * 0.9) +
            0.15 * Math.sin((nx - ny) * 14.0 - t * 0.5);
          field[row + x] = clamp01(v);
        }
      }
      return;
    }
    case 'grid-bloom': {
      const pi8 = Math.PI * 8;
      const pi5 = Math.PI * 5;
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const gy = Math.abs(Math.sin(ny * pi5 - t * 0.2));
        const dy = ny - 0.5;
        const dy2 = dy * dy;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const gx = Math.abs(Math.sin(nx * pi8 + t * 0.25));
          const dx = nx - 0.5;
          const bloom = Math.exp(-(dx * dx + dy2) * 3.2);
          field[row + x] = clamp01(0.25 + 0.45 * gx * gy + 0.35 * bloom);
        }
      }
      return;
    }
    case 'plasma': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const sY = Math.sin(ny * 7 - t * 0.8);
        const dy = ny - 0.5;
        const dy2 = dy * dy;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const dx = nx - 0.5;
          const v =
            (Math.sin(nx * 9 + t) +
              sY +
              Math.sin((nx + ny) * 6 + t * 0.6) +
              Math.sin(Math.sqrt(dx * dx + dy2) * 12 - t)) *
              0.125 +
            0.5;
          field[row + x] = clamp01(v);
        }
      }
      return;
    }
    case 'topography': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const cosNy = Math.cos(ny * 4.7 - t * 0.25);
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const hh =
            Math.sin(nx * 5.2 + t * 0.3) * cosNy +
            0.5 * Math.sin((nx * 2.1 - ny * 3.4) * 3.5);
          const frac = ((hh * 4.5) % 1 + 1) % 1;
          const rings = Math.abs(frac - 0.5) * 2;
          field[row + x] = clamp01(0.15 + 0.75 * rings);
        }
      }
      return;
    }
    case 'scan-bands': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const band = 0.5 + 0.35 * Math.sin(ny * 18.0 + t * 1.2);
        const sinNy = Math.sin(ny * 4.0) * 2.0 - t * 0.5;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const drift = 0.2 * Math.sin(x * invW * 5.0 + sinNy);
          field[row + x] = clamp01(band + drift);
        }
      }
      return;
    }
    case 'circuit': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const ny10 = ny * 10;
        const cy = Math.floor(ny10);
        const fy = ny10 - cy;
        const isTraceY = fy < 0.12;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const nx = x * invW;
          const nx16 = nx * 16;
          const cx = Math.floor(nx16);
          const fx = nx16 - cx;
          const trace = isTraceY || fx < 0.12 ? 0.85 : hash2d(cx, cy) * 0.65;
          const pulse = 0.15 * Math.sin(nx * 6 + ny * 4 + t);
          field[row + x] = clamp01(trace + pulse);
        }
      }
      return;
    }
    case 'aurora': {
      for (let y = 0; y < h; y++) {
        const ny = y * invH;
        const sNy = Math.sin(ny * 3.0 + t * 0.5) * 1.8;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const ribbon = Math.sin(x * invW * 4.5 + sNy);
          const glow = Math.exp(-Math.abs(ny - 0.45 - ribbon * 0.22) * 5.5);
          field[row + x] = clamp01(0.12 + 0.85 * glow);
        }
      }
      return;
    }
    case 'burst': {
      for (let y = 0; y < h; y++) {
        const dy = y * invH - 0.5;
        const dy2 = dy * dy;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const dx = x * invW - 0.5;
          const ang = Math.atan2(dy, dx);
          const rad = Math.sqrt(dx * dx + dy2);
          const rays = 0.5 + 0.5 * Math.sin(ang * 12 + t * 0.8);
          field[row + x] = clamp01(rays * (1 - rad * 0.55) + 0.15);
        }
      }
      return;
    }
    default: {
      field.fill(0.5, 0, w * h);
    }
  }
}

export interface DitherScratch {
  field: Float32Array;
  buf: Float32Array;
  sortSeg: Float32Array;
}

export function createDitherScratch(): DitherScratch {
  return {
    field: new Float32Array(0),
    buf: new Float32Array(0),
    sortSeg: new Float32Array(0),
  };
}

export function renderDitherToRgba(
  w: number,
  h: number,
  config: DitherCanvasConfig,
  timeSec: number,
  outBuffer: Uint8ClampedArray,
  scratch: DitherScratch,
): void {
  const total = w * h;
  if (scratch.field.length < total) {
    scratch.field = new Float32Array(total);
  }
  const field = scratch.field;
  const u32 = new Uint32Array(outBuffer.buffer, outBuffer.byteOffset, total);

  const paletteRgb = (
    config.palette.length >= 2 ? config.palette : ['#0b0e14', '#42ff6b']
  ).map(hexToRgb);
  const nColors = paletteRgb.length;
  const packedPalette = new Uint32Array(nColors);
  for (let i = 0; i < nColors; i++) {
    const c = paletteRgb[i];
    packedPalette[i] = packRgba(c[0], c[1], c[2]);
  }

  const t = timeSec * (config.speed ?? 0.3);
  fillField(field, w, h, config.pattern, t);

  const engine = config.engine;
  const levels = nColors - 1;

  if (engine === 'atkinson' || engine === 'floyd') {
    if (scratch.buf.length < total) {
      scratch.buf = new Float32Array(total);
    }
    const buf = scratch.buf;
    buf.set(field.subarray(0, total));

    if (engine === 'atkinson') {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const hasY1 = y + 1 < h;
        const hasY2 = y + 2 < h;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const oldVal = clamp01(buf[i]);
          const qIdx = Math.round(oldVal * levels);
          const err = oldVal - qIdx / levels;
          u32[i] = packedPalette[qIdx];

          const e = err * 0.125;
          if (x + 1 < w) buf[i + 1] += e;
          if (x + 2 < w) buf[i + 2] += e;
          if (hasY1) {
            const nextRow = i + w;
            if (x > 0) buf[nextRow - 1] += e;
            buf[nextRow] += e;
            if (x + 1 < w) buf[nextRow + 1] += e;
          }
          if (hasY2) buf[i + w * 2] += e;
        }
      }
    } else {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const hasY1 = y + 1 < h;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const oldVal = clamp01(buf[i]);
          const qIdx = Math.round(oldVal * levels);
          const err = oldVal - qIdx / levels;
          u32[i] = packedPalette[qIdx];

          if (x + 1 < w) buf[i + 1] += err * 0.4375;
          if (hasY1) {
            const nextRow = i + w;
            if (x > 0) buf[nextRow - 1] += err * 0.1875;
            buf[nextRow] += err * 0.3125;
            if (x + 1 < w) buf[nextRow + 1] += err * 0.0625;
          }
        }
      }
    }
    return;
  }

  if (engine === 'bayer4' || engine === 'bayer8' || engine === 'ordered-cross') {
    const invLevels = 1 / Math.max(1, levels);
    if (engine === 'bayer8') {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const bRow = (y & 7) << 3;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const m = (BAYER8[bRow + (x & 7)] + 0.5) * 0.015625 - 0.5;
          const scaled = clamp01(field[i] + m * invLevels) * levels;
          u32[i] = packedPalette[Math.round(scaled)];
        }
      }
    } else if (engine === 'ordered-cross') {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const bRow = (y & 3) << 2;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const cross = ((x + y) & 3) === 0 || ((x - y) & 3) === 0 ? 0.088 : -0.072;
          const m = (BAYER4[bRow + (x & 3)] + 0.5) * 0.0625 - 0.5 + cross;
          const scaled = clamp01(field[i] + m * invLevels) * levels;
          u32[i] = packedPalette[Math.round(scaled)];
        }
      }
    } else {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const bRow = (y & 3) << 2;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const m = (BAYER4[bRow + (x & 3)] + 0.5) * 0.0625 - 0.5;
          const scaled = clamp01(field[i] + m * invLevels) * levels;
          u32[i] = packedPalette[Math.round(scaled)];
        }
      }
    }
    return;
  }

  if (engine === 'pixelsort') {
    const threshold = config.threshold ?? 0.42;
    const maxSeg = Math.max(4, Math.floor(h * 0.45));
    if (scratch.buf.length < total) {
      scratch.buf = new Float32Array(total);
    }
    if (scratch.sortSeg.length < maxSeg) {
      scratch.sortSeg = new Float32Array(maxSeg);
    }
    const sorted = scratch.buf;
    const segBuf = scratch.sortSeg;
    sorted.set(field.subarray(0, total));

    for (let x = 0; x < w; x++) {
      let y = 0;
      while (y < h) {
        if (sorted[y * w + x] >= threshold) {
          const start = y;
          let len = 0;
          while (y < h && sorted[y * w + x] >= threshold && len < maxSeg) {
            segBuf[len++] = sorted[y * w + x];
            y++;
          }
          if (len > 1) {
            const sub = segBuf.subarray(0, len);
            sub.sort();
            for (let k = 0; k < len; k++) {
              sorted[(start + k) * w + x] = sub[k];
            }
          }
        } else {
          y++;
        }
      }
    }

    for (let i = 0; i < total; i++) {
      const qIdx = Math.round(clamp01(sorted[i]) * levels);
      u32[i] = packedPalette[qIdx];
    }
    return;
  }

  if (engine === 'halftone' || engine === 'riso-duotone') {
    const bg = paletteRgb[0];
    const inkA = paletteRgb[1];
    const inkB = paletteRgb[2] ?? paletteRgb[1];
    const angA = ((config.angle ?? 15) * Math.PI) / 180;
    const angB = (((config.angle ?? 15) + 60) * Math.PI) / 180;
    const cosA = Math.cos(angA) * 0.85;
    const sinA = Math.sin(angA) * 0.85;
    const cosB = Math.cos(angB) * 0.85;
    const sinB = Math.sin(angB) * 0.85;
    const shift = config.misregisterPx ?? 2;
    const shiftY = Math.floor(shift / 2);
    const isLight = (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 1000 > 128;
    const isRiso = engine === 'riso-duotone';

    const bgPacked = packedPalette[0];
    const aR = isLight ? Math.round((bg[0] * inkA[0]) / 255) : Math.min(255, bg[0] + inkA[0]);
    const aG = isLight ? Math.round((bg[1] * inkA[1]) / 255) : Math.min(255, bg[1] + inkA[1]);
    const aB = isLight ? Math.round((bg[2] * inkA[2]) / 255) : Math.min(255, bg[2] + inkA[2]);
    const hitAPacked = packRgba(aR, aG, aB);

    const bR = isLight ? Math.round((bg[0] * inkB[0]) / 255) : Math.min(255, bg[0] + inkB[0]);
    const bG = isLight ? Math.round((bg[1] * inkB[1]) / 255) : Math.min(255, bg[1] + inkB[1]);
    const bB = isLight ? Math.round((bg[2] * inkB[2]) / 255) : Math.min(255, bg[2] + inkB[2]);
    const hitBPacked = packRgba(bR, bG, bB);

    const abR = isLight ? Math.round((aR * inkB[0]) / 255) : Math.min(255, aR + inkB[0]);
    const abG = isLight ? Math.round((aG * inkB[1]) / 255) : Math.min(255, aG + inkB[1]);
    const abB = isLight ? Math.round((aB * inkB[2]) / 255) : Math.min(255, aB + inkB[2]);
    const hitABPacked = packRgba(abR, abG, abB);

    const inv283 = 1 / 2.83;

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const sy = y - shiftY < 0 ? 0 : y - shiftY >= h ? h - 1 : y - shiftY;
      const syRow = sy * w;
      const ySinA = -y * sinA;
      const yCosA = y * cosA;
      const ySinB = -y * sinB;
      const yCosB = y * cosB;

      for (let x = 0; x < w; x++) {
        const i = row + x;
        const uA = x * cosA + ySinA;
        const wA = x * sinA + yCosA;
        const duA = ((uA % 4) + 4) % 4 - 2;
        const dwA = ((wA % 4) + 4) % 4 - 2;
        const dotA = Math.sqrt(duA * duA + dwA * dwA) * inv283;
        const hitA = field[i] > dotA + 0.08;

        if (!isRiso) {
          u32[i] = hitA ? hitAPacked : bgPacked;
          continue;
        }

        const sx = x + shift >= w ? w - 1 : x + shift < 0 ? 0 : x + shift;
        const uB = x * cosB + ySinB;
        const wB = x * sinB + yCosB;
        const duB = ((uB % 4) + 4) % 4 - 2;
        const dwB = ((wB % 4) + 4) % 4 - 2;
        const dotB = Math.sqrt(duB * duB + dwB * dwB) * inv283;
        const hitB = 1 - field[syRow + sx] > dotB + 0.14;

        u32[i] = hitA ? (hitB ? hitABPacked : hitAPacked) : (hitB ? hitBPacked : bgPacked);
      }
    }
    return;
  }

  if (engine === 'diamond-halftone') {
    const bgPacked = packedPalette[0];
    const inkPacked = packedPalette[1];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const u = ((x + y) & 3) - 1.5;
        const wv = ((x - y) & 3) - 1.5;
        const diamond = (Math.abs(u) + Math.abs(wv)) * 0.3066667 + 0.04;
        u32[i] = field[i] > diamond ? inkPacked : bgPacked;
      }
    }
    return;
  }

  if (engine === 'living-ascii') {
    const bgPacked = packedPalette[0];
    const accentPacked = packedPalette.length > 2 ? packedPalette[packedPalette.length - 1] : packedPalette[1];
    const midPacked = packedPalette[1];
    const cw = LIVING_ASCII_CELL_W;
    const ch = LIVING_ASCII_CELL_H;
    const cols = Math.ceil(w / cw);
    const rows = Math.ceil(h / ch);
    const swayPhase = timeSec * (0.45 + (config.speed || 0.3) * 0.9);

    for (let cy = 0; cy < rows; cy++) {
      const py0 = cy * ch;
      const maxY = Math.min(ch, h - py0);
      const my = Math.min(h - 1, py0 + (maxY >> 1));
      const yUp = my > 1 ? my - 2 : 0;
      const yDn = my + 2 < h ? my + 2 : h - 1;

      for (let cx = 0; cx < cols; cx++) {
        const px0 = cx * cw;
        const maxX = Math.min(cw, w - px0);
        const mx = Math.min(w - 1, px0 + (maxX >> 1));
        const xLt = mx > 1 ? mx - 2 : 0;
        const xRt = mx + 2 < w ? mx + 2 : w - 1;

        const v = field[my * w + mx];
        const gx = field[my * w + xRt] - field[my * w + xLt];
        const gy = field[yDn * w + mx] - field[yUp * w + mx];
        const mag = Math.hypot(gx, gy);

        let glyphIdx: number;
        if (mag < 0.018) {
          glyphIdx = Math.min(LIVING_ASCII_RAMP_COUNT - 1, Math.floor(v * LIVING_ASCII_RAMP_COUNT));
        } else {
          // Tangent along flow contours + gentle organic sway wave
          const sway = 0.22 * Math.sin(swayPhase + cx * 0.14 + cy * 0.09);
          let theta = Math.atan2(gx, -gy) + sway;
          theta = ((theta % Math.PI) + Math.PI) % Math.PI;
          const bin = Math.floor((theta / Math.PI) * LIVING_ASCII_ANGLE_BINS) % LIVING_ASCII_ANGLE_BINS;
          const weight = Math.min(LIVING_ASCII_WEIGHT_LEVELS - 1, Math.floor(v * LIVING_ASCII_WEIGHT_LEVELS));
          glyphIdx = LIVING_ASCII_RAMP_COUNT + weight * LIVING_ASCII_ANGLE_BINS + bin;
        }

        const glyph = LIVING_ASCII_GLYPHS[glyphIdx];
        const fgPacked = v > 0.62 ? accentPacked : midPacked;

        for (let ly = 0; ly < maxY; ly++) {
          const rowBits = glyph[ly];
          const rowOff = (py0 + ly) * w + px0;
          for (let lx = 0; lx < maxX; lx++) {
            u32[rowOff + lx] = (rowBits & (1 << (4 - lx))) ? fgPacked : bgPacked;
          }
        }
      }
    }
    return;
  }

  // stipple / zine-grain
  const grainScale = engine === 'zine-grain' ? 0.55 : 0.85;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const noise = (hash2d(x, y) - 0.5) * grainScale;
      const v = clamp01(field[i] + noise);
      u32[i] = packedPalette[Math.round(v * levels)];
    }
  }
}
