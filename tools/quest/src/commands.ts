// SPDX-License-Identifier: BSD-3-Clause
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Adb } from './adb.ts';
import { clickEnterVr, collectConsole, readStats } from './cdp.ts';
import type { Exec } from './exec.ts';
import { blackRatio } from './png.ts';
import {
  type Check,
  type CheckReport,
  type ScreenshotInfo,
  classifyConsole,
  overallPass,
} from './result.ts';
import { getScenario } from './scenarios/index.ts';
import { PROFILES, type ProfileName } from './scenarios/types.ts';
import { type SessionDeps, type SessionOptions, startSession } from './session.ts';

export interface CommandDeps extends SessionDeps {
  readonly exec: Exec;
  readonly now: () => Date;
  /** Writes one line of machine-readable output (stdout in the CLI). */
  readonly print: (text: string) => void;
}

export interface CommandOptions extends SessionOptions {
  readonly outDir: string;
  readonly adbPath?: string;
}

/** A screencap that is almost entirely black is not trustworthy evidence (immersive mode). */
const BLACK_SUSPECT_RATIO = 0.98;

const stamp = (now: Date) => now.toISOString().replaceAll(':', '-').replace(/\..+$/, '');

export async function devices(deps: CommandDeps): Promise<void> {
  deps.print(JSON.stringify(await deps.adb.devices(), null, 2));
}

export async function open(deps: CommandDeps, url: string): Promise<void> {
  await deps.adb.openUrl(url);
  deps.print(JSON.stringify({ opened: url }));
}

export async function enterVr(deps: CommandDeps, options: CommandOptions): Promise<void> {
  const session = await startSession(deps, options);
  const { connection } = session;
  try {
    await clickEnterVr(connection.page);
    await connection.page.waitForTimeout(1000);
    deps.print(JSON.stringify({ stats: await readStats(connection.page) }));
  } finally {
    await session.close();
  }
}

export async function metrics(deps: CommandDeps, options: CommandOptions): Promise<void> {
  const session = await startSession(deps, options);
  const { connection, device } = session;
  try {
    deps.print(
      JSON.stringify({
        device,
        url: connection.page.url(),
        stats: await readStats(connection.page),
      }),
    );
  } finally {
    await session.close();
  }
}

async function saveScreenshot(
  adb: Adb,
  options: CommandOptions,
  name: string,
  now: Date,
): Promise<ScreenshotInfo> {
  await mkdir(options.outDir, { recursive: true });
  const png = await adb.screencap();
  const path = join(options.outDir, `${stamp(now)}-${name}.png`);
  await writeFile(path, png);
  const ratio = blackRatio(png);
  return { path, blackRatio: ratio, suspectBlack: ratio !== null && ratio > BLACK_SUSPECT_RATIO };
}

export async function shot(deps: CommandDeps, options: CommandOptions): Promise<void> {
  const info = await saveScreenshot(deps.adb, options, 'shot', deps.now());
  const note = info.suspectBlack
    ? 'Mostly black: screencap often cannot capture immersive mode. Use `record` (scrcpy) instead.'
    : undefined;
  deps.print(JSON.stringify({ ...info, note }));
}

/**
 * Records the headset display with scrcpy (needs scrcpy on PATH). `--no-audio` is required on a
 * Quest: scrcpy's audio capture fails there ("Cannot create AudioRecord") and takes the whole
 * recording down with it (seen with scrcpy 5.0.1 on a Quest 2, 2026-11-24).
 */
export async function record(
  deps: CommandDeps,
  options: CommandOptions,
  seconds: number,
): Promise<void> {
  const serial = await deps.adb.resolveSerial();
  await mkdir(options.outDir, { recursive: true });
  const path = join(options.outDir, `${stamp(deps.now())}-record.mp4`);
  await deps.exec('scrcpy', [
    '--serial',
    serial,
    '--no-audio',
    '--record',
    path,
    '--time-limit',
    String(seconds),
  ]);
  deps.print(JSON.stringify({ path, seconds }));
}

export interface CheckOptions extends CommandOptions {
  readonly scenario: string;
  readonly profile: ProfileName;
  readonly minFps?: number;
  readonly sampleSeconds: number;
  /** Treat console warnings as failures. */
  readonly strict: boolean;
}

export async function check(
  deps: CommandDeps,
  options: CheckOptions,
  url: string,
): Promise<CheckReport> {
  const started = deps.now();
  const scenario = getScenario(options.scenario);
  const base = PROFILES[options.profile];
  const profile = options.minFps === undefined ? base : { ...base, minFps: options.minFps };

  const session = await startSession(deps, options, url, url);
  const { connection, device } = session;
  const consoleLog = collectConsole(connection.page);
  const checks: Check[] = [];
  let fps: number | null = null;
  let inXr: boolean | null = null;
  let data: unknown = null;
  try {
    const outcome = await scenario.run({
      page: connection.page,
      url,
      profile,
      sampleSeconds: options.sampleSeconds,
    });
    checks.push(...outcome.checks);
    fps = outcome.fps;
    inXr = outcome.inXr;
    data = outcome.data ?? null;
  } catch (error) {
    checks.push({
      name: 'scenario',
      pass: false,
      detail: error instanceof Error ? (error.message.split('\n')[0] ?? 'failed') : 'failed',
    });
  }

  let screenshot: ScreenshotInfo | null = null;
  if (!options.noAdb && options.endpoint === undefined) {
    try {
      screenshot = await saveScreenshot(deps.adb, options, scenario.name, started);
    } catch (error) {
      checks.push({
        name: 'screenshot',
        pass: false,
        detail: error instanceof Error ? error.message : 'screencap failed',
      });
    }
  }
  await session.close();

  const classified = classifyConsole(consoleLog.entries, options.strict);
  const report: CheckReport = {
    pass: overallPass(checks, classified),
    scenario: scenario.name,
    url,
    profile: profile.name,
    device,
    fps,
    inXr,
    data,
    checks,
    console: classified,
    screenshot,
    startedAt: started.toISOString(),
    durationMs: deps.now().getTime() - started.getTime(),
  };
  await mkdir(options.outDir, { recursive: true });
  await writeFile(
    join(options.outDir, `${stamp(started)}-${scenario.name}.json`),
    JSON.stringify(report, null, 2),
  );
  deps.print(JSON.stringify(report, null, 2));
  return report;
}
