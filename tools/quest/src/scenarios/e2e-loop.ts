// SPDX-License-Identifier: BSD-3-Clause
import type { Scenario, ScenarioContext, ScenarioOutcome } from './types.ts';
import { runSpikePage } from './spike-page.ts';

interface Summary {
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
  readonly count: number;
}

/** What `window.__civa.spike` publishes (apps/client/src/spikes/e2e/E2eApp.tsx). */
interface E2eData {
  readonly spike: 'e2e';
  readonly done: boolean;
  readonly errors: readonly string[];
  readonly wsOpen: boolean;
  readonly codec: string | null;
  readonly counts: {
    readonly posesSent: number;
    readonly received: number;
    readonly decoded: number;
    readonly uploaded: number;
    readonly replacedBeforeUpload: number;
  };
  readonly latency: {
    readonly frames: number;
    readonly toTextureMs: Summary | null;
    readonly toDisplayMs: Summary | null;
    readonly serverMs: Summary | null;
    readonly renderMs: Summary | null;
    readonly encodeMs: Summary | null;
    readonly networkMs: Summary | null;
    readonly decodeMs: Summary | null;
  };
}

const fmt = (s: Summary | null | undefined) =>
  s ? `p50 ${s.p50} / p95 ${s.p95} / max ${s.max} ms` : 'no samples';

/**
 * M0.7: the throwaway end-to-end loop. The bridge and the render worker must already be running
 * (see docs/spikes/m0.7-e2e-loop.md); the page connects to them over a WebSocket.
 */
export const e2eLoop: Scenario = {
  name: 'e2e-loop',
  description:
    'Run the M0.7 end-to-end loop page against a running bridge + render worker; report content latency',
  async run(context: ScenarioContext): Promise<ScenarioOutcome> {
    const run = await runSpikePage<E2eData>(context, {
      hookTimeoutMs: 20_000,
      doneTimeoutMs: 400_000,
    });
    if (run.aborted) return run.aborted;
    const { checks, fps, inXr, spike } = run;
    if (!spike) return { checks, fps, inXr, data: null };
    checks.push({
      name: 'connection',
      pass: spike.errors.length === 0 && spike.counts.received > 0,
      detail:
        spike.errors.length > 0
          ? spike.errors.join('; ')
          : spike.counts.received > 0
            ? `received ${spike.counts.received} frames, decoded ${spike.counts.decoded}, uploaded ${spike.counts.uploaded} (${spike.codec})`
            : 'no frames received: are the bridge and the renderer running, and is the port forwarded?',
    });
    const l = spike.latency;
    // Numbers are reported, not gated: the budget comparison is in the write-up.
    checks.push({
      name: 'content latency',
      pass: l.frames > 0,
      detail:
        l.frames > 0
          ? `pose sent → texture: ${fmt(l.toTextureMs)}; → display: ${fmt(l.toDisplayMs)} (n=${l.frames})`
          : 'no frame was matched to a pose',
    });
    checks.push({
      name: 'stages',
      pass: true,
      detail: `server ${fmt(l.serverMs)} (render ${fmt(l.renderMs)}, encode ${fmt(l.encodeMs)}); network+bridge ${fmt(l.networkMs)}; decode ${fmt(l.decodeMs)}`,
    });
    return { checks, fps, inXr, data: spike };
  },
};
