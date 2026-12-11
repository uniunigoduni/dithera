import { createDitherScratch, renderDitherToRgba, type DitherScratch } from './dither-core';
import type { DitherCanvasConfig } from './types';

interface WorkerFrameMessage {
  type: 'frame';
  generation: number;
  w: number;
  h: number;
  durationMs: number;
  buffer: ArrayBuffer;
}

function computeCanvasDims(config: DitherCanvasConfig): { w: number; h: number } {
  const cell = Math.max(1, Math.min(3, Math.round(config.cellSize || 2)));
  const w = Math.max(160, Math.min(1280, Math.ceil(window.innerWidth / cell)));
  const h = Math.max(120, Math.min(800, Math.ceil(window.innerHeight / cell)));
  return { w, h };
}

export function renderTextureFrame(
  canvas: HTMLCanvasElement,
  config: DitherCanvasConfig,
  timeSec: number,
  scratch?: DitherScratch,
): void {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  const { w, h } = computeCanvasDims(config);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const img = ctx.createImageData(w, h);
  renderDitherToRgba(w, h, config, timeSec, img.data, scratch ?? createDitherScratch());
  ctx.putImageData(img, 0, 0);
}

export class DitherBackgroundEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private config: DitherCanvasConfig | null = null;
  private worker: Worker | null = null;
  private workerBroken = false;
  private workerBusy = false;
  private pendingRender: { config: DitherCanvasConfig; timeSec: number } | null = null;
  private recycleBuffer: ArrayBuffer | undefined = undefined;
  private fallbackScratch: DitherScratch | null = null;
  private fallbackTimer: number | null = null;

  private generation = 0;
  private rafId: number | null = null;
  private startTime = 0;
  private lastFrameTime = 0;
  private minIntervalMs = 72;
  private running = false;
  private resizeTimer: number | null = null;
  private reducedMotion = false;
  private boundResize: () => void;
  private boundVisibility: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.initWorker();

    this.boundResize = () => {
      if (this.resizeTimer !== null) window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => {
        this.resizeTimer = null;
        if (this.config) this.requestRender(this.config, 0, true);
      }, 150);
    };

    this.boundVisibility = () => {
      if (document.visibilityState === 'hidden') {
        this.stopLoop();
      } else if (this.running && !this.reducedMotion) {
        this.startLoop();
      }
    };

    window.addEventListener('resize', this.boundResize, { passive: true });
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  private initWorker(): void {
    if (typeof Worker === 'undefined') {
      this.workerBroken = true;
      return;
    }
    try {
      const worker = new Worker(new URL('./dither-worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerFrameMessage>) => {
        this.workerBusy = false;
        const msg = event.data;
        if (!msg || msg.type !== 'frame') return;

        // Always reclaim buffer for zero-allocation reuse, even if frame is stale
        const { generation, w, h, durationMs, buffer } = msg;
        if (generation === this.generation && this.ctx) {
          if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
          }
          const img = new ImageData(new Uint8ClampedArray(buffer), w, h);
          this.ctx.putImageData(img, 0, 0);
          this.minIntervalMs = Math.max(72, Math.min(400, Math.round(durationMs * 1.8)));
        }
        this.recycleBuffer = buffer;

        if (this.pendingRender) {
          const next = this.pendingRender;
          this.pendingRender = null;
          this.dispatchToWorker(next.config, next.timeSec);
        }
      };
      worker.onerror = () => {
        this.workerBroken = true;
        this.workerBusy = false;
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        this.worker = null;
        if (this.config) {
          this.scheduleFallbackRender(this.config, 0);
        }
      };
      this.worker = worker;
    } catch {
      this.workerBroken = true;
      this.worker = null;
    }
  }

  setConfig(config: DitherCanvasConfig): void {
    this.config = config;
    this.generation += 1;
    this.minIntervalMs = 72;
    this.canvas.style.opacity = String(config.opacity);
    this.canvas.style.mixBlendMode = config.blendMode ?? 'normal';
    this.startTime = performance.now();
    this.lastFrameTime = 0;

    // Never block the click/input handler: dispatch off-thread immediately
    this.requestRender(config, 0, true);

    if (this.running && !this.reducedMotion && document.visibilityState !== 'hidden') {
      this.startLoop();
    }
  }

  start(): void {
    this.running = true;
    this.startTime = performance.now();
    if (this.config) {
      this.requestRender(this.config, 0, true);
      if (!this.reducedMotion && document.visibilityState !== 'hidden') {
        this.startLoop();
      }
    }
  }

  stop(): void {
    this.running = false;
    this.stopLoop();
  }

  destroy(): void {
    this.stop();
    if (this.resizeTimer !== null) {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    window.removeEventListener('resize', this.boundResize);
    document.removeEventListener('visibilitychange', this.boundVisibility);
  }

  private requestRender(config: DitherCanvasConfig, timeSec: number, priority: boolean): void {
    if (this.worker && !this.workerBroken) {
      if (this.workerBusy) {
        // Never queue a backlog — keep only the latest requested frame
        this.pendingRender = { config, timeSec };
        return;
      }
      if (priority) this.pendingRender = null;
      this.dispatchToWorker(config, timeSec);
      return;
    }

    this.scheduleFallbackRender(config, timeSec);
  }

  private dispatchToWorker(config: DitherCanvasConfig, timeSec: number): void {
    if (!this.worker) return;
    const { w, h } = computeCanvasDims(config);
    const byteLength = w * h * 4;
    const recycle =
      this.recycleBuffer && this.recycleBuffer.byteLength === byteLength
        ? this.recycleBuffer
        : undefined;
    if (recycle) this.recycleBuffer = undefined;

    this.workerBusy = true;
    if (recycle) {
      this.worker.postMessage(
        {
          type: 'render',
          generation: this.generation,
          w,
          h,
          config,
          timeSec,
          recycleBuffer: recycle,
        },
        [recycle],
      );
    } else {
      this.worker.postMessage({
        type: 'render',
        generation: this.generation,
        w,
        h,
        config,
        timeSec,
      });
    }
  }

  private scheduleFallbackRender(config: DitherCanvasConfig, timeSec: number): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
    }
    const gen = this.generation;
    // Yield to browser paint/UI input first
    this.fallbackTimer = window.setTimeout(() => {
      this.fallbackTimer = null;
      if (gen !== this.generation) return;
      if (!this.fallbackScratch) this.fallbackScratch = createDitherScratch();
      renderTextureFrame(this.canvas, config, timeSec, this.fallbackScratch);
    }, 0);
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    const tick = (now: number) => {
      if (!this.running || !this.config || document.visibilityState === 'hidden') {
        this.rafId = null;
        return;
      }
      if (!this.workerBusy && now - this.lastFrameTime >= this.minIntervalMs) {
        this.lastFrameTime = now;
        const elapsed = ((now - this.startTime) / 1000) * this.config.speed;
        this.requestRender(this.config, elapsed, false);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
