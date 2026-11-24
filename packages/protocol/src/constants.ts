// SPDX-License-Identifier: BSD-3-Clause
/**
 * Wire protocol constants (Schema §5). Everything is little-endian.
 *
 * `PROTOCOL_VERSION` is written into every media header and bumped on every protocol change, with
 * new fixtures (Dev Rules §5). 1 = the first real protocol (M1.1).
 */
export const PROTOCOL_VERSION = 1;
export const MAGIC = 0xc1a0;

/** Common media header: magic u16, version u8, type u8, seq u32, tSend f64. */
export const HEADER_BYTES = 16;
/** POSE_UP body: 98 bytes of fields plus 6 reserved bytes (Schema §5.2). */
export const POSE_UP_BODY_BYTES = 104;
/** FRAME fixed part, before the layers and the two chunks (Schema §5.3). */
export const FRAME_FIXED_BYTES = 172;
/** One T2 layer: atlasRect 4 x u16, zNear f32, zFar f32. */
export const LAYER_BYTES = 16;
/** Most layers a FRAME may carry (bounds what a decoder will allocate). */
export const MAX_LAYERS = 16;
/** PONG body: the echoed PING send time and the PING receive time, 2 x f64. */
export const PONG_BODY_BYTES = 16;

export const MessageType = {
  POSE_UP: 1,
  FRAME: 2,
  CONTROL: 3,
  PING: 4,
  PONG: 5,
} as const;

export type MessageTypeName = keyof typeof MessageType;

export const MESSAGE_TYPE_NAMES: Readonly<Record<number, MessageTypeName>> = {
  1: 'POSE_UP',
  2: 'FRAME',
  3: 'CONTROL',
  4: 'PING',
  5: 'PONG',
};
