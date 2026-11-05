// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { GpuTimer, type TimerGl } from './gpuTimer.js';

function fakeGl(options: { ext: boolean; ready?: () => boolean; disjoint?: () => boolean }) {
  const calls: string[] = [];
  const gl: TimerGl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    getExtension: () => (options.ext ? { TIME_ELAPSED_EXT: 10, GPU_DISJOINT_EXT: 11 } : null),
    createQuery: () => ({ id: calls.length }),
    deleteQuery: () => calls.push('delete'),
    beginQuery: () => calls.push('begin'),
    endQuery: () => calls.push('end'),
    getQueryParameter: (_q, pname) => (pname === 1 ? (options.ready?.() ?? true) : 2_500_000),
    getParameter: () => options.disjoint?.() ?? false,
  };
  return { gl, calls };
}

describe('GpuTimer', () => {
  it('reports unsupported and does nothing without the extension', () => {
    const { gl, calls } = fakeGl({ ext: false });
    const timer = new GpuTimer(gl);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.supported).toBe(false);
    expect(calls).toEqual([]);
    expect(timer.summary()).toBeNull();
  });

  it('converts nanoseconds to milliseconds when the query is ready', () => {
    const { gl } = fakeGl({ ext: true });
    const timer = new GpuTimer(gl);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.summary()).toMatchObject({ count: 1, p50: 2.5 });
  });

  it('waits for a query that is not ready and keeps order', () => {
    let ready = false;
    const { gl } = fakeGl({ ext: true, ready: () => ready });
    const timer = new GpuTimer(gl);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.summary()).toBeNull();
    ready = true;
    timer.poll();
    expect(timer.summary()?.count).toBe(1);
  });

  it('drops disjoint results and counts them', () => {
    const { gl } = fakeGl({ ext: true, disjoint: () => true });
    const timer = new GpuTimer(gl);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.summary()).toBeNull();
    expect(timer.disjointCount).toBe(1);
  });

  it('ignores a begin while another query is open', () => {
    const { gl, calls } = fakeGl({ ext: true });
    const timer = new GpuTimer(gl);
    timer.begin();
    timer.begin();
    timer.end();
    expect(calls.filter((c) => c === 'begin')).toHaveLength(1);
  });
});
