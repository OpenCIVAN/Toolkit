// SPDX-License-Identifier: BSD-3-Clause
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAnnexBClip, splitNalUnits } from './annexb.js';

const clip = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../../public/clips/${name}.h264`, import.meta.url)));

describe('splitNalUnits', () => {
  it('handles 3-byte and 4-byte start codes and strips trailing zeros', () => {
    const bytes = new Uint8Array([
      0,
      0,
      0,
      1,
      0x09,
      0xf0, // AUD (4-byte start code)
      0,
      0,
      1,
      0x67,
      0x4d,
      0x00,
      0x2a,
      0,
      0, // SPS (3-byte start code, trailing zeros)
      0,
      0,
      0,
      1,
      0x65,
      0x88,
      0x84, // IDR slice
    ]);
    const nals = splitNalUnits(bytes);
    expect(nals.map((n) => n.type)).toEqual([9, 7, 5]);
    expect(nals[0]).toMatchObject({ startCodeStart: 0, payloadStart: 4, end: 6 });
    expect(nals[1]).toMatchObject({ startCodeStart: 6, payloadStart: 9 });
    expect(bytes.subarray(nals[1]?.payloadStart, nals[1]?.end)).toEqual(
      new Uint8Array([0x67, 0x4d, 0x00, 0x2a]),
    );
    expect(nals[2]?.end).toBe(bytes.length);
  });

  it('finds nothing in data without a start code', () => {
    expect(splitNalUnits(new Uint8Array([1, 2, 3, 4, 5]))).toEqual([]);
  });
});

describe('parseAnnexBClip', () => {
  it('groups a real 720p clip into 288 access units with a key frame every 72', () => {
    const parsed = parseAnnexBClip(clip('clip-720p'));
    expect(parsed.accessUnits).toHaveLength(288);
    const keys = parsed.accessUnits.filter((a) => a.key).map((a) => a.index);
    expect(keys).toEqual([0, 72, 144, 216]);
  });

  it('derives the codec string from the SPS, matching ffprobe (Main profile, levels 4.2 and 5.0)', () => {
    // ffprobe: clip-720p = Main level 42 (0x2A), clip-1080p = Main level 50 (0x32);
    // 0x40 is constraint_set1_flag.
    expect(parseAnnexBClip(clip('clip-720p')).codec).toBe('avc1.4D402A');
    expect(parseAnnexBClip(clip('clip-1080p')).codec).toBe('avc1.4D4032');
  });

  it('keeps start codes and covers the whole stream exactly once', () => {
    const bytes = clip('clip-720p');
    const { accessUnits } = parseAnnexBClip(bytes);
    const total = accessUnits.reduce((n, a) => n + a.data.length, 0);
    expect(total).toBe(bytes.length);
    expect(Array.from(accessUnits[0]?.data.subarray(0, 4) ?? [])).toEqual([0, 0, 0, 1]);
  });

  it('puts SPS and PPS inside each key access unit', () => {
    const { accessUnits } = parseAnnexBClip(clip('clip-720p'));
    for (const au of accessUnits.filter((a) => a.key)) {
      const types = splitNalUnits(au.data).map((n) => n.type);
      expect(types).toContain(7);
      expect(types).toContain(8);
      expect(types).toContain(5);
    }
  });

  it('explains missing access unit delimiters', () => {
    const noAud = new Uint8Array([0, 0, 0, 1, 0x67, 0x4d, 0, 0x2a, 0, 0, 0, 1, 0x65, 0x88]);
    expect(() => parseAnnexBClip(noAud)).toThrow(/access unit delimiters/);
  });

  it('rejects data that is not H.264', () => {
    expect(() => parseAnnexBClip(new Uint8Array([1, 2, 3, 4]))).toThrow(/No SPS/);
  });
});
