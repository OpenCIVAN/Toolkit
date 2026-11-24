// SPDX-License-Identifier: BSD-3-Clause
import type { AccessUnit } from './annexb.js';
import {
  type FrameRecord,
  type FrameStats,
  type SlowFrame,
  slowestFrames,
  summarizeFrames,
} from './metrics.js';

/** What the runner needs from a decoded frame: its timestamp in microseconds. */
export interface DecodedFrame {
  readonly timestamp: number;
}

export interface SpikeDecoder {
  decode(accessUnit: AccessUnit, timestampUs: number): void;
  /** Resolves once every submitted unit has produced its output. */
  flush(): Promise<void>;
  close(): void;
}

export interface DecoderHandlers<F> {
  output(frame: F): void;
  error(error: Error): void;
}

/** Everything browser-specific is injected, so the pacing and timing logic is unit-testable. */
export interface RunnerDeps<F extends DecodedFrame, Fence> {
  /** Monotonic clock in ms (`performance.now()`). */
  now(): number;
  createDecoder(handlers: DecoderHandlers<F>): SpikeDecoder;
  /** Copies the frame into the GPU texture; may throw. */
  upload(frame: F): void;
  closeFrame(frame: F): void;
  createFence(): Fence;
  isFenceDone(fence: Fence): boolean;
  deleteFence(fence: Fence): void;
}

export interface RunnerCounts {
  readonly submitted: number;
  readonly decoded: number;
  readonly uploaded: number;
  /** Decoded but replaced by a newer frame before the next render tick. */
  readonly dropped: number;
}

export interface RunnerResult {
  readonly done: boolean;
  readonly counts: RunnerCounts;
  readonly errors: readonly string[];
  readonly stats: FrameStats;
  /** The ten slowest frames (submit → fence), to tell warm-up from recurring stalls. */
  readonly slowest: readonly SlowFrame[];
}

export interface SpikeRunner {
  start(): void;
  /** Call once per render frame. Submits due units, uploads at most one frame, polls fences. */
  tick(): void;
  result(): RunnerResult;
  close(): void;
}

/**
 * Plays an access-unit list through a decoder at `fps` by wall clock, independent of the display
 * refresh rate, and records where every frame spends its time on the way to the GPU.
 */
export function createSpikeRunner<F extends DecodedFrame, Fence>(
  deps: RunnerDeps<F, Fence>,
  accessUnits: readonly AccessUnit[],
  fps: number,
): SpikeRunner {
  const intervalMs = 1000 / fps;
  const intervalUs = 1_000_000 / fps;
  const records: FrameRecord[] = [];
  const errors: string[] = [];
  const pending: F[] = [];
  const fences: { record: FrameRecord; fence: Fence }[] = [];
  let decoder: SpikeDecoder | null = null;
  let startMs = 0;
  let nextIndex = 0;
  let flushStarted = false;
  let flushed = false;
  let done = false;
  let decoded = 0;
  let uploaded = 0;
  let dropped = 0;

  const recordOf = (frame: F): FrameRecord | undefined =>
    records[Math.round(frame.timestamp / intervalUs)];

  function finish() {
    done = true;
    for (const frame of pending.splice(0)) deps.closeFrame(frame);
    for (const { fence } of fences.splice(0)) deps.deleteFence(fence);
    decoder?.close();
  }

  function fail(error: unknown) {
    errors.push(error instanceof Error ? error.message : String(error));
    finish();
  }

  return {
    start() {
      startMs = deps.now();
      decoder = deps.createDecoder({
        output(frame) {
          const record = recordOf(frame);
          if (record) record.outputMs = deps.now();
          decoded += 1;
          pending.push(frame);
        },
        error: fail,
      });
    },

    tick() {
      if (!decoder || done) return;
      const now = deps.now();

      // 1. Submit every unit whose play time has come (several if a frame was late).
      while (nextIndex < accessUnits.length && now - startMs >= nextIndex * intervalMs) {
        const unit = accessUnits[nextIndex];
        if (!unit) break;
        records[nextIndex] = {
          index: nextIndex,
          key: unit.key,
          submitMs: deps.now(),
          outputMs: null,
          uploadStartMs: null,
          uploadEndMs: null,
          gpuDoneMs: null,
        };
        try {
          decoder.decode(unit, Math.round(nextIndex * intervalUs));
        } catch (error) {
          fail(error);
          return;
        }
        nextIndex += 1;
      }
      if (nextIndex === accessUnits.length && !flushStarted) {
        flushStarted = true;
        decoder.flush().then(
          () => {
            flushed = true;
          },
          (error: unknown) => fail(error),
        );
      }

      // 2. Upload only the newest decoded frame; older ones were never shown.
      const latest = pending.pop();
      if (latest) {
        for (const stale of pending.splice(0)) {
          deps.closeFrame(stale);
          dropped += 1;
        }
        const record = recordOf(latest);
        const start = deps.now();
        try {
          deps.upload(latest);
        } catch (error) {
          deps.closeFrame(latest);
          fail(error);
          return;
        }
        const end = deps.now();
        deps.closeFrame(latest);
        uploaded += 1;
        if (record) {
          record.uploadStartMs = start;
          record.uploadEndMs = end;
          fences.push({ record, fence: deps.createFence() });
        }
      }

      // 3. A fence signalled means the GPU finished the copy.
      for (let i = fences.length - 1; i >= 0; i -= 1) {
        const entry = fences[i];
        if (entry && deps.isFenceDone(entry.fence)) {
          entry.record.gpuDoneMs = deps.now();
          deps.deleteFence(entry.fence);
          fences.splice(i, 1);
        }
      }

      if (flushed && pending.length === 0 && fences.length === 0) finish();
    },

    result() {
      return {
        done,
        counts: { submitted: nextIndex, decoded, uploaded, dropped },
        errors,
        stats: summarizeFrames(records),
        slowest: slowestFrames(records, 10),
      };
    },

    close() {
      if (!done) finish();
    },
  };
}
