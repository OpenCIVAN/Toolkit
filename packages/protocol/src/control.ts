// SPDX-License-Identifier: BSD-3-Clause
import { decode, encode } from '@msgpack/msgpack';
import { z } from 'zod';
import { ProtocolError } from './errors.js';

const u16 = z.number().int().min(0).max(0xffff);
const tier = z.union([z.literal(0), z.literal(1), z.literal(2)]);

/**
 * CONTROL bodies (Schema §5.4): one msgpack map whose `op` picks the shape. Unknown ops and unknown
 * keys are rejected, so a mismatch between peers is an error, not silently ignored.
 */
export const ControlSchema = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('cluster.assign'),
    clusterId: u16,
    tier,
    members: z.array(z.string()),
  }),
  z.strictObject({ op: z.literal('tier.set'), tier, reason: z.string() }),
  z.strictObject({ op: z.literal('keyframe.req') }),
  z.strictObject({ op: z.literal('peek.sub'), targetUserId: z.string() }),
  z.strictObject({ op: z.literal('peek.unsub'), targetUserId: z.string() }),
  z.strictObject({
    op: z.literal('decoder.config'),
    codec: z.string(),
    width: u16,
    height: u16,
    description: z
      .custom<Uint8Array>((v) => v instanceof Uint8Array, 'description must be bytes')
      .optional(),
  }),
  z.strictObject({ op: z.literal('error'), code: z.string(), message: z.string() }),
]);

export type Control = z.infer<typeof ControlSchema>;
export type ControlOp = Control['op'];

/** Who sends each op: W = render worker, C = client (Schema §5.4). */
export const CONTROL_DIRECTION: Readonly<Record<ControlOp, 'W→C' | 'C→W'>> = {
  'cluster.assign': 'W→C',
  'tier.set': 'W→C',
  'keyframe.req': 'C→W',
  'peek.sub': 'C→W',
  'peek.unsub': 'C→W',
  'decoder.config': 'W→C',
  error: 'W→C',
};

/** Key order of each op. msgpack keeps insertion order, so fixing it makes the bytes canonical. */
const KEY_ORDER: Readonly<Record<ControlOp, readonly string[]>> = {
  'cluster.assign': ['op', 'clusterId', 'tier', 'members'],
  'tier.set': ['op', 'tier', 'reason'],
  'keyframe.req': ['op'],
  'peek.sub': ['op', 'targetUserId'],
  'peek.unsub': ['op', 'targetUserId'],
  'decoder.config': ['op', 'codec', 'width', 'height', 'description'],
  error: ['op', 'code', 'message'],
};

export function encodeControl(message: Control): Uint8Array {
  const parsed = ControlSchema.safeParse(message);
  if (!parsed.success) {
    throw new ProtocolError(
      'invalid_field',
      `CONTROL: ${parsed.error.issues[0]?.message ?? 'invalid'}`,
    );
  }
  const value = parsed.data as Record<string, unknown>;
  const ordered: Record<string, unknown> = {};
  for (const key of KEY_ORDER[parsed.data.op]) {
    if (value[key] !== undefined) ordered[key] = value[key];
  }
  return encode(ordered);
}

export function decodeControl(body: Uint8Array): Control {
  let raw: unknown;
  try {
    raw = decode(body);
  } catch (error) {
    throw new ProtocolError(
      'invalid_field',
      `CONTROL body is not one msgpack value: ${String(error)}`,
    );
  }
  const parsed = ControlSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ProtocolError(
      'invalid_field',
      `CONTROL: ${parsed.error.issues[0]?.message ?? 'invalid'}`,
    );
  }
  return parsed.data;
}
