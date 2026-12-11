import type { CanvasPattern, DitherEngine, DitheraMix } from './types';
import {
  JA_ACCENT_LABELS,
  JA_BASE_LABELS,
  JA_ENGINE_LABELS,
  JA_FRAME_LABELS,
  JA_MODE_LABELS,
  JA_PATTERN_LABELS,
  JA_SURFACE_LABELS,
  JA_TITLEBAR_LABELS,
} from './ja-lexicon';

const PATTERN_SNIPPETS: Record<CanvasPattern, string> = {
  waves: `function samplePattern(nx, ny, t) {
  const v = 0.5 + 0.28 * Math.sin(nx * 6.5 + t * 1.1 + Math.cos(ny * 4.2 - t * 0.7)) + 0.22 * Math.cos(ny * 7.0 - nx * 2.5 + t * 0.6);
  return Math.max(0, Math.min(1, v));
}`,
  radial: `function samplePattern(nx, ny, t) {
  const dx = nx - 0.52, dy = (ny - 0.44) * 0.72;
  const d = Math.sqrt(dx * dx + dy * dy);
  return Math.max(0, Math.min(1, 0.55 + 0.45 * Math.cos(d * 13.0 - t * 1.4) * Math.exp(-d * 1.3)));
}`,
  diagonal: `function samplePattern(nx, ny, t) {
  const v = 0.5 + 0.35 * Math.sin((nx * 1.2 + ny * 0.9) * 8.0 + t * 0.9) + 0.15 * Math.sin((nx - ny) * 14.0 - t * 0.5);
  return Math.max(0, Math.min(1, v));
}`,
  'grid-bloom': `function samplePattern(nx, ny, t) {
  const gx = Math.abs(Math.sin(nx * Math.PI * 8 + t * 0.25));
  const gy = Math.abs(Math.sin(ny * Math.PI * 5 - t * 0.2));
  const bloom = Math.exp(-((nx - 0.5) ** 2 + (ny - 0.5) ** 2) * 3.2);
  return Math.max(0, Math.min(1, 0.25 + 0.45 * gx * gy + 0.35 * bloom));
}`,
  plasma: `function samplePattern(nx, ny, t) {
  const v = (Math.sin(nx * 9 + t) + Math.sin(ny * 7 - t * 0.8) + Math.sin((nx + ny) * 6 + t * 0.6) + Math.sin(Math.hypot(nx - 0.5, ny - 0.5) * 12 - t)) * 0.125 + 0.5;
  return Math.max(0, Math.min(1, v));
}`,
  topography: `function samplePattern(nx, ny, t) {
  const h = Math.sin(nx * 5.2 + t * 0.3) * Math.cos(ny * 4.7 - t * 0.25) + 0.5 * Math.sin((nx * 2.1 - ny * 3.4) * 3.5);
  const rings = Math.abs((((h * 4.5) % 1) + 1) % 1 - 0.5) * 2;
  return Math.max(0, Math.min(1, 0.15 + 0.75 * rings));
}`,
  'scan-bands': `function samplePattern(nx, ny, t) {
  const band = 0.5 + 0.35 * Math.sin(ny * 18.0 + t * 1.2);
  const drift = 0.2 * Math.sin(nx * 5.0 + Math.sin(ny * 4.0) * 2.0 - t * 0.5);
  return Math.max(0, Math.min(1, band + drift));
}`,
  circuit: `function hash2d(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >> 13), 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function samplePattern(nx, ny, t) {
  const cx = Math.floor(nx * 16), cy = Math.floor(ny * 10);
  const fx = (nx * 16) % 1, fy = (ny * 10) % 1;
  const trace = fx < 0.12 || fy < 0.12 ? 0.85 : hash2d(cx, cy) * 0.65;
  return Math.max(0, Math.min(1, trace + 0.15 * Math.sin(nx * 6 + ny * 4 + t)));
}`,
  aurora: `function samplePattern(nx, ny, t) {
  const ribbon = Math.sin(nx * 4.5 + Math.sin(ny * 3.0 + t * 0.5) * 1.8);
  const glow = Math.exp(-Math.abs(ny - 0.45 - ribbon * 0.22) * 5.5);
  return Math.max(0, Math.min(1, 0.12 + 0.85 * glow));
}`,
  burst: `function samplePattern(nx, ny, t) {
  const dx = nx - 0.5, dy = ny - 0.5;
  const rays = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 12 + t * 0.8);
  return Math.max(0, Math.min(1, rays * (1 - Math.hypot(dx, dy) * 0.55) + 0.15));
}`,
};

function buildEngineSnippet(engine: DitherEngine, mix: DitheraMix): string {
  switch (engine) {
    case 'atkinson':
      return `function dither(field, w, h, palette, writePixel) {
  const buf = new Float32Array(field);
  const levels = palette.length - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const oldVal = Math.max(0, Math.min(1, buf[i]));
      const qIdx = Math.round(oldVal * levels);
      const e = (oldVal - qIdx / levels) / 8;
      writePixel(i, palette[qIdx]);
      if (x + 1 < w) buf[i + 1] += e;
      if (x + 2 < w) buf[i + 2] += e;
      if (y + 1 < h) {
        if (x > 0) buf[i + w - 1] += e;
        buf[i + w] += e;
        if (x + 1 < w) buf[i + w + 1] += e;
      }
      if (y + 2 < h) buf[i + w * 2] += e;
    }
  }
}`;
    case 'floyd':
      return `function dither(field, w, h, palette, writePixel) {
  const buf = new Float32Array(field);
  const levels = palette.length - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const oldVal = Math.max(0, Math.min(1, buf[i]));
      const qIdx = Math.round(oldVal * levels);
      const err = oldVal - qIdx / levels;
      writePixel(i, palette[qIdx]);
      if (x + 1 < w) buf[i + 1] += err * 0.4375;
      if (y + 1 < h) {
        if (x > 0) buf[i + w - 1] += err * 0.1875;
        buf[i + w] += err * 0.3125;
        if (x + 1 < w) buf[i + w + 1] += err * 0.0625;
      }
    }
  }
}`;
    case 'bayer4':
      return `const BAYER4 = [0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5];
function dither(field, w, h, palette, writePixel) {
  const levels = palette.length - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = (BAYER4[((y & 3) << 2) + (x & 3)] + 0.5) / 16 - 0.5;
      const v = Math.max(0, Math.min(1, field[i] + m / Math.max(1, levels)));
      writePixel(i, palette[Math.round(v * levels)]);
    }
  }
}`;
    case 'bayer8':
      return `const BAYER8 = [
  0,32,8,40,2,34,10,42, 48,16,56,24,50,18,58,26, 12,44,4,36,14,46,6,38, 60,28,52,20,62,30,54,22,
  3,35,11,43,1,33,9,41, 51,19,59,27,49,17,57,25, 15,47,7,39,13,45,5,37, 63,31,55,23,61,29,53,21,
];
function dither(field, w, h, palette, writePixel) {
  const levels = palette.length - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = (BAYER8[((y & 7) << 3) + (x & 7)] + 0.5) / 64 - 0.5;
      const v = Math.max(0, Math.min(1, field[i] + m / Math.max(1, levels)));
      writePixel(i, palette[Math.round(v * levels)]);
    }
  }
}`;
    case 'ordered-cross':
      return `const BAYER4 = [0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5];
function dither(field, w, h, palette, writePixel) {
  const levels = palette.length - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const cross = ((x + y) & 3) === 0 || ((x - y) & 3) === 0 ? 0.088 : -0.072;
      const m = (BAYER4[((y & 3) << 2) + (x & 3)] + 0.5) / 16 - 0.5 + cross;
      const v = Math.max(0, Math.min(1, field[i] + m / Math.max(1, levels)));
      writePixel(i, palette[Math.round(v * levels)]);
    }
  }
}`;
    case 'pixelsort':
      return `function dither(field, w, h, palette, writePixel) {
  const sorted = new Float32Array(field);
  const threshold = ${mix.canvas.threshold ?? 0.42};
  const maxSeg = Math.max(4, Math.floor(h * 0.45));
  const seg = new Float32Array(maxSeg);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (sorted[y * w + x] >= threshold) {
        const start = y;
        let len = 0;
        while (y < h && sorted[y * w + x] >= threshold && len < maxSeg) seg[len++] = sorted[y++ * w + x];
        if (len > 1) {
          const sub = seg.subarray(0, len);
          sub.sort();
          for (let k = 0; k < len; k++) sorted[(start + k) * w + x] = sub[k];
        }
      } else { y++; }
    }
  }
  const levels = palette.length - 1;
  for (let i = 0; i < w * h; i++) writePixel(i, palette[Math.round(Math.max(0, Math.min(1, sorted[i])) * levels)]);
}`;
    case 'halftone':
    case 'riso-duotone':
      return `function dither(field, w, h, palette, writePixel) {
  const bg = palette[0], inkA = palette[1], inkB = palette[2] || palette[1];
  const angA = ((${mix.canvas.angle ?? 15}) * Math.PI) / 180;
  const angB = ((${(mix.canvas.angle ?? 15) + 60}) * Math.PI) / 180;
  const cosA = Math.cos(angA) * 0.85, sinA = Math.sin(angA) * 0.85;
  const cosB = Math.cos(angB) * 0.85, sinB = Math.sin(angB) * 0.85;
  const shift = ${mix.canvas.misregisterPx ?? 2};
  const isLight = (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 1000 > 128;
  const isRiso = ${engine === 'riso-duotone'};
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const uA = x * cosA - y * sinA, wA = x * sinA + y * cosA;
      const dotA = Math.hypot(((uA % 4) + 4) % 4 - 2, ((wA % 4) + 4) % 4 - 2) / 2.83;
      const hitA = field[i] > dotA + 0.08;
      let hitB = false;
      if (isRiso) {
        const sx = Math.min(w - 1, Math.max(0, x + shift));
        const sy = Math.min(h - 1, Math.max(0, y - Math.floor(shift / 2)));
        const uB = x * cosB - y * sinB, wB = x * sinB + y * cosB;
        const dotB = Math.hypot(((uB % 4) + 4) % 4 - 2, ((wB % 4) + 4) % 4 - 2) / 2.83;
        hitB = 1 - field[sy * w + sx] > dotB + 0.14;
      }
      let r = bg[0], g = bg[1], b = bg[2];
      if (hitA) { r = isLight ? Math.round((r * inkA[0]) / 255) : Math.min(255, r + inkA[0]); g = isLight ? Math.round((g * inkA[1]) / 255) : Math.min(255, g + inkA[1]); b = isLight ? Math.round((b * inkA[2]) / 255) : Math.min(255, b + inkA[2]); }
      if (hitB) { r = isLight ? Math.round((r * inkB[0]) / 255) : Math.min(255, r + inkB[0]); g = isLight ? Math.round((g * inkB[1]) / 255) : Math.min(255, g + inkB[1]); b = isLight ? Math.round((b * inkB[2]) / 255) : Math.min(255, b + inkB[2]); }
      writePixel(i, [r, g, b]);
    }
  }
}`;
    case 'diamond-halftone':
      return `function dither(field, w, h, palette, writePixel) {
  const bg = palette[0], ink = palette[1];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const u = ((x + y) & 3) - 1.5;
      const wv = ((x - y) & 3) - 1.5;
      const diamond = (Math.abs(u) + Math.abs(wv)) / 3.0;
      writePixel(i, field[i] > diamond * 0.92 + 0.04 ? ink : bg);
    }
  }
}`;
    case 'living-ascii':
      return `const LA_GLYPHS = [[0,0,0,0,0,0,0],[0,0,0,0,0,4,0],[0,0,4,0,0,4,0],[0,0,0,14,0,0,0],[0,0,4,14,4,0,0],[0,0,14,0,14,0,0],[0,0,6,9,9,6,0],[0,4,21,14,21,4,0],[0,10,31,10,31,10,0],[6,9,11,11,8,7,0],[0,0,0,28,0,0,0],[0,0,0,28,0,0,0],[0,0,4,8,16,0,0],[0,0,8,8,8,0,0],[0,0,8,8,8,0,0],[0,0,8,8,8,0,0],[0,0,16,8,4,0,0],[0,0,0,28,0,0,0],[0,0,0,30,0,0,0],[0,0,6,28,16,0,0],[0,0,12,28,24,0,0],[4,4,8,8,8,16,0],[8,8,8,8,8,8,0],[16,16,8,8,8,4,0],[0,0,24,28,12,0,0],[0,0,16,28,6,0,0],[0,0,28,30,28,0,0],[0,2,14,30,24,0,0],[0,4,14,28,24,16,0],[4,12,12,8,24,24,0],[0,8,28,28,28,8,0],[16,24,24,8,12,12,0],[0,16,24,28,14,4,0],[0,0,24,30,14,2,0],[0,0,30,30,30,0,0],[0,6,30,30,28,16,0],[0,12,30,30,28,24,0],[6,14,12,28,24,24,0],[0,28,28,28,28,28,0],[24,24,24,28,12,14,0],[0,24,28,30,30,12,0],[0,16,28,30,30,6,0]];
function dither(field, w, h, palette, writePixel) {
  const bg = palette[0], mid = palette[1], acc = palette[palette.length - 1] || mid;
  const cw = 5, ch = 7, cols = Math.ceil(w / cw), rows = Math.ceil(h / ch);
  for (let cy = 0; cy < rows; cy++) {
    const py0 = cy * ch, maxY = Math.min(ch, h - py0);
    const my = Math.min(h - 1, py0 + (maxY >> 1));
    const yUp = Math.max(0, my - 2), yDn = Math.min(h - 1, my + 2);
    for (let cx = 0; cx < cols; cx++) {
      const px0 = cx * cw, maxX = Math.min(cw, w - px0);
      const mx = Math.min(w - 1, px0 + (maxX >> 1));
      const xLt = Math.max(0, mx - 2), xRt = Math.min(w - 1, mx + 2);
      const v = field[my * w + mx];
      const gx = field[my * w + xRt] - field[my * w + xLt];
      const gy = field[yDn * w + mx] - field[yUp * w + mx];
      const mag = Math.hypot(gx, gy);
      let gi;
      if (mag < 0.018) {
        gi = Math.min(9, Math.floor(v * 10));
      } else {
        const theta = ((Math.atan2(gx, -gy) % Math.PI) + Math.PI) % Math.PI;
        const bin = Math.floor((theta / Math.PI) * 8) & 7;
        const weight = Math.min(3, Math.floor(v * 4));
        gi = 10 + weight * 8 + bin;
      }
      const g = LA_GLYPHS[gi], fg = v > 0.62 ? acc : mid;
      for (let ly = 0; ly < maxY; ly++) {
        const bits = g[ly], base = (py0 + ly) * w + px0;
        for (let lx = 0; lx < maxX; lx++) writePixel(base + lx, (bits & (1 << (4 - lx))) ? fg : bg);
      }
    }
  }
}`;
    default:
      return `function grainHash(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >> 13), 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function dither(field, w, h, palette, writePixel) {
  const levels = palette.length - 1;
  const scale = ${engine === 'zine-grain' ? 0.55 : 0.85};
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = Math.max(0, Math.min(1, field[i] + (grainHash(x, y) - 0.5) * scale));
      writePixel(i, palette[Math.round(v * levels)]);
    }
  }
}`;
  }
}

export function buildPromptMarkdown(mix: DitheraMix, isJa: boolean): string {
  const promptLead = isJa
    ? '指示やプロジェクトの状況に合わせて以下のコードをそれぞれ適切な場所に配置してください。ディザリングのアートであり、背景や重要な場所に使えます。'
    : 'Place the following code into the appropriate locations according to your instructions and project structure. This is a dithering art piece suitable for backgrounds or key hero surfaces.';

  const cssVarsBlock = Object.entries(mix.cssVars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  const titleLine = isJa
    ? `${JA_BASE_LABELS[mix.recipe.base] ?? mix.recipe.base} × ${JA_ENGINE_LABELS[mix.recipe.engine] ?? mix.recipe.engine} (${JA_MODE_LABELS[mix.mode]})`
    : `${mix.name} (${mix.mode.toUpperCase()})`;

  const recipeSummary = isJa
    ? `${JA_BASE_LABELS[mix.recipe.base] ?? mix.recipe.base} / ${JA_ACCENT_LABELS[mix.recipe.accent] ?? mix.recipe.accent} / ${JA_ENGINE_LABELS[mix.recipe.engine] ?? mix.recipe.engine} / ${JA_PATTERN_LABELS[mix.recipe.pattern] ?? mix.recipe.pattern} / ${JA_SURFACE_LABELS[mix.recipe.surface] ?? mix.recipe.surface} / ${JA_FRAME_LABELS[mix.recipe.frame] ?? mix.recipe.frame} / ${JA_TITLEBAR_LABELS[mix.recipe.titlebar] ?? mix.recipe.titlebar}`
    : `${mix.recipe.base} / ${mix.recipe.accent} / ${mix.recipe.engine} / ${mix.recipe.pattern} / ${mix.recipe.surface} / ${mix.recipe.frame} / ${mix.recipe.titlebar}`;

  const patternJs = PATTERN_SNIPPETS[mix.canvas.pattern];
  const engineJs = buildEngineSnippet(mix.canvas.engine, mix);

  const canvasConfig = {
    engine: mix.canvas.engine,
    pattern: mix.canvas.pattern,
    palette: mix.canvas.palette,
    cellSize: mix.canvas.cellSize,
    speed: mix.canvas.speed,
    opacity: mix.canvas.opacity,
  };

  return `${promptLead}

# DITHERA #${mix.seed} — ${titleLine}
- ${recipeSummary}

## HTML
\`\`\`html
<canvas id="dithera-bg-canvas" aria-hidden="true"></canvas>
\`\`\`

## CSS
\`\`\`css
:root {
${cssVarsBlock}
}

#dithera-bg-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
  image-rendering: pixelated;
  contain: strict;
  opacity: ${mix.canvas.opacity};
}

${mix.customCss}
\`\`\`

## JavaScript
\`\`\`js
const CONFIG = ${JSON.stringify(canvasConfig, null, 2)};

function hexToRgb(hex) {
  const c = hex.replace('#', '').trim();
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

${patternJs}

${engineJs}

export function mountDitheraBackground(canvas = document.getElementById('dithera-bg-canvas')) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => {};
  const palette = CONFIG.palette.map(hexToRgb);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let rafId = null;
  let lastFrame = 0;
  const startTime = performance.now();

  const render = (timeSec) => {
    const cell = Math.max(1, Math.min(3, Math.round(CONFIG.cellSize || 2)));
    const w = Math.max(160, Math.min(1280, Math.ceil(window.innerWidth / cell)));
    const h = Math.max(120, Math.min(800, Math.ceil(window.innerHeight / cell)));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const field = new Float32Array(w * h);
    const t = timeSec * CONFIG.speed;
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) field[y * w + x] = samplePattern(x / w, ny, t);
    }
    const writePixel = (idx, rgb) => {
      const p = idx * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    };
    dither(field, w, h, palette, writePixel);
    ctx.putImageData(img, 0, 0);
  };

  render(0);

  const tick = (now) => {
    if (document.visibilityState !== 'hidden' && now - lastFrame >= 72) {
      lastFrame = now;
      render(((now - startTime) / 1000) * CONFIG.speed);
    }
    rafId = requestAnimationFrame(tick);
  };
  if (!reducedMotion) rafId = requestAnimationFrame(tick);

  const onResize = () => render(0);
  window.addEventListener('resize', onResize, { passive: true });
  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
  };
}

mountDitheraBackground();
\`\`\`
`;
}
