// SPDX-License-Identifier: BSD-3-Clause
import { ProtocolError } from './errors.js';

/** Fixed-size little-endian writer. Range checks throw `invalid_field` instead of wrapping. */
export class ByteWriter {
  readonly bytes: Uint8Array;
  private readonly view: DataView;
  private pos = 0;

  constructor(size: number) {
    this.bytes = new Uint8Array(size);
    this.view = new DataView(this.bytes.buffer);
  }

  get offset(): number {
    return this.pos;
  }

  u8(value: number, field: string): void {
    this.view.setUint8(this.pos, checkUint(value, 0xff, field));
    this.pos += 1;
  }

  u16(value: number, field: string): void {
    this.view.setUint16(this.pos, checkUint(value, 0xffff, field), true);
    this.pos += 2;
  }

  u32(value: number, field: string): void {
    this.view.setUint32(this.pos, checkUint(value, 0xffff_ffff, field), true);
    this.pos += 4;
  }

  u64(value: bigint, field: string): void {
    if (typeof value !== 'bigint' || value < 0n || value > 0xffff_ffff_ffff_ffffn) {
      throw new ProtocolError('invalid_field', `${field} must be a u64 bigint`);
    }
    this.view.setBigUint64(this.pos, value, true);
    this.pos += 8;
  }

  f32(value: number, field: string): void {
    this.view.setFloat32(this.pos, checkNumber(value, field), true);
    this.pos += 4;
  }

  f64(value: number, field: string): void {
    this.view.setFloat64(this.pos, checkNumber(value, field), true);
    this.pos += 8;
  }

  /** `count` zero bytes (padding and reserved fields are always written as zero). */
  zeros(count: number): void {
    this.pos += count;
  }

  raw(data: Uint8Array): void {
    this.bytes.set(data, this.pos);
    this.pos += data.length;
  }
}

/** Little-endian reader over a view; callers check the length first, so reads cannot overrun. */
export class ByteReader {
  private readonly view: DataView;
  private pos: number;

  constructor(bytes: Uint8Array, offset = 0) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = offset;
  }

  get offset(): number {
    return this.pos;
  }

  u8(): number {
    const v = this.view.getUint8(this.pos);
    this.pos += 1;
    return v;
  }

  u16(): number {
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  u32(): number {
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  u64(): bigint {
    const v = this.view.getBigUint64(this.pos, true);
    this.pos += 8;
    return v;
  }

  f32(): number {
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }

  f64(): number {
    const v = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return v;
  }

  skip(count: number): void {
    this.pos += count;
  }
}

function checkUint(value: number, max: number, field: string): number {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new ProtocolError('invalid_field', `${field} must be an integer in 0..${max}`);
  }
  return value;
}

function checkNumber(value: number, field: string): number {
  if (typeof value !== 'number') {
    throw new ProtocolError('invalid_field', `${field} must be a number`);
  }
  return value;
}

export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

export function writeVec3(w: ByteWriter, v: Vec3, field: string): void {
  if (v.length !== 3) throw new ProtocolError('invalid_field', `${field} needs 3 numbers`);
  for (const n of v) w.f32(n, field);
}

export function writeQuat(w: ByteWriter, q: Quat, field: string): void {
  if (q.length !== 4) throw new ProtocolError('invalid_field', `${field} needs 4 numbers`);
  for (const n of q) w.f32(n, field);
}

export function readVec3(r: ByteReader): Vec3 {
  return [r.f32(), r.f32(), r.f32()];
}

export function readQuat(r: ByteReader): Quat {
  return [r.f32(), r.f32(), r.f32(), r.f32()];
}
