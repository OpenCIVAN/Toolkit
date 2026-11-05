// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { HEADER_BYTES, parseFrameMessage, poseJson } from './wire.js';

function message(poseId: number, key: boolean, unit: number[]): ArrayBuffer {
  const buffer = new ArrayBuffer(HEADER_BYTES + unit.length);
  const view = new DataView(buffer);
  view.setUint32(0, poseId);
  view.setFloat32(4, 1.5);
  view.setFloat32(8, 12.25);
  view.setFloat32(12, 3.75);
  view.setFloat32(16, 20);
  view.setUint32(20, key ? 1 : 0);
  new Uint8Array(buffer, HEADER_BYTES).set(unit);
  return buffer;
}

describe('parseFrameMessage', () => {
  it('reads the header the Python worker writes (same bytes as loop.py HEADER)', () => {
    const parsed = parseFrameMessage(message(42, true, [0, 0, 0, 1, 9]));
    expect(parsed?.header).toEqual({
      poseId: 42,
      poseWaitMs: 1.5,
      renderMs: 12.25,
      encodeMs: 3.75,
      serverMs: 20,
      key: true,
    });
    expect([...(parsed?.unit ?? [])]).toEqual([0, 0, 0, 1, 9]);
  });

  it('rejects a message with no payload', () => {
    expect(parseFrameMessage(new ArrayBuffer(HEADER_BYTES))).toBeNull();
  });
});

describe('poseJson', () => {
  it('rounds to micrometres and matches what parse_pose expects', () => {
    const json = JSON.parse(
      poseJson({ poseId: 3, pos: [0.1234567891, 1.6, -1], quat: [0, 0, 0, 1] }),
    ) as { poseId: number; pos: number[]; quat: number[] };
    expect(json).toEqual({ poseId: 3, pos: [0.123457, 1.6, -1], quat: [0, 0, 0, 1] });
  });
});
