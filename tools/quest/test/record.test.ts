// SPDX-License-Identifier: BSD-3-Clause
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Adb } from '../src/adb.ts';
import { type CommandDeps, record } from '../src/commands.ts';

let dir: string | null = null;
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = null;
});

describe('quest:record', () => {
  it('runs scrcpy for one serial, video only, with the time limit', async () => {
    dir = await mkdtemp(join(tmpdir(), 'civa-record-'));
    const calls: { file: string; args: readonly string[] }[] = [];
    const printed: string[] = [];
    const deps = {
      adb: { resolveSerial: async () => 'SER123' } as unknown as Adb,
      connect: async () => {
        throw new Error('not used');
      },
      sleep: async () => {},
      exec: async (file: string, args: readonly string[]) => {
        calls.push({ file, args });
        return { stdout: '', stderr: '' };
      },
      now: () => new Date('2026-11-24T17:06:23Z'),
      print: (text: string) => printed.push(text),
    } as unknown as CommandDeps;

    await record(deps, { outDir: dir, noAdb: false }, 10);

    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.file).toBe('scrcpy');
    const args = call?.args ?? [];
    // a Quest cannot give scrcpy its audio: without --no-audio the recording dies at start
    expect(args).toContain('--no-audio');
    expect(args.slice(args.indexOf('--serial'), args.indexOf('--serial') + 2)).toEqual([
      '--serial',
      'SER123',
    ]);
    expect(args.slice(args.indexOf('--time-limit'), args.indexOf('--time-limit') + 2)).toEqual([
      '--time-limit',
      '10',
    ]);
    const path = args[args.indexOf('--record') + 1] ?? '';
    expect(path.endsWith('-record.mp4')).toBe(true);
    expect(JSON.parse(printed[0] ?? '{}')).toMatchObject({ path, seconds: 10 });
  });
});
