// SPDX-License-Identifier: BSD-3-Clause
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encode } from '@msgpack/msgpack';
import { describe, expect, it } from 'vitest';
import { FIXTURE_CASES } from './fixture-cases.js';
import { messageFromJson, messageToJson } from './fixture-json.js';
import { type ProtocolErrorCode, decodeMessage, encodeMessage, PROTOCOL_VERSION } from './index.js';

/**
 * Contract fixtures. Run `UPDATE_FIXTURES=1 pnpm vitest run packages/protocol` to (re)write
 * `fixtures/v1`; a normal run fails if the committed files differ from what the codec produces.
 * The Python tests (`services/render-worker/tests/test_protocol_fixtures.py`) read the same files.
 */
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'v1');
const UPDATE = process.env.UPDATE_FIXTURES === '1';

const hex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function check(file: string, text: string | Uint8Array): void {
  const path = join(DIR, file);
  if (UPDATE) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(path, text);
    return;
  }
  const committed = readFileSync(path);
  expect(
    Buffer.from(committed).equals(Buffer.from(text as Uint8Array | string)),
    `${file} differs`,
  ).toBe(true);
}

describe('fixtures v1: the contract shared with Python', () => {
  for (const c of FIXTURE_CASES) {
    describe(c.name, () => {
      const bin = encodeMessage(c.message);

      it('matches the committed .json and .bin', () => {
        check(
          `${c.name}.json`,
          json({ description: c.description, message: messageToJson(c.message) }),
        );
        check(`${c.name}.bin`, bin);
      });

      it('decodes its .bin to the same message, and the JSON round trips', () => {
        const committed = new Uint8Array(readFileSync(join(DIR, `${c.name}.bin`)));
        expect(messageToJson(decodeMessage(committed))).toEqual(messageToJson(c.message));
        const fromJson = JSON.parse(readFileSync(join(DIR, `${c.name}.json`), 'utf8')).message;
        expect(hex(encodeMessage(messageFromJson(fromJson)))).toBe(hex(committed));
      });
    });
  }
});

// ---- invalid inputs: the same bytes must be rejected for the same reason in both languages ----

const find = (name: string) => {
  const found = FIXTURE_CASES.find((c) => c.name === name);
  if (!found) throw new Error(name);
  return encodeMessage(found.message);
};
const patch = (bytes: Uint8Array, edits: Record<number, number>): Uint8Array => {
  const copy = new Uint8Array(bytes);
  for (const [offset, value] of Object.entries(edits)) copy[Number(offset)] = value;
  return copy;
};
const cat = (...parts: Uint8Array[]): Uint8Array => new Uint8Array(Buffer.concat(parts));
const header = (type: number, extra: number[] = []): Uint8Array =>
  cat(patch(find('ping'), { 3: type }), new Uint8Array(extra));
const controlWith = (body: Uint8Array): Uint8Array => cat(patch(find('ping'), { 3: 3 }), body);

interface InvalidCase {
  name: string;
  description: string;
  bytes: Uint8Array;
  error: ProtocolErrorCode;
}

const ping = find('ping');
const pose = find('pose_up_vr');
const pong = find('pong');
const frame = find('frame_t2');

export const INVALID_CASES: readonly InvalidCase[] = [
  { name: 'empty', description: 'no bytes at all', bytes: new Uint8Array(0), error: 'truncated' },
  {
    name: 'header_short',
    description: '15 of 16 header bytes',
    bytes: ping.subarray(0, 15),
    error: 'truncated',
  },
  {
    name: 'bad_magic',
    description: 'magic 0x0000',
    bytes: patch(ping, { 0: 0, 1: 0 }),
    error: 'bad_magic',
  },
  {
    name: 'bad_magic_swapped',
    description: 'magic bytes in big-endian order',
    bytes: patch(ping, { 0: 0xc1, 1: 0xa0 }),
    error: 'bad_magic',
  },
  {
    name: 'version_0',
    description: 'version 0',
    bytes: patch(ping, { 2: 0 }),
    error: 'unsupported_version',
  },
  {
    name: 'version_2',
    description: 'version 2 (a future one)',
    bytes: patch(ping, { 2: 2 }),
    error: 'unsupported_version',
  },
  {
    name: 'type_0',
    description: 'message type 0',
    bytes: patch(ping, { 3: 0 }),
    error: 'unknown_type',
  },
  {
    name: 'type_9',
    description: 'message type 9',
    bytes: patch(ping, { 3: 9 }),
    error: 'unknown_type',
  },
  {
    name: 'ping_with_body',
    description: 'PING with one extra byte',
    bytes: cat(ping, new Uint8Array([0])),
    error: 'length_mismatch',
  },
  {
    name: 'pong_short',
    description: 'PONG missing its last byte',
    bytes: pong.subarray(0, pong.length - 1),
    error: 'truncated',
  },
  {
    name: 'pose_up_short',
    description: 'POSE_UP missing its last byte',
    bytes: pose.subarray(0, pose.length - 1),
    error: 'truncated',
  },
  {
    name: 'pose_up_long',
    description: 'POSE_UP with one extra byte',
    bytes: cat(pose, new Uint8Array([0])),
    error: 'length_mismatch',
  },
  {
    name: 'frame_short',
    description: 'FRAME shorter than its fixed part',
    bytes: frame.subarray(0, 16 + 171),
    error: 'truncated',
  },
  {
    name: 'frame_color_len_too_big',
    description: 'colorLen larger than the bytes present',
    bytes: patch(frame, { [16 + 152]: 0xff }),
    error: 'length_mismatch',
  },
  {
    name: 'frame_extra_byte',
    description: 'FRAME with one trailing byte',
    bytes: cat(frame, new Uint8Array([0])),
    error: 'length_mismatch',
  },
  {
    name: 'frame_bad_tier',
    description: 'tier 3',
    bytes: patch(frame, { [16 + 2]: 3 }),
    error: 'invalid_field',
  },
  {
    name: 'frame_bad_depth_encoding',
    description: 'depthEnc 3',
    bytes: patch(frame, { [16 + 160]: 3 }),
    error: 'invalid_field',
  },
  {
    name: 'frame_too_many_layers',
    description: 'layerCount 17',
    bytes: patch(frame, { [16 + 168]: 17 }),
    error: 'invalid_field',
  },
  {
    name: 'control_empty',
    description: 'CONTROL with no body',
    bytes: header(3),
    error: 'invalid_field',
  },
  {
    name: 'control_not_msgpack',
    description: 'CONTROL body 0xc1, a byte msgpack never uses',
    bytes: header(3, [0xc1]),
    error: 'invalid_field',
  },
  {
    name: 'control_unknown_op',
    description: 'op "nope"',
    bytes: controlWith(encode({ op: 'nope' })),
    error: 'invalid_field',
  },
  {
    name: 'control_extra_key',
    description: 'keyframe.req with an unknown key',
    bytes: controlWith(encode({ op: 'keyframe.req', extra: 1 })),
    error: 'invalid_field',
  },
  {
    name: 'control_bad_tier',
    description: 'tier.set with tier 7',
    bytes: controlWith(encode({ op: 'tier.set', tier: 7, reason: 'x' })),
    error: 'invalid_field',
  },
  {
    name: 'control_missing_key',
    description: 'peek.sub without targetUserId',
    bytes: controlWith(encode({ op: 'peek.sub' })),
    error: 'invalid_field',
  },
  {
    name: 'control_not_a_map',
    description: 'a msgpack array instead of a map',
    bytes: controlWith(encode([1, 2])),
    error: 'invalid_field',
  },
  {
    name: 'control_trailing_bytes',
    description: 'a valid body followed by one more byte',
    bytes: cat(controlWith(encode({ op: 'keyframe.req' })), new Uint8Array([0])),
    error: 'invalid_field',
  },
];

describe('invalid fixtures', () => {
  it('matches the committed invalid.json', () => {
    check(
      'invalid.json',
      json({
        cases: INVALID_CASES.map((c) => ({
          name: c.name,
          description: c.description,
          hex: hex(c.bytes),
          error: c.error,
        })),
      }),
    );
  });

  for (const c of INVALID_CASES) {
    it(`${c.name} is rejected as ${c.error}`, () => {
      try {
        decodeMessage(c.bytes);
        expect.unreachable('should have thrown');
      } catch (error) {
        expect((error as { code?: string }).code).toBe(c.error);
      }
    });
  }
});

describe('manifest', () => {
  it('matches the committed manifest.json', () => {
    check(
      'manifest.json',
      json({
        protocolVersion: PROTOCOL_VERSION,
        magic: '0xC1A0',
        headerBytes: 16,
        poseUpBodyBytes: 104,
        frameFixedBytes: 172,
        layerBytes: 16,
        pongBodyBytes: 16,
        valid: FIXTURE_CASES.map((c) => c.name),
        invalid: 'invalid.json',
      }),
    );
  });
});
