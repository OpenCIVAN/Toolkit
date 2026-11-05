// SPDX-License-Identifier: BSD-3-Clause

/**
 * Decides which frames reach a headset. A frame may only be dropped together with every frame
 * after it up to the next key frame: later frames reference the dropped one, and a decoder fed
 * those reports corruption (or shows garbage). So after a drop the gate stays closed until a key
 * frame arrives, and a client that has just connected starts at its first key frame.
 */
export class FrameGate {
  private waitingForKey = true;
  private readonly maxQueueBytes: number;

  constructor(maxQueueBytes: number) {
    this.maxQueueBytes = maxQueueBytes;
  }

  /** Call for every frame in order; true means send it. */
  admit(isKey: boolean, queuedBytes: number): boolean {
    if (this.waitingForKey && !isKey) return false;
    if (queuedBytes > this.maxQueueBytes) {
      this.waitingForKey = true; // everything up to the next key frame depends on this one
      return false;
    }
    this.waitingForKey = false;
    return true;
  }

  /** A new client starts from a key frame. */
  reset(): void {
    this.waitingForKey = true;
  }
}

/** Bit 0 of the u32 at byte 20 of a frame message (see render_worker/loop.py HEADER). */
export function isKeyFrame(message: Uint8Array): boolean {
  if (message.length < 24) return false;
  const flags = new DataView(message.buffer, message.byteOffset, message.byteLength).getUint32(20);
  return (flags & 1) === 1;
}
