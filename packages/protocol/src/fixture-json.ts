// SPDX-License-Identifier: BSD-3-Clause
import type { Control } from './control.js';
import type { Frame } from './frame.js';
import type { Message } from './message.js';
import type { PoseUp } from './pose.js';

/**
 * JSON form of a message, used by the fixtures. JSON has no u64 or bytes, so u64 values are
 * `"0x…"` strings (16 hex digits) and byte strings are lower-case hex under a `…Hex` key. Every
 * number in a fixture is exactly representable as an f32, so decoding compares equal.
 */
const hex64 = (v: bigint): string => `0x${v.toString(16).padStart(16, '0')}`;
const fromHex64 = (s: string): bigint => BigInt(s);
const toHex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
const fromHex = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'hex'));

export function messageToJson(m: Message): Record<string, unknown> {
  const out: Record<string, unknown> = { type: m.type, header: { ...m.header } };
  switch (m.type) {
    case 'POSE_UP': {
      const { specHash, ...rest } = m.body;
      out.body = { ...rest, specHash: hex64(specHash) };
      break;
    }
    case 'FRAME': {
      const { specHash, docSeq, colorChunk, depthChunk, ...rest } = m.body;
      out.body = {
        ...rest,
        specHash: hex64(specHash),
        docSeq: hex64(docSeq),
        colorChunkHex: toHex(colorChunk),
        depthChunkHex: toHex(depthChunk),
      };
      break;
    }
    case 'CONTROL': {
      if (m.body.op === 'decoder.config' && m.body.description !== undefined) {
        const { description, ...rest } = m.body;
        out.body = { ...rest, descriptionHex: toHex(description) };
      } else {
        out.body = { ...m.body };
      }
      break;
    }
    case 'PONG':
      out.body = { ...m.body };
      break;
    case 'PING':
      break;
  }
  return out;
}

type Json = Record<string, unknown>;

export function messageFromJson(json: unknown): Message {
  const j = json as Json;
  const type = j.type as Message['type'];
  const header = j.header as { seq: number; tSendMs: number };
  const body = j.body as Json | undefined;
  switch (type) {
    case 'POSE_UP': {
      const { specHash, ...rest } = body as Json;
      return {
        type,
        header,
        body: { ...rest, specHash: fromHex64(specHash as string) } as unknown as PoseUp,
      };
    }
    case 'FRAME': {
      const { specHash, docSeq, colorChunkHex, depthChunkHex, ...rest } = body as Json;
      return {
        type,
        header,
        body: {
          ...rest,
          specHash: fromHex64(specHash as string),
          docSeq: fromHex64(docSeq as string),
          colorChunk: fromHex(colorChunkHex as string),
          depthChunk: fromHex(depthChunkHex as string),
        } as unknown as Frame,
      };
    }
    case 'CONTROL': {
      const { descriptionHex, ...rest } = body as Json;
      const control =
        descriptionHex === undefined
          ? rest
          : { ...rest, description: fromHex(descriptionHex as string) };
      return { type, header, body: control as unknown as Control };
    }
    case 'PONG':
      return { type, header, body: body as unknown as { pingTSendMs: number; tRecvMs: number } };
    case 'PING':
      return { type, header };
  }
}
