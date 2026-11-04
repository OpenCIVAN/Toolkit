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
      `Connected to ${endpoint} but it has no open page. Open a tab first (quest:open <url>).`,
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
 * Clicks the Enter VR button. Playwright clicks through CDP `Input.dispatchMouseEvent`, which the
 * browser treats as a user gesture, so `requestSession` is allowed (Build Plan §5).
 */
export async function clickEnterVr(page: Page): Promise<void> {
  await page.getByRole('button', { name: /enter vr/i }).click({ timeout: 10_000 });
}
