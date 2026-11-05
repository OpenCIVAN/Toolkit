// SPDX-License-Identifier: BSD-3-Clause
import { type Browser, type Page, chromium } from 'playwright-core';
import type { ConsoleEntry } from './result.ts';

/** Page state the client publishes in test mode (apps/client/src/civa-global.ts). */
export interface CivaStats {
  readonly frames: number;
  readonly fps: number;
  readonly frameMs: number;
  readonly maxFrameMs: number;
  readonly inXr: boolean;
}

export interface Connection {
  readonly browser: Browser;
  readonly page: Page;
}

export const DEFAULT_CDP_PORT = 9222;

export function defaultEndpoint(port = DEFAULT_CDP_PORT): string {
  return `http://127.0.0.1:${port}`;
}

/**
 * Attaches to a Chromium-based browser that exposes the DevTools protocol (Quest Browser after
 * `adb forward`, or desktop Chrome started with --remote-debugging-port). Picks the most recently
 * opened page that is not a DevTools page.
 */
export async function connectPage(endpoint: string): Promise<Connection> {
  const browser = await chromium.connectOverCDP(endpoint);
  const pages = browser.contexts().flatMap((context) => context.pages());
  const page = pages.filter((p) => !p.url().startsWith('devtools://')).at(-1);
  if (!page) {
    await browser.close();
    throw new Error(
      `Connected to ${endpoint} but it has no open page. Open a tab first: quest:open <http(s) url>, or open one in the headset.`,
    );
  }
  return { browser, page };
}

/** Records console messages and uncaught exceptions from now on. */
export function collectConsole(page: Page): { readonly entries: ConsoleEntry[] } {
  const entries: ConsoleEntry[] = [];
  page.on('console', (message) => entries.push({ type: message.type(), text: message.text() }));
  page.on('pageerror', (error) => entries.push({ type: 'pageerror', text: error.message }));
  return { entries };
}

/** Reads `window.__civa.stats`, or null when the page does not publish it. */
export async function readStats(page: Page): Promise<CivaStats | null> {
  return page.evaluate(() => {
    const civa = (window as unknown as { __civa?: { stats?: unknown } }).__civa;
    return (civa?.stats as CivaStats | undefined) ?? null;
  });
}

/**
 * Clicks the Enter VR button with raw CDP `Input.dispatchMouseEvent` events. They are trusted
 * input, so the browser counts them as a user gesture and allows `requestSession` (Build Plan §5).
 * Playwright's own `click()` is avoided on purpose: its actionability checks wait for animation
 * frames, which never come while the headset is asleep, so it only times out without saying why.
 */
export async function clickEnterVr(page: Page): Promise<void> {
  const point = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((b) =>
      /enter vr/i.test(b.textContent ?? ''),
    );
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  if (!point) throw new Error('Enter VR button not found on the page');
  const cdp = await page.context().newCDPSession(page);
  try {
    const base = { x: point.x, y: point.y, button: 'left' as const };
    await cdp.send('Input.dispatchMouseEvent', { ...base, type: 'mouseMoved' });
    await cdp.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased', clickCount: 1 });
  } finally {
    await cdp.detach();
  }
}

export interface RenderingState {
  readonly visible: boolean;
  /** At least three animation frames arrived within the timeout. */
  readonly ticking: boolean;
}

/**
 * Whether the page is visible and receiving animation frames. A sleeping headset or a hidden tab
 * pauses `requestAnimationFrame`, which makes every later fps and click check meaningless.
 */
export async function readRendering(page: Page, timeoutMs = 3000): Promise<RenderingState> {
  return page.evaluate(
    (timeout) =>
      new Promise<{ visible: boolean; ticking: boolean }>((resolve) => {
        const visible = document.visibilityState === 'visible';
        let frames = 0;
        const timer = setTimeout(() => resolve({ visible, ticking: false }), timeout);
        const step = () => {
          frames += 1;
          if (frames >= 3) {
            clearTimeout(timer);
            resolve({ visible, ticking: true });
          } else {
            requestAnimationFrame(step);
          }
        };
        requestAnimationFrame(step);
      }),
    timeoutMs,
  );
}
