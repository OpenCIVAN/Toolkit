// SPDX-License-Identifier: BSD-3-Clause
import type { Message } from './message.js';

/**
 * The fixtures of protocol version 1. Numbers are chosen to be exactly representable as f32
 * (halves, quarters, eighths, sixteenths) so a decoded value equals the JSON value exactly.
 * u64 values include one above 2^53 and the maximum, to catch languages that squeeze them into a
 * double.
 */
export interface FixtureCase {
  name: string;
  description: string;
  message: Message;
}

const id4 = [0, 0, 0, 1] as const;
const proj = [1.5, 0, 0, 0, 0, 2, 0, 0, 0, 0, -1.0625, -1, 0, 0, -0.25, 0];
const bytes = (hex: string): Uint8Array => new Uint8Array(Buffer.from(hex, 'hex'));

export const FIXTURE_CASES: readonly FixtureCase[] = [
  {
    name: 'ping',
    description: 'PING: header only.',
    message: { type: 'PING', header: { seq: 7, tSendMs: 1234.5 } },
  },
  {
    name: 'pong',
    description: 'PONG: echoes the PING send time and adds the PING arrival time.',
    message: {
      type: 'PONG',
      header: { seq: 8, tSendMs: 2345.25 },
      body: { pingTSendMs: 1234.5, tRecvMs: 2300.75 },
    },
  },
  {
    name: 'pose_up_vr',
    description: 'POSE_UP from a headset, no flags; specHash above 2^53.',
    message: {
      type: 'POSE_UP',
      header: { seq: 100, tSendMs: 50000.125 },
      body: {
        headPosSession: [0.5, 1.625, -0.25],
        headQuatSession: id4,
        predictedHeadPosSession: [0.5625, 1.625, -0.25],
        predictedHeadQuatSession: id4,
        predictionDtMs: 12.5,
        ipdMeters: 0.0625,
        fovRad: { left: 0.75, right: 0.75, up: 0.625, down: 0.875 },
        viewportPx: { width: 1832, height: 1920 },
        specHash: 0x0123456789abcdefn,
        flags: { peekActive: false, requestKeyframe: false, desktop: false },
        peekTargetClusterId: 0,
      },
    },
  },
  {
    name: 'pose_up_desktop_peek',
    description:
      'POSE_UP from the desktop client, peeking at cluster 3, requesting a key frame; maximum u64.',
    message: {
      type: 'POSE_UP',
      header: { seq: 4294967295, tSendMs: 0 },
      body: {
        headPosSession: [-1, 0.5, 2],
        headQuatSession: [0, 0.5, 0, 0.5],
        predictedHeadPosSession: [-1, 0.5, 2],
        predictedHeadQuatSession: [0, 0.5, 0, 0.5],
        predictionDtMs: 0,
        ipdMeters: 0,
        fovRad: { left: 0.5, right: 0.5, up: 0.5, down: 0.5 },
        viewportPx: { width: 1280, height: 720 },
        specHash: 0xffffffffffffffffn,
        flags: { peekActive: true, requestKeyframe: true, desktop: true },
        peekTargetClusterId: 3,
      },
    },
  },
  {
    name: 'frame_t0',
    description: 'FRAME tier 0 (stereo video only): a key frame with no depth and no layers.',
    message: {
      type: 'FRAME',
      header: { seq: 1, tSendMs: 1010.5 },
      body: {
        clusterId: 1,
        tier: 0,
        flags: { keyframe: true, peekStream: false, mergePreview: false },
        specHash: 0x00000000deadbeefn,
        docSeq: 42n,
        camPosSession: [0, 1.5, 0],
        camQuatSession: id4,
        projColumnMajor: proj,
        near: 0.125,
        far: 128,
        tPoseRecvMs: 1000.5,
        tRenderStartMs: 1001.25,
        tRenderEndMs: 1010.5,
        tEncodeEndMs: 1013.75,
        depth: { width: 0, height: 0, encoding: 0 },
        layers: [],
        colorChunk: bytes('0000000109f0000000016764002a'),
        depthChunk: bytes(''),
      },
    },
  },
  {
    name: 'frame_t1',
    description: 'FRAME tier 1 (colour + depth grid): a delta frame with a 4 x 2 zstd depth grid.',
    message: {
      type: 'FRAME',
      header: { seq: 2, tSendMs: 1024.25 },
      body: {
        clusterId: 2,
        tier: 1,
        flags: { keyframe: false, peekStream: false, mergePreview: false },
        specHash: 0x00000000deadbeefn,
        docSeq: 43n,
        camPosSession: [0.25, 1.5, -0.5],
        camQuatSession: id4,
        projColumnMajor: proj,
        near: 0.125,
        far: 128,
        tPoseRecvMs: 1020.5,
        tRenderStartMs: 1021.25,
        tRenderEndMs: 1023.5,
        tEncodeEndMs: 1024,
        depth: { width: 4, height: 2, encoding: 1 },
        layers: [],
        colorChunk: bytes('0000000109f0000000016741'),
        depthChunk: bytes('28b52ffd2000010000ff'),
      },
    },
  },
  {
    name: 'frame_t2',
    description:
      'FRAME tier 2 (depth layers): two layers, log depth, a peek stream of a merge preview.',
    message: {
      type: 'FRAME',
      header: { seq: 3, tSendMs: 1040 },
      body: {
        clusterId: 65535,
        tier: 2,
        flags: { keyframe: false, peekStream: true, mergePreview: true },
        specHash: 0x8000000000000001n,
        docSeq: 0xffffffffn,
        camPosSession: [1, 1.5, 1],
        camQuatSession: [0, 0.5, 0, 0.5],
        projColumnMajor: proj,
        near: 0.25,
        far: 64,
        tPoseRecvMs: 1030,
        tRenderStartMs: 1031.5,
        tRenderEndMs: 1038,
        tEncodeEndMs: 1039.5,
        depth: { width: 8, height: 8, encoding: 2 },
        layers: [
          { atlasRect: [0, 0, 512, 512], zNear: 0.25, zFar: 2.5 },
          { atlasRect: [512, 0, 512, 512], zNear: 2.5, zFar: 8 },
        ],
        colorChunk: bytes('0000000109f000000001'),
        depthChunk: bytes('abcd'),
      },
    },
  },
  {
    name: 'control_cluster_assign',
    description: 'CONTROL cluster.assign (worker to client).',
    message: {
      type: 'CONTROL',
      header: { seq: 10, tSendMs: 3000 },
      body: { op: 'cluster.assign', clusterId: 2, tier: 1, members: ['u-ada', 'u-grace'] },
    },
  },
  {
    name: 'control_tier_set',
    description: 'CONTROL tier.set (worker to client).',
    message: {
      type: 'CONTROL',
      header: { seq: 11, tSendMs: 3001.5 },
      body: { op: 'tier.set', tier: 2, reason: 'viewpoints diverged' },
    },
  },
  {
    name: 'control_keyframe_req',
    description: 'CONTROL keyframe.req (client to worker): no body fields.',
    message: { type: 'CONTROL', header: { seq: 12, tSendMs: 3002 }, body: { op: 'keyframe.req' } },
  },
  {
    name: 'control_peek_sub',
    description: 'CONTROL peek.sub (client to worker).',
    message: {
      type: 'CONTROL',
      header: { seq: 13, tSendMs: 3003 },
      body: { op: 'peek.sub', targetUserId: 'u-ada' },
    },
  },
  {
    name: 'control_peek_unsub',
    description: 'CONTROL peek.unsub (client to worker).',
    message: {
      type: 'CONTROL',
      header: { seq: 14, tSendMs: 3004 },
      body: { op: 'peek.unsub', targetUserId: 'u-ada' },
    },
  },
  {
    name: 'control_decoder_config',
    description: 'CONTROL decoder.config with an avcC description (msgpack bin).',
    message: {
      type: 'CONTROL',
      header: { seq: 15, tSendMs: 3005 },
      body: {
        op: 'decoder.config',
        codec: 'avc1.64002A',
        width: 1920,
        height: 1080,
        description: bytes('0164002affe100086764002aacd9401e'),
      },
    },
  },
  {
    name: 'control_decoder_config_no_description',
    description:
      'CONTROL decoder.config without the optional description (Annex B streams carry it in band).',
    message: {
      type: 'CONTROL',
      header: { seq: 16, tSendMs: 3006 },
      body: { op: 'decoder.config', codec: 'avc1.64002A', width: 1920, height: 1080 },
    },
  },
  {
    name: 'control_error',
    description: 'CONTROL error (worker to client), with a non-ASCII message.',
    message: {
      type: 'CONTROL',
      header: { seq: 17, tSendMs: 3007 },
      body: { op: 'error', code: 'decoder_unsupported', message: 'codec ünsupported: naïve' },
    },
  },
];
