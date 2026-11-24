// SPDX-License-Identifier: BSD-3-Clause
import type { Page } from 'playwright-core';
import { clickEnterVr } from '../cdp.ts';
import type { Check } from '../result.ts';

/**
 * Clicks Enter VR and waits for `window.__civa.stats.inXr`. The two ways this can fail are
 * reported separately, because they point at different problems: no button to click (wrong page),
 * or a click that started no session (no WebXR, browser refused, or the page never updates `inXr`).
 */
export async function enterVr(page: Page, timeoutMs = 10_000): Promise<Check> {
  let clicked = false;
  try {
    await clickEnterVr(page);
    clicked = true;
    await page.waitForFunction(
      () =>
        (window as unknown as { __civa?: { stats?: { inXr?: boolean } } }).__civa?.stats?.inXr ===
        true,
      undefined,
      // timer-based polling: the default (animation frames) can stall while the headset is presenting
      { timeout: timeoutMs, polling: 250 },
    );
    return { name: 'enter VR', pass: true, detail: 'immersive session active' };
  } catch (error) {
    const reason = error instanceof Error ? (error.message.split('\n')[0] ?? 'failed') : 'failed';
    return {
      name: 'enter VR',
      pass: false,
      detail: clicked
        ? `clicked Enter VR but window.__civa.stats.inXr did not become true within ${timeoutMs / 1000} s (no WebXR, the browser refused the request, or the page does not update inXr)`
        : `could not click the Enter VR button: ${reason}`,
    };
  }
}
