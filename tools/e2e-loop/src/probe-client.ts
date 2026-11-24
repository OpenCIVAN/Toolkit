// SPDX-License-Identifier: BSD-3-Clause
import { writeFileSync } from 'node:fs';

/**
 * Headless stand-in for the headset: sends poses at a fixed rate, receives frames, and reports the
 * round trip to a frame (pose sent → frame received) with the server's own stage durations. It
 * does not decode or draw, so it measures everything except the headset. Use it to check the
 * bridge and renderer before putting the headset on, and to save the received stream:
 *
 *   node src/probe-client.ts --url ws://localhost:8787 --seconds 10 --hz 72 --out loop.h264
 */
const HEADER_BYTES = 28;

export interface ProbeOptions {
  readonly url: string;
  readonly seconds: number;
  readonly hz: number;
  readonly out?: string;
}

export interface Summary {
  readonly count: number;
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
}

export function summarize(values: readonly number[]): Summary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.max(1, Math.ceil((p / 100) * sorted.length)) - 1] ?? 0;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    count: sorted.length,
    p50: round(at(50)),
    p95: round(at(95)),
    max: round(sorted[sorted.length - 1] ?? 0),
  };
}

export interface ProbeResult {
  readonly posesSent: number;
  readonly framesReceived: number;
  readonly keyFrames: number;
  readonly bytes: number;
  readonly roundTripMs: Summary | null;
  readonly serverMs: Summary | null;
  readonly renderMs: Summary | null;
  readonly encodeMs: Summary | null;
  readonly networkMs: Summary | null;
}

export async function runProbe(options: ProbeOptions): Promise<ProbeResult> {
  const ws = new WebSocket(options.url);
  ws.binaryType = 'arraybuffer';
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error(`cannot connect to ${options.url}`));
  });
  const sentAt = new Map<number, number>();
  const roundTrip: number[] = [];
  const server: number[] = [];
  const render: number[] = [];
  const encode: number[] = [];
  const network: number[] = [];
  const units: Uint8Array[] = [];
  let keyFrames = 0;
  let bytes = 0;
  let waitingForKey = true;
  ws.onmessage = (event) => {
    const now = performance.now();
    const buffer = event.data as ArrayBuffer;
    if (buffer.byteLength <= HEADER_BYTES) return;
    const view = new DataView(buffer);
    const poseId = view.getUint32(0);
    const key = (view.getUint32(20) & 1) === 1;
    if (waitingForKey && !key) return; // a decoder could not start here
    waitingForKey = false;
    if (key) keyFrames += 1;
    bytes += buffer.byteLength;
    units.push(new Uint8Array(buffer, HEADER_BYTES));
    const sent = sentAt.get(poseId);
    if (sent === undefined) return;
    const rt = now - sent;
    roundTrip.push(rt);
    render.push(view.getFloat32(8));
    encode.push(view.getFloat32(12));
    const serverMs = view.getFloat32(16);
    server.push(serverMs);
    network.push(rt - serverMs);
  };

  let poseId = 0;
  const intervalMs = 1000 / options.hz;
  const start = performance.now();
  let next = start;
  while (performance.now() - start < options.seconds * 1000) {
    poseId += 1;
    const t = (performance.now() - start) / 1000;
    sentAt.set(poseId, performance.now());
    const yaw = Math.sin(t) * 0.35;
    ws.send(
      JSON.stringify({
        poseId,
        pos: [Math.sin(t * 0.7) * 0.15, 1.6, 0],
        quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      }),
    );
    next += intervalMs;
    await new Promise((r) => setTimeout(r, Math.max(0, next - performance.now())));
  }
  await new Promise((r) => setTimeout(r, 500)); // let in-flight frames land
  ws.close();
  if (options.out) {
    writeFileSync(options.out, Buffer.concat(units));
  }
  // The first second is warm-up (shader build, encoder start): leave it out of the numbers.
  const skip = Math.min(roundTrip.length >> 2, Math.round(options.hz));
  return {
    posesSent: poseId,
    framesReceived: units.length,
    keyFrames,
    bytes,
    roundTripMs: summarize(roundTrip.slice(skip)),
    serverMs: summarize(server.slice(skip)),
    renderMs: summarize(render.slice(skip)),
    encodeMs: summarize(encode.slice(skip)),
    networkMs: summarize(network.slice(skip)),
  };
}

if (process.argv[1]?.endsWith('probe-client.ts')) {
  const arg = (name: string, fallback: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? fallback : (process.argv[i + 1] ?? fallback);
  };
  const out = arg('out', '');
  const result = await runProbe({
    url: arg('url', 'ws://localhost:8787'),
    seconds: Number(arg('seconds', '10')),
    hz: Number(arg('hz', '72')),
    ...(out ? { out } : {}),
  });
  console.log(JSON.stringify(result, null, 2));
}
