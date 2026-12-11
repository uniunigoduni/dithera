import type { DitherCanvasConfig, DitheraMix } from './types';
import {
  ACCENT_POOLS,
  BASE_PALETTES,
  ENGINES,
  FRAME_STYLES,
  PATTERNS,
  SURFACE_TEXTURES,
  TITLEBAR_STYLES,
} from './ingredients';

const SEED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SEED_LENGTH = 6;
const SEED_CHAR_SET = new Set(SEED_ALPHABET);

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne<T>(list: readonly T[], rand: () => number): T {
  const idx = Math.floor(rand() * list.length);
  return list[Math.min(idx, list.length - 1)];
}

function rangeFloat(rand: () => number, min: number, max: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((min + rand() * (max - min)) * factor) / factor;
}

export function generateRandomSeed(): string {
  const chars: string[] = [];
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(SEED_LENGTH);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < SEED_LENGTH; i++) {
      chars.push(SEED_ALPHABET[bytes[i] & 31]);
    }
    return chars.join('');
  }

  for (let i = 0; i < SEED_LENGTH; i++) {
    chars.push(SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)]);
  }
  return chars.join('');
}

export function normalizeSeed(raw: string): string {
  if (typeof raw !== 'string') return generateRandomSeed();
  const trimmed = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (trimmed.length !== SEED_LENGTH) return generateRandomSeed();
  for (let i = 0; i < trimmed.length; i++) {
    if (!SEED_CHAR_SET.has(trimmed[i])) return generateRandomSeed();
  }
  return trimmed;
}

export function createMixFromSeed(rawSeed: string): DitheraMix {
  const seed = normalizeSeed(rawSeed);
  const hash = fnv1a32(`dithera::v1::${seed}`);
  const rand = mulberry32(hash);

  // 1. Base palette -> match same light/dark accent pool
  const base = pickOne(BASE_PALETTES, rand);
  const matchingAccents = ACCENT_POOLS.filter((a) => a.mode === base.mode);
  const accent = pickOne(matchingAccents.length > 0 ? matchingAccents : ACCENT_POOLS, rand);

  // 2. Decomposed visual ingredients
  const engineItem = pickOne(ENGINES, rand);
  const patternItem = pickOne(PATTERNS, rand);
  const surface = pickOne(SURFACE_TEXTURES, rand);
  const frame = pickOne(FRAME_STYLES, rand);
  const titlebar = pickOne(TITLEBAR_STYLES, rand);

  // 3. Canvas tuning
  const cellSize =
    engineItem.minScale === engineItem.maxScale
      ? engineItem.minScale
      : Math.floor(rand() * (engineItem.maxScale - engineItem.minScale + 1)) + engineItem.minScale;
  const speed = rangeFloat(rand, 0.14, 0.42, 2);
  const opacity =
    base.mode === 'light'
      ? rangeFloat(rand, 0.48, 0.76, 2)
      : rangeFloat(rand, 0.56, 0.84, 2);
  const surfaceOpacity =
    base.mode === 'light'
      ? rangeFloat(rand, 0.9, 0.96, 2)
      : rangeFloat(rand, 0.86, 0.94, 2);

  const canvasPalette = [
    base.bg,
    ...accent.canvasColors.filter((c) => c.toLowerCase() !== base.bg.toLowerCase()),
  ];

  const canvas: DitherCanvasConfig = {
    engine: engineItem.id,
    palette: canvasPalette,
    pattern: patternItem.id,
    cellSize,
    speed,
    opacity,
    angle: engineItem.id === 'riso-duotone' || engineItem.id === 'halftone' ? 15 : undefined,
    misregisterPx: engineItem.id === 'riso-duotone' ? 2 : undefined,
  };

  const cssVars: Record<string, string> = {
    '--bg': base.bg,
    '--surface': base.surface,
    '--surface-strong': base.surfaceStrong,
    '--surface-elevated': base.surfaceElevated,
    '--surface-tint': base.surfaceTint,
    '--text': base.text,
    '--muted': base.muted,
    '--line': base.line,
    '--line-soft': base.lineSoft,
    '--accent': accent.accent,
    '--accent-dim': accent.accentDim,
    '--accent-contrast': accent.accentContrast,
    '--cyan': accent.cyan,
    '--amber': accent.amber,
    '--magenta': accent.magenta,
    '--panel-alpha': base.panelAlpha,
    '--ok': accent.ok,
    '--warn': accent.warn,
    '--bad': accent.bad,
    '--unknown': accent.unknown,
    '--input-bg': base.inputBg,
    '--code-bg': base.codeBg,
    '--shadow-color': base.shadowColor,
    '--dithera-surface-opacity': String(surfaceOpacity),
  };

  const customCss = [
    surface.buildCss(base.mode, base.line, accent.accent),
    frame.buildCss(base.mode, base.line, accent.accent, base.shadowColor),
    titlebar.buildCss(base.mode, base.surfaceStrong, accent.accent, accent.accentContrast),
  ]
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .join('\n\n');

  const name = `${base.label} × ${engineItem.label}`;
  const subtitle = `${patternItem.label} · ${surface.label} · ${frame.label}`;

  return {
    seed,
    name,
    subtitle,
    mode: base.mode,
    cssVars,
    canvas,
    customCss,
    recipe: {
      base: base.id,
      accent: accent.id,
      engine: engineItem.id,
      pattern: patternItem.id,
      surface: surface.id,
      frame: frame.id,
      titlebar: titlebar.id,
    },
  };
}

export function createRandomMix(): DitheraMix {
  return createMixFromSeed(generateRandomSeed());
}

export interface MixOverrides {
  baseId?: string;
  accentId?: string;
  engine?: import('./types').DitherEngine;
  pattern?: import('./types').CanvasPattern;
  surfaceId?: string;
  frameId?: string;
  titlebarId?: string;
}

export function createMixWithOverrides(overrides: MixOverrides, rawSeed?: string): DitheraMix {
  const seed = rawSeed ? normalizeSeed(rawSeed) : generateRandomSeed();
  const baseMix = createMixFromSeed(seed);
  const hash = fnv1a32(`dithera::override::${seed}`);
  const rand = mulberry32(hash);

  const lockedAccent = overrides.accentId
    ? ACCENT_POOLS.find((a) => a.id === overrides.accentId)
    : undefined;
  let base =
    (overrides.baseId ? BASE_PALETTES.find((b) => b.id === overrides.baseId) : undefined) ??
    BASE_PALETTES.find((b) => b.id === baseMix.recipe.base) ??
    BASE_PALETTES[0];
  if (!overrides.baseId && lockedAccent && base.mode !== lockedAccent.mode) {
    const modeBases = BASE_PALETTES.filter((b) => b.mode === lockedAccent.mode);
    if (modeBases.length > 0) base = pickOne(modeBases, rand);
  }

  const matchingAccents = ACCENT_POOLS.filter((a) => a.mode === base.mode);
  const accentFromOverride = overrides.accentId
    ? matchingAccents.find((a) => a.id === overrides.accentId)
    : undefined;
  const accentFromBase = matchingAccents.find((a) => a.id === baseMix.recipe.accent);
  const accent = accentFromOverride ?? accentFromBase ?? pickOne(matchingAccents, rand);

  const engineItem =
    (overrides.engine ? ENGINES.find((e) => e.id === overrides.engine) : undefined) ??
    ENGINES.find((e) => e.id === baseMix.recipe.engine) ??
    ENGINES[0];

  const patternItem =
    (overrides.pattern ? PATTERNS.find((p) => p.id === overrides.pattern) : undefined) ??
    PATTERNS.find((p) => p.id === baseMix.recipe.pattern) ??
    PATTERNS[0];

  const surface =
    (overrides.surfaceId ? SURFACE_TEXTURES.find((s) => s.id === overrides.surfaceId) : undefined) ??
    SURFACE_TEXTURES.find((s) => s.id === baseMix.recipe.surface) ??
    SURFACE_TEXTURES[0];

  const frame =
    (overrides.frameId ? FRAME_STYLES.find((f) => f.id === overrides.frameId) : undefined) ??
    FRAME_STYLES.find((f) => f.id === baseMix.recipe.frame) ??
    FRAME_STYLES[0];

  const titlebar =
    (overrides.titlebarId ? TITLEBAR_STYLES.find((t) => t.id === overrides.titlebarId) : undefined) ??
    TITLEBAR_STYLES.find((t) => t.id === baseMix.recipe.titlebar) ??
    TITLEBAR_STYLES[0];

  const cellSize =
    engineItem.minScale === engineItem.maxScale
      ? engineItem.minScale
      : Math.floor(rand() * (engineItem.maxScale - engineItem.minScale + 1)) + engineItem.minScale;
  const speed = rangeFloat(rand, 0.14, 0.42, 2);
  const opacity =
    base.mode === 'light'
      ? rangeFloat(rand, 0.48, 0.76, 2)
      : rangeFloat(rand, 0.56, 0.84, 2);
  const surfaceOpacity =
    base.mode === 'light'
      ? rangeFloat(rand, 0.9, 0.96, 2)
      : rangeFloat(rand, 0.86, 0.94, 2);

  const canvasPalette = [
    base.bg,
    ...accent.canvasColors.filter((c) => c.toLowerCase() !== base.bg.toLowerCase()),
  ];

  const canvas: DitherCanvasConfig = {
    engine: engineItem.id,
    palette: canvasPalette,
    pattern: patternItem.id,
    cellSize,
    speed,
    opacity,
    angle: engineItem.id === 'riso-duotone' || engineItem.id === 'halftone' ? 15 : undefined,
    misregisterPx: engineItem.id === 'riso-duotone' ? 2 : undefined,
  };

  const cssVars: Record<string, string> = {
    '--bg': base.bg,
    '--surface': base.surface,
    '--surface-strong': base.surfaceStrong,
    '--surface-elevated': base.surfaceElevated,
    '--surface-tint': base.surfaceTint,
    '--text': base.text,
    '--muted': base.muted,
    '--line': base.line,
    '--line-soft': base.lineSoft,
    '--accent': accent.accent,
    '--accent-dim': accent.accentDim,
    '--accent-contrast': accent.accentContrast,
    '--cyan': accent.cyan,
    '--amber': accent.amber,
    '--magenta': accent.magenta,
    '--panel-alpha': base.panelAlpha,
    '--ok': accent.ok,
    '--warn': accent.warn,
    '--bad': accent.bad,
    '--unknown': accent.unknown,
    '--input-bg': base.inputBg,
    '--code-bg': base.codeBg,
    '--shadow-color': base.shadowColor,
    '--dithera-surface-opacity': String(surfaceOpacity),
  };

  const customCss = [
    surface.buildCss(base.mode, base.line, accent.accent),
    frame.buildCss(base.mode, base.line, accent.accent, base.shadowColor),
    titlebar.buildCss(base.mode, base.surfaceStrong, accent.accent, accent.accentContrast),
  ]
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .join('\n\n');

  return {
    seed,
    name: `${base.label} × ${engineItem.label}`,
    subtitle: `${patternItem.label} · ${surface.label} · ${frame.label}`,
    mode: base.mode,
    cssVars,
    canvas,
    customCss,
    recipe: {
      base: base.id,
      accent: accent.id,
      engine: engineItem.id,
      pattern: patternItem.id,
      surface: surface.id,
      frame: frame.id,
      titlebar: titlebar.id,
    },
  };
}
