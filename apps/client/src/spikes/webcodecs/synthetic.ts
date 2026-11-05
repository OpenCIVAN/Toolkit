// SPDX-License-Identifier: BSD-3-Clause
import type { AccessUnit } from './annexb.js';
import type { DecoderHandlers, SpikeDecoder } from './runner.js';

/**
 * A stand-in for `VideoDecoder` that makes real `VideoFrame`s from a canvas (top half red, bottom
 * half blue, a moving white bar, the frame number). It lets the upload, fence and timing code run
 * in a browser that cannot decode H.264, and it makes picture orientation checkable by colour.
 * It exercises everything except the H.264 decode itself, so its numbers say nothing about decoding.
 */
export function createSyntheticDecoder(
  handlers: DecoderHandlers<VideoFrame>,
  size: { width: number; height: number },
  total: number,
  fakeDecodeMs = 3,
): SpikeDecoder {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  let outstanding = 0;
  const waiters: (() => void)[] = [];
  let closed = false;

  return {
    decode(unit: AccessUnit, timestampUs: number) {
      outstanding += 1;
      setTimeout(() => {
        if (closed) return;
        ctx.fillStyle = '#d22222';
        ctx.fillRect(0, 0, size.width, size.height / 2);
        ctx.fillStyle = '#2222d2';
        ctx.fillRect(0, size.height / 2, size.width, size.height / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect((unit.index / Math.max(1, total - 1)) * (size.width - 40), 0, 40, size.height);
        ctx.font = `${Math.round(size.height / 8)}px sans-serif`;
        ctx.fillText(String(unit.index), 24, size.height / 2);
        handlers.output(new VideoFrame(canvas, { timestamp: timestampUs }));
        outstanding -= 1;
        if (outstanding === 0) for (const w of waiters.splice(0)) w();
      }, fakeDecodeMs);
    },
    flush: () =>
      outstanding === 0 ? Promise.resolve() : new Promise<void>((resolve) => waiters.push(resolve)),
    close() {
      closed = true;
    },
  };
}
