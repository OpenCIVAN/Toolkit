// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import type { Adb } from '../src/adb.ts';
import type { Connection } from '../src/cdp.ts';
import { type SessionDeps, startSession } from '../src/session.ts';

function setup(options: { connectFails?: boolean } = {}) {
  const calls: string[] = [];
  const adb: Adb = {
    devices: async () => [{ serial: 'S1', state: 'device', model: 'Quest_2' }],
    resolveSerial: async () => 'S1',
    reverse: async (port) => void calls.push(`reverse ${port}`),
    forward: async (port) => void calls.push(`forward ${port}`),
    openUrl: async (url) => void calls.push(`open ${url}`),
    keepAwake: async () => void calls.push('wake on'),
    releaseAwake: async () => void calls.push('wake off'),
    screencap: async () => Buffer.alloc(0),
    shell: async () => '',
  };
  const connection = {
    browser: { close: async () => void calls.push('browser close') },
  } as unknown as Connection;
  const deps: SessionDeps = {
    adb,
    connect: async () => {
      calls.push('connect');
      if (options.connectFails) throw new Error('refused');
      return connection;
    },
    sleep: async () => undefined,
  };
  return { calls, deps };
}

describe('startSession', () => {
  it('wakes the headset first, then forwards, reverses, opens a tab and attaches', async () => {
    const { calls, deps } = setup();
    const session = await startSession(
      deps,
      { noAdb: false },
      'http://localhost:5173/x',
      'http://localhost:5173/x',
    );
    expect(calls).toEqual([
      'wake on',
      'forward 9222',
      'reverse 5173',
      'open http://localhost:5173/x',
      'connect',
    ]);
    expect(session.device).toBe('Quest_2');
  });

  it('opens the given URL so the browser has a tab, and nothing when no URL is given', async () => {
    const withUrl = setup();
    await startSession(
      withUrl.deps,
      { noAdb: false },
      'http://localhost:5173/',
      'http://localhost:5173/',
    );
    expect(withUrl.calls).toContain('open http://localhost:5173/');

    const without = setup();
    await startSession(without.deps, { noAdb: false });
    expect(without.calls.some((c) => c.startsWith('open '))).toBe(false);
  });

  it('releases keep-awake after closing the browser', async () => {
    const { calls, deps } = setup();
    const session = await startSession(deps, { noAdb: false });
    await session.close();
    expect(calls.slice(-2)).toEqual(['browser close', 'wake off']);
    await session.close();
    expect(calls.filter((c) => c === 'wake off')).toHaveLength(1);
  });

  it('does not touch the wake state with keepAwake: false', async () => {
    const { calls, deps } = setup();
    const session = await startSession(deps, { noAdb: false, keepAwake: false });
    await session.close();
    expect(calls).not.toContain('wake on');
    expect(calls).not.toContain('wake off');
  });

  it('releases keep-awake when attaching fails', async () => {
    const { calls, deps } = setup({ connectFails: true });
    await expect(startSession(deps, { noAdb: false })).rejects.toThrow(/Could not attach/);
    expect(calls.at(-1)).toBe('wake off');
  });

  it('skips adb entirely with noAdb', async () => {
    const { calls, deps } = setup();
    await startSession(deps, { noAdb: true });
    expect(calls).toEqual(['connect']);
  });
});
