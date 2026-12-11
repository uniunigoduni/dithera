import {
  createMixFromSeed,
  createMixWithOverrides,
  createRandomMix,
  normalizeSeed,
  type MixOverrides,
} from "../lib/dithera/mixer";
import { DitherBackgroundEngine } from "../lib/dithera/dither-engine";
import { buildPromptMarkdown } from "../lib/dithera/prompt-export";
import { updateDynamicFavicon } from "../lib/dithera/favicon";
import type { DitherEngine, DitheraMix } from "../lib/dithera/types";
import {
  JA_ACCENT_LABELS,
  JA_BASE_LABELS,
  JA_ENGINE_LABELS,
  JA_FRAME_LABELS,
  JA_MODE_LABELS,
  JA_PATTERN_LABELS,
  JA_SURFACE_LABELS,
  JA_TITLEBAR_LABELS,
  JA_UI,
} from "../lib/dithera/ja-lexicon";
import {
  ACCENT_POOLS,
  BASE_PALETTES,
  ENGINES,
  FRAME_STYLES,
  PATTERNS,
  SURFACE_TEXTURES,
  TITLEBAR_STYLES,
} from "../lib/dithera/ingredients";

function isJaLocale(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang === "ja";
}

function resolveRecipeLabels(mix: DitheraMix, isJa: boolean) {
  if (isJa) {
    return {
      base: JA_BASE_LABELS[mix.recipe.base] ?? mix.recipe.base,
      accent: JA_ACCENT_LABELS[mix.recipe.accent] ?? mix.recipe.accent,
      engine: JA_ENGINE_LABELS[mix.recipe.engine] ?? mix.recipe.engine,
      pattern: JA_PATTERN_LABELS[mix.recipe.pattern] ?? mix.recipe.pattern,
      surface: JA_SURFACE_LABELS[mix.recipe.surface] ?? mix.recipe.surface,
      frame: JA_FRAME_LABELS[mix.recipe.frame] ?? mix.recipe.frame,
      titlebar: JA_TITLEBAR_LABELS[mix.recipe.titlebar] ?? mix.recipe.titlebar,
      mode: JA_MODE_LABELS[mix.mode],
    };
  }
  return {
    base: BASE_PALETTES.find((b) => b.id === mix.recipe.base)?.label ?? mix.recipe.base,
    accent: ACCENT_POOLS.find((a) => a.id === mix.recipe.accent)?.label ?? mix.recipe.accent,
    engine: ENGINES.find((e) => e.id === mix.recipe.engine)?.label ?? mix.recipe.engine,
    pattern: PATTERNS.find((p) => p.id === mix.recipe.pattern)?.label ?? mix.recipe.pattern,
    surface: SURFACE_TEXTURES.find((s) => s.id === mix.recipe.surface)?.label ?? mix.recipe.surface,
    frame: FRAME_STYLES.find((f) => f.id === mix.recipe.frame)?.label ?? mix.recipe.frame,
    titlebar: TITLEBAR_STYLES.find((t) => t.id === mix.recipe.titlebar)?.label ?? mix.recipe.titlebar,
    mode: mix.mode.toUpperCase(),
  };
}

const HISTORY_STORAGE_KEY = "dithera:history:v1";
const INDEX_STORAGE_KEY = "dithera:index:v1";
const FAVORITES_STORAGE_KEY = "dithera:favorites:v1";
const DEV_FAVORITES_ENDPOINT = "/__dithera/favorites";
const MAX_HISTORY = 50;
const COPIED_FEEDBACK_MS = 1200;

export interface FavoriteEntry {
  seed: string;
  name: string;
  mode: DitheraMix["mode"];
  recipe: DitheraMix["recipe"];
  savedAt: string;
}

export interface DitheraRuntimeApi {
  getCurrentMix: () => DitheraMix;
  applySeed: (seed: string) => void;
  applyCustomMix: (overrides: MixOverrides) => void;
  shuffle: () => void;
  getFavorites: () => FavoriteEntry[];
  removeFavorite: (seed: string) => void;
  copyCssTokens: () => Promise<boolean>;
  setShuffleOverridesProvider: (provider: (() => MixOverrides | null) | null) => void;
}

declare global {
  interface Window {
    __dithera?: DitheraRuntimeApi;
  }
}

interface BarElements {
  bar: HTMLElement | null;
  prevBtn: HTMLButtonElement | null;
  nextBtn: HTMLButtonElement | null;
  seedBtn: HTMLButtonElement | null;
  nameEl: HTMLElement | null;
  modeBadgeEl: HTMLElement | null;
  shuffleBtn: HTMLButtonElement | null;
  favBtn: HTMLButtonElement | null;
}

const IS_DEV = Boolean((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV);
let initialized = false;

function readSessionHistory(): { history: string[]; index: number } {
  try {
    const rawHistory = sessionStorage.getItem(HISTORY_STORAGE_KEY);
    const rawIndex = sessionStorage.getItem(INDEX_STORAGE_KEY);
    if (!rawHistory) return { history: [], index: -1 };
    const parsed = JSON.parse(rawHistory);
    if (!Array.isArray(parsed)) return { history: [], index: -1 };
    const history = parsed
      .filter((item): item is string => typeof item === "string" && item.length > 0)
      .slice(-MAX_HISTORY);
    if (history.length === 0) return { history: [], index: -1 };
    const parsedIndex = rawIndex !== null ? Number.parseInt(rawIndex, 10) : history.length - 1;
    const index =
      Number.isInteger(parsedIndex) && parsedIndex >= 0 && parsedIndex < history.length
        ? parsedIndex
        : history.length - 1;
    return { history, index };
  } catch {
    return { history: [], index: -1 };
  }
}

function writeSessionHistory(history: string[], index: number): void {
  try {
    sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    sessionStorage.setItem(INDEX_STORAGE_KEY, String(index));
  } catch {
    // ignore
  }
}

function isFavoriteEntry(value: unknown): value is FavoriteEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.seed === "string" &&
    v.seed.length > 0 &&
    typeof v.name === "string" &&
    (v.mode === "light" || v.mode === "dark") &&
    typeof v.savedAt === "string"
  );
}

function readLocalFavorites(): FavoriteEntry[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isFavoriteEntry);
  } catch {
    return [];
  }
}

function writeLocalFavorites(favorites: FavoriteEntry[]): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // ignore
  }
}

function mergeFavorites(localList: FavoriteEntry[], remoteList: FavoriteEntry[]): FavoriteEntry[] {
  const bySeed = new Map<string, FavoriteEntry>();
  for (const item of [...remoteList, ...localList]) {
    const existing = bySeed.get(item.seed);
    if (!existing || (Date.parse(item.savedAt) || 0) >= (Date.parse(existing.savedAt) || 0)) {
      bySeed.set(item.seed, item);
    }
  }
  return Array.from(bySeed.values()).sort(
    (a, b) => (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0),
  );
}

async function fetchDevFavorites(): Promise<FavoriteEntry[] | null> {
  if (!IS_DEV) return null;
  try {
    const res = await fetch(DEV_FAVORITES_ENDPOINT, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    const list = Array.isArray(data)
      ? data
      : data && typeof data === "object" && Array.isArray((data as { favorites?: unknown }).favorites)
        ? (data as { favorites: unknown[] }).favorites
        : [];
    return list.filter(isFavoriteEntry);
  } catch {
    return null;
  }
}

async function persistDevFavorites(favorites: FavoriteEntry[]): Promise<void> {
  if (!IS_DEV) return;
  try {
    await fetch(DEV_FAVORITES_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ updatedAt: new Date().toISOString(), favorites }),
    });
  } catch {
    // ignore
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true'], [contenteditable='']"));
}

function queryBarElements(): BarElements {
  const bar = document.querySelector<HTMLElement>("[data-dithera-bar]");
  const scope: ParentNode = bar ?? document;
  return {
    bar,
    prevBtn: scope.querySelector<HTMLButtonElement>("[data-dithera-prev]"),
    nextBtn: scope.querySelector<HTMLButtonElement>("[data-dithera-next]"),
    seedBtn: scope.querySelector<HTMLButtonElement>("[data-dithera-seed]"),
    nameEl: scope.querySelector<HTMLElement>("[data-dithera-name]"),
    modeBadgeEl: scope.querySelector<HTMLElement>("[data-dithera-mode-badge]"),
    shuffleBtn: scope.querySelector<HTMLButtonElement>("[data-dithera-shuffle]"),
    favBtn: scope.querySelector<HTMLButtonElement>("[data-dithera-fav]"),
  };
}

function ensureBgCanvas(): HTMLCanvasElement {
  const legacyCanvas = document.getElementById("silicon-field-canvas");
  if (legacyCanvas) {
    legacyCanvas.style.display = "none";
    legacyCanvas.setAttribute("aria-hidden", "true");
  }

  let canvas = document.getElementById("dithera-bg-canvas") as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "dithera-bg-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
  }

  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.zIndex = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.imageRendering = "pixelated";
  canvas.style.contain = "strict";
  return canvas;
}

function ensureMixStyleElement(): HTMLStyleElement {
  let styleEl = document.getElementById("dithera-mix-style") as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "dithera-mix-style";
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function buildMixUrl(seed: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("mix", seed);
  return url.toString();
}

function formatCssTokens(mix: DitheraMix): string {
  const lines = Object.entries(mix.cssVars).map(([k, v]) => `  ${k}: ${v};`);
  return `/* DITHERA Mix ${mix.seed} — ${mix.name} (${mix.mode}) */\n:root {\n${lines.join("\n")}\n}\n`;
}

function updateLiveRecipeDom(mix: DitheraMix): void {
  const isJa = isJaLocale();
  const labels = resolveRecipeLabels(mix, isJa);
  const displayName = isJa ? `${labels.base} × ${labels.engine}` : mix.name;
  const fields: Record<string, string> = {
    seed: mix.seed,
    name: displayName,
    mode: labels.mode,
    base: labels.base,
    accent: labels.accent,
    engine: labels.engine,
    pattern: labels.pattern,
    surface: labels.surface,
    frame: labels.frame,
    titlebar: labels.titlebar,
  };
  for (const [key, val] of Object.entries(fields)) {
    document.querySelectorAll<HTMLElement>(`[data-dithera-field="${key}"]`).forEach((el) => {
      el.textContent = val;
    });
  }
  document.querySelectorAll<HTMLElement>("[data-dithera-swatches]").forEach((wrap) => {
    const colors = [
      mix.cssVars["--bg"],
      mix.cssVars["--surface"],
      mix.cssVars["--text"],
      mix.cssVars["--accent"],
      mix.cssVars["--cyan"],
      mix.cssVars["--amber"],
    ].filter(Boolean);
    wrap.innerHTML = colors
      .map(
        (c) =>
          `<span class="dithera-swatch" title="${c}" style="background:${c}"></span>`,
      )
      .join("");
  });
}


function initMobileHeaderSwipe(): void {
  const titlebar = document.querySelector<HTMLElement>(".terminal-titlebar");
  const win = document.querySelector<HTMLElement>(".terminal-window");
  if (!titlebar || !win) return;

  const rule = titlebar.querySelector<HTMLElement>(".terminal-titlebar__rule");
  const isMobile = () => window.innerWidth <= 768;

  const getPeekExposedHeight = (): number => {
    const stage = win.querySelector<HTMLElement>(".dithera-deck__stage");
    if (!stage) return 56;
    const winRect = win.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const needed = Math.ceil(stageRect.bottom - winRect.top) + 14;
    const maxExposed = Math.floor(window.innerHeight * 0.52);
    return Math.max(56, Math.min(needed, maxExposed));
  };

  const maxPeekOffset = () => Math.max(160, window.innerHeight - getPeekExposedHeight());

  let peeking = false;
  let dragging = false;
  let moved = false;
  let startedOnRule = false;
  let lastTouchToggleAt = 0;
  let startY = 0;
  let startOffset = 0;
  let currentY = 0;

  const setPeek = (next: boolean) => {
    peeking = next;
    win.classList.remove("is-dragging");
    win.style.transform = "";
    if (next) {
      if (window.scrollY > 0) window.scrollTo(0, 0);
      win.style.setProperty("--dithera-peek-y", `${maxPeekOffset()}px`);
    } else {
      win.style.removeProperty("--dithera-peek-y");
    }
    win.classList.toggle("is-bg-peek", next);
    document.documentElement.classList.toggle("dithera-bg-peek", next);
  };

  titlebar.addEventListener(
    "touchstart",
    (e) => {
      if (!isMobile() || e.touches.length !== 1) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest(".terminal-language, a")) return;
      dragging = true;
      moved = false;
      startedOnRule = Boolean(target?.closest(".terminal-titlebar__rule"));
      startY = e.touches[0].clientY;
      startOffset = peeking ? maxPeekOffset() : 0;
      currentY = startOffset;
      win.classList.add("is-dragging");
    },
    { passive: true },
  );

  titlebar.addEventListener(
    "touchmove",
    (e) => {
      if (!dragging || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      if (Math.abs(dy) > 6) moved = true;
      const maxY = maxPeekOffset();
      currentY = Math.max(0, Math.min(maxY, startOffset + dy));
      win.style.transform = `translateY(${currentY}px)`;
      e.preventDefault();
    },
    { passive: false },
  );

  const finishDrag = () => {
    if (!dragging) return;
    dragging = false;
    const delta = currentY - startOffset;
    if (!moved) {
      if (peeking) {
        lastTouchToggleAt = performance.now();
        setPeek(false);
      } else if (startedOnRule) {
        lastTouchToggleAt = performance.now();
        setPeek(true);
      } else {
        win.classList.remove("is-dragging");
        win.style.transform = "";
      }
      startedOnRule = false;
      return;
    }
    startedOnRule = false;
    if (!peeking) {
      setPeek(delta > 72);
    } else {
      setPeek(delta > -72);
    }
  };

  titlebar.addEventListener("touchend", finishDrag, { passive: true });
  titlebar.addEventListener("touchcancel", finishDrag, { passive: true });

  // Tap/click on the vertical-lines area toggles background peek on mobile
  rule?.addEventListener("click", (e) => {
    if (!isMobile()) return;
    if (performance.now() - lastTouchToggleAt < 450) return;
    e.stopPropagation();
    setPeek(!peeking);
  });

  // Clicking lowered titlebar (e.g., mobile emulation) restores window
  titlebar.addEventListener("click", (e) => {
    if (!isMobile() || !peeking) return;
    if (performance.now() - lastTouchToggleAt < 450) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target?.closest(".terminal-language, a, .terminal-titlebar__rule")) return;
    setPeek(false);
  });

  // Tapping the revealed background while peeking restores the window
  document.addEventListener("click", (e) => {
    if (!peeking) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target && !win.contains(target)) {
      setPeek(false);
    }
  });

  window.addEventListener(
    "resize",
    () => {
      if (!isMobile() && peeking) {
        setPeek(false);
      } else if (isMobile() && peeking) {
        win.style.setProperty("--dithera-peek-y", `${maxPeekOffset()}px`);
      }
    },
    { passive: true },
  );
}

function initDitheraClient(): void {
  if (initialized) return;
  initialized = true;

  const canvas = ensureBgCanvas();
  const engine = new DitherBackgroundEngine(canvas);
  engine.start();

  const styleEl = ensureMixStyleElement();
  const els = queryBarElements();

  let { history, index } = readSessionHistory();
  let favorites = readLocalFavorites();
  let currentMix: DitheraMix;
  let appliedCssVarKeys: string[] = [];
  let copiedTimer: number | null = null;
  let shuffleOverridesProvider: (() => MixOverrides | null) | null = null;

  const isFavorite = (seed: string): boolean => favorites.some((e) => e.seed === seed);

  const updateFavButton = (): void => {
    if (!els.favBtn || !currentMix) return;
    const fav = isFavorite(currentMix.seed);
    els.favBtn.textContent = fav ? "★" : "☆";
    els.favBtn.setAttribute("aria-pressed", String(fav));
  };

  const updateBarUI = (mix: DitheraMix): void => {
    if (copiedTimer !== null) {
      window.clearTimeout(copiedTimer);
      copiedTimer = null;
    }
    const isJa = isJaLocale();
    const labels = resolveRecipeLabels(mix, isJa);
    const displayName = isJa ? `${labels.base} × ${labels.engine}` : mix.name;
    const displaySub = isJa
      ? `${labels.pattern} · ${labels.surface} · ${labels.frame}`
      : mix.subtitle;
    if (els.seedBtn) els.seedBtn.textContent = mix.seed;
    if (els.nameEl) {
      els.nameEl.textContent = displayName;
      els.nameEl.title = displaySub;
    }
    document.querySelectorAll<HTMLElement>("[data-dithera-subtitle]").forEach((el) => {
      el.textContent = displaySub;
    });
    if (els.modeBadgeEl) {
      els.modeBadgeEl.textContent = labels.mode;
      els.modeBadgeEl.dataset.mode = mix.mode;
    }
    if (els.prevBtn) els.prevBtn.disabled = index <= 0;
    if (els.nextBtn) els.nextBtn.disabled = index >= history.length - 1;
    updateFavButton();
  };

  let syncUrlTimer: number | null = null;
  const syncUrl = (seed: string): void => {
    if (syncUrlTimer !== null) window.clearTimeout(syncUrlTimer);
    syncUrlTimer = window.setTimeout(() => {
      syncUrlTimer = null;
      try {
        window.history.replaceState(window.history.state, "", buildMixUrl(seed));
      } catch {
        // ignore
      }
    }, 120);
  };

  const applyMix = (mix: DitheraMix): void => {
    currentMix = mix;
    const root = document.documentElement;
    root.dataset.ditheraMode = mix.mode;
    root.dataset.ditheraSeed = mix.seed;
    root.style.colorScheme = mix.mode;

    const nextKeys = Object.keys(mix.cssVars);
    for (const prevKey of appliedCssVarKeys) {
      if (!(prevKey in mix.cssVars)) root.style.removeProperty(prevKey);
    }
    for (const [k, v] of Object.entries(mix.cssVars)) {
      root.style.setProperty(k, v);
    }
    appliedCssVarKeys = nextKeys;

    styleEl.textContent = mix.customCss;
    engine.setConfig(mix.canvas);

    updateBarUI(mix);
    updateLiveRecipeDom(mix);
    updateDynamicFavicon(mix);
    syncUrl(mix.seed);

    window.dispatchEvent(new CustomEvent("dithera:change", { detail: mix }));
  };

  const pushSeedToHistory = (seed: string): void => {
    if (index >= 0 && history[index] === seed) {
      writeSessionHistory(history, index);
      return;
    }
    const base = index >= 0 ? history.slice(0, index + 1) : [];
    base.push(seed);
    history = base.length > MAX_HISTORY ? base.slice(base.length - MAX_HISTORY) : base;
    index = history.length - 1;
    writeSessionHistory(history, index);
  };

  const shuffleMix = (): void => {
    const locked = shuffleOverridesProvider ? shuffleOverridesProvider() : null;
    const hasLocked = Boolean(locked && Object.keys(locked).length > 0);
    const mix = hasLocked && locked ? createMixWithOverrides(locked) : createRandomMix();
    pushSeedToHistory(mix.seed);
    applyMix(mix);
  };

  const applySeed = (rawSeed: string): void => {
    const mix = createMixFromSeed(normalizeSeed(rawSeed));
    pushSeedToHistory(mix.seed);
    applyMix(mix);
  };

  const applyCustomMix = (overrides: MixOverrides): void => {
    const mix = createMixWithOverrides(overrides);
    pushSeedToHistory(mix.seed);
    applyMix(mix);
  };

  const goPrev = (): void => {
    if (index <= 0) return;
    index -= 1;
    writeSessionHistory(history, index);
    applyMix(createMixFromSeed(history[index]));
  };

  const goNext = (): void => {
    if (index >= history.length - 1) return;
    index += 1;
    writeSessionHistory(history, index);
    applyMix(createMixFromSeed(history[index]));
  };

  const toggleFavorite = (): void => {
    if (!currentMix) return;
    if (isFavorite(currentMix.seed)) {
      favorites = favorites.filter((entry) => entry.seed !== currentMix.seed);
    } else {
      const entry: FavoriteEntry = {
        seed: currentMix.seed,
        name: currentMix.name,
        mode: currentMix.mode,
        recipe: currentMix.recipe,
        savedAt: new Date().toISOString(),
      };
      favorites = [entry, ...favorites.filter((item) => item.seed !== currentMix.seed)];
    }
    writeLocalFavorites(favorites);
    updateFavButton();
    void persistDevFavorites(favorites);
    window.dispatchEvent(new CustomEvent("dithera:favorites", { detail: favorites }));
  };

  const removeFavorite = (seed: string): void => {
    favorites = favorites.filter((entry) => entry.seed !== seed);
    writeLocalFavorites(favorites);
    updateFavButton();
    void persistDevFavorites(favorites);
    window.dispatchEvent(new CustomEvent("dithera:favorites", { detail: favorites }));
  };

  window.__dithera = {
    getCurrentMix: () => currentMix,
    applySeed,
    applyCustomMix,
    shuffle: shuffleMix,
    getFavorites: () => [...favorites],
    removeFavorite,
    copyCssTokens: () => copyText(formatCssTokens(currentMix)),
    setShuffleOverridesProvider: (provider) => {
      shuffleOverridesProvider = provider;
    },
  };

  const urlSeedParam = new URLSearchParams(window.location.search).get("mix");
  if (urlSeedParam) {
    const initialMix = createMixFromSeed(normalizeSeed(urlSeedParam));
    pushSeedToHistory(initialMix.seed);
    applyMix(initialMix);
  } else if (index >= 0 && history[index]) {
    const restoredSeed = normalizeSeed(history[index]);
    history[index] = restoredSeed;
    writeSessionHistory(history, index);
    applyMix(createMixFromSeed(restoredSeed));
  } else {
    shuffleMix();
  }

  if (IS_DEV) {
    void fetchDevFavorites().then((remote) => {
      if (!remote) return;
      favorites = mergeFavorites(readLocalFavorites(), remote);
      writeLocalFavorites(favorites);
      updateFavButton();
      window.dispatchEvent(new CustomEvent("dithera:favorites", { detail: favorites }));
    });
  }

  els.shuffleBtn?.addEventListener("click", shuffleMix);
  els.prevBtn?.addEventListener("click", goPrev);
  els.nextBtn?.addEventListener("click", goNext);
  els.favBtn?.addEventListener("click", toggleFavorite);

  els.seedBtn?.addEventListener("click", () => {
    if (!currentMix || !els.seedBtn) return;
    void copyText(buildMixUrl(currentMix.seed)).then(() => {
      if (!els.seedBtn) return;
      if (copiedTimer !== null) window.clearTimeout(copiedTimer);
      els.seedBtn.textContent = isJaLocale() ? JA_UI.copied : "COPIED";
      copiedTimer = window.setTimeout(() => {
        if (els.seedBtn && currentMix) els.seedBtn.textContent = currentMix.seed;
        copiedTimer = null;
      }, COPIED_FEEDBACK_MS);
    });
  });

  // Delegated interactive hooks on top page & catalog
  document.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[data-dithera-action], [data-dithera-roll-engine], [data-dithera-roll-base]") : null;
    if (!target) return;

    const engineAttr = target.dataset.ditheraRollEngine as DitherEngine | undefined;
    if (engineAttr) {
      event.preventDefault();
      applyCustomMix({ engine: engineAttr });
      return;
    }

    const baseAttr = target.dataset.ditheraRollBase;
    if (baseAttr) {
      event.preventDefault();
      applyCustomMix({ baseId: baseAttr });
      return;
    }

    const action = target.dataset.ditheraAction;
    if (action === "shuffle") {
      event.preventDefault();
      shuffleMix();
    } else if (action === "download-prompt") {
      event.preventDefault();
      if (!currentMix) return;
      const md = buildPromptMarkdown(currentMix, isJaLocale());
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `dithera-${currentMix.seed}.md`;
      a.href = url;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (action === "copy-css") {
      event.preventDefault();
      const orig = target.textContent;
      void copyText(formatCssTokens(currentMix)).then(() => {
        target.textContent = isJaLocale() ? JA_UI.copiedCss : "COPIED CSS";
        window.setTimeout(() => {
          target.textContent = orig;
        }, COPIED_FEEDBACK_MS);
      });
    } else if (action === "copy-link") {
      event.preventDefault();
      const orig = target.textContent;
      void copyText(buildMixUrl(currentMix.seed)).then(() => {
        target.textContent = isJaLocale() ? JA_UI.copiedUrl : "COPIED URL";
        window.setTimeout(() => {
          target.textContent = orig;
        }, COPIED_FEEDBACK_MS);
      });
    }
  });

  initMobileHeaderSwipe();

  window.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== "r" && event.key !== "R") return;
    if (isEditableTarget(event.target) || isEditableTarget(document.activeElement)) return;
    event.preventDefault();
    if (els.shuffleBtn) {
      els.shuffleBtn.classList.add("is-pressed");
      window.setTimeout(() => els.shuffleBtn?.classList.remove("is-pressed"), 110);
    }
    shuffleMix();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDitheraClient, { once: true });
} else {
  initDitheraClient();
}
