// SPDX-License-Identifier: BSD-3-Clause
import { ByteReader, ByteWriter } from './binary.js';
import { HEADER_BYTES, MessageType, POSE_UP_BODY_BYTES, PONG_BODY_BYTES } from './constants.js';
import { type Control, decodeControl, encodeControl } from './control.js';
import { ProtocolError } from './errors.js';
import { type Frame, frameByteLength, readFrame, writeFrame } from './frame.js';
import { type Header, readHeader, writeHeader } from './header.js';
import { type Pong, readPong, writePong } from './ping.js';
import { type PoseUp, readPoseUp, writePoseUp } from './pose.js';

/** Every message on the media channel: the common header plus a typed body. */
export type Message =
  | { type: 'POSE_UP'; header: Header; body: PoseUp }
  | { type: 'FRAME'; header: Header; body: Frame }
  | { type: 'CONTROL'; header: Header; body: Control }
  | { type: 'PING'; header: Header }
  | { type: 'PONG'; header: Header; body: Pong };

export function encodeMessage(message: Message): Uint8Array {
  switch (message.type) {
    case 'POSE_UP': {
      const w = new ByteWriter(HEADER_BYTES + POSE_UP_BODY_BYTES);
      writeHeader(w, MessageType.POSE_UP, message.header);
      writePoseUp(w, message.body);
      return w.bytes;
    }
    case 'FRAME': {
      const w = new ByteWriter(HEADER_BYTES + frameByteLength(message.body));
      writeHeader(w, MessageType.FRAME, message.header);
      writeFrame(w, message.body);
      return w.bytes;
    }
    case 'CONTROL': {
      const body = encodeControl(message.body);
      const w = new ByteWriter(HEADER_BYTES + body.length);
      writeHeader(w, MessageType.CONTROL, message.header);
      w.raw(body);
      return w.bytes;
    }
    case 'PING': {
      const w = new ByteWriter(HEADER_BYTES);
      writeHeader(w, MessageType.PING, message.header);
      return w.bytes;
    }
    case 'PONG': {
      const w = new ByteWriter(HEADER_BYTES + PONG_BODY_BYTES);
      writeHeader(w, MessageType.PONG, message.header);
      writePong(w, message.body);
      return w.bytes;
    }
  }
}

/** Decodes one whole message. Throws `ProtocolError`; never returns a partly valid result. */
export function decodeMessage(bytes: Uint8Array): Message {
  const { type, header } = readHeader(bytes);
  const body = bytes.subarray(HEADER_BYTES);
  switch (type) {
    case 'POSE_UP':
      expectExactly(body, POSE_UP_BODY_BYTES, 'POSE_UP');
      return { type, header, body: readPoseUp(new ByteReader(body)) };
    case 'FRAME':
      return { type, header, body: readFrame(body) };
    case 'CONTROL':
      return { type, header, body: decodeControl(body) };
    case 'PING':
      expectExactly(body, 0, 'PING');
      return { type, header };
    case 'PONG':
      expectExactly(body, PONG_BODY_BYTES, 'PONG');
      return { type, header, body: readPong(new ByteReader(body)) };
  }
}

function expectExactly(body: Uint8Array, size: number, name: string): void {
  if (body.length < size) {
    throw new ProtocolError('truncated', `${name} body needs ${size} bytes, got ${body.length}`);
  }
  if (body.length > size) {
    throw new ProtocolError(
      'length_mismatch',
      `${name} body is ${body.length} bytes, expected ${size}`,
    );
  }
}
