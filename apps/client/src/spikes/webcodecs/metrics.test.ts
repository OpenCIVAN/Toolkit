// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { type FrameRecord, slowestFrames, summarize, summarizeFrames } from './metrics.js';

describe('summarize', () => {
  it('returns null for no samples', () => {
    expect(summarize([])).toBeNull();
  });

  it('uses nearest-rank percentiles and rounds to 0.01', () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
    expect(summarize(values)).toEqual({
      count: 100,
      min: 1,
      p50: 50,
      p95: 95,
      max: 100,
      mean: 50.5,
    });
    expect(summarize([1.234, 2.345])).toMatchObject({ min: 1.23, max: 2.35, mean: 1.79 });
  });

  it('does not depend on input order', () => {
    expect(summarize([5, 1, 3])).toEqual(summarize([1, 3, 5]));
  });

  it('handles a single sample', () => {
    expect(summarize([7])).toEqual({ count: 1, min: 7, p50: 7, p95: 7, max: 7, mean: 7 });
  });
});

describe('summarizeFrames', () => {
  const frame = (over: Partial<FrameRecord>): FrameRecord => ({
    index: 0,
    key: false,
    submitMs: 100,
    outputMs: 108,
    uploadStartMs: 112,
    uploadEndMs: 114,
    gpuDoneMs: 119,
    ...over,
  });

  it('splits one frame into decode, queue, upload and GPU time', () => {
    const s = summarizeFrames([frame({})]);
    expect(s.decodeMs?.p50).toBe(8);
    expect(s.queueMs?.p50).toBe(4);
    expect(s.uploadCpuMs?.p50).toBe(2);
    expect(s.gpuWaitMs?.p50).toBe(5);
    expect(s.decodeToTextureMs?.p50).toBe(19);
  });

  it('skips frames that never reached a stage', () => {
    const s = summarizeFrames([
      frame({}),
      frame({ index: 1, outputMs: null, uploadStartMs: null, uploadEndMs: null, gpuDoneMs: null }),
      frame({ index: 2, uploadStartMs: null, uploadEndMs: null, gpuDoneMs: null }), // dropped
    ]);
    expect(s.decodeMs?.count).toBe(2);
    expect(s.decodeToTextureMs?.count).toBe(1);
  });
});

describe('slowestFrames', () => {
  const rec = (index: number, key: boolean, total: number | null): FrameRecord => ({
    index,
    key,
    submitMs: 100 * index,
    outputMs: 100 * index + 4,
    uploadStartMs: 100 * index + 5,
    uploadEndMs: 100 * index + 6,
    gpuDoneMs: total === null ? null : 100 * index + total,
  });

  it('lists the slowest frames first and skips frames that never reached the GPU', () => {
    const rows = slowestFrames(
      [rec(0, true, 90), rec(1, false, 17), rec(2, false, null), rec(3, false, 40)],
      2,
    );
    expect(rows.map((r) => r.index)).toEqual([0, 3]);
    expect(rows[0]).toEqual({ index: 0, key: true, decodeMs: 4, decodeToTextureMs: 90 });
  });

  it('returns fewer rows when there are fewer frames', () => {
    expect(slowestFrames([rec(0, false, 20)], 10)).toHaveLength(1);
  });
});
