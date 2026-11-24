// SPDX-License-Identifier: BSD-3-Clause
import {
  ByteReader,
  ByteWriter,
  type Quat,
  type Vec3,
  readQuat,
  readVec3,
  writeQuat,
  writeVec3,
} from './binary.js';
import { FRAME_FIXED_BYTES, LAYER_BYTES, MAX_LAYERS } from './constants.js';
import { ProtocolError } from './errors.js';

/** FRAME flag bits (Schema §5.3, u8). Bits 3..7 are reserved: zero on write, ignored on read. */
const FLAG_KEYFRAME = 1 << 0;
const FLAG_PEEK_STREAM = 1 << 1;
const FLAG_MERGE_PREVIEW = 1 << 2;

export type Tier = 0 | 1 | 2;
/** 0 none, 1 u16 linear + zstd, 2 u16 log + zstd. */
export type DepthEncoding = 0 | 1 | 2;

/** One T2 depth layer: where it sits in the colour atlas and its depth range. */
export interface Layer {
  /** x, y, width, height in atlas pixels. */
  atlasRect: readonly [number, number, number, number];
  zNear: number;
  zFar: number;
}

/**
 * Worker → client. The colour chunk is one H.264 Annex B access unit; the depth chunk is a
 * zstd-compressed u16 grid (T1) or empty. All times are the worker's clock in milliseconds.
 * `chunk` fields of a decoded frame are views into the buffer that was decoded.
 */
export interface Frame {
  clusterId: number;
  tier: Tier;
  flags: { keyframe: boolean; peekStream: boolean; mergePreview: boolean };
  specHash: bigint;
  /** Gateway `doc_updates.seq` compiled into this frame (u64). */
  docSeq: bigint;
  camPosSession: Vec3;
  camQuatSession: Quat;
  /** The projection used, 16 numbers, column-major (three.js `Matrix4.elements` order). */
  projColumnMajor: readonly number[];
  near: number;
  far: number;
  tPoseRecvMs: number;
  tRenderStartMs: number;
  tRenderEndMs: number;
  tEncodeEndMs: number;
  depth: { width: number; height: number; encoding: DepthEncoding };
  layers: readonly Layer[];
  colorChunk: Uint8Array;
  depthChunk: Uint8Array;
}

export function frameByteLength(f: Frame): number {
  return (
    FRAME_FIXED_BYTES + f.layers.length * LAYER_BYTES + f.colorChunk.length + f.depthChunk.length
  );
}

export function writeFrame(w: ByteWriter, f: Frame): void {
  if (f.tier !== 0 && f.tier !== 1 && f.tier !== 2) {
    throw new ProtocolError('invalid_field', 'tier must be 0, 1 or 2');
  }
  if (f.depth.encoding !== 0 && f.depth.encoding !== 1 && f.depth.encoding !== 2) {
    throw new ProtocolError('invalid_field', 'depth.encoding must be 0, 1 or 2');
  }
  if (f.layers.length > MAX_LAYERS) {
    throw new ProtocolError('invalid_field', `at most ${MAX_LAYERS} layers`);
  }
  if (f.projColumnMajor.length !== 16) {
    throw new ProtocolError('invalid_field', 'projColumnMajor needs 16 numbers');
  }
  w.u16(f.clusterId, 'clusterId');
  w.u8(f.tier, 'tier');
  w.u8(
    (f.flags.keyframe ? FLAG_KEYFRAME : 0) |
      (f.flags.peekStream ? FLAG_PEEK_STREAM : 0) |
      (f.flags.mergePreview ? FLAG_MERGE_PREVIEW : 0),
    'flags',
  );
  w.u64(f.specHash, 'specHash');
  w.u64(f.docSeq, 'docSeq');
  writeVec3(w, f.camPosSession, 'camPosSession');
  writeQuat(w, f.camQuatSession, 'camQuatSession');
  for (const n of f.projColumnMajor) w.f32(n, 'projColumnMajor');
  w.f32(f.near, 'near');
  w.f32(f.far, 'far');
  w.f64(f.tPoseRecvMs, 'tPoseRecvMs');
  w.f64(f.tRenderStartMs, 'tRenderStartMs');
  w.f64(f.tRenderEndMs, 'tRenderEndMs');
  w.f64(f.tEncodeEndMs, 'tEncodeEndMs');
  w.u32(f.colorChunk.length, 'colorLen');
  w.u16(f.depth.width, 'depth.width');
  w.u16(f.depth.height, 'depth.height');
  w.u8(f.depth.encoding, 'depth.encoding');
  w.zeros(3);
  w.u32(f.depthChunk.length, 'depthLen');
  w.u8(f.layers.length, 'layerCount');
  w.zeros(3);
  for (const layer of f.layers) {
    for (const v of layer.atlasRect) w.u16(v, 'layer.atlasRect');
    w.f32(layer.zNear, 'layer.zNear');
    w.f32(layer.zFar, 'layer.zFar');
  }
  w.raw(f.colorChunk);
  w.raw(f.depthChunk);
}

/** `body` is everything after the 16-byte header. */
export function readFrame(body: Uint8Array): Frame {
  if (body.length < FRAME_FIXED_BYTES) {
    throw new ProtocolError(
      'truncated',
      `FRAME needs ${FRAME_FIXED_BYTES} bytes, got ${body.length}`,
    );
  }
  const r = new ByteReader(body);
  const clusterId = r.u16();
  const tier = r.u8();
  if (tier > 2) throw new ProtocolError('invalid_field', `tier ${tier}`);
  const flags = r.u8();
  const specHash = r.u64();
  const docSeq = r.u64();
  const camPosSession = readVec3(r);
  const camQuatSession = readQuat(r);
  const projColumnMajor: number[] = [];
  for (let i = 0; i < 16; i++) projColumnMajor.push(r.f32());
  const near = r.f32();
  const far = r.f32();
  const tPoseRecvMs = r.f64();
  const tRenderStartMs = r.f64();
  const tRenderEndMs = r.f64();
  const tEncodeEndMs = r.f64();
  const colorLen = r.u32();
  const depthWidth = r.u16();
  const depthHeight = r.u16();
  const depthEncoding = r.u8();
  if (depthEncoding > 2) throw new ProtocolError('invalid_field', `depthEnc ${depthEncoding}`);
  r.skip(3);
  const depthLen = r.u32();
  const layerCount = r.u8();
  if (layerCount > MAX_LAYERS) {
    throw new ProtocolError('invalid_field', `layerCount ${layerCount} exceeds ${MAX_LAYERS}`);
  }
  r.skip(3);
  const expected = FRAME_FIXED_BYTES + layerCount * LAYER_BYTES + colorLen + depthLen;
  if (body.length !== expected) {
    throw new ProtocolError(
      'length_mismatch',
      `FRAME body is ${body.length} bytes, its fields say ${expected}`,
    );
  }
  const layers: Layer[] = [];
  for (let i = 0; i < layerCount; i++) {
    const atlasRect: [number, number, number, number] = [r.u16(), r.u16(), r.u16(), r.u16()];
    layers.push({ atlasRect, zNear: r.f32(), zFar: r.f32() });
  }
  const colorStart = r.offset;
  const colorChunk = body.subarray(colorStart, colorStart + colorLen);
  const depthChunk = body.subarray(colorStart + colorLen, colorStart + colorLen + depthLen);
  return {
    clusterId,
    tier: tier as Tier,
    flags: {
      keyframe: (flags & FLAG_KEYFRAME) !== 0,
      peekStream: (flags & FLAG_PEEK_STREAM) !== 0,
      mergePreview: (flags & FLAG_MERGE_PREVIEW) !== 0,
    },
    specHash,
    docSeq,
    camPosSession,
    camQuatSession,
    projColumnMajor,
    near,
    far,
    tPoseRecvMs,
    tRenderStartMs,
    tRenderEndMs,
    tEncodeEndMs,
    depth: { width: depthWidth, height: depthHeight, encoding: depthEncoding as DepthEncoding },
    layers,
    colorChunk,
    depthChunk,
  };
}
