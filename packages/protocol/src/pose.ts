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

/** POSE_UP flag bits (Schema §5.2). Bits 3..31 are reserved: zero on write, ignored on read. */
const FLAG_PEEK_ACTIVE = 1 << 0;
const FLAG_REQUEST_KEYFRAME = 1 << 1;
const FLAG_DESKTOP = 1 << 2;

/**
 * Client → worker, sent every 2nd to 3rd XR frame. Poses are in session space (Schema §7):
 * metres, right-handed, y up, rotations as unit quaternions (x, y, z, w).
 */
export interface PoseUp {
  headPosSession: Vec3;
  headQuatSession: Quat;
  /** The head pose predicted `predictionDtMs` ahead. */
  predictedHeadPosSession: Vec3;
  predictedHeadQuatSession: Quat;
  predictionDtMs: number;
  ipdMeters: number;
  /** Half angles of the field of view in radians. */
  fovRad: { left: number; right: number; up: number; down: number };
  viewportPx: { width: number; height: number };
  /** The render state this client currently shows (u64). */
  specHash: bigint;
  flags: { peekActive: boolean; requestKeyframe: boolean; desktop: boolean };
  /** Cluster being peeked at; meaningful when `flags.peekActive`. */
  peekTargetClusterId: number;
}

export function writePoseUp(w: ByteWriter, p: PoseUp): void {
  writeVec3(w, p.headPosSession, 'headPosSession');
  writeQuat(w, p.headQuatSession, 'headQuatSession');
  writeVec3(w, p.predictedHeadPosSession, 'predictedHeadPosSession');
  writeQuat(w, p.predictedHeadQuatSession, 'predictedHeadQuatSession');
  w.f32(p.predictionDtMs, 'predictionDtMs');
  w.f32(p.ipdMeters, 'ipdMeters');
  w.f32(p.fovRad.left, 'fovRad.left');
  w.f32(p.fovRad.right, 'fovRad.right');
  w.f32(p.fovRad.up, 'fovRad.up');
  w.f32(p.fovRad.down, 'fovRad.down');
  w.u16(p.viewportPx.width, 'viewportPx.width');
  w.u16(p.viewportPx.height, 'viewportPx.height');
  w.u64(p.specHash, 'specHash');
  const flags =
    (p.flags.peekActive ? FLAG_PEEK_ACTIVE : 0) |
    (p.flags.requestKeyframe ? FLAG_REQUEST_KEYFRAME : 0) |
    (p.flags.desktop ? FLAG_DESKTOP : 0);
  w.u32(flags, 'flags');
  w.u16(p.peekTargetClusterId, 'peekTargetClusterId');
  w.zeros(6); // reserved, brings the body to 104 bytes
}

export function readPoseUp(r: ByteReader): PoseUp {
  const headPosSession = readVec3(r);
  const headQuatSession = readQuat(r);
  const predictedHeadPosSession = readVec3(r);
  const predictedHeadQuatSession = readQuat(r);
  const predictionDtMs = r.f32();
  const ipdMeters = r.f32();
  const fovRad = { left: r.f32(), right: r.f32(), up: r.f32(), down: r.f32() };
  const viewportPx = { width: r.u16(), height: r.u16() };
  const specHash = r.u64();
  const flags = r.u32();
  const peekTargetClusterId = r.u16();
  r.skip(6);
  return {
    headPosSession,
    headQuatSession,
    predictedHeadPosSession,
    predictedHeadQuatSession,
    predictionDtMs,
    ipdMeters,
    fovRad,
    viewportPx,
    specHash,
    flags: {
      peekActive: (flags & FLAG_PEEK_ACTIVE) !== 0,
      requestKeyframe: (flags & FLAG_REQUEST_KEYFRAME) !== 0,
      desktop: (flags & FLAG_DESKTOP) !== 0,
    },
    peekTargetClusterId,
  };
}
