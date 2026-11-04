// SPDX-License-Identifier: BSD-3-Clause
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { blackRatio } from '../src/png.ts';

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  // The decoder does not verify CRCs, so a zero CRC keeps the test helper small.
  return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

/** Encodes 8-bit RGBA/RGB rows with a chosen PNG filter per row (filters are applied for real). */
function makePng(
  width: number,
  height: number,
  channels: 3 | 4,
  pixel: (x: number, y: number) => number[],
  filterOf: (y: number) => number = () => 0,
): Buffer {
  const stride = width * channels;
  const rows: Buffer[] = [];
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(stride);
    for (let x = 0; x < width; x += 1) {
      pixel(x, y).forEach((v, c) => {
        row[x * channels + c] = v;
      });
    }
    const filter = filterOf(y);
    const out = Buffer.alloc(stride + 1);
    out[0] = filter;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? (row[i - channels] ?? 0) : 0;
      const up = previous[i] ?? 0;
      const upLeft = i >= channels ? (previous[i - channels] ?? 0) : 0;
      const p = left + up - upLeft;
      const pa = Math.abs(p - left);
      const pb = Math.abs(p - up);
      const pc = Math.abs(p - upLeft);
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      const predictor = [0, left, up, (left + up) >> 1, paeth][filter] ?? 0;
      out[i + 1] = ((row[i] ?? 0) - predictor) & 0xff;
    }
    rows.push(out);
    previous = row;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('blackRatio', () => {
  it('is 1 for an all-black image and 0 for a bright one', () => {
    expect(blackRatio(makePng(8, 8, 4, () => [0, 0, 0, 255]))).toBe(1);
    expect(blackRatio(makePng(8, 8, 4, () => [200, 120, 30, 255]))).toBe(0);
  });

  it('counts the black share of a half-black image', () => {
    const png = makePng(10, 10, 3, (x) => (x < 5 ? [0, 0, 0] : [255, 255, 255]));
    expect(blackRatio(png)).toBeCloseTo(0.5, 5);
  });

  it('decodes every PNG filter type', () => {
    const gradient = (x: number, y: number) => [x * 20 + y * 5, y * 25, 255 - x * 10];
    for (const filter of [0, 1, 2, 3, 4]) {
      const png = makePng(
        9,
        7,
        4,
        (x, y) => [...gradient(x, y), 255],
        () => filter,
      );
      // Only (0, 0) is within the black threshold: r=0, g=0, b=255 is not black -> expect 0.
      expect(blackRatio(png), `filter ${filter}`).toBe(0);
    }
  });

  it('treats near-black pixels as black', () => {
    expect(blackRatio(makePng(4, 4, 4, () => [5, 6, 7, 255]))).toBe(1);
  });

  it('returns null for data it cannot analyse', () => {
    expect(blackRatio(Buffer.from('not a png'))).toBeNull();
    expect(blackRatio(Buffer.alloc(0))).toBeNull();
  });
});
