// SPDX-License-Identifier: BSD-3-Clause
/**
 * H.264 Annex B parsing for the M0.5 WebCodecs spike. NVENC emits Annex B too, so the same code
 * will read the live stream later (M1.5). Access units must be delimited by AUD NAL units
 * (ffmpeg: `-bsf:v h264_metadata=aud=insert`; NVENC: `outputAUD`).
 */

const NAL_IDR = 5;
const NAL_SPS = 7;
const NAL_AUD = 9;

export interface NalUnit {
  /** nal_unit_type (low 5 bits of the header byte). */
  readonly type: number;
  /** Offset of the start code that introduces this NAL (3 or 4 bytes). */
  readonly startCodeStart: number;
  /** Offset of the NAL header byte. */
  readonly payloadStart: number;
  /** End of the NAL, exclusive, with trailing zero bytes removed. */
  readonly end: number;
}

export interface AccessUnit {
  readonly index: number;
  /** True when the unit contains an IDR slice, so a decoder can start here. */
  readonly key: boolean;
  /** Bytes including start codes, as WebCodecs expects for `avc: { format: 'annexb' }`. */
  readonly data: Uint8Array;
}

export interface ParsedClip {
  /** WebCodecs codec string derived from the first SPS, e.g. `avc1.4D002A`. */
  readonly codec: string;
  readonly accessUnits: readonly AccessUnit[];
}

/** Finds every NAL unit in an Annex B byte stream. */
export function splitNalUnits(data: Uint8Array): NalUnit[] {
  const starts: { startCodeStart: number; payloadStart: number }[] = [];
  for (let i = 0; i + 2 < data.length;) {
    const third = data[i + 2] ?? 0;
    if (third > 1) {
      i += 3; // no start code can begin within the next two bytes
    } else if (data[i] === 0 && data[i + 1] === 0 && third === 1) {
      const startCodeStart = i > 0 && data[i - 1] === 0 ? i - 1 : i;
      starts.push({ startCodeStart, payloadStart: i + 3 });
      i += 3;
    } else {
      i += 1;
    }
  }
  return starts.map((s, n) => {
    let end = n + 1 < starts.length ? (starts[n + 1]?.startCodeStart ?? data.length) : data.length;
    while (end > s.payloadStart && data[end - 1] === 0) end -= 1;
    const header = data[s.payloadStart] ?? 0;
    return { type: header & 0x1f, ...s, end };
  });
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** `avc1.PPCCLL` from the SPS: profile_idc, constraint flags, level_idc. */
export function codecStringFromSps(data: Uint8Array, sps: NalUnit): string {
  const profile = data[sps.payloadStart + 1];
  const constraints = data[sps.payloadStart + 2];
  const level = data[sps.payloadStart + 3];
  if (profile === undefined || constraints === undefined || level === undefined) {
    throw new Error('SPS is too short to read profile and level');
  }
  return `avc1.${hex2(profile)}${hex2(constraints)}${hex2(level)}`;
}

export function parseAnnexBClip(data: Uint8Array): ParsedClip {
  const nals = splitNalUnits(data);
  const sps = nals.find((n) => n.type === NAL_SPS);
  if (!sps) throw new Error('No SPS found: not an H.264 Annex B stream, or SPS is missing');
  if (!nals.some((n) => n.type === NAL_AUD)) {
    throw new Error(
      'No access unit delimiters found. Insert them (ffmpeg: -bsf:v h264_metadata=aud=insert).',
    );
  }

  const accessUnits: AccessUnit[] = [];
  let begin = -1;
  let key = false;
  const close = (endOffset: number) => {
    if (begin >= 0) {
      accessUnits.push({
        index: accessUnits.length,
        key,
        data: data.subarray(begin, endOffset),
      });
    }
  };
  for (const nal of nals) {
    if (nal.type === NAL_AUD) {
      close(nal.startCodeStart);
      begin = nal.startCodeStart;
      key = false;
    } else if (nal.type === NAL_IDR) {
      key = true;
    }
  }
  close(data.length);
  return { codec: codecStringFromSps(data, sps), accessUnits };
}
