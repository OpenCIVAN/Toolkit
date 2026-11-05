// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { LatencyTracker } from './latency.js';
import type { FrameHeader } from './wire.js';

const header = (poseId: number): FrameHeader => ({
  poseId,
  poseWaitMs: 2,
  renderMs: 15,
  encodeMs: 4,
  serverMs: 22,
  key: false,
});

describe('LatencyTracker', () => {
  it('splits a round trip into stages on one clock', () => {
    const t = new LatencyTracker();
    t.sent(1, 1000);
    t.received(header(1), 1030); // 30 ms after sending; 22 of them on the server
    t.decoded(1, 1036);
    t.displayed(1, 1040, 1047);
    const r = t.report();
    expect(r.frames).toBe(1);
    expect(r.toTextureMs?.p50).toBe(40);
    expect(r.toDisplayMs?.p50).toBe(47);
    expect(r.networkMs?.p50).toBe(8);
    expect(r.decodeMs?.p50).toBe(6);
    expect(r.queueMs?.p50).toBe(4);
    expect(r.serverMs?.p50).toBe(22);
    expect(r.renderMs?.p50).toBe(15);
  });

  it('ignores frames that never went through every stage', () => {
    const t = new LatencyTracker();
    t.sent(1, 0);
    t.displayed(1, 10, null); // never received or decoded
    t.displayed(99, 10, null); // never sent
    expect(t.report().frames).toBe(0);
    expect(t.report().toTextureMs).toBeNull();
  });

  it('counts a pose once even if displayed twice', () => {
    const t = new LatencyTracker();
    t.sent(1, 0);
    t.received(header(1), 30);
    t.decoded(1, 33);
    t.displayed(1, 40, null);
    t.displayed(1, 55, null);
    expect(t.report().frames).toBe(1);
    expect(t.report().toDisplayMs).toBeNull();
  });

  it('forgets poses older than its window', () => {
    const t = new LatencyTracker(10);
    for (let i = 0; i < 30; i++) t.sent(i, i);
    t.received(header(0), 100);
    t.decoded(0, 101);
    t.displayed(0, 102, null);
    expect(t.report().frames).toBe(0);
  });
});
