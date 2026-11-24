// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import {
  type Frame,
  type Message,
  type PoseUp,
  ProtocolError,
  decodeMessage,
  encodeMessage,
  ntpEstimate,
} from './index.js';
import { FIXTURE_CASES } from './fixture-cases.js';
import { messageToJson } from './fixture-json.js';

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const fixture = (name: string): Message => {
  const found = FIXTURE_CASES.find((c) => c.name === name);
  if (!found) throw new Error(name);
  return found.message;
};

describe('header layout (Schema §5.1)', () => {
  const bytes = encodeMessage(fixture('ping'));
  const v = view(bytes);

  it('is 16 bytes: magic, version, type, seq, tSend, all little-endian', () => {
    expect(bytes.length).toBe(16);
    expect(v.getUint16(0, true)).toBe(0xc1a0);
    expect([bytes[0], bytes[1]]).toEqual([0xa0, 0xc1]); // little-endian on the wire
    expect(v.getUint8(2)).toBe(1);
    expect(v.getUint8(3)).toBe(4); // PING
    expect(v.getUint32(4, true)).toBe(7);
    expect(v.getFloat64(8, true)).toBe(1234.5);
  });
});

describe('POSE_UP layout (Schema §5.2)', () => {
  const message = fixture('pose_up_desktop_peek');
  const bytes = encodeMessage(message);
  const v = view(bytes);
  const o = 16; // body starts after the header

  it('is 104 bytes after the header', () => {
    expect(bytes.length).toBe(16 + 104);
  });

  it('puts every field at its documented offset', () => {
    expect([v.getFloat32(o, true), v.getFloat32(o + 4, true), v.getFloat32(o + 8, true)]).toEqual([
      -1, 0.5, 2,
    ]);
    expect(v.getFloat32(o + 28, true)).toBe(-1); // predicted head position starts at 28
    expect(v.getFloat32(o + 56, true)).toBe(0); // predictionDtMs
    expect(v.getFloat32(o + 60, true)).toBe(0); // ipd
    expect(v.getFloat32(o + 64, true)).toBe(0.5); // fov left
    expect(v.getUint16(o + 80, true)).toBe(1280); // viewport width
    expect(v.getUint16(o + 82, true)).toBe(720);
    expect(v.getBigUint64(o + 84, true)).toBe(0xffffffffffffffffn); // specHash
    expect(v.getUint32(o + 92, true)).toBe(0b111); // flags: peek, keyframe request, desktop
    expect(v.getUint16(o + 96, true)).toBe(3); // peek target
  });

  it('writes the 6 reserved bytes as zero and ignores them on read', () => {
    expect([...bytes.subarray(o + 98, o + 104)]).toEqual([0, 0, 0, 0, 0, 0]);
    const dirty = new Uint8Array(bytes);
    dirty.fill(0xff, o + 98, o + 104);
    expect(messageToJson(decodeMessage(dirty))).toEqual(messageToJson(message));
  });

  it('ignores unknown flag bits on read and never writes them', () => {
    const dirty = new Uint8Array(bytes);
    view(dirty).setUint32(o + 92, 0xffff_fff8 | 0b001, true);
    const decoded = decodeMessage(dirty);
    expect(decoded.type === 'POSE_UP' && decoded.body.flags).toEqual({
      peekActive: true,
      requestKeyframe: false,
      desktop: false,
    });
  });
});

describe('FRAME layout (Schema §5.3)', () => {
  const message = fixture('frame_t2');
  const bytes = encodeMessage(message);
  const v = view(bytes);
  const o = 16;

  it('has a 172-byte fixed part, then 16 bytes per layer, then the two chunks', () => {
    expect(bytes.length).toBe(16 + 172 + 2 * 16 + 10 + 2);
  });

  it('puts every fixed field at its documented offset', () => {
    expect(v.getUint16(o, true)).toBe(65535); // clusterId
    expect(v.getUint8(o + 2)).toBe(2); // tier
    expect(v.getUint8(o + 3)).toBe(0b110); // flags: peek stream + merge preview
    expect(v.getBigUint64(o + 4, true)).toBe(0x8000000000000001n); // specHash
    expect(v.getBigUint64(o + 12, true)).toBe(0xffffffffn); // docSeq
    expect(v.getFloat32(o + 20, true)).toBe(1); // camPos x
    expect(v.getFloat32(o + 36, true)).toBe(0.5); // camQuat y (offset 32 + 4)
    expect(v.getFloat32(o + 48, true)).toBe(1.5); // proj[0]
    expect(v.getFloat32(o + 112, true)).toBe(0.25); // near
    expect(v.getFloat32(o + 116, true)).toBe(64); // far
    expect(v.getFloat64(o + 120, true)).toBe(1030); // tPoseRecv
    expect(v.getFloat64(o + 144, true)).toBe(1039.5); // tEncodeEnd
    expect(v.getUint32(o + 152, true)).toBe(10); // colorLen
    expect(v.getUint16(o + 156, true)).toBe(8); // depth width
    expect(v.getUint16(o + 158, true)).toBe(8); // depth height
    expect(v.getUint8(o + 160)).toBe(2); // depthEnc
    expect([...bytes.subarray(o + 161, o + 164)]).toEqual([0, 0, 0]); // padding
    expect(v.getUint32(o + 164, true)).toBe(2); // depthLen
    expect(v.getUint8(o + 168)).toBe(2); // layerCount
    expect([...bytes.subarray(o + 169, o + 172)]).toEqual([0, 0, 0]); // padding
    // first layer: atlasRect 4 x u16, zNear, zFar
    expect([
      v.getUint16(o + 172, true),
      v.getUint16(o + 174, true),
      v.getUint16(o + 176, true),
      v.getUint16(o + 178, true),
    ]).toEqual([0, 0, 512, 512]);
    expect(v.getFloat32(o + 180, true)).toBe(0.25);
    expect(v.getFloat32(o + 184, true)).toBe(2.5);
  });

  it('decodes the chunks as views of the input, without copying', () => {
    const decoded = decodeMessage(bytes);
    const body = decoded.type === 'FRAME' ? decoded.body : null;
    expect(body?.colorChunk.buffer).toBe(bytes.buffer);
    expect(Buffer.from(body?.depthChunk ?? []).toString('hex')).toBe('abcd');
  });
});

describe('PONG and the NTP estimate', () => {
  it('is 16 bytes after the header: the echoed send time, then the receive time', () => {
    const bytes = encodeMessage(fixture('pong'));
    expect(bytes.length).toBe(32);
    expect(view(bytes).getFloat64(16, true)).toBe(1234.5);
    expect(view(bytes).getFloat64(24, true)).toBe(2300.75);
  });

  it('recovers a known offset and round trip', () => {
    // ponger clock is 1000 ms ahead; one-way delay 5 ms each way; 1 ms turnaround at the ponger
    const t1 = 100;
    const t2 = 100 + 5 + 1000;
    const t3 = t2 + 1;
    const t4 = t3 - 1000 + 5;
    const { offsetMs, roundTripMs } = ntpEstimate(t1, t2, t3, t4);
    expect(offsetMs).toBeCloseTo(1000, 9);
    expect(roundTripMs).toBeCloseTo(10, 9);
  });
});

describe('CONTROL', () => {
  const control = (body: unknown): Message => ({
    type: 'CONTROL',
    header: { seq: 1, tSendMs: 0 },
    body: body as never,
  });

  it('writes keys in a fixed order, so equal messages have equal bytes', () => {
    const a = encodeMessage(control({ op: 'tier.set', tier: 1, reason: 'r' }));
    const b = encodeMessage(control({ reason: 'r', tier: 1, op: 'tier.set' }));
    expect(Buffer.from(a).toString('hex')).toBe(Buffer.from(b).toString('hex'));
  });

  it('rejects invalid bodies on encode with invalid_field', () => {
    for (const bad of [
      { op: 'nope' },
      { op: 'tier.set', tier: 3, reason: 'x' },
      { op: 'cluster.assign', clusterId: 70000, tier: 0, members: [] },
      { op: 'keyframe.req', extra: true },
      { op: 'decoder.config', codec: 'c', width: 1.5, height: 2 },
    ]) {
      expect(() => encodeMessage(control(bad))).toThrow(ProtocolError);
    }
  });
});

describe('range checks on encode', () => {
  const pose = fixture('pose_up_vr');
  const poseBody = (pose.type === 'POSE_UP' ? pose.body : null) as PoseUp;

  it('rejects numbers that do not fit their field instead of wrapping', () => {
    const attempts: Message[] = [
      { type: 'PING', header: { seq: -1, tSendMs: 0 } },
      { type: 'PING', header: { seq: 2 ** 32, tSendMs: 0 } },
      { type: 'PING', header: { seq: 1.5, tSendMs: 0 } },
      {
        type: 'POSE_UP',
        header: { seq: 0, tSendMs: 0 },
        body: { ...poseBody, viewportPx: { width: 70000, height: 1 } },
      },
      {
        type: 'POSE_UP',
        header: { seq: 0, tSendMs: 0 },
        body: { ...poseBody, specHash: 2n ** 64n },
      },
      { type: 'POSE_UP', header: { seq: 0, tSendMs: 0 }, body: { ...poseBody, specHash: -1n } },
    ];
    for (const message of attempts) {
      expect(() => encodeMessage(message)).toThrow(
        expect.objectContaining({ code: 'invalid_field' }),
      );
    }
  });
});

// ---- seeded random round trips: whatever the encoder writes, the decoder must give back ----

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('random round trips (seeded)', () => {
  const rnd = mulberry32(20261124);
  const f32 = () => Math.fround((rnd() - 0.5) * 2000);
  const int = (max: number) => Math.floor(rnd() * (max + 1));
  const u64 = () => (BigInt(int(0xffffffff)) << 32n) | BigInt(int(0xffffffff));
  const blob = (n: number) => new Uint8Array(Array.from({ length: n }, () => int(255)));

  it('POSE_UP', () => {
    for (let i = 0; i < 200; i++) {
      const message: Message = {
        type: 'POSE_UP',
        header: { seq: int(0xffffffff), tSendMs: rnd() * 1e9 },
        body: {
          headPosSession: [f32(), f32(), f32()],
          headQuatSession: [f32(), f32(), f32(), f32()],
          predictedHeadPosSession: [f32(), f32(), f32()],
          predictedHeadQuatSession: [f32(), f32(), f32(), f32()],
          predictionDtMs: f32(),
          ipdMeters: f32(),
          fovRad: { left: f32(), right: f32(), up: f32(), down: f32() },
          viewportPx: { width: int(0xffff), height: int(0xffff) },
          specHash: u64(),
          flags: { peekActive: rnd() < 0.5, requestKeyframe: rnd() < 0.5, desktop: rnd() < 0.5 },
          peekTargetClusterId: int(0xffff),
        },
      };
      expect(decodeMessage(encodeMessage(message))).toEqual(message);
    }
  });

  it('FRAME', () => {
    for (let i = 0; i < 100; i++) {
      const layerCount = int(16);
      const body: Frame = {
        clusterId: int(0xffff),
        tier: int(2) as 0 | 1 | 2,
        flags: { keyframe: rnd() < 0.5, peekStream: rnd() < 0.5, mergePreview: rnd() < 0.5 },
        specHash: u64(),
        docSeq: u64(),
        camPosSession: [f32(), f32(), f32()],
        camQuatSession: [f32(), f32(), f32(), f32()],
        projColumnMajor: Array.from({ length: 16 }, f32),
        near: f32(),
        far: f32(),
        tPoseRecvMs: rnd() * 1e9,
        tRenderStartMs: rnd() * 1e9,
        tRenderEndMs: rnd() * 1e9,
        tEncodeEndMs: rnd() * 1e9,
        depth: { width: int(0xffff), height: int(0xffff), encoding: int(2) as 0 | 1 | 2 },
        layers: Array.from({ length: layerCount }, () => ({
          atlasRect: [int(0xffff), int(0xffff), int(0xffff), int(0xffff)] as const,
          zNear: f32(),
          zFar: f32(),
        })),
        colorChunk: blob(int(300)),
        depthChunk: blob(int(100)),
      };
      const message: Message = {
        type: 'FRAME',
        header: { seq: int(0xffffffff), tSendMs: rnd() * 1e9 },
        body,
      };
      const decoded = decodeMessage(encodeMessage(message));
      expect(messageToJson(decoded)).toEqual(messageToJson(message));
    }
  });
});
