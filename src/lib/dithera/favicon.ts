import type { DitheraMix } from "./types";

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export interface FaviconPalette {
  bg: string;
  accent: string;
  text: string;
  mode: "light" | "dark";
}

export const DEFAULT_FAVICON_PALETTE: FaviconPalette = {
  bg: "#f4f1ea",
  accent: "#2563eb",
  text: "#111827",
  mode: "light",
};

/**
 * Generates a 16x16 grid of hex colors representing a pixel-crisp
 * 4x4 Bayer ordered-dithered sphere framed in a 1px border.
 */
export function buildDitherSphereGrid(palette: FaviconPalette): string[][] {
  const size = 16;
  const cx = 7.5;
  const cy = 7.5;
  const radius = 5.75;
  const lx = -0.48;
  const ly = -0.52;
  const lz = 0.706;

  const isDark = palette.mode === "dark";
  const canvasBg = palette.bg;
  const frameColor = isDark ? palette.accent : palette.text;
  const lightTone = isDark ? palette.text : palette.bg;
  const midTone = palette.accent;
  const darkTone = isDark ? palette.bg : palette.text;

  const grid: string[][] = [];
  for (let y = 0; y < size; y++) {
    const row: string[] = [];
    for (let x = 0; x < size; x++) {
      if (x === 0 || x === size - 1 || y === 0 || y === size - 1) {
        row.push(frameColor);
        continue;
      }
      const dx = (x - cx) / radius;
      const dy = (y - cy) / radius;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1.0) {
        row.push(canvasBg);
        continue;
      }
      const nz = Math.sqrt(1 - d2);
      const lambert = Math.max(0, dx * lx + dy * ly + nz * lz);
      const v = Math.max(0, Math.min(1, Math.pow(lambert, 0.85) * 1.18 - 0.06));
      const threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16;
      const t = v * 2;
      if (t < 1) {
        row.push(t > threshold ? midTone : darkTone);
      } else {
        row.push(t - 1 > threshold ? lightTone : midTone);
      }
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Builds a compact, pixel-crisp 16x16 SVG string with horizontal run-length merging.
 */
export function buildDitherSphereSvg(palette: FaviconPalette = DEFAULT_FAVICON_PALETTE): string {
  const grid = buildDitherSphereGrid(palette);
  const rects: string[] = [];

  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const color = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === color) w++;
      if (color !== palette.bg) {
        rects.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${color}"/>`);
      }
      x += w;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" fill="${palette.bg}"/>${rects.join("")}</svg>`;
}

export function updateDynamicFavicon(mix: DitheraMix): void {
  if (typeof document === "undefined") return;
  const bg = mix.cssVars["--bg"] || DEFAULT_FAVICON_PALETTE.bg;
  const accent = mix.cssVars["--accent"] || DEFAULT_FAVICON_PALETTE.accent;
  const text = mix.cssVars["--text"] || DEFAULT_FAVICON_PALETTE.text;
  const svg = buildDitherSphereSvg({ bg, accent, text, mode: mix.mode });
  const dataUrl = `data:image/svg+xml,${encodeURIComponent(svg)}`;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-dithera-favicon]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    link.setAttribute("data-dithera-favicon", "");
    document.head.appendChild(link);
  }
  link.href = dataUrl;
}
