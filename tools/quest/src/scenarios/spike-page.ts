// SPDX-License-Identifier: BSD-3-Clause
import { readRendering, readStats } from '../cdp.ts';
import type { Check } from '../result.ts';
import { enterVr } from './enter-vr.ts';
import type { ScenarioContext, ScenarioOutcome } from './types.ts';
import { spikeUrl } from './webcodecs-spike.ts';

export interface SpikePageOptions {
  /** How long the page may take to publish `window.__civa.spike` (slow source-frame builds). */
  readonly hookTimeoutMs: number;
  /** How long entering VR may take (default 10 s); a page that does heavy work on entry needs more. */
  readonly enterVrTimeoutMs?: number;
  /** How long the measurement may take to report `done`. */
  readonly doneTimeoutMs: number;
}

export interface SpikePageRun<T> {
  readonly checks: Check[];
  readonly fps: number | null;
  readonly inXr: boolean | null;
  /** The page's `window.__civa.spike` after it finished, or null if the run aborted early. */
  readonly spike: T | null;
  /** Set when a check failed before the measurement could run: return `outcome` as it is. */
  readonly aborted: ScenarioOutcome | null;
}

/**
 * The part every spike-page scenario shares: open the page (VR first on the quest profile), wait
 * for the `spike` hook, check the page renders and updates `__civa.stats`, enter VR, wait for
 * `done`, and hand back the published data. Numbers are reported by the caller, not gated here.
 */
export async function runSpikePage<T extends { done: boolean }>(
  { page, url, profile }: ScenarioContext,
  options: SpikePageOptions,
): Promise<SpikePageRun<T>> {
  const checks: Check[] = [];
  // On an early abort the page's own published state is attached, so a failure can be diagnosed
  // from the report instead of by guessing.
  const abort = async (fps: number | null, inXr: boolean | null): Promise<SpikePageRun<T>> => {
    const snapshot = await page
      .evaluate(() => {
        const civa = (window as unknown as { __civa?: { spike?: unknown } }).__civa;
        return civa?.spike ? JSON.parse(JSON.stringify(civa.spike)) : null;
      })
      .catch(() => null);
    return {
      checks,
      fps,
      inXr,
      spike: null,
      aborted: { checks, fps, inXr, data: snapshot },
    };
  };
  await page.goto(spikeUrl(url, profile.requireXr), { waitUntil: 'load', timeout: 30_000 });

  const hookReady = await page
    .waitForFunction(
      () => (window as unknown as { __civa?: { spike?: unknown } }).__civa?.spike !== undefined,
      undefined,
      { timeout: options.hookTimeoutMs, polling: 250 },
    )
    .then(() => true)
    .catch(() => false);
  checks.push({
    name: 'spike hook',
    pass: hookReady,
    detail: hookReady ? 'window.__civa.spike is published' : 'window.__civa.spike not found',
  });
  if (!hookReady) return abort(null, null);

  const rendering = await readRendering(page);
  const renderingOk = rendering.visible && rendering.ticking;
  checks.push({
    name: 'page rendering',
    pass: renderingOk,
    detail: renderingOk
      ? 'page is visible and receiving animation frames'
      : 'page is hidden or not receiving animation frames (is the headset asleep?)',
  });
  if (!renderingOk) return abort(null, null);

  // A page that forgets to drive window.__civa.stats would otherwise fail later with a
  // misleading "enter VR" timeout, so check it first.
  await page.waitForTimeout(2000);
  const live = await readStats(page);
  const statsLive = (live?.fps ?? 0) > 0;
  checks.push({
    name: 'stats live',
    pass: statsLive,
    detail: statsLive
      ? `window.__civa.stats is updating (${Math.round(live?.fps ?? 0)} fps)`
      : 'the page does not update window.__civa.stats',
  });
  if (!statsLive) return abort(null, null);

  if (profile.requireXr) {
    const entered = await enterVr(page, options.enterVrTimeoutMs);
    checks.push(entered);
    if (!entered.pass) return abort(null, false);
  }

  const finished = await page
    .waitForFunction(
      () =>
        (window as unknown as { __civa?: { spike?: { done?: boolean } } }).__civa?.spike?.done ===
        true,
      undefined,
      { timeout: options.doneTimeoutMs, polling: 250 },
    )
    .then(() => true)
    .catch(() => false);
  const spike = (await page.evaluate(() => {
    const civa = (window as unknown as { __civa?: { spike?: unknown } }).__civa;
    return civa?.spike ? JSON.parse(JSON.stringify(civa.spike)) : null;
  })) as T | null;
  const inXr = await page.evaluate(
    () =>
      (window as unknown as { __civa?: { stats?: { inXr?: boolean } } }).__civa?.stats?.inXr ??
      null,
  );
  const fps = (await readStats(page))?.fps ?? null;
  checks.push({
    name: 'spike finished',
    pass: finished && spike?.done === true,
    detail: finished
      ? 'measurement window complete'
      : `did not finish within ${options.doneTimeoutMs / 1000} s`,
  });
  return { checks, fps, inXr, spike, aborted: null };
}
