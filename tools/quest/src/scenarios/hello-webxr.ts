// SPDX-License-Identifier: BSD-3-Clause
import { clickEnterVr, readRendering, readStats } from '../cdp.ts';
import type { Check } from '../result.ts';
import type { Scenario, ScenarioContext, ScenarioOutcome } from './types.ts';

/** M0.2 page: load, enter VR, hold the refresh rate. Pass test of M0.3 (Build Plan §9). */
export const helloWebxr: Scenario = {
  name: 'hello-webxr',
  description: 'Load the hello-WebXR page, enter VR, check fps and console',
  async run({ page, url, profile, sampleSeconds }: ScenarioContext): Promise<ScenarioOutcome> {
    const checks: Check[] = [];

    await page.goto(url, { waitUntil: 'load', timeout: 30_000 });

    const hookReady = await page
      .waitForFunction(
        () => (window as unknown as { __civa?: unknown }).__civa !== undefined,
        undefined,
        { timeout: 15_000 },
      )
      .then(() => true)
      .catch(() => false);
    checks.push({
      name: 'stats hook',
      pass: hookReady,
      detail: hookReady ? 'window.__civa is published' : 'window.__civa not found after 15 s',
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
          : 'page is hidden: the headset is probably asleep or another tab is on top (put it on, or leave keep-awake enabled)',
    });
    if (!renderingOk) return { checks, fps: null, inXr: null };

    if (profile.requireXr) {
      let entered = false;
      let detail: string;
      let clicked = false;
      try {
        await clickEnterVr(page);
        clicked = true;
        await page.waitForFunction(
          () =>
            (window as unknown as { __civa?: { stats?: { inXr?: boolean } } }).__civa?.stats
              ?.inXr === true,
          undefined,
          { timeout: 10_000 },
        );
        entered = true;
        detail = 'immersive session active';
      } catch (error) {
        const reason =
          error instanceof Error ? (error.message.split('\n')[0] ?? 'failed') : 'failed';
        detail = clicked
          ? 'clicked Enter VR but no immersive session started within 10 s (no WebXR, or the browser refused the request)'
          : `could not click the Enter VR button: ${reason}`;
      }
      checks.push({ name: 'enter VR', pass: entered, detail });
    }

    await page.waitForTimeout(sampleSeconds * 1000);
    const stats = await readStats(page);
    if (!stats) {
      checks.push({ name: 'fps', pass: false, detail: 'stats unavailable after sampling' });
      return { checks, fps: null, inXr: null };
    }

    const fps = Math.round(stats.fps * 10) / 10;
    checks.push({
      name: 'fps',
      pass: Math.round(stats.fps) >= profile.minFps,
      detail: `${fps} fps (need ≥ ${profile.minFps}), mean ${stats.frameMs.toFixed(1)} ms, worst ${stats.maxFrameMs.toFixed(1)} ms`,
    });
    return { checks, fps, inXr: stats.inXr };
  },
};
