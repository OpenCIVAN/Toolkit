# SPDX-License-Identifier: BSD-3-Clause
"""Encode and decode media-channel messages. Mirrors `packages/protocol/src/message.ts`.

`decode_message` raises `ProtocolError` and never returns a partly valid result. All layouts are the
ones in Schema §5; the fixtures in `packages/protocol/fixtures/v1` hold both codecs to the same
bytes.
"""

from __future__ import annotations

import struct
from typing import Any

from render_worker.protocol.constants import (
    FRAME_FIXED_BYTES,
    HEADER_BYTES,
    LAYER_BYTES,
    MAGIC,
    MAX_LAYERS,
    MESSAGE_TYPE_NAMES,
    MESSAGE_TYPES,
    PONG_BODY_BYTES,
    POSE_UP_BODY_BYTES,
    PROTOCOL_VERSION,
)
from render_worker.protocol.control import decode_control, encode_control
from render_worker.protocol.errors import ProtocolError
from render_worker.protocol.messages import (
    Control,
    DepthInfo,
    Fov,
    Frame,
    FrameFlags,
    Header,
    Layer,
    Message,
    Pong,
    PoseUp,
    PoseUpFlags,
    Viewport,
)

_HEADER = struct.Struct("<HBBId")
_POSE_UP = struct.Struct("<3f4f3f4f2f4fHHQIH6x")
_FRAME = struct.Struct("<HBBQQ3f4f16f2f4dIHHB3xIB3x")
_LAYER = struct.Struct("<4Hff")
_PONG = struct.Struct("<dd")

assert _HEADER.size == HEADER_BYTES
assert _POSE_UP.size == POSE_UP_BODY_BYTES
assert _FRAME.size == FRAME_FIXED_BYTES
assert _LAYER.size == LAYER_BYTES
assert _PONG.size == PONG_BODY_BYTES

# bit positions (Schema §5.2 and §5.3); unknown bits are ignored on read and zero on write
_POSE_PEEK_ACTIVE, _POSE_REQUEST_KEYFRAME, _POSE_DESKTOP = 1 << 0, 1 << 1, 1 << 2
_FRAME_KEYFRAME, _FRAME_PEEK_STREAM, _FRAME_MERGE_PREVIEW = 1 << 0, 1 << 1, 1 << 2


def _pack(fmt: struct.Struct, *values: Any) -> bytes:
    try:
        return fmt.pack(*values)
    except (struct.error, OverflowError) as error:
        raise ProtocolError("invalid_field", f"a field is out of range: {error}") from None


def encode_message(message: Message) -> bytes:
    type_code = MESSAGE_TYPES.get(message.type)
    if type_code is None:
        raise ProtocolError("unknown_type", f"message type {message.type!r}")
    head = _pack(
        _HEADER, MAGIC, PROTOCOL_VERSION, type_code, message.header.seq, message.header.t_send_ms
    )
    body = message.body
    if message.type == "PING":
        return head
    if message.type == "POSE_UP" and isinstance(body, PoseUp):
        return head + _encode_pose_up(body)
    if message.type == "FRAME" and isinstance(body, Frame):
        return head + _encode_frame(body)
    if message.type == "CONTROL" and isinstance(body, Control):
        return head + encode_control(body)
    if message.type == "PONG" and isinstance(body, Pong):
        return head + _pack(_PONG, body.ping_t_send_ms, body.t_recv_ms)
    raise ProtocolError("invalid_field", f"{message.type} needs a matching body")


def _encode_pose_up(p: PoseUp) -> bytes:
    flags = (
        (_POSE_PEEK_ACTIVE if p.flags.peek_active else 0)
        | (_POSE_REQUEST_KEYFRAME if p.flags.request_keyframe else 0)
        | (_POSE_DESKTOP if p.flags.desktop else 0)
    )
    return _pack(
        _POSE_UP,
        *p.head_pos_session,
        *p.head_quat_session,
        *p.predicted_head_pos_session,
        *p.predicted_head_quat_session,
        p.prediction_dt_ms,
        p.ipd_meters,
        p.fov_rad.left,
        p.fov_rad.right,
        p.fov_rad.up,
        p.fov_rad.down,
        p.viewport_px.width,
        p.viewport_px.height,
        p.spec_hash,
        flags,
        p.peek_target_cluster_id,
    )


def _encode_frame(f: Frame) -> bytes:
    if f.tier not in (0, 1, 2):
        raise ProtocolError("invalid_field", "tier must be 0, 1 or 2")
    if f.depth.encoding not in (0, 1, 2):
        raise ProtocolError("invalid_field", "depth.encoding must be 0, 1 or 2")
    if len(f.layers) > MAX_LAYERS:
        raise ProtocolError("invalid_field", f"at most {MAX_LAYERS} layers")
    if len(f.proj_column_major) != 16:
        raise ProtocolError("invalid_field", "proj_column_major needs 16 numbers")
    flags = (
        (_FRAME_KEYFRAME if f.flags.keyframe else 0)
        | (_FRAME_PEEK_STREAM if f.flags.peek_stream else 0)
        | (_FRAME_MERGE_PREVIEW if f.flags.merge_preview else 0)
    )
    fixed = _pack(
        _FRAME,
        f.cluster_id,
        f.tier,
        flags,
        f.spec_hash,
        f.doc_seq,
        *f.cam_pos_session,
        *f.cam_quat_session,
        *f.proj_column_major,
        f.near,
        f.far,
        f.t_pose_recv_ms,
        f.t_render_start_ms,
        f.t_render_end_ms,
        f.t_encode_end_ms,
        len(f.color_chunk),
        f.depth.width,
        f.depth.height,
        f.depth.encoding,
        len(f.depth_chunk),
        len(f.layers),
    )
    layers = b"".join(
        _pack(_LAYER, *layer.atlas_rect, layer.z_near, layer.z_far) for layer in f.layers
    )
    return fixed + layers + f.color_chunk + f.depth_chunk


def decode_message(data: bytes) -> Message:
    if len(data) < HEADER_BYTES:
        raise ProtocolError("truncated", f"need {HEADER_BYTES} header bytes, got {len(data)}")
    magic, version, type_code, seq, t_send_ms = _HEADER.unpack_from(data)
    if magic != MAGIC:
        raise ProtocolError("bad_magic", f"magic 0x{magic:x} is not 0x{MAGIC:x}")
    if version != PROTOCOL_VERSION:
        raise ProtocolError(
            "unsupported_version", f"version {version}, this build speaks {PROTOCOL_VERSION}"
        )
    type_name = MESSAGE_TYPE_NAMES.get(type_code)
    if type_name is None:
        raise ProtocolError("unknown_type", f"message type {type_code}")
    header = Header(seq, t_send_ms)
    body = data[HEADER_BYTES:]
    if type_name == "POSE_UP":
        _expect_exactly(body, POSE_UP_BODY_BYTES, "POSE_UP")
        return Message(type_name, header, _decode_pose_up(body))
    if type_name == "FRAME":
        return Message(type_name, header, _decode_frame(body))
    if type_name == "CONTROL":
        return Message(type_name, header, decode_control(body))
    if type_name == "PING":
        _expect_exactly(body, 0, "PING")
        return Message(type_name, header)
    _expect_exactly(body, PONG_BODY_BYTES, "PONG")
    ping_t_send_ms, t_recv_ms = _PONG.unpack(body)
    return Message(type_name, header, Pong(ping_t_send_ms, t_recv_ms))


def _expect_exactly(body: bytes, size: int, name: str) -> None:
    if len(body) < size:
        raise ProtocolError("truncated", f"{name} body needs {size} bytes, got {len(body)}")
    if len(body) > size:
        raise ProtocolError("length_mismatch", f"{name} body is {len(body)} bytes, expected {size}")


def _decode_pose_up(body: bytes) -> PoseUp:
    v = _POSE_UP.unpack(body)
    flags = v[23]
    return PoseUp(
        head_pos_session=(v[0], v[1], v[2]),
        head_quat_session=(v[3], v[4], v[5], v[6]),
        predicted_head_pos_session=(v[7], v[8], v[9]),
        predicted_head_quat_session=(v[10], v[11], v[12], v[13]),
        prediction_dt_ms=v[14],
        ipd_meters=v[15],
        fov_rad=Fov(v[16], v[17], v[18], v[19]),
        viewport_px=Viewport(v[20], v[21]),
        spec_hash=v[22],
        flags=PoseUpFlags(
            peek_active=bool(flags & _POSE_PEEK_ACTIVE),
            request_keyframe=bool(flags & _POSE_REQUEST_KEYFRAME),
            desktop=bool(flags & _POSE_DESKTOP),
        ),
        peek_target_cluster_id=v[24],
    )


def _decode_frame(body: bytes) -> Frame:
    if len(body) < FRAME_FIXED_BYTES:
        raise ProtocolError("truncated", f"FRAME needs {FRAME_FIXED_BYTES} bytes, got {len(body)}")
    v = _FRAME.unpack_from(body)
    tier, flags = v[1], v[2]
    if tier > 2:
        raise ProtocolError("invalid_field", f"tier {tier}")
    color_len, depth_enc, depth_len, layer_count = v[34], v[37], v[38], v[39]
    if depth_enc > 2:
        raise ProtocolError("invalid_field", f"depthEnc {depth_enc}")
    if layer_count > MAX_LAYERS:
        raise ProtocolError("invalid_field", f"layerCount {layer_count} exceeds {MAX_LAYERS}")
    expected = FRAME_FIXED_BYTES + layer_count * LAYER_BYTES + color_len + depth_len
    if len(body) != expected:
        raise ProtocolError(
            "length_mismatch", f"FRAME body is {len(body)} bytes, its fields say {expected}"
        )
    layers = tuple(
        Layer((a, b, c, d), z_near, z_far)
        for a, b, c, d, z_near, z_far in _LAYER.iter_unpack(
            body[FRAME_FIXED_BYTES : FRAME_FIXED_BYTES + layer_count * LAYER_BYTES]
        )
    )
    color_start = FRAME_FIXED_BYTES + layer_count * LAYER_BYTES
    return Frame(
        cluster_id=v[0],
        tier=tier,
        flags=FrameFlags(
            keyframe=bool(flags & _FRAME_KEYFRAME),
            peek_stream=bool(flags & _FRAME_PEEK_STREAM),
            merge_preview=bool(flags & _FRAME_MERGE_PREVIEW),
        ),
        spec_hash=v[3],
        doc_seq=v[4],
        cam_pos_session=(v[5], v[6], v[7]),
        cam_quat_session=(v[8], v[9], v[10], v[11]),
        proj_column_major=tuple(v[12:28]),
        near=v[28],
        far=v[29],
        t_pose_recv_ms=v[30],
        t_render_start_ms=v[31],
        t_render_end_ms=v[32],
        t_encode_end_ms=v[33],
        depth=DepthInfo(width=v[35], height=v[36], encoding=depth_enc),
        layers=layers,
        color_chunk=body[color_start : color_start + color_len],
        depth_chunk=body[color_start + color_len :],
    )
