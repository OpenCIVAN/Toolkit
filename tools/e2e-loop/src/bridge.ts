// SPDX-License-Identifier: BSD-3-Clause
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { FrameGate, isKeyFrame } from './gate.ts';
import { LengthPrefixParser } from './framing.ts';
import { attachWebSocketServer, type WsConnection } from './ws.ts';

/**
 * M0.7 throwaway bridge. One headset at a time:
 *   headset --WebSocket text (pose JSON)--> bridge --stdin line--> renderer process
 *   renderer --stdout [u32 length][frame message]--> bridge --WebSocket binary--> headset
 * Frames are never queued for a slow client: if the socket already holds more than
 * `maxQueueBytes`, the frame is dropped and counted, because a stale frame is worse than none.
 */
export interface BridgeOptions {
  readonly port: number;
  readonly command: readonly string[];
  readonly maxQueueBytes: number;
}

export interface BridgeStats {
  posesIn: number;
  framesOut: number;
  framesDropped: number;
  bytesOut: number;
}

export function startBridge(options: BridgeOptions) {
  const [exe, ...args] = options.command;
  if (!exe) throw new Error('no renderer command given (put it after --)');
  const stats: BridgeStats = { posesIn: 0, framesOut: 0, framesDropped: 0, bytesOut: 0 };
  let client: WsConnection | null = null;
  const gate = new FrameGate(options.maxQueueBytes);

  const renderer = spawn(exe, args, { stdio: ['pipe', 'pipe', 'pipe'] });
  renderer.stderr.on('data', (d: Buffer) => process.stderr.write(`[renderer] ${d}`));
  renderer.on('exit', (code) => {
    console.error(`[bridge] renderer exited with ${code}`);
    client?.close();
  });
  renderer.stdin.on('error', () => {});
  const parser = new LengthPrefixParser((message) => {
    if (!client) return;
    // Never drop a frame on its own: the gate also holds back everything up to the next key frame.
    if (!gate.admit(isKeyFrame(message), client.queuedBytes)) {
      stats.framesDropped += 1;
      return;
    }
    client.send(message);
    stats.framesOut += 1;
    stats.bytesOut += message.length;
  });
  renderer.stdout.on('data', (d: Buffer) => parser.push(d));

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(stats));
  });
  attachWebSocketServer(server, (connection) => {
    client?.close();
    client = connection;
    gate.reset();
    console.error('[bridge] headset connected');
    connection.onMessage = (data, isText) => {
      if (!isText) return;
      stats.posesIn += 1;
      renderer.stdin.write(`${data.toString('utf8')}\n`);
    };
    connection.onClose = () => {
      if (client === connection) client = null;
      console.error('[bridge] headset disconnected', JSON.stringify(stats));
    };
  });
  server.listen(options.port, () => console.error(`[bridge] listening on :${options.port}`));

  return {
    stats,
    server,
    close() {
      client?.close();
      renderer.kill();
      server.close();
    },
  };
}

if (
  import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` ||
  process.argv[1]?.endsWith('bridge.ts')
) {
  const dash = process.argv.indexOf('--');
  const flags = process.argv.slice(2, dash === -1 ? undefined : dash);
  const command = dash === -1 ? [] : process.argv.slice(dash + 1);
  const portIndex = flags.indexOf('--port');
  const port = portIndex === -1 ? 8787 : Number(flags[portIndex + 1]);
  startBridge({ port, command, maxQueueBytes: 512 * 1024 });
}
