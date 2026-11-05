// SPDX-License-Identifier: BSD-3-Clause
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { LengthPrefixParser } from '../src/framing.ts';
import { acceptKey, attachWebSocketServer, encodeFrame, FrameDecoder } from '../src/ws.ts';

let server: Server | null = null;
afterEach(() => {
  server?.close();
  server = null;
});

function listen(onConnect: Parameters<typeof attachWebSocketServer>[1]): Promise<number> {
  server = createServer();
  attachWebSocketServer(server, onConnect);
  return new Promise((resolve) => {
    server?.listen(0, '127.0.0.1', () => resolve((server?.address() as AddressInfo).port));
  });
}

describe('handshake', () => {
  it('computes the RFC 6455 example accept key', () => {
    expect(acceptKey('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  });
});

describe('frames', () => {
  it('encodes 7, 16 and 64-bit lengths', () => {
    expect(encodeFrame('hi').subarray(0, 2)).toEqual(Buffer.from([0x81, 2]));
    const mid = encodeFrame(new Uint8Array(300));
    expect([mid[0], mid[1], mid.readUInt16BE(2)]).toEqual([0x82, 126, 300]);
    const big = encodeFrame(new Uint8Array(70_000));
    expect([big[0], big[1], Number(big.readBigUInt64BE(2))]).toEqual([0x82, 127, 70_000]);
  });

  it('decodes masked client frames split across chunks', () => {
    const got: string[] = [];
    const decoder = new FrameDecoder(
      (data) => got.push(data.toString()),
      () => {},
    );
    const mask = [1, 2, 3, 4];
    const text = Buffer.from('pose');
    const masked = Buffer.from(text.map((b, i) => b ^ (mask[i % 4] ?? 0)));
    const frame = Buffer.concat([Buffer.from([0x81, 0x80 | text.length, ...mask]), masked]);
    decoder.push(frame.subarray(0, 3));
    decoder.push(frame.subarray(3));
    expect(got).toEqual(['pose']);
  });
});

describe('server with the platform WebSocket client', () => {
  it('echoes text and delivers large binary messages intact', async () => {
    const port = await listen((c) => {
      c.onMessage = (data, isText) =>
        c.send(isText ? `echo:${data.toString()}` : new Uint8Array(data));
    });
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.binaryType = 'arraybuffer';
    const received: unknown[] = [];
    ws.onmessage = (e) => received.push(e.data);
    await new Promise<void>((r) => (ws.onopen = () => r()));
    ws.send('hello');
    const big = new Uint8Array(300_000).map((_, i) => i % 251);
    ws.send(big);
    await expect.poll(() => received.length).toBe(2);
    expect(received[0]).toBe('echo:hello');
    expect(new Uint8Array(received[1] as ArrayBuffer)).toEqual(big);
    ws.close();
  });
});

describe('LengthPrefixParser', () => {
  it('reassembles messages from arbitrary chunks', () => {
    const got: string[] = [];
    const parser = new LengthPrefixParser((m) => got.push(m.toString()));
    const frame = (s: string) => {
      const body = Buffer.from(s);
      const head = Buffer.alloc(4);
      head.writeUInt32BE(body.length);
      return Buffer.concat([head, body]);
    };
    const all = Buffer.concat([frame('one'), frame('two2')]);
    for (let i = 0; i < all.length; i += 3) parser.push(all.subarray(i, i + 3));
    expect(got).toEqual(['one', 'two2']);
  });
});
