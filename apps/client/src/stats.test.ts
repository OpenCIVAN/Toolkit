// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { createStatsTracker } from './stats.js';

describe('createStatsTracker', () => {
  it('reports zero until one full window has elapsed', () => {
    const t = createStatsTracker(1000);
    t.tick(0);
    t.tick(14);
    expect(t.snapshot().fps).toBe(0);
  });

  it('measures ~72 fps for 13.89 ms frames', () => {
    const t = createStatsTracker(1000);
    const step = 1000 / 72;
    for (let i = 0; i <= 72; i += 1) t.tick(i * step);
    const s = t.snapshot();
    expect(s.fps).toBeCloseTo(72, 0);
    expect(s.frameMs).toBeCloseTo(step, 1);
  });

  it('keeps the worst frame time of the last window', () => {
    const t = createStatsTracker(100);
    t.tick(0);
    t.tick(10);
    t.tick(60); // 50 ms hitch
    t.tick(110);
    expect(t.snapshot().maxFrameMs).toBe(50);
  });

  it('tracks XR session state', () => {
    const t = createStatsTracker();
    expect(t.snapshot().inXr).toBe(false);
    t.setInXr(true);
    expect(t.snapshot().inXr).toBe(true);
  });
});
