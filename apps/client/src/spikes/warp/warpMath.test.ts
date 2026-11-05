// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import {
  castPixel,
  renderSourceFrame,
  reproject,
  SOURCE_POS,
  type Vec3,
  warpQuality,
} from './warpMath.js';

describe('castPixel', () => {
  it('hits the sphere dead ahead at 1.0 m (centre 1.5 m away, radius 0.5 m)', () => {
    const s = castPixel(SOURCE_POS, 0.5, 0.5);
    expect(s.surface).toBe(0);
    expect(s.z).toBeCloseTo(1.0, 6);
    expect(s.normal[2]).toBeCloseTo(1, 6);
  });

  it('hits the wall 3 m away at the corner of the view', () => {
    const s = castPixel(SOURCE_POS, 0.02, 0.98);
    expect(s.surface).toBe(1);
    expect(s.z).toBeCloseTo(3, 6);
  });

  it('measures wall depth along the axis from a moved camera', () => {
    expect(castPixel([0, 1.6, 0.5], 0.02, 0.98).z).toBeCloseTo(3.5, 6);
  });
});

describe('reproject', () => {
  it('is the identity for no movement', () => {
    const p = reproject(0.3, 0.7, 2, [0, 0, 0]);
    expect(p.u).toBeCloseTo(0.3, 9);
    expect(p.v).toBeCloseTo(0.7, 9);
    expect(p.z).toBeCloseTo(2, 9);
  });

  it('moves near points more than far points when the head moves sideways (parallax)', () => {
    const near = reproject(0.5, 0.5, 1, [0.1, 0, 0]);
    const far = reproject(0.5, 0.5, 3, [0.1, 0, 0]);
    expect(Math.abs(near.u - 0.5)).toBeGreaterThan(Math.abs(far.u - 0.5) * 2.9);
    expect(near.u).toBeLessThan(0.5); // head moved right, scene shifts left in the image
  });

  it('keeps a point on a known line of sight', () => {
    // A point 1 m ahead, head moves forward 0.5 m: the point is now 0.5 m ahead.
    expect(reproject(0.5, 0.5, 1, [0, 0, -0.5]).z).toBeCloseTo(0.5, 9);
  });
});

describe('renderSourceFrame', () => {
  const frame = renderSourceFrame(64);

  it('has a depth and a colour for every pixel and a sphere/wall mix', () => {
    expect(frame.depth).toHaveLength(64 * 64);
    expect(frame.rgba).toHaveLength(64 * 64 * 4);
    const centre = frame.depth[32 * 64 + 32] ?? 0;
    const corner = frame.depth[0] ?? 0;
    expect(centre).toBeLessThan(1.1);
    expect(corner).toBeCloseTo(3, 1);
    expect(frame.rgba.every((_, i) => i % 4 !== 3 || frame.rgba[i] === 255)).toBe(true);
  });
});

describe('warpQuality', () => {
  const frame = renderSourceFrame(96);

  it('is perfect for no movement', () => {
    const q = warpQuality(frame, [0, 0, 0]);
    expect(q.holeFraction).toBeLessThan(0.01);
    expect(q.wrongFraction).toBeLessThan(0.01);
  });

  it('opens more holes at 20 cm than at 2 cm while covered pixels stay accurate', () => {
    const at = (m: number) => warpQuality(frame, [m, 0, 0] as Vec3);
    const small = at(0.02);
    const big = at(0.2);
    expect(big.holeFraction).toBeGreaterThan(small.holeFraction);
    expect(big.holeFraction).toBeGreaterThan(0.01); // 20 cm opens visible disocclusions
    expect(small.wrongFraction).toBeLessThan(0.1);
    expect(big.wrongFraction).toBeLessThan(0.2); // covered pixels stay mostly right
  });
});
