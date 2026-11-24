// SPDX-License-Identifier: BSD-3-Clause
/**
 * Throwaway M0.7 wire format. NOT the real media protocol (packages/protocol, M1.1): it exists
 * only to measure content latency and is deleted or replaced after the P0 gate. The layout is
 * defined by services/render-worker/render_worker/loop.py (HEADER); keep both in step.
 */

export const HEADER_BYTES = 28;

export interface FrameHeader {
  readonly poseId: number;
  /** Pose arrived at the renderer → render started. */
  readonly poseWaitMs: number;
  /** Render + readback. */
  readonly renderMs: number;
  /** Frame written to the encoder → encoded unit complete. */
  readonly encodeMs: number;
  /** Pose arrived at the renderer → encoded unit complete. */
  readonly serverMs: number;
  readonly key: boolean;
}

export interface FrameMessage {
  readonly header: FrameHeader;
  /** One Annex B access unit. */
  readonly unit: Uint8Array;
}

export function parseFrameMessage(buffer: ArrayBuffer): FrameMessage | null {
  if (buffer.byteLength <= HEADER_BYTES) return null;
  const view = new DataView(buffer);
  return {
    header: {
      poseId: view.getUint32(0),
      poseWaitMs: view.getFloat32(4),
      renderMs: view.getFloat32(8),
      encodeMs: view.getFloat32(12),
      serverMs: view.getFloat32(16),
      key: (view.getUint32(20) & 1) === 1,
    },
    unit: new Uint8Array(buffer, HEADER_BYTES),
  };
}

export interface PoseMessage {
  readonly poseId: number;
  readonly pos: readonly [number, number, number];
  readonly quat: readonly [number, number, number, number];
}

/** The pose line the renderer reads: world metres, WebXR conventions. */
export function poseJson(pose: PoseMessage): string {
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  return JSON.stringify({
    poseId: pose.poseId,
    pos: pose.pos.map(r),
    quat: pose.quat.map(r),
  });
}
