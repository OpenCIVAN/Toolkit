// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import type { AccessUnit } from './annexb.js';
import { type DecoderHandlers, type RunnerDeps, createSpikeRunner } from './runner.js';

interface Frame {
  timestamp: number;
  closed: boolean;
}

const units = (n: number): AccessUnit[] =>
  Array.from({ length: n }, (_, index) => ({ index, key: index === 0, data: new Uint8Array(4) }));

/** A controllable clock, decoder and GPU. All delays are explicit. */
function setup(count: number, fps = 10) {
  let clock = 0;
  const decoded: { frame: Frame; readyAt: number }[] = [];
  const log: string[] = [];
  let handlers!: DecoderHandlers<Frame>;
  let resolveFlush: () => void = () => undefined;
  const decodeLatencyMs = 8;
  const uploadCostMs = 2;
  const fenceMs = 3;
  const allFrames: Frame[] = [];

  const deps: RunnerDeps<Frame, { createdAt: number; deleted: boolean }> = {
    now: () => clock,
    createDecoder(h) {
      handlers = h;
      return {
        decode(_unit, timestampUs) {
          const frame = { timestamp: timestampUs, closed: false };
          allFrames.push(frame);
          decoded.push({ frame, readyAt: clock + decodeLatencyMs });
        },
        flush: () => new Promise<void>((resolve) => (resolveFlush = resolve)),
        close: () => void log.push('decoder closed'),
      };
    },
    upload() {
      clock += uploadCostMs;
    },
    closeFrame(frame) {
      frame.closed = true;
    },
    createFence: () => ({ createdAt: clock, deleted: false }),
    isFenceDone: (f) => clock - f.createdAt >= fenceMs,
    deleteFence: (f) => void (f.deleted = true),
  };
  const runner = createSpikeRunner(deps, units(count), fps);

  /** Advances time in 1 ms steps, delivering decoder output when ready, ticking every `tickMs`. */
  async function run(untilMs: number, tickMs = 5) {
    for (; clock < untilMs; clock += 1) {
      for (const d of decoded.splice(0)) {
        if (d.readyAt <= clock) handlers.output(d.frame);
        else decoded.push(d);
      }
      if (clock % tickMs === 0) runner.tick();
      // Like WebCodecs, flush() resolves only after every submitted unit has produced its output.
      if (runner.result().counts.submitted === count && decoded.length === 0) resolveFlush();
      await Promise.resolve();
    }
  }
  return { runner, run, log, allFrames, emit: (f: Frame) => handlers.output(f), now: () => clock };
}

describe('createSpikeRunner', () => {
  it('submits units by wall clock, not per tick', async () => {
    const t = setup(6, 10); // one unit per 100 ms
    t.runner.start();
    t.runner.tick();
    expect(t.runner.result().counts.submitted).toBe(1);
    await t.run(250, 50); // ticks at 0, 50, ... 200: units due at 0, 100, 200
    expect(t.runner.result().counts.submitted).toBe(3);
  });

  it('plays a clip through and reports per-stage timings', async () => {
    const t = setup(5, 10);
    t.runner.start();
    await t.run(1500);
    const r = t.runner.result();
    expect(r.done).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.counts).toEqual({ submitted: 5, decoded: 5, uploaded: 5, dropped: 0 });
    expect(r.stats.decodeMs?.p50).toBe(8);
    expect(r.stats.uploadCpuMs?.p50).toBe(2);
    expect(r.stats.gpuWaitMs?.min).toBeGreaterThanOrEqual(3);
    expect(r.stats.decodeToTextureMs?.count).toBe(5);
    expect(r.stats.decodeToTextureMs?.min).toBeGreaterThanOrEqual(8 + 2 + 3);
    expect(t.log).toContain('decoder closed');
    expect(t.allFrames.every((f) => f.closed)).toBe(true);
  });

  it('drops frames that were replaced before the next tick and closes them', async () => {
    const t = setup(3, 10);
    t.runner.start();
    t.runner.tick(); // submits unit 0
    const a: Frame = { timestamp: 0, closed: false };
    const b: Frame = { timestamp: 100_000, closed: false };
    t.emit(a);
    t.emit(b);
    t.runner.tick();
    const r = t.runner.result();
    expect(r.counts).toMatchObject({ decoded: 2, uploaded: 1, dropped: 1 });
    expect(a.closed).toBe(true);
    expect(b.closed).toBe(true);
  });

  it('records a decoder error, stops, and releases frames', async () => {
    const h: { fail?: (e: Error) => void } = {};
    const frame: Frame = { timestamp: 0, closed: false };
    let closedDecoder = false;
    const deps: RunnerDeps<Frame, object> = {
      now: () => 0,
      createDecoder(handlers) {
        h.fail = handlers.error;
        return {
          decode: () => undefined,
          flush: () => new Promise(() => undefined),
          close: () => void (closedDecoder = true),
        };
      },
      upload: () => undefined,
      closeFrame: (f) => void (f.closed = true),
      createFence: () => ({}),
      isFenceDone: () => true,
      deleteFence: () => undefined,
    };
    const runner = createSpikeRunner(deps, units(2), 10);
    runner.start();
    runner.tick();
    h.fail?.(new Error('EncodingError: bad data'));
    const r = runner.result();
    expect(r.done).toBe(true);
    expect(r.errors).toEqual(['EncodingError: bad data']);
    expect(closedDecoder).toBe(true);
    runner.tick(); // ignored after done
    expect(frame.closed).toBe(false);
  });

  it('stops when decode() itself throws', () => {
    const deps: RunnerDeps<Frame, object> = {
      now: () => 0,
      createDecoder: () => ({
        decode() {
          throw new Error('InvalidStateError: closed');
        },
        flush: async () => undefined,
        close: () => undefined,
      }),
      upload: () => undefined,
      closeFrame: () => undefined,
      createFence: () => ({}),
      isFenceDone: () => true,
      deleteFence: () => undefined,
    };
    const runner = createSpikeRunner(deps, units(2), 10);
    runner.start();
    runner.tick();
    expect(runner.result()).toMatchObject({ done: true, errors: ['InvalidStateError: closed'] });
  });

  it('is not done until the decoder has flushed', async () => {
    const t = setup(2, 10);
    t.runner.start();
    // Run past all submissions and their fences but never resolve flush.
    for (let i = 0; i < 400; i += 1) {
      t.runner.tick();
      t.runner.result();
    }
    expect(t.runner.result().done).toBe(false);
  });
});
