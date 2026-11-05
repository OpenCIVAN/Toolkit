// SPDX-License-Identifier: BSD-3-Clause
import { summarize, type Summary } from '../webcodecs/metrics.js';

interface TimerExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** The slice of WebGL2RenderingContext the timer uses (so it can be tested with a fake). */
export interface TimerGl {
  getExtension(name: string): unknown;
  createQuery(): unknown;
  deleteQuery(query: unknown): void;
  beginQuery(target: number, query: unknown): void;
  endQuery(target: number): void;
  getQueryParameter(query: unknown, pname: number): unknown;
  getParameter(pname: number): unknown;
  readonly QUERY_RESULT_AVAILABLE: number;
  readonly QUERY_RESULT: number;
}

/**
 * GPU time of the draws between begin() and end(), from EXT_disjoint_timer_query_webgl2. Results
 * arrive a few frames later; call poll() once per frame. Unsupported on some browsers (check
 * `supported`): the spike then reports frame times only and says so.
 */
export class GpuTimer {
  readonly supported: boolean;
  private readonly ext: TimerExt | null;
  private readonly pending: unknown[] = [];
  private active: unknown = null;
  private readonly samplesMs: number[] = [];
  private disjoint = 0;

  constructor(private readonly gl: TimerGl) {
    this.ext = (gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) ?? null;
    this.supported = this.ext !== null;
  }

  begin(): void {
    if (!this.ext || this.active !== null) return;
    const query = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.active = query;
  }

  end(): void {
    if (!this.ext || this.active === null) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = null;
  }

  /** Collects the queries that have finished (oldest first, stops at the first not ready). */
  poll(): void {
    if (!this.ext) return;
    while (this.pending.length > 0) {
      const query = this.pending[0];
      if (!this.gl.getQueryParameter(query, this.gl.QUERY_RESULT_AVAILABLE)) return;
      const wasDisjoint = Boolean(this.gl.getParameter(this.ext.GPU_DISJOINT_EXT));
      if (wasDisjoint) {
        this.disjoint += 1;
      } else {
        this.samplesMs.push(Number(this.gl.getQueryParameter(query, this.gl.QUERY_RESULT)) / 1e6);
      }
      this.gl.deleteQuery(query);
      this.pending.shift();
    }
  }

  summary(): Summary | null {
    return summarize(this.samplesMs);
  }

  /** Measurements discarded because the GPU timer was disrupted (clock change, throttling). */
  get disjointCount(): number {
    return this.disjoint;
  }
}
