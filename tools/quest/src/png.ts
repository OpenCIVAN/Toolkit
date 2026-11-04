// SPDX-License-Identifier: BSD-3-Clause
import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/**
 * Fraction of pixels that are (almost) black, or null when the PNG is not 8-bit RGB/RGBA
 * non-interlaced. Used to notice that `screencap` returned black during an immersive session,
 * where the harness should fall back to scrcpy (Build Plan §5).
 */
export function blackRatio(png: Buffer, threshold = 8): number | null {
  if (png.length < 33 || !png.subarray(0, 8).equals(SIGNATURE)) return null;
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Buffer[] = [];
  for (let offset = 8; offset + 8 <= png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || interlace !== 0) return null;
      if (colorType === 2) channels = 3;
      else if (colorType === 6) channels = 4;
      else return null;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (width === 0 || height === 0 || channels === 0 || idat.length === 0) return null;

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) return null;
  let previous = Buffer.alloc(stride);
  let current = Buffer.alloc(stride);
  let black = 0;
  for (let y = 0; y < height; y += 1) {
    const base = y * (stride + 1);
    const filter = raw[base];
    for (let x = 0; x < stride; x += 1) {
      const value = raw[base + 1 + x] ?? 0;
      const left = x >= channels ? (current[x - channels] ?? 0) : 0;
      const up = previous[x] ?? 0;
      const upLeft = x >= channels ? (previous[x - channels] ?? 0) : 0;
      let out: number;
      switch (filter) {
        case 0:
          out = value;
          break;
        case 1:
          out = value + left;
          break;
        case 2:
          out = value + up;
          break;
        case 3:
          out = value + ((left + up) >> 1);
          break;
        case 4:
          out = value + paeth(left, up, upLeft);
          break;
        default:
          return null;
      }
      current[x] = out & 0xff;
    }
    for (let x = 0; x < width; x += 1) {
      const i = x * channels;
      if (
        (current[i] ?? 0) <= threshold &&
        (current[i + 1] ?? 0) <= threshold &&
        (current[i + 2] ?? 0) <= threshold
      ) {
        black += 1;
      }
    }
    [previous, current] = [current, previous];
  }
  return black / (width * height);
}
