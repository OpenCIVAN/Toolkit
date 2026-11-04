// SPDX-License-Identifier: BSD-3-Clause
import type { Adb } from './adb.ts';
import type { Connection } from './cdp.ts';
import { DEFAULT_CDP_PORT, defaultEndpoint } from './cdp.ts';

export interface SessionOptions {
  readonly serial?: string;
  /** DevTools endpoint; when set, adb forwarding is skipped (desktop Chrome, already-forwarded port). */
  readonly endpoint?: string;
  /** Do not touch adb at all. */
  readonly noAdb: boolean;
}

export interface SessionDeps {
  readonly adb: Adb;
  readonly connect: (endpoint: string) => Promise<Connection>;
  readonly sleep: (ms: number) => Promise<void>;
}

export interface Session {
  readonly connection: Connection;
  /** Model name of the headset, or null when adb is not used. */
  readonly device: string | null;
}

/** Ports below this are not valid for `adb reverse` of a dev server URL. */
function localPort(url: string): number | null {
  try {
    const parsed = new URL(url);
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return local && parsed.port !== '' ? Number(parsed.port) : null;
  } catch {
    return null;
  }
}

async function connectWithRetry(
  deps: SessionDeps,
  endpoint: string,
  attempts: number,
  delayMs: number,
): Promise<Connection> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await deps.connect(endpoint);
    } catch (error) {
      lastError = error;
      await deps.sleep(delayMs);
    }
  }
  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Could not attach to ${endpoint} after ${attempts} tries: ${reason}. Is Quest Browser open and the headset awake?`,
  );
}

/**
 * Prepares adb (forward the DevTools socket, reverse a localhost dev-server port, make sure a tab
 * exists) and attaches over CDP.
 * @param openUrl page to open first so Quest Browser has a tab; `about:blank` when only attaching.
 */
export async function startSession(
  deps: SessionDeps,
  options: SessionOptions,
  openUrl: string,
  reverseFor?: string,
): Promise<Session> {
  let device: string | null = null;
  const endpoint = options.endpoint ?? defaultEndpoint();
  if (!options.noAdb && options.endpoint === undefined) {
    const serial = await deps.adb.resolveSerial();
    device = (await deps.adb.devices()).find((d) => d.serial === serial)?.model ?? serial;
    await deps.adb.forward(DEFAULT_CDP_PORT);
    const port = reverseFor ? localPort(reverseFor) : null;
    if (port !== null) await deps.adb.reverse(port);
    await deps.adb.openUrl(openUrl);
    await deps.sleep(1500);
  }
  const connection = await connectWithRetry(deps, endpoint, 10, 1000);
  return { connection, device };
}
