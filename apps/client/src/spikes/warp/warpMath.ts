// SPDX-License-Identifier: BSD-3-Clause
/**
 * Analytic colour + depth scene for the T1 mesh-warp spike (M0.6).
 *
 * The "recorded frame" is ray-cast analytically from a fixed source camera, so the true depth from
 * ANY other position is also known exactly. That gives the spike a ground truth to measure the
 * warp's picture quality against, without ParaView or a headset.
 *
 * Conventions: right-handed, y up, the camera looks down -z. Depth is view-space z (metres along
 * the optical axis, positive). Texture rows run from the bottom (v = 0) up, like WebGL.
 */

export type Vec3 = readonly [number, number, number];

export const FOV_DEG = 60;
export const TAN_HALF = Math.tan((FOV_DEG * Math.PI) / 360);
/** Where the recorded frame was rendered from (a standing eye height). */
export const SOURCE_POS: Vec3 = [0, 1.6, 0];

const SPHERE = { centre: [0, 1.6, -1.5] as Vec3, radius: 0.5 };
const WALL_Z = -3;

export interface Sample {
  /** View-space depth along the optical axis, metres. */
  readonly z: number;
  readonly normal: Vec3;
  /** 0 = sphere, 1 = wall. */
  readonly surface: 0 | 1;
}

/** Casts the ray through pixel (u, v) in [0, 1]² of a camera at `origin` looking down -z. */
export function castPixel(origin: Vec3, u: number, v: number): Sample {
  const dir: Vec3 = [(2 * u - 1) * TAN_HALF, (2 * v - 1) * TAN_HALF, -1];
  const oc: Vec3 = [
    origin[0] - SPHERE.centre[0],
    origin[1] - SPHERE.centre[1],
    origin[2] - SPHERE.centre[2],
  ];
  const a = dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2];
  const b = 2 * (oc[0] * dir[0] + oc[1] * dir[1] + oc[2] * dir[2]);
  const c = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - SPHERE.radius * SPHERE.radius;
  const disc = b * b - 4 * a * c;
  if (disc >= 0) {
    const s = (-b - Math.sqrt(disc)) / (2 * a);
    if (s > 0) {
      // dir.z is -1, so the ray parameter s IS the view-space depth.
      const normal: Vec3 = [
        (oc[0] + s * dir[0]) / SPHERE.radius,
        (oc[1] + s * dir[1]) / SPHERE.radius,
        (oc[2] + s * dir[2]) / SPHERE.radius,
      ];
      return { z: s, normal, surface: 0 };
    }
  }
  return { z: origin[2] - WALL_Z, normal: [0, 0, 1], surface: 1 };
}

const LIGHT: Vec3 = (() => {
  const l: Vec3 = [0.4, 0.7, 0.6];
  const n = Math.hypot(...l);
  return [l[0] / n, l[1] / n, l[2] / n];
})();

/** Lit colour of a sample seen through pixel (u, v) from `origin`, 0..255 per channel. */
export function shade(origin: Vec3, u: number, v: number, s: Sample): [number, number, number] {
  const lambert =
    0.25 +
    0.75 * Math.max(0, s.normal[0] * LIGHT[0] + s.normal[1] * LIGHT[1] + s.normal[2] * LIGHT[2]);
  let base: [number, number, number];
  if (s.surface === 0) {
    // orange sphere with dark stripes, so parallax of the surface is visible
    const stripe = Math.floor((s.normal[1] + 1) * 6) % 2 === 0;
    base = stripe ? [235, 120, 40] : [150, 60, 20];
  } else {
    // wall point in world space -> checkerboard, 0.25 m squares
    const x = origin[0] + (2 * u - 1) * TAN_HALF * s.z;
    const y = origin[1] + (2 * v - 1) * TAN_HALF * s.z;
    const check = (Math.floor(x / 0.25) + Math.floor(y / 0.25)) % 2 === 0;
    base = check ? [70, 120, 200] : [200, 215, 235];
  }
  return [base[0] * lambert, base[1] * lambert, base[2] * lambert];
}

export interface SourceFrame {
  readonly size: number;
  /** size × size view-space depths in metres, row 0 at the bottom. */
  readonly depth: Float32Array;
  /** size × size RGBA, row 0 at the bottom. */
  readonly rgba: Uint8Array;
}

/** Ray-casts the scene from SOURCE_POS at size × size. */
export function renderSourceFrame(size: number): SourceFrame {
  const depth = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const s = castPixel(SOURCE_POS, u, v);
      const [r, g, b] = shade(SOURCE_POS, u, v, s);
      const i = y * size + x;
      depth[i] = s.z;
      rgba[i * 4] = Math.round(r);
      rgba[i * 4 + 1] = Math.round(g);
      rgba[i * 4 + 2] = Math.round(b);
      rgba[i * 4 + 3] = 255;
    }
  }
  return { size, depth, rgba };
}

/** Where source pixel (u, v) with depth z lands in a camera moved by `shift`, same orientation. */
export function reproject(
  u: number,
  v: number,
  z: number,
  shift: Vec3,
): { u: number; v: number; z: number } {
  const x = (2 * u - 1) * TAN_HALF * z - shift[0];
  const y = (2 * v - 1) * TAN_HALF * z - shift[1];
  const zNew = z + shift[2]; // camera moved +z is farther from the scene (it looks down -z)
  return { u: (x / (zNew * TAN_HALF) + 1) / 2, v: (y / (zNew * TAN_HALF) + 1) / 2, z: zNew };
}

export interface WarpQuality {
  readonly shiftMetres: number;
  /** Fraction of destination pixels no source pixel landed on (disocclusions and cracks). */
  readonly holeFraction: number;
  /** Fraction of covered pixels whose depth is more than 2 cm from the truth. */
  readonly wrongFraction: number;
  /** Mean absolute depth error over covered pixels, metres. */
  readonly meanDepthErrorM: number;
}

/**
 * CPU model of the warp: splats every source pixel (one-pixel footprint, z-buffered) into the view
 * from `source + shift` and compares with the exact ray-cast of that view. This checks the maths
 * the shader uses; the shader itself is exercised on the page.
 */
export function warpQuality(frame: SourceFrame, shift: Vec3): WarpQuality {
  const n = frame.size;
  const zBuffer = new Float32Array(n * n).fill(Infinity);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const z = frame.depth[y * n + x] ?? Infinity;
      const p = reproject((x + 0.5) / n, (y + 0.5) / n, z, shift);
      // A source pixel is a one-pixel square centred on (cx, cy); it covers the destination
      // pixels whose centres lie within half a pixel of it (exactly its own pixel when the
      // camera has not moved).
      const cx = p.u * n;
      const cy = p.v * n;
      for (let ty = Math.ceil(cy - 1); ty <= Math.floor(cy); ty++) {
        for (let tx = Math.ceil(cx - 1); tx <= Math.floor(cx); tx++) {
          if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
          const at = ty * n + tx;
          if (p.z < (zBuffer[at] ?? Infinity)) zBuffer[at] = p.z;
        }
      }
    }
  }
  const origin: Vec3 = [
    SOURCE_POS[0] + shift[0],
    SOURCE_POS[1] + shift[1],
    SOURCE_POS[2] + shift[2],
  ];
  let holes = 0;
  let wrong = 0;
  let covered = 0;
  let errorSum = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const z = zBuffer[y * n + x] ?? Infinity;
      if (z === Infinity) {
        holes++;
        continue;
      }
      const truth = castPixel(origin, (x + 0.5) / n, (y + 0.5) / n);
      const err = Math.abs(z - truth.z);
      covered++;
      errorSum += err;
      if (err > 0.02) wrong++;
    }
  }
  const total = n * n;
  const shiftMetres = Math.hypot(...shift);
  return {
    shiftMetres,
    holeFraction: holes / total,
    wrongFraction: covered === 0 ? 1 : wrong / covered,
    meanDepthErrorM: covered === 0 ? Infinity : errorSum / covered,
  };
}
