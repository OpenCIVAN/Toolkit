// SPDX-License-Identifier: BSD-3-Clause
import { readRendering, readStats } from '../cdp.ts';
import type { Check } from '../result.ts';
import { enterVr } from './enter-vr.ts';
import type { Scenario, ScenarioContext, ScenarioOutcome } from './types.ts';

/** What `window.__civa.spike` publishes (apps/client/src/spikes/webcodecs/SpikeApp.tsx). */
interface SpikeData {
  readonly source: 'h264' | 'synthetic';
  readonly clip: string;
  readonly codec: string | null;
  readonly supported: boolean | null;
  readonly done: boolean;
  readonly errors: readonly string[];
  readonly loops: number;
  readonly counts: {
    readonly submitted: number;
    readonly decoded: number;
    readonly uploaded: number;
    readonly dropped: number;
  } | null;
  readonly stats: Record<string, { p50: number; p95: number; max: number } | null> | null;
}

/** Adds `start=xr` for the quest profile, so measuring begins when the VR session starts. */
export function spikeUrl(url: string, requireXr: boolean): string {
  if (!requireXr) return url;
  const parsed = new URL(url);
  parsed.searchParams.set('start', 'xr');
  return parsed.toString();
}

function fmt(s: { p50: number; p95: number; max: number } | null | undefined): string {
  return s ? `p50 ${s.p50} / p95 ${s.p95} / max ${s.max} ms` : 'no samples';
}

/** M0.5: decode H.264 with WebCodecs and upload to a WebGL texture; the numbers are the result. */
export const webcodecsSpike: Scenario = {
  name: 'webcodecs-spike',
  description:
    'Run the WebCodecs spike page (enter VR first on the quest profile) and report timings',
  async run({ page, url, profile }: ScenarioContext): Promise<ScenarioOutcome> {
    const checks: Check[] = [];
    await page.goto(spikeUrl(url, profile.requireXr), { waitUntil: 'load', timeout: 30_000 });

    const hookReady = await page
      .waitForFunction(
        () => (window as unknown as { __civa?: { spike?: unknown } }).__civa?.spike !== undefined,
        undefined,
        { timeout: 15_000 },
      )
      .then(() => true)
      .catch(() => false);
    checks.push({
      name: 'spike hook',
      pass: hookReady,
      detail: hookReady ? 'window.__civa.spike is published' : 'window.__civa.spike not found',
    });
    if (!hookReady) return { checks, fps: null, inXr: null };

    const rendering = await readRendering(page);
    const renderingOk = rendering.visible && rendering.ticking;
    checks.push({
      name: 'page rendering',
      pass: renderingOk,
      detail: renderingOk
        ? 'page is visible and receiving animation frames'
        : rendering.visible
          ? 'page is visible but received no animation frames in 3 s'
          : 'page is hidden: the headset is probably asleep (put it on, or leave keep-awake enabled)',
    });
    if (!renderingOk) return { checks, fps: null, inXr: null };

    // The harness reads window.__civa.stats (fps, inXr). A page that forgets to drive it would
    // otherwise fail later with a misleading "enter VR" timeout, so check it first.
    await page.waitForTimeout(2000);
    const live = await readStats(page);
    const statsLive = (live?.fps ?? 0) > 0;
    checks.push({
      name: 'stats live',
      pass: statsLive,
      detail: statsLive
        ? `window.__civa.stats is updating (${Math.round(live?.fps ?? 0)} fps)`
        : 'the page does not update window.__civa.stats (fps stays 0): mount the stats driver, or inXr can never become true',
    });
    if (!statsLive) return { checks, fps: null, inXr: null };

    if (profile.requireXr) {
      const entered = await enterVr(page);
      checks.push(entered);
      if (!entered.pass) return { checks, fps: null, inXr: false };
    }

    // 4 s per loop at 72 fps, plus generous slack for slow decode.
    const finished = await page
      .waitForFunction(
        () =>
          (window as unknown as { __civa?: { spike?: { done?: boolean } } }).__civa?.spike?.done ===
          true,
        undefined,
        { timeout: 120_000 },
      )
      .then(() => true)
      .catch(() => false);
    const spike = (await page.evaluate(() => {
      const civa = (window as unknown as { __civa?: { spike?: unknown } }).__civa;
      return civa?.spike ? JSON.parse(JSON.stringify(civa.spike)) : null;
    })) as SpikeData | null;
    const inXr = await page.evaluate(
      () =>
        (window as unknown as { __civa?: { stats?: { inXr?: boolean } } }).__civa?.stats?.inXr ??
        null,
    );

    checks.push({
      name: 'spike finished',
      pass: finished && spike?.done === true,
      detail: finished ? 'all frames processed' : 'did not finish within 120 s',
    });
    if (!spike) return { checks, fps: null, inXr, data: null };

    if (spike.source === 'h264') {
      checks.push({
        name: 'decoder support',
        pass: spike.supported === true,
        detail: spike.supported
          ? `${spike.codec} supported`
          : (spike.errors[0] ?? `${spike.codec} not supported`),
      });
    }
    checks.push({
      name: 'decoder errors',
      pass: spike.errors.length === 0,
      detail: spike.errors.length === 0 ? 'none' : spike.errors.join('; '),
    });
    if (spike.counts) {
      const c = spike.counts;
      checks.push({
        name: 'frames',
        pass: c.submitted > 0 && c.decoded === c.submitted,
        detail: `submitted ${c.submitted}, decoded ${c.decoded}, uploaded ${c.uploaded}, dropped ${c.dropped}`,
      });
    }
    // Numbers are reported, not gated: this is a spike, and the budget comparison is in the write-up.
    if (spike.stats) {
      checks.push({
        name: 'decode-to-texture',
        pass: true,
        detail: `${fmt(spike.stats.decodeToTextureMs)} (decode ${fmt(spike.stats.decodeMs)}, upload CPU ${fmt(spike.stats.uploadCpuMs)})`,
      });
    }
    return { checks, fps: null, inXr, data: spike };
  },
};
