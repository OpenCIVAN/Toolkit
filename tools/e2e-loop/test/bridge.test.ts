// SPDX-License-Identifier: BSD-3-Clause
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { startBridge } from '../src/bridge.ts';

let bridge: ReturnType<typeof startBridge> | null = null;
afterEach(() => {
  bridge?.close();
  bridge = null;
});

// A stand-in renderer: for every pose line on stdin it writes one framed message to stdout,
// a 28-byte header (poseId, key flag set) and a text payload, like serve_loop.py does.
const FAKE_RENDERER = `
const rl = require('node:readline').createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const pose = JSON.parse(line);
  const payload = Buffer.from('frame-for-' + pose.poseId);
  const header = Buffer.alloc(28);
  header.writeUInt32BE(pose.poseId, 0);
  header.writeUInt32BE(1, 20); // key frame, so the bridge's gate lets it through
  const body = Buffer.concat([header, payload]);
  const prefix = Buffer.alloc(4);
  prefix.writeUInt32BE(body.length);
  process.stdout.write(Buffer.concat([prefix, body]));
});
`;

describe('bridge', () => {
  it('forwards poses to the renderer and frames back to the headset', async () => {
    bridge = startBridge({
      port: 0,
      command: [process.execPath, '-e', FAKE_RENDERER],
      maxQueueBytes: 1 << 20,
    });
    await new Promise((r) => bridge?.server.once('listening', r));
    const port = (bridge.server.address() as AddressInfo).port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.binaryType = 'arraybuffer';
    const frames: string[] = [];
    ws.onmessage = (e) =>
      frames.push(
        Buffer.from(e.data as ArrayBuffer)
          .subarray(28)
          .toString(),
      );
    await new Promise<void>((r) => (ws.onopen = () => r()));
    for (const id of [5, 6, 7]) {
      ws.send(JSON.stringify({ poseId: id, pos: [0, 1.6, 0], quat: [0, 0, 0, 1] }));
    }
    await expect.poll(() => frames.length, { timeout: 10_000 }).toBe(3);
    expect(frames).toEqual(['frame-for-5', 'frame-for-6', 'frame-for-7']);
    expect(bridge.stats).toMatchObject({ posesIn: 3, framesOut: 3, framesDropped: 0 });
    ws.close();
  });
});
