# SPDX-License-Identifier: BSD-3-Clause
"""Wire protocol constants (Schema §5), the same values as `packages/protocol/src/constants.ts`.

Everything on the wire is little-endian. `PROTOCOL_VERSION` is written into every media header and
bumped on every protocol change, with new fixtures (Dev Rules §5).
"""

from __future__ import annotations

PROTOCOL_VERSION = 1
MAGIC = 0xC1A0

HEADER_BYTES = 16  # magic u16, version u8, type u8, seq u32, tSend f64
POSE_UP_BODY_BYTES = 104  # 98 bytes of fields plus 6 reserved
FRAME_FIXED_BYTES = 172  # before the layers and the two chunks
LAYER_BYTES = 16  # atlasRect 4 x u16, zNear f32, zFar f32
MAX_LAYERS = 16
PONG_BODY_BYTES = 16  # echoed PING send time f64, PING receive time f64

MESSAGE_TYPES: dict[str, int] = {"POSE_UP": 1, "FRAME": 2, "CONTROL": 3, "PING": 4, "PONG": 5}
MESSAGE_TYPE_NAMES: dict[int, str] = {code: name for name, code in MESSAGE_TYPES.items()}
