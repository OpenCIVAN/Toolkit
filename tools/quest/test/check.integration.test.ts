// SPDX-License-Identifier: BSD-3-Clause
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAdb } from '../src/adb.ts';
import { clickEnterVr, connectPage, readRendering } from '../src/cdp.ts';
import { type CheckOptions, type CommandDeps, check } from '../src/commands.ts';
import { realExec } from '../src/exec.ts';

/**
 * Drives the CDP half of the harness against headless Chromium, which speaks the same protocol as
 * Quest Browser. The adb half is covered by adb.test.ts with a fake exec; the real headset run is
 * the manual device check recorded on the M0.2 issue.
 *
 * Needs a Chromium build: set CIVA_CHROMIUM_PATH, or have Playwright's browser cache installed.
 * The tests skip (not fail) when none can be launched.
 */

const FIXTURE = (extra: string) => `<!doctype html><title>fixture</title>
<button id="vr">Enter VR</button>
<script>
  const stats = { frames: 0, fps: 0, frameMs: 0, maxFrameMs: 0, inXr: false };
  let last = performance.now(); let start = last; let frames = 0; let worst = 0;
  function tick(now) {
    frames += 1; worst = Math.max(worst, now - last); last = now;
    if (now - start >= 500) {
      stats.fps = frames * 1000 / (now - start); stats.frameMs = (now - start) / frames;
      stats.maxFrameMs = worst; frames = 0; worst = 0; start = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  Object.defineProperty(window, '__civa', { value: { get stats() { return stats; } } });
  ${extra}
</script>`;

const SPIKE_OK = {
  source: 'h264',
  clip: '720p',
  codec: 'avc1.4D402A',
  supported: true,
  done: true,
  errors: [],
  loops: 3,
  counts: { submitted: 864, decoded: 864, uploaded: 860, dropped: 4 },
  stats: {
    decodeMs: { p50: 4, p95: 6, max: 9 },
    uploadCpuMs: { p50: 1, p95: 2, max: 3 },
    decodeToTextureMs: { p50: 12, p95: 19, max: 25 },
  },
};
const SPIKE_UNSUPPORTED = {
  source: 'h264',
  clip: '720p',
  codec: 'avc1.4D402A',
  supported: false,
  done: true,
  errors: ['VideoDecoder does not support avc1.4D402A (720p)'],
  loops: 3,
  counts: null,
  stats: null,
};
/** Page that publishes a fixed spike result, to pin the contract the scenario reads. */
const SPIKE_FIXTURE = (spike: string) =>
  FIXTURE(`Object.defineProperty(window.__civa, 'spike', { get: () => (${spike}) });`);

/** Like the real pages: Enter VR sets stats.inXr only when `entersVr` (a stand-in for a session). */
const VR_FIXTURE = (spike: unknown, entersVr: boolean) =>
  FIXTURE(
    `Object.defineProperty(window.__civa, 'spike', { get: () => (${JSON.stringify(spike)}) });` +
      (entersVr
        ? `document.getElementById('vr').addEventListener('click', () => { stats.inXr = true; });`
        : ''),
  );

/** A page that renders but never updates window.__civa.stats: the bug the Quest run found. */
const STATS_DEAD_FIXTURE = `<!doctype html><title>dead stats</title><button id="vr">Enter VR</button><script>
  const stats = { frames: 0, fps: 0, frameMs: 0, maxFrameMs: 0, inXr: false };
  Object.defineProperty(window, '__civa', { value: { stats, spike: ${JSON.stringify(SPIKE_OK)} } });
  (function loop() { requestAnimationFrame(loop); })();
</script>`;

const CLOCK_WARNING =
  'THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.';
const CDP_PORT = 9341;

let server: Server;
let baseUrl = '';
let browser: Browser | null = null;
let outDir = '';

beforeAll(async () => {
  server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/broken') res.end(FIXTURE('console.error("boom from fixture");'));
    else if (req.url === '/known')
      res.end(FIXTURE(`console.warn(${JSON.stringify(CLOCK_WARNING)});`));
    else if (req.url?.startsWith('/spike-ok')) res.end(SPIKE_FIXTURE(JSON.stringify(SPIKE_OK)));
    else if (req.url?.startsWith('/spike-unsupported'))
      res.end(SPIKE_FIXTURE(JSON.stringify(SPIKE_UNSUPPORTED)));
    else if (req.url === '/vr-ok') res.end(VR_FIXTURE(SPIKE_OK, true));
    else if (req.url?.startsWith('/vr-ok?')) res.end(VR_FIXTURE(SPIKE_OK, true));
    else if (req.url?.startsWith('/vr-noop')) res.end(VR_FIXTURE(SPIKE_OK, false));
    else if (req.url?.startsWith('/stats-dead')) res.end(STATS_DEAD_FIXTURE);
    else if (req.url === '/click')
      res.end(
        `<!doctype html><title>click</title><button id="vr">Enter VR</button><script>document.getElementById('vr').addEventListener('click', (e) => { window.__click = { trusted: e.isTrusted, activation: navigator.userActivation.isActive }; });</script>`,
      );
    else if (req.url === '/nohook') res.end('<!doctype html><title>no hook</title><p>nothing</p>');
    else res.end(FIXTURE(''));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  outDir = await mkdtemp(join(tmpdir(), 'quest-check-'));
  try {
    browser = await chromium.launch({
      ...(process.env.CIVA_CHROMIUM_PATH ? { executablePath: process.env.CIVA_CHROMIUM_PATH } : {}),
      args: [`--remote-debugging-port=${CDP_PORT}`, '--no-sandbox'],
    });
    await (await browser.newContext()).newPage();
  } catch {
    browser = null;
  }
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function deps(printed: string[]): CommandDeps {
  return {
    adb: createAdb(realExec),
    exec: realExec,
    connect: connectPage,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => new Date('2026-11-04T10:00:00Z'),
    print: (text) => printed.push(text),
  };
}

const options = (): CheckOptions => ({
  noAdb: true,
  endpoint: `http://127.0.0.1:${CDP_PORT}`,
  outDir,
  scenario: 'hello-webxr',
  profile: 'desktop',
  sampleSeconds: 1,
  strict: false,
});

describe('quest:check over CDP (headless Chromium stand-in)', () => {
  it('passes on a healthy page and writes the JSON report', async (ctx) => {
    if (!browser) return ctx.skip();
    const printed: string[] = [];
    const report = await check(deps(printed), options(), `${baseUrl}/`);
    expect(report.pass).toBe(true);
    expect(report.profile).toBe('desktop');
    expect(report.fps).toBeGreaterThan(20);
    expect(report.checks.map((c) => c.name)).toEqual(['stats hook', 'page rendering', 'fps']);
    expect(JSON.parse(printed[0] ?? '{}').pass).toBe(true);
    const json = (await readdir(outDir)).find((f) => f.endsWith('-hello-webxr.json'));
    expect(json).toBeDefined();
    const saved = JSON.parse(await readFile(join(outDir, json ?? ''), 'utf8'));
    expect(saved.scenario).toBe('hello-webxr');
  });

  it('fails when the page logs a console error', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), options(), `${baseUrl}/broken`);
    expect(report.pass).toBe(false);
    expect(report.console.failing.map((e) => e.text)).toContain('boom from fixture');
  });

  it('does not fail on the known THREE.Clock warning, but keeps it visible', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), { ...options(), strict: true }, `${baseUrl}/known`);
    expect(report.pass).toBe(true);
    expect(report.console.known).toHaveLength(1);
  });

  it('fails clearly when the stats hook is missing', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), options(), `${baseUrl}/nohook`);
    expect(report.pass).toBe(false);
    expect(report.checks[0]).toMatchObject({ name: 'stats hook', pass: false });
  });

  it('fails the fps check when the threshold is not met', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), { ...options(), minFps: 500 }, `${baseUrl}/`);
    expect(report.pass).toBe(false);
    expect(report.checks.find((c) => c.name === 'fps')?.pass).toBe(false);
  });
});

describe('CDP primitives (headless Chromium stand-in)', () => {
  async function pageAt(path: string) {
    const connection = await connectPage(`http://127.0.0.1:${CDP_PORT}`);
    await connection.page.goto(`${baseUrl}${path}`);
    return connection;
  }

  it('clickEnterVr sends a trusted click that counts as a user activation', async (ctx) => {
    if (!browser) return ctx.skip();
    const { page, browser: attached } = await pageAt('/click');
    await clickEnterVr(page);
    const info = await page.evaluate(() => (window as unknown as { __click?: unknown }).__click);
    expect(info).toEqual({ trusted: true, activation: true });
    await attached.close();
  });

  it('clickEnterVr explains a missing button', async (ctx) => {
    if (!browser) return ctx.skip();
    const { page, browser: attached } = await pageAt('/nohook');
    await expect(clickEnterVr(page)).rejects.toThrow(/Enter VR button not found/);
    await attached.close();
  });

  it('readRendering sees a visible page that receives frames', async (ctx) => {
    if (!browser) return ctx.skip();
    const { page, browser: attached } = await pageAt('/');
    expect(await readRendering(page)).toEqual({ visible: true, ticking: true });
    await attached.close();
  });
});

describe('webcodecs-spike scenario (fixture pages standing in for the spike page)', () => {
  const spikeOptions = () => ({ ...options(), scenario: 'webcodecs-spike' });

  it('passes and returns the measurements as report data', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), spikeOptions(), `${baseUrl}/spike-ok`);
    expect(report.pass).toBe(true);
    expect(report.checks.map((c) => c.name)).toEqual([
      'spike hook',
      'page rendering',
      'stats live',
      'spike finished',
      'decoder support',
      'decoder errors',
      'frames',
      'decode-to-texture',
    ]);
    expect(report.checks.find((c) => c.name === 'decode-to-texture')?.detail).toContain(
      'p50 12 / p95 19 / max 25',
    );
    expect(report.data).toMatchObject({ source: 'h264', counts: { decoded: 864 } });
  });

  it('fails clearly when the decoder does not support the codec', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), spikeOptions(), `${baseUrl}/spike-unsupported`);
    expect(report.pass).toBe(false);
    const support = report.checks.find((c) => c.name === 'decoder support');
    expect(support).toMatchObject({ pass: false });
    expect(support?.detail).toContain('does not support avc1.4D402A');
  });

  it('fails when the page does not publish a spike hook', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), spikeOptions(), `${baseUrl}/`);
    expect(report.pass).toBe(false);
    expect(report.checks[0]).toMatchObject({ name: 'spike hook', pass: false });
  });
});

describe('quest profile: entering VR (fixture pages standing in for a headset)', () => {
  const questOptions = (scenario: string) => ({
    ...options(),
    scenario,
    profile: 'quest' as const,
    minFps: 30, // the headless fixture runs at about 60 fps, not 72
  });

  it('webcodecs-spike passes when Enter VR starts a session and appends start=xr', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), questOptions('webcodecs-spike'), `${baseUrl}/vr-ok`);
    expect(report.pass).toBe(true);
    expect(report.checks.map((c) => c.name)).toEqual([
      'spike hook',
      'page rendering',
      'stats live',
      'enter VR',
      'spike finished',
      'decoder support',
      'decoder errors',
      'frames',
      'decode-to-texture',
    ]);
    expect(report.inXr).toBe(true);
    expect(report.data).toMatchObject({ counts: { decoded: 864 } });
  });

  it('hello-webxr still enters VR through the shared helper', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), questOptions('hello-webxr'), `${baseUrl}/vr-ok`);
    expect(report.pass).toBe(true);
    expect(report.checks.find((c) => c.name === 'enter VR')).toMatchObject({ pass: true });
  });

  it('says clearly when the click worked but no session started', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), questOptions('webcodecs-spike'), `${baseUrl}/vr-noop`);
    expect(report.pass).toBe(false);
    const enter = report.checks.find((c) => c.name === 'enter VR');
    expect(enter).toMatchObject({ pass: false });
    expect(enter?.detail).toContain(
      'clicked Enter VR but window.__civa.stats.inXr did not become true',
    );
    expect(report.data).toBeNull();
  });

  it('catches a page that never updates window.__civa.stats before entering VR', async (ctx) => {
    if (!browser) return ctx.skip();
    const report = await check(deps([]), questOptions('webcodecs-spike'), `${baseUrl}/stats-dead`);
    expect(report.pass).toBe(false);
    const names = report.checks.map((c) => c.name);
    expect(names).toEqual(['spike hook', 'page rendering', 'stats live']);
    expect(report.checks[2]?.detail).toContain('does not update window.__civa.stats');
  });
});
