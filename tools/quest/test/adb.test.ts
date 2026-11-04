// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { createAdb, parseDevices, shellQuote } from '../src/adb.ts';
import type { Exec } from '../src/exec.ts';

const DEVICES = `List of devices attached
2G0YC1ZF9X0123         device usb:1-1 product:hollywood model:Quest_2 device:hollywood transport_id:3
192.168.1.50:5555      unauthorized transport_id:4

`;

function fakeExec(stdout: string | Buffer = ''): { exec: Exec; calls: string[][] } {
  const calls: string[][] = [];
  const exec: Exec = async (file, args) => {
    calls.push([file, ...args]);
    return { stdout: Buffer.from(stdout), stderr: '' };
  };
  return { exec, calls };
}

describe('parseDevices', () => {
  it('reads serial, state and model', () => {
    expect(parseDevices(DEVICES)).toEqual([
      { serial: '2G0YC1ZF9X0123', state: 'device', model: 'Quest_2' },
      { serial: '192.168.1.50:5555', state: 'unauthorized', model: null },
    ]);
  });

  it('ignores the header, blank lines and daemon notices', () => {
    expect(parseDevices('* daemon started successfully\nList of devices attached\n\n')).toEqual([]);
  });
});

describe('shellQuote', () => {
  it('keeps ampersands and quotes inside one shell word', () => {
    expect(shellQuote('http://x/?a=1&b=2')).toBe("'http://x/?a=1&b=2'");
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
  });
});

describe('createAdb', () => {
  it('targets the only ready device and forwards the DevTools socket', async () => {
    const { exec, calls } = fakeExec(DEVICES);
    const adb = createAdb(exec);
    await adb.forward(9222);
    expect(calls.at(-1)).toEqual([
      'adb',
      '-s',
      '2G0YC1ZF9X0123',
      'forward',
      'tcp:9222',
      'localabstract:chrome_devtools_remote',
    ]);
  });

  it('reverses a dev-server port', async () => {
    const { exec, calls } = fakeExec(DEVICES);
    await createAdb(exec, { serial: 'ABC' }).reverse(5173);
    expect(calls).toEqual([['adb', '-s', 'ABC', 'reverse', 'tcp:5173', 'tcp:5173']]);
  });

  it('opens a URL in Quest Browser with the URL quoted for the device shell', async () => {
    const { exec, calls } = fakeExec();
    await createAdb(exec, { serial: 'ABC' }).openUrl('http://localhost:5173/?a=1&b=2');
    expect(calls[0]).toEqual([
      'adb',
      '-s',
      'ABC',
      'shell',
      "am start -a android.intent.action.VIEW -d 'http://localhost:5173/?a=1&b=2' com.oculus.browser",
    ]);
  });

  it('holds and releases the keep-awake override through the device shell', async () => {
    const { exec, calls } = fakeExec();
    const adb = createAdb(exec, { serial: 'ABC' });
    await adb.keepAwake();
    await adb.releaseAwake();
    expect(calls).toEqual([
      ['adb', '-s', 'ABC', 'shell', 'am broadcast -a com.oculus.vrpowermanager.prox_close'],
      ['adb', '-s', 'ABC', 'shell', 'am broadcast -a com.oculus.vrpowermanager.automation_disable'],
    ]);
  });

  it('returns raw bytes from exec-out screencap', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const { exec, calls } = fakeExec(png);
    const out = await createAdb(exec, { serial: 'ABC' }).screencap();
    expect(out.equals(png)).toBe(true);
    expect(calls[0]).toEqual(['adb', '-s', 'ABC', 'exec-out', 'screencap', '-p']);
  });

  it('uses a custom adb path', async () => {
    const { exec, calls } = fakeExec(DEVICES);
    await createAdb(exec, { path: 'C:\\platform-tools\\adb.exe' }).devices();
    expect(calls[0]?.[0]).toBe('C:\\platform-tools\\adb.exe');
  });

  it('explains when no headset is ready', async () => {
    const { exec } = fakeExec('List of devices attached\n192.168.1.50:5555 unauthorized\n');
    await expect(createAdb(exec).resolveSerial()).rejects.toThrow(/No Quest found/);
  });

  it('asks for --serial when several devices are ready', async () => {
    const { exec } = fakeExec(
      'List of devices attached\nA device model:Quest_2\nB device model:Quest_3\n',
    );
    await expect(createAdb(exec).resolveSerial()).rejects.toThrow(/--serial/);
  });
});
