// SPDX-License-Identifier: BSD-3-Clause
import { createHash } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

/**
 * A just-enough RFC 6455 server (no dependency, so the throwaway loop adds nothing to audit):
 * handshake, text and binary messages both ways, ping/pong, close, 7/16/64-bit lengths,
 * fragmented client messages. No extensions, no compression.
 */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface WsConnection {
  send(data: string | Uint8Array): void;
  close(): void;
  /** Bytes queued on the socket but not yet written: a growing value means the client is slow. */
  readonly queuedBytes: number;
  onMessage: (data: Buffer, isText: boolean) => void;
  onClose: () => void;
}

export function encodeFrame(data: string | Uint8Array, opcode?: number): Buffer {
  const isText = typeof data === 'string';
  const payload = isText
    ? Buffer.from(data)
    : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const op = opcode ?? (isText ? 0x1 : 0x2);
  let header: Buffer;
  if (payload.length < 126) {
    header = Buffer.from([0x80 | op, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | op;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | op;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

/** Incremental decoder for client frames (which are always masked). */
export class FrameDecoder {
  private buffer: Buffer = Buffer.alloc(0);
  private fragments: Buffer[] = [];
  private fragmentOpcode = 0;

  private readonly onMessage: (data: Buffer, isText: boolean) => void;
  private readonly onControl: (opcode: number, data: Buffer) => void;

  constructor(
    onMessage: (data: Buffer, isText: boolean) => void,
    onControl: (opcode: number, data: Buffer) => void,
  ) {
    this.onMessage = onMessage;
    this.onControl = onControl;
  }

  push(chunk: Buffer): void {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    for (;;) {
      if (this.buffer.length < 2) return;
      const b0 = this.buffer[0] ?? 0;
      const b1 = this.buffer[1] ?? 0;
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let length = b1 & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        length = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskOffset = offset;
      if (masked) offset += 4;
      if (this.buffer.length < offset + length) return;
      const payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      if (masked) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] = (payload[i] ?? 0) ^ (this.buffer[maskOffset + (i % 4)] ?? 0);
        }
      }
      this.buffer = this.buffer.subarray(offset + length);
      if (opcode >= 0x8) {
        this.onControl(opcode, payload);
        continue;
      }
      if (opcode !== 0) {
        this.fragmentOpcode = opcode;
        this.fragments = [];
      }
      this.fragments.push(payload);
      if (fin) {
        const whole = Buffer.concat(this.fragments);
        this.fragments = [];
        this.onMessage(whole, this.fragmentOpcode === 0x1);
      }
    }
  }
}

export function acceptKey(clientKey: string): string {
  return createHash('sha1')
    .update(clientKey + GUID)
    .digest('base64');
}

/** Attaches WebSocket upgrades to an http server; every accepted socket calls `onConnection`. */
export function attachWebSocketServer(
  server: Server,
  onConnection: (connection: WsConnection) => void,
): void {
  server.on('upgrade', (request: IncomingMessage, socket: Duplex) => {
    const key = request.headers['sec-websocket-key'];
    if (typeof key !== 'string' || request.headers.upgrade?.toLowerCase() !== 'websocket') {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`,
    );
    // Small frames must not wait for more data: this loop is about latency.
    (socket as unknown as { setNoDelay?: (v: boolean) => void }).setNoDelay?.(true);
    let closed = false;
    const connection: WsConnection = {
      send(data) {
        if (!closed) socket.write(encodeFrame(data));
      },
      close() {
        if (closed) return;
        closed = true;
        socket.write(encodeFrame(Buffer.alloc(0), 0x8));
        socket.end();
      },
      get queuedBytes() {
        return socket.writableLength;
      },
      onMessage: () => {},
      onClose: () => {},
    };
    const decoder = new FrameDecoder(
      (data, isText) => connection.onMessage(data, isText),
      (opcode, data) => {
        if (opcode === 0x9) socket.write(encodeFrame(data, 0xa));
        if (opcode === 0x8) connection.close();
      },
    );
    socket.on('data', (chunk: Buffer) => decoder.push(chunk));
    const end = () => {
      if (!closed) {
        closed = true;
      }
      connection.onClose();
    };
    socket.on('close', end);
    socket.on('error', () => socket.destroy());
    onConnection(connection);
  });
}
