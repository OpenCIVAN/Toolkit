// SPDX-License-Identifier: BSD-3-Clause
import type { Exec } from './exec.ts';

/** Quest Browser package (Build Plan §5). */
export const QUEST_BROWSER_PACKAGE = 'com.oculus.browser';
/** Abstract socket where Quest Browser exposes the Chrome DevTools protocol. */
export const DEVTOOLS_SOCKET = 'localabstract:chrome_devtools_remote';

export interface Device {
  readonly serial: string;
  /** `device`, `unauthorized`, `offline`, ... */
  readonly state: string;
  readonly model: string | null;
}

/** Parses `adb devices -l`. */
export function parseDevices(output: string): Device[] {
  const devices: Device[] = [];
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const [serial, state, ...rest] = line.split(/\s+/);
    if (!serial || !state) continue;
    const model = rest.find((p) => p.startsWith('model:'))?.slice('model:'.length) ?? null;
    devices.push({ serial, state, model });
  }
  return devices;
}

/** Quotes a string for the Android shell, which `adb shell` re-parses. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

export interface AdbOptions {
  /** Path to adb; defaults to `adb` on PATH. */
  readonly path?: string;
  /** Device serial; required only when more than one headset is connected. */
  readonly serial?: string;
}

export interface Adb {
  devices(): Promise<Device[]>;
  /** The serial commands will target; throws a helpful error for none or several devices. */
  resolveSerial(): Promise<string>;
  reverse(port: number): Promise<void>;
  forward(localPort: number): Promise<void>;
  openUrl(url: string): Promise<void>;
  screencap(): Promise<Buffer>;
  shell(command: string): Promise<string>;
}

export function createAdb(exec: Exec, options: AdbOptions = {}): Adb {
  const adbPath = options.path ?? 'adb';
  const run = (args: readonly string[]) => exec(adbPath, args);

  async function devices(): Promise<Device[]> {
    const { stdout } = await run(['devices', '-l']);
    return parseDevices(stdout.toString('utf8'));
  }

  async function resolveSerial(): Promise<string> {
    if (options.serial) return options.serial;
    const ready = (await devices()).filter((d) => d.state === 'device');
    const [only] = ready;
    if (!only) {
      throw new Error(
        'No Quest found. Check the USB cable, developer mode, and "Allow USB debugging" in the headset (adb devices must say "device").',
      );
    }
    if (ready.length > 1) {
      const names = ready.map((d) => `${d.serial} (${d.model ?? 'unknown'})`).join(', ');
      throw new Error(`Several devices connected: ${names}. Pass --serial <id>.`);
    }
    return only.serial;
  }

  async function target(args: readonly string[]): Promise<readonly string[]> {
    return ['-s', await resolveSerial(), ...args];
  }

  return {
    devices,
    resolveSerial,
    async reverse(port) {
      await run(await target(['reverse', `tcp:${port}`, `tcp:${port}`]));
    },
    async forward(localPort) {
      await run(await target(['forward', `tcp:${localPort}`, DEVTOOLS_SOCKET]));
    },
    async openUrl(url) {
      const command = `am start -a android.intent.action.VIEW -d ${shellQuote(url)} ${QUEST_BROWSER_PACKAGE}`;
      await run(await target(['shell', command]));
    },
    async screencap() {
      const { stdout } = await run(await target(['exec-out', 'screencap', '-p']));
      return stdout;
    },
    async shell(command) {
      const { stdout } = await run(await target(['shell', command]));
      return stdout.toString('utf8');
    },
  };
}
