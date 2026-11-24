// SPDX-License-Identifier: BSD-3-Clause
import type { Scenario, ScenarioContext, ScenarioOutcome } from './types.ts';
import { runSpikePage } from './spike-page.ts';

interface Summary {
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
  readonly count: number;
}

/** What `window.__civa.spike` publishes (apps/client/src/spikes/warp/WarpApp.tsx). */
interface WarpData {
  readonly spike: 'warp';
  readonly grid: number;
  readonly mode: 'warp' | 'quad';
  readonly done: boolean;
  readonly errors: readonly string[];
  readonly drawsPerFrame: number | null;
  readonly frameMs: Summary | null;
  readonly copies: number;
  readonly sweep: boolean;
  readonly stoppedEarly?: boolean;
  readonly steps: readonly { readonly copies: number; readonly frameMs: Summary | null }[];
  readonly gpuTimerSupported: boolean;
  readonly gpuDrawMs: Summary | null;
  readonly display: { readonly frameRate: number | null };
}

const fmt = (s: Summary | null | undefined) =>
  s ? `p50 ${s.p50} / p95 ${s.p95} / max ${s.max} ms (n=${s.count})` : 'no samples';

/** M0.6: draw the T1 mesh warp in the headset; report frame times and GPU time per draw. */
export const warpSpike: Scenario = {
  name: 'warp-spike',
  description:
    'Run the T1 mesh-warp spike page (enter VR first on the quest profile) and report timings',
  async run(context: ScenarioContext): Promise<ScenarioOutcome> {
    // the source frame is built when the page loads, which is slow on a headset CPU
    const run = await runSpikePage<WarpData>(context, {
      hookTimeoutMs: 60_000,
      enterVrTimeoutMs: 30_000,
      doneTimeoutMs: 180_000,
    });
    if (run.aborted) return run.aborted;
    const { checks, fps, inXr, spike } = run;
    if (!spike) return { checks, fps, inXr, data: null };
    checks.push({
      name: 'errors',
      pass: spike.errors.length === 0,
      detail: spike.errors.length === 0 ? 'none' : spike.errors.join('; '),
    });
    // Numbers are reported, not gated: the budget comparison is in the write-up.
    checks.push({
      name: 'frame time',
      pass: true,
      detail: `${spike.mode} grid ${spike.grid}: ${fmt(spike.frameMs)}; display ${spike.display.frameRate ?? 'unknown'} Hz`,
    });
    if (spike.sweep) {
      checks.push({
        name: 'sweep',
        pass: true,
        detail: spike.steps
          .map(
            (s) =>
              `${s.copies}x: ${s.frameMs ? `p50 ${s.frameMs.p50} / p95 ${s.frameMs.p95}` : 'no samples'}`,
          )
          .join('; ')
          .concat(spike.stoppedEarly ? ' (stopped early: a level was too slow)' : ''),
      });
    }
    checks.push({
      name: 'gpu time per draw',
      pass: true,
      detail: spike.gpuTimerSupported
        ? `${fmt(spike.gpuDrawMs)}, ${spike.drawsPerFrame ?? '?'} draws per frame`
        : 'GPU timer queries not available in this browser: use the frame-time comparison (mode=quad vs mode=warp)',
    });
    return { checks, fps, inXr, data: spike };
  },
};
