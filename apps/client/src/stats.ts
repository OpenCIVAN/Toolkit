// SPDX-License-Identifier: BSD-3-Clause
/**
 * Frame statistics exposed to the Quest test harness as `window.__civa.stats` (Build Plan §5, M0.3).
 * Pure and clock-injected so it can be unit-tested without a browser.
 */
export interface FrameStats {
  /** Frames counted in the current window. */
  readonly frames: number;
  /** Mean frames per second over the last full window; 0 until one window has elapsed. */
  readonly fps: number;
  /** Mean frame time over the last full window, in ms. */
  readonly frameMs: number;
  /** Worst frame time over the last full window, in ms. */
  readonly maxFrameMs: number;
  /** True while an immersive XR session is active. */
  readonly inXr: boolean;
}

export interface StatsTracker {
  /** Call once per rendered frame with a monotonic timestamp in ms. */
  tick(nowMs: number): void;
  setInXr(inXr: boolean): void;
  snapshot(): FrameStats;
}

/** @param windowMs averaging window; 1000 ms gives a stable fps readout at 72 Hz. */
export function createStatsTracker(windowMs = 1000): StatsTracker {
  let windowStartMs: number | null = null;
  let lastMs = 0;
  let frames = 0;
  let maxFrameMs = 0;
  let fps = 0;
  let frameMs = 0;
  let lastMax = 0;
  let inXr = false;

  return {
    tick(nowMs) {
      if (windowStartMs === null) {
        windowStartMs = nowMs;
        lastMs = nowMs;
        return;
      }
      const delta = nowMs - lastMs;
      lastMs = nowMs;
      frames += 1;
      maxFrameMs = Math.max(maxFrameMs, delta);
      const elapsed = nowMs - windowStartMs;
      if (elapsed >= windowMs) {
        fps = (frames * 1000) / elapsed;
        frameMs = elapsed / frames;
        lastMax = maxFrameMs;
        windowStartMs = nowMs;
        frames = 0;
        maxFrameMs = 0;
      }
    },
    setInXr(value) {
      inXr = value;
    },
    snapshot() {
      return { frames, fps, frameMs, maxFrameMs: lastMax, inXr };
    },
  };
}
