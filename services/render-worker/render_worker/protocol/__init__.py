# SPDX-License-Identifier: BSD-3-Clause
"""The media-channel protocol (M1.1): a stdlib-only mirror of `packages/protocol`.

Both implementations are held to the same bytes by the fixtures in
`packages/protocol/fixtures/v1`. Wire changes happen in `packages/protocol` first (Dev Rules §5).
"""

from render_worker.protocol.codec import decode_message, encode_message
from render_worker.protocol.constants import PROTOCOL_VERSION
from render_worker.protocol.control import CONTROL_DIRECTION
from render_worker.protocol.errors import ProtocolError, ProtocolErrorCode
from render_worker.protocol.messages import (
    Control,
    Frame,
    Header,
    Layer,
    Message,
    Pong,
    PoseUp,
)

__all__ = [
    "CONTROL_DIRECTION",
    "PROTOCOL_VERSION",
    "Control",
    "Frame",
    "Header",
    "Layer",
    "Message",
    "Pong",
    "PoseUp",
    "ProtocolError",
    "ProtocolErrorCode",
    "decode_message",
    "encode_message",
]
