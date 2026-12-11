import { createDitherScratch, renderDitherToRgba } from './dither-core';
import type { DitherCanvasConfig } from './types';

interface RenderRequest {
  type: 'render';
  generation: number;
  w: number;
  h: number;
  config: DitherCanvasConfig;
  timeSec: number;
  recycleBuffer?: ArrayBuffer;
}

const scratch = createDitherScratch();

self.onmessage = (event: MessageEvent<RenderRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'render') return;

  const t0 = performance.now();
  const byteLength = msg.w * msg.h * 4;
  const out =
    msg.recycleBuffer && msg.recycleBuffer.byteLength === byteLength
      ? new Uint8ClampedArray(msg.recycleBuffer)
      : new Uint8ClampedArray(byteLength);

  renderDitherToRgba(msg.w, msg.h, msg.config, msg.timeSec, out, scratch);

  const durationMs = performance.now() - t0;
  const transferBuf = out.buffer;
  (self as unknown as Worker).postMessage(
    {
      type: 'frame',
      generation: msg.generation,
      w: msg.w,
      h: msg.h,
      durationMs,
      buffer: transferBuf,
    },
    [transferBuf],
  );
};
