// SPDX-License-Identifier: BSD-3-Clause

export interface Summary {
  readonly count: number;
  readonly min: number;
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
  readonly mean: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Nearest-rank percentile of an ascending array. */
function percentile(sorted: readonly number[], p: number): number {
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1] ?? 0;
}

/** Min, median, p95, max and mean, rounded to 0.01; null for no samples. */
export function summarize(values: readonly number[]): Summary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    count: sorted.length,
    min: round2(sorted[0] ?? 0),
    p50: round2(percentile(sorted, 50)),
    p95: round2(percentile(sorted, 95)),
    max: round2(sorted[sorted.length - 1] ?? 0),
    mean: round2(sum / sorted.length),
  };
}

/** Timestamps (ms, `performance.now()` clock) of one frame's trip to the GPU. */
export interface FrameRecord {
  readonly index: number;
  readonly key: boolean;
  /** `decoder.decode()` was called. */
  readonly submitMs: number;
  /** The decoder output callback fired. */
  outputMs: number | null;
  /** The texture upload call started and returned (CPU side). */
  uploadStartMs: number | null;
  uploadEndMs: number | null;
  /** A GPU fence issued after the upload was signalled. */
  gpuDoneMs: number | null;
}

export interface FrameStats {
  /** submit → decoder output. */
  readonly decodeMs: Summary | null;
  /** output → upload start: waiting for the next render tick (display-loop quantisation). */
  readonly queueMs: Summary | null;
  /** upload call duration on the CPU. */
  readonly uploadCpuMs: Summary | null;
  /** upload return → fence signalled: GPU copy time plus polling granularity. */
  readonly gpuWaitMs: Summary | null;
  /** submit → fence signalled: the number the spike reports. */
  readonly decodeToTextureMs: Summary | null;
}

function span(
  records: readonly FrameRecord[],
  from: (r: FrameRecord) => number | null,
  to: (r: FrameRecord) => number | null,
): Summary | null {
  const values: number[] = [];
  for (const r of records) {
    const a = from(r);
    const b = to(r);
    if (a !== null && b !== null) values.push(b - a);
  }
  return summarize(values);
}

/** One slow frame, for telling warm-up (first frames, key frames) from recurring stalls. */
export interface SlowFrame {
  readonly index: number;
  readonly key: boolean;
  readonly decodeMs: number | null;
  readonly decodeToTextureMs: number;
}

/** The `count` frames with the longest submit → fence time, slowest first. */
export function slowestFrames(records: readonly FrameRecord[], count: number): SlowFrame[] {
  const rows: SlowFrame[] = [];
  for (const r of records) {
    if (r.gpuDoneMs === null) continue;
    rows.push({
      index: r.index,
      key: r.key,
      decodeMs: r.outputMs === null ? null : Math.round((r.outputMs - r.submitMs) * 100) / 100,
      decodeToTextureMs: Math.round((r.gpuDoneMs - r.submitMs) * 100) / 100,
    });
  }
  return rows.sort((a, b) => b.decodeToTextureMs - a.decodeToTextureMs).slice(0, count);
}

export function summarizeFrames(records: readonly FrameRecord[]): FrameStats {
  return {
    decodeMs: span(
      records,
      (r) => r.submitMs,
      (r) => r.outputMs,
    ),
    queueMs: span(
      records,
      (r) => r.outputMs,
      (r) => r.uploadStartMs,
    ),
    uploadCpuMs: span(
      records,
      (r) => r.uploadStartMs,
      (r) => r.uploadEndMs,
    ),
    gpuWaitMs: span(
      records,
      (r) => r.uploadEndMs,
      (r) => r.gpuDoneMs,
    ),
    decodeToTextureMs: span(
      records,
      (r) => r.submitMs,
      (r) => r.gpuDoneMs,
    ),
  };
}
