import type { CanvasPattern, DitherEngine, DitheraMix } from "../lib/dithera/types";
import {
  LIVING_ASCII_ANGLE_BINS,
  LIVING_ASCII_CELL_H,
  LIVING_ASCII_CELL_W,
  LIVING_ASCII_GLYPHS,
  LIVING_ASCII_RAMP_COUNT,
  LIVING_ASCII_WEIGHT_LEVELS,
} from "../lib/dithera/living-ascii-glyphs";
import type { MixOverrides } from "../lib/dithera/mixer";
import {
  JA_BASE_LABELS,
  JA_ENGINE_LABELS,
  JA_MODE_LABELS,
  JA_SURFACE_LABELS,
  JA_UI,
} from "../lib/dithera/ja-lexicon";

function isJaLocale(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang === "ja";
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function applyDitherToImageData(
  src: ImageData,
  paletteHex: string[],
  engine: DitherEngine,
): ImageData {
  const { width: w, height: h, data } = src;
  const out = new ImageData(w, h);
  const pal = (paletteHex.length >= 2 ? paletteHex : ["#ffffff", "#111111"]).map(hexToRgb);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lum[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
  }

  const write = (idx: number, rgb: [number, number, number]) => {
    const p = idx * 4;
    out.data[p] = rgb[0];
    out.data[p + 1] = rgb[1];
    out.data[p + 2] = rgb[2];
    out.data[p + 3] = 255;
  };

  const levels = pal.length - 1;
  if (engine === "atkinson" || engine === "floyd") {
    const buf = new Float32Array(lum);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const old = Math.max(0, Math.min(1, buf[i]));
        const qi = Math.round(old * levels);
        const next = qi / levels;
        const err = old - next;
        write(i, pal[qi]);
        if (engine === "atkinson") {
          const e = err / 8;
          if (x + 1 < w) buf[i + 1] += e;
          if (x + 2 < w) buf[i + 2] += e;
          if (y + 1 < h) {
            if (x > 0) buf[i + w - 1] += e;
            buf[i + w] += e;
            if (x + 1 < w) buf[i + w + 1] += e;
          }
          if (y + 2 < h) buf[i + 2 * w] += e;
        } else {
          if (x + 1 < w) buf[i + 1] += (err * 7) / 16;
          if (y + 1 < h) {
            if (x > 0) buf[i + w - 1] += (err * 3) / 16;
            buf[i + w] += (err * 5) / 16;
            if (x + 1 < w) buf[i + w + 1] += (err * 1) / 16;
          }
        }
      }
    }
  } else if (engine === "diamond-halftone") {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const u = ((x + y) & 3) - 1.5;
        const v = (((x - y) % 4) + 4) % 4 - 1.5;
        const d = (Math.abs(u) + Math.abs(v)) / 3.0;
        const qi = Math.max(0, Math.min(levels, Math.round((lum[i] + (d - 0.5) * 0.65) * levels)));
        write(i, pal[qi]);
      }
    }
  } else if (engine === "living-ascii") {
    // 2D Sobel structure tensor per 5x7 cell -> 32 equal-density directional stroke glyphs + 10 ramp glyphs
    const cw = LIVING_ASCII_CELL_W;
    const ch = LIVING_ASCII_CELL_H;
    const cols = Math.ceil(w / cw);
    const rows = Math.ceil(h / ch);
    const bgCol = pal[0];

    for (let cy = 0; cy < rows; cy++) {
      const py0 = cy * ch;
      const maxY = Math.min(ch, h - py0);
      for (let cx = 0; cx < cols; cx++) {
        const px0 = cx * cw;
        const maxX = Math.min(cw, w - px0);

        let sumLum = 0;
        let jxx = 0;
        let jyy = 0;
        let jxy = 0;
        let count = 0;

        for (let ly = 0; ly < maxY; ly++) {
          const y = py0 + ly;
          const ym = y > 0 ? y - 1 : 0;
          const yp = y + 1 < h ? y + 1 : h - 1;
          for (let lx = 0; lx < maxX; lx++) {
            const x = px0 + lx;
            const xm = x > 0 ? x - 1 : 0;
            const xp = x + 1 < w ? x + 1 : w - 1;
            const l = lum[y * w + x];
            sumLum += l;
            count++;

            const gx =
              -lum[ym * w + xm] + lum[ym * w + xp]
              - 2 * lum[y * w + xm] + 2 * lum[y * w + xp]
              - lum[yp * w + xm] + lum[yp * w + xp];
            const gy =
              -lum[ym * w + xm] - 2 * lum[ym * w + x] - lum[ym * w + xp]
              + lum[yp * w + xm] + 2 * lum[yp * w + x] + lum[yp * w + xp];
            jxx += gx * gx;
            jyy += gy * gy;
            jxy += gx * gy;
          }
        }

        const avgLum = count > 0 ? sumLum / count : 0;
        const trace = jxx + jyy;
        const diff = jxx - jyy;
        const aniso = Math.hypot(diff, 2 * jxy);
        const coherence = trace > 1e-4 ? aniso / trace : 0;

        let glyphIdx: number;
        if (coherence < 0.22 || trace < 0.06) {
          glyphIdx = Math.min(LIVING_ASCII_RAMP_COUNT - 1, Math.floor(avgLum * LIVING_ASCII_RAMP_COUNT));
        } else {
          // Dominant tangent direction (perpendicular to gradient)
          let theta = 0.5 * Math.atan2(2 * jxy, diff) + Math.PI / 2;
          theta = ((theta % Math.PI) + Math.PI) % Math.PI;
          const bin = Math.floor((theta / Math.PI) * LIVING_ASCII_ANGLE_BINS) % LIVING_ASCII_ANGLE_BINS;
          const weight = Math.min(LIVING_ASCII_WEIGHT_LEVELS - 1, Math.floor(avgLum * LIVING_ASCII_WEIGHT_LEVELS));
          glyphIdx = LIVING_ASCII_RAMP_COUNT + weight * LIVING_ASCII_ANGLE_BINS + bin;
        }

        const glyph = LIVING_ASCII_GLYPHS[glyphIdx];
        const fgIdx = Math.max(1, Math.min(levels, Math.round(avgLum * levels)));
        const fgCol = pal[fgIdx];

        for (let ly = 0; ly < maxY; ly++) {
          const rowBits = glyph[ly];
          const rowBase = (py0 + ly) * w + px0;
          for (let lx = 0; lx < maxX; lx++) {
            write(rowBase + lx, (rowBits & (1 << (4 - lx))) ? fgCol : bgCol);
          }
        }
      }
    }
  } else if (engine === "halftone" || engine === "riso-duotone") {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const dx = (x % 4) - 1.5;
        const dy = (y % 4) - 1.5;
        const dot = Math.hypot(dx, dy) / 2.2;
        const qi = Math.max(0, Math.min(levels, Math.round((lum[i] + (dot - 0.5) * 0.65) * levels)));
        write(i, pal[qi]);
      }
    }
  } else if (engine === "pixelsort") {
    const sorted = new Float32Array(lum);
    const threshold = 0.38;
    const maxSeg = Math.max(4, Math.floor(h * 0.45));
    const segBuf = new Float32Array(maxSeg);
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
            for (let k = 0; k < len; k++) sorted[(start + k) * w + x] = sub[k];
          }
        } else {
          y++;
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      const qi = Math.max(0, Math.min(levels, Math.round(sorted[i] * levels)));
      write(i, pal[qi]);
    }
  } else {
    // bayer4 / bayer8 / ordered-cross / stipple / zine-grain
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let threshold: number;
        if (engine === "stipple" || engine === "zine-grain") {
          const raw = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          threshold = raw - Math.floor(raw);
          if (engine === "zine-grain") threshold = 0.5 + (threshold - 0.5) * 0.6;
        } else if (engine === "ordered-cross") {
          const cross = ((x + y) & 3) === 0 || ((x - y) & 3) === 0 ? 0.22 : -0.18;
          threshold = BAYER4[y & 3][x & 3] / 16 + cross * 0.4;
        } else if (engine === "bayer8") {
          const bx = (x & 3) ^ ((y & 4) ? 2 : 0);
          const by = (y & 3) ^ ((x & 4) ? 2 : 0);
          threshold = (BAYER4[by][bx] + (((x & 4) >> 2) + ((y & 4) >> 1)) * 0.25) / 16;
        } else {
          threshold = BAYER4[y & 3][x & 3] / 16;
        }
        const v = lum[i] + (threshold - 0.5) / Math.max(1, levels);
        const qi = Math.max(0, Math.min(levels, Math.round(v * levels)));
        write(i, pal[qi]);
      }
    }
  }

  return out;
}

function initImageDitherTool(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>("[data-img-input]");
  const sampleBtn = root.querySelector<HTMLButtonElement>("[data-img-sample]");
  const engineSel = root.querySelector<HTMLSelectElement>("[data-img-engine]");
  const palSel = root.querySelector<HTMLSelectElement>("[data-img-palette-mode]");
  const scaleInput = root.querySelector<HTMLInputElement>("[data-img-scale]");
  const scaleVal = root.querySelector<HTMLElement>("[data-img-scale-val]");
  const dlBtn = root.querySelector<HTMLButtonElement>("[data-img-download]");
  const canvas = root.querySelector<HTMLCanvasElement>("[data-img-canvas]");
  if (!canvas) return;

  let sourceImage: HTMLImageElement | null = null;

  const workCanvas = document.createElement("canvas");

  const render = () => {
    const ctx = canvas.getContext("2d");
    const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx || !workCtx) return;

    const scale = Math.max(1, Number(scaleInput?.value ?? "2") || 2);
    if (scaleVal) scaleVal.textContent = `${scale}px`;

    const origW = sourceImage ? (sourceImage.naturalWidth || sourceImage.width) : 640;
    const origH = sourceImage ? (sourceImage.naturalHeight || sourceImage.height) : 400;

    // Keep exact original dimensions on the output canvas (and downloaded PNG)
    if (canvas.width !== origW || canvas.height !== origH) {
      canvas.width = origW;
      canvas.height = origH;
    }

    // Compute dither on the scale-adjusted grid (with a safety cap for huge photos)
    let procW = Math.max(1, Math.round(origW / scale));
    let procH = Math.max(1, Math.round(origH / scale));
    const maxPixels = 2_000_000;
    if (procW * procH > maxPixels) {
      const shrink = Math.sqrt(maxPixels / (procW * procH));
      procW = Math.max(1, Math.round(procW * shrink));
      procH = Math.max(1, Math.round(procH * shrink));
    }

    if (workCanvas.width !== procW || workCanvas.height !== procH) {
      workCanvas.width = procW;
      workCanvas.height = procH;
    }

    if (sourceImage) {
      workCtx.clearRect(0, 0, procW, procH);
      workCtx.drawImage(sourceImage, 0, 0, procW, procH);
    } else {
      const grad = workCtx.createRadialGradient(
        procW * 0.35,
        procH * 0.35,
        procW * 0.05,
        procW * 0.5,
        procH * 0.5,
        procW * 0.72,
      );
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.5, "#808080");
      grad.addColorStop(1, "#000000");
      workCtx.fillStyle = grad;
      workCtx.fillRect(0, 0, procW, procH);
    }

    const mix = window.__dithera?.getCurrentMix();
    const mode = palSel?.value ?? "active";
    let palette = ["#111111", "#ffffff"];
    if (mode === "active" && mix) {
      palette = [mix.cssVars["--text"], mix.cssVars["--accent"], mix.cssVars["--surface"]].filter(Boolean);
    } else if (mode === "duotone" && mix) {
      palette = [mix.cssVars["--accent"], mix.cssVars["--surface"]].filter(Boolean);
    }

    const engine = (engineSel?.value as DitherEngine) || mix?.recipe.engine || "atkinson";
    const imgData = workCtx.getImageData(0, 0, procW, procH);
    const dithered = applyDitherToImageData(imgData, palette, engine);

    if (procW === origW && procH === origH) {
      ctx.putImageData(dithered, 0, 0);
    } else {
      workCtx.putImageData(dithered, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, origW, origH);
      ctx.drawImage(workCanvas, 0, 0, procW, procH, 0, 0, origW, origH);
    }
  };

  const dropzone = root.querySelector<HTMLElement>("[data-img-dropzone]");
  let objectUrl: string | null = null;
  const loadImageFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const nextUrl = URL.createObjectURL(file);
    objectUrl = nextUrl;
    const img = new Image();
    img.onload = () => {
      sourceImage = img;
      render();
    };
    img.src = nextUrl;
  };

  input?.addEventListener("change", () => {
    loadImageFile(input.files?.[0]);
  });

  let dragDepth = 0;
  const setDragOver = (active: boolean) => {
    dropzone?.classList.toggle("is-dragover", active);
  };

  root.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth += 1;
    setDragOver(true);
  });
  root.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    setDragOver(true);
  });
  root.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setDragOver(false);
  });
  root.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    loadImageFile(file);
  });

  sampleBtn?.addEventListener("click", () => {
    sourceImage = null;
    render();
  });
  engineSel?.addEventListener("change", render);
  palSel?.addEventListener("change", render);
  scaleInput?.addEventListener("input", render);
  dlBtn?.addEventListener("click", () => {
    const a = document.createElement("a");
    a.download = `dithera-${window.__dithera?.getCurrentMix().seed ?? "export"}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  });

  const syncImageSettingsFromMix = (mix: DitheraMix) => {
    if (engineSel) engineSel.value = mix.recipe.engine;
    let seedHash = 0;
    for (let i = 0; i < mix.seed.length; i++) {
      seedHash = (seedHash * 31 + mix.seed.charCodeAt(i)) >>> 0;
    }
    if (palSel) {
      const modes = ["active", "active", "duotone", "bw"];
      palSel.value = modes[seedHash % modes.length];
    }
    if (scaleInput) {
      const nextScale = 1 + ((seedHash >>> 3) % 4);
      scaleInput.value = String(nextScale);
    }
  };

  window.addEventListener("dithera:change", (e) => {
    const mix = (e as CustomEvent<DitheraMix>).detail;
    syncImageSettingsFromMix(mix);
    render();
  });

  const initialMix = window.__dithera?.getCurrentMix();
  if (initialMix) syncImageSettingsFromMix(initialMix);
  render();
}

function initPaletteInspector(root: HTMLElement): void {
  const grid = root.querySelector<HTMLElement>("[data-contrast-grid]");
  const code = root.querySelector<HTMLElement>("[data-css-output]");
  if (!grid || !code) return;

  const render = (mix: DitheraMix) => {
    const isJa = isJaLocale();
    const pairs: [string, string, string][] = [
      [isJa ? JA_UI.contrastTextSurface : "Text / Surface", mix.cssVars["--text"], mix.cssVars["--surface"]],
      [isJa ? JA_UI.contrastMutedSurface : "Muted / Surface", mix.cssVars["--muted"], mix.cssVars["--surface"]],
      [isJa ? JA_UI.contrastAccentSurface : "Accent / Surface", mix.cssVars["--accent"], mix.cssVars["--surface"]],
      [isJa ? JA_UI.contrastAccentText : "Accent Text / Accent", mix.cssVars["--accent-contrast"], mix.cssVars["--accent"]],
    ];
    grid.innerHTML = pairs
      .map(([label, fg, bg]) => {
        const ratio = fg && bg ? contrastRatio(fg, bg) : 0;
        const grade = ratio >= 7
          ? (isJa ? JA_UI.gradeAAA : "AAA")
          : ratio >= 4.5
            ? (isJa ? JA_UI.gradeAA : "AA")
            : (isJa ? JA_UI.gradeLarge : "LARGE");
        return `<div class="tool-spec-tile">
          <span class="dithera-spec-label">${label}</span>
          <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
            <span class="dithera-swatch" style="background:${fg}"></span>
            <span class="dithera-swatch" style="background:${bg}"></span>
            <strong>${ratio}:1</strong>
            <span class="tool-chip tool-chip--ok">${grade}</span>
          </div>
        </div>`;
      })
      .join("");

    const lines = Object.entries(mix.cssVars).map(([k, v]) => `  ${k}: ${v};`);
    code.textContent = `/* DITHERA ${mix.seed} — ${mix.name} (${mix.mode}) */\n:root {\n${lines.join("\n")}\n}`;
  };

  const current = window.__dithera?.getCurrentMix();
  if (current) render(current);
  window.addEventListener("dithera:change", (e) => render((e as CustomEvent<DitheraMix>).detail));
}

function initLayerMixer(root: HTMLElement): void {
  const selects = root.querySelectorAll<HTMLSelectElement>("[data-layer-select]");
  const applyBtn = root.querySelector<HTMLButtonElement>("[data-layer-apply]");
  const rollBtn = root.querySelector<HTMLButtonElement>("[data-layer-roll-unlocked]");

  const syncFromMix = (mix: DitheraMix) => {
    const map: Record<string, string> = {
      base: mix.recipe.base,
      accent: mix.recipe.accent,
      engine: mix.recipe.engine,
      pattern: mix.recipe.pattern,
      surface: mix.recipe.surface,
      frame: mix.recipe.frame,
      titlebar: mix.recipe.titlebar,
    };
    selects.forEach((sel) => {
      const k = sel.dataset.layerSelect;
      if (k && map[k]) sel.value = map[k];
    });
  };

  const readOverrides = (onlyLocked: boolean): MixOverrides => {
    const out: MixOverrides = {};
    selects.forEach((sel) => {
      const k = sel.dataset.layerSelect;
      if (!k) return;
      const lock = root.querySelector<HTMLInputElement>(`[data-lock="${k}"]`);
      if (onlyLocked && !lock?.checked) return;
      if (k === "base") out.baseId = sel.value;
      if (k === "accent") out.accentId = sel.value;
      if (k === "engine") out.engine = sel.value as DitherEngine;
      if (k === "pattern") out.pattern = sel.value as CanvasPattern;
      if (k === "surface") out.surfaceId = sel.value;
      if (k === "frame") out.frameId = sel.value;
      if (k === "titlebar") out.titlebarId = sel.value;
    });
    return out;
  };

  const syncLockClasses = () => {
    root.querySelectorAll<HTMLElement>(".dithera-layer-row").forEach((row) => {
      const cb = row.querySelector<HTMLInputElement>("input[data-lock]");
      row.classList.toggle("is-locked", Boolean(cb?.checked));
    });
  };
  root.querySelectorAll<HTMLInputElement>("input[data-lock]").forEach((cb) => {
    cb.addEventListener("change", syncLockClasses);
  });
  syncLockClasses();

  window.__dithera?.setShuffleOverridesProvider(() => {
    const locked = readOverrides(true);
    return Object.keys(locked).length > 0 ? locked : null;
  });

  applyBtn?.addEventListener("click", () => {
    window.__dithera?.applyCustomMix(readOverrides(false));
  });
  rollBtn?.addEventListener("click", () => {
    window.__dithera?.applyCustomMix(readOverrides(true));
  });

  const current = window.__dithera?.getCurrentMix();
  if (current) syncFromMix(current);
  window.addEventListener("dithera:change", (e) => syncFromMix((e as CustomEvent<DitheraMix>).detail));
}

function initFavoritesArchive(root: HTMLElement): void {
  const listEl = root.querySelector<HTMLElement>("[data-fav-list]");
  const emptyEl = root.querySelector<HTMLElement>("[data-fav-empty]");
  const countEl = root.querySelector<HTMLElement>("[data-fav-count]");
  const exportBtn = root.querySelector<HTMLButtonElement>("[data-fav-export]");
  if (!listEl || !emptyEl) return;

  const render = () => {
    const favs = window.__dithera?.getFavorites() ?? [];
    emptyEl.hidden = favs.length > 0;
    if (countEl) countEl.textContent = String(favs.length);
    const isJa = isJaLocale();
    listEl.innerHTML = favs
      .map((f) => {
        const baseL = isJa ? (JA_BASE_LABELS[f.recipe.base] ?? f.recipe.base) : f.recipe.base;
        const engL = isJa ? (JA_ENGINE_LABELS[f.recipe.engine] ?? f.recipe.engine) : f.recipe.engine;
        const surfL = isJa ? (JA_SURFACE_LABELS[f.recipe.surface] ?? f.recipe.surface) : f.recipe.surface;
        const modeL = isJa ? JA_MODE_LABELS[f.mode] : f.mode.toUpperCase();
        const titleL = isJa ? `${baseL} × ${engL}` : f.name;
        const applyL = isJa ? JA_UI.apply : "Apply";
        const removeL = isJa ? JA_UI.remove : "Remove";
        return `<div class="tool-hub-card">
        <div class="tool-hub-card__head" style="display:flex;justify-content:space-between;align-items:center;">
          <span class="tool-mini-tag">#${f.seed}</span>
          <span class="tool-chip">${modeL}</span>
        </div>
        <h3 class="tool-hub-card__title">${titleL}</h3>
        <p class="tool-hub-card__desc">${baseL} · ${engL} · ${surfL}</p>
        <div class="dithera-recipe-actions" style="margin-top:10px;">
          <button type="button" class="tool-button" data-fav-load="${f.seed}">${applyL}</button>
          <button type="button" class="tool-button" data-fav-del="${f.seed}">${removeL}</button>
        </div>
      </div>`;
      })
      .join("");
  };

  listEl.addEventListener("click", (e) => {
    const btn = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-fav-load], [data-fav-del]") : null;
    if (!btn) return;
    if (btn.dataset.favLoad) window.__dithera?.applySeed(btn.dataset.favLoad);
    if (btn.dataset.favDel) window.__dithera?.removeFavorite(btn.dataset.favDel);
  });

  exportBtn?.addEventListener("click", () => {
    const favs = window.__dithera?.getFavorites() ?? [];
    const blob = new Blob([JSON.stringify({ favorites: favs }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.download = "dithera-favorites.json";
    a.href = URL.createObjectURL(blob);
    a.click();
  });

  window.addEventListener("dithera:favorites", render);
  render();
}

function bootTools(): void {
  const imgRoot = document.querySelector<HTMLElement>("[data-tool-image-dither]");
  if (imgRoot) initImageDitherTool(imgRoot);
  const layerRoot = document.querySelector<HTMLElement>("[data-tool-layer-mixer]");
  if (layerRoot) initLayerMixer(layerRoot);
  const favRoot = document.querySelector<HTMLElement>("[data-tool-favorites]");
  if (favRoot) initFavoritesArchive(favRoot);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootTools, { once: true });
} else {
  bootTools();
}
