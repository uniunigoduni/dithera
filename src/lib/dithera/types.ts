export type DitherEngine =
  | 'atkinson'
  | 'bayer4'
  | 'bayer8'
  | 'floyd'
  | 'halftone'
  | 'pixelsort'
  | 'stipple'
  | 'ordered-cross'
  | 'riso-duotone'
  | 'zine-grain'
  | 'diamond-halftone'
  | 'living-ascii';

export type CanvasPattern =
  | 'waves'
  | 'radial'
  | 'diagonal'
  | 'grid-bloom'
  | 'plasma'
  | 'topography'
  | 'burst'
  | 'aurora'
  | 'circuit'
  | 'scan-bands';

export type ThemeMode = 'light' | 'dark';

export interface DitherCanvasConfig {
  engine: DitherEngine;
  palette: string[];
  pattern: CanvasPattern;
  cellSize: number;
  speed: number;
  opacity: number;
  angle?: number;
  misregisterPx?: number;
  threshold?: number;
  blendMode?: string;
}

export interface BasePaletteItem {
  id: string;
  label: string;
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceStrong: string;
  surfaceElevated: string;
  surfaceTint: string;
  text: string;
  muted: string;
  line: string;
  lineSoft: string;
  panelAlpha: string;
  inputBg: string;
  codeBg: string;
  shadowColor: string;
}

export interface AccentItem {
  id: string;
  label: string;
  mode: ThemeMode;
  accent: string;
  accentDim: string;
  accentContrast: string;
  cyan: string;
  amber: string;
  magenta: string;
  ok: string;
  warn: string;
  bad: string;
  unknown: string;
  canvasColors: string[];
}

export interface SurfaceTextureItem {
  id: string;
  label: string;
  buildCss: (mode: ThemeMode, lineColor: string, accentColor: string) => string;
}

export interface FrameStyleItem {
  id: string;
  label: string;
  buildCss: (mode: ThemeMode, lineColor: string, accentColor: string, shadowColor: string) => string;
}

export interface TitlebarStyleItem {
  id: string;
  label: string;
  buildCss: (mode: ThemeMode, surfaceStrong: string, accentColor: string, accentContrast: string) => string;
}

export interface DitheraMix {
  seed: string;
  name: string;
  subtitle: string;
  mode: ThemeMode;
  cssVars: Record<string, string>;
  canvas: DitherCanvasConfig;
  customCss: string;
  recipe: {
    base: string;
    accent: string;
    engine: DitherEngine;
    pattern: CanvasPattern;
    surface: string;
    frame: string;
    titlebar: string;
  };
}
