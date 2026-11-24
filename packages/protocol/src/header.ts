// SPDX-License-Identifier: BSD-3-Clause
import { ByteReader, ByteWriter } from './binary.js';
import {
  HEADER_BYTES,
  MAGIC,
  MESSAGE_TYPE_NAMES,
  type MessageTypeName,
  PROTOCOL_VERSION,
} from './constants.js';
import { ProtocolError } from './errors.js';

/** The part of the common header a sender chooses (the rest is fixed by the protocol). */
export interface Header {
  /** Per-direction sequence number, u32. */
  seq: number;
  /** Sender clock in milliseconds (f64). The receiver applies its clock offset. */
  tSendMs: number;
}

export function writeHeader(w: ByteWriter, type: number, header: Header): void {
  w.u16(MAGIC, 'magic');
  w.u8(PROTOCOL_VERSION, 'version');
  w.u8(type, 'type');
  w.u32(header.seq, 'seq');
  w.f64(header.tSendMs, 'tSendMs');
}

/** Reads and validates the 16-byte header: magic, version, then a known type. */
export function readHeader(bytes: Uint8Array): { type: MessageTypeName; header: Header } {
  if (bytes.length < HEADER_BYTES) {
    throw new ProtocolError('truncated', `need ${HEADER_BYTES} header bytes, got ${bytes.length}`);
  }
  const r = new ByteReader(bytes);
  const magic = r.u16();
  if (magic !== MAGIC) {
    throw new ProtocolError(
      'bad_magic',
      `magic 0x${magic.toString(16)} is not 0x${MAGIC.toString(16)}`,
    );
  }
  const version = r.u8();
  if (version !== PROTOCOL_VERSION) {
    throw new ProtocolError(
      'unsupported_version',
      `version ${version}, this build speaks ${PROTOCOL_VERSION}`,
    );
  }
  const typeCode = r.u8();
  const type = MESSAGE_TYPE_NAMES[typeCode];
  if (type === undefined) {
    throw new ProtocolError('unknown_type', `message type ${typeCode}`);
  }
  const seq = r.u32();
  const tSendMs = r.f64();
  return { type, header: { seq, tSendMs } };
}
