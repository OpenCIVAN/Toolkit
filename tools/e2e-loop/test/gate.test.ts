// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { FrameGate, isKeyFrame } from '../src/gate.ts';

describe('FrameGate', () => {
  it('starts a new client at its first key frame', () => {
    const gate = new FrameGate(1000);
    expect(gate.admit(false, 0)).toBe(false);
    expect(gate.admit(false, 0)).toBe(false);
    expect(gate.admit(true, 0)).toBe(true);
    expect(gate.admit(false, 0)).toBe(true);
  });

  it('after a drop for backlog, holds back every frame until the next key frame', () => {
    const gate = new FrameGate(1000);
    gate.admit(true, 0);
    expect(gate.admit(false, 5000)).toBe(false); // backlog: dropped
    expect(gate.admit(false, 0)).toBe(false); // would reference the dropped frame
    expect(gate.admit(false, 0)).toBe(false);
    expect(gate.admit(true, 0)).toBe(true); // a key frame restores the stream
    expect(gate.admit(false, 0)).toBe(true);
  });

  it('drops a key frame too when the backlog is still high, and waits for the next', () => {
    const gate = new FrameGate(1000);
    gate.admit(true, 0);
    expect(gate.admit(true, 5000)).toBe(false);
    expect(gate.admit(false, 0)).toBe(false);
    expect(gate.admit(true, 0)).toBe(true);
  });

  it('reset makes a reconnecting client wait for a key frame again', () => {
    const gate = new FrameGate(1000);
    gate.admit(true, 0);
    gate.reset();
    expect(gate.admit(false, 0)).toBe(false);
    expect(gate.admit(true, 0)).toBe(true);
  });
});

describe('isKeyFrame', () => {
  const message = (flags: number) => {
    const bytes = new Uint8Array(40);
    new DataView(bytes.buffer).setUint32(20, flags);
    return bytes;
  };
  it('reads bit 0 of the flags word', () => {
    expect(isKeyFrame(message(1))).toBe(true);
    expect(isKeyFrame(message(0))).toBe(false);
    expect(isKeyFrame(message(2))).toBe(false);
  });
  it('treats a too-short message as not a key frame', () => {
    expect(isKeyFrame(new Uint8Array(10))).toBe(false);
  });
});
