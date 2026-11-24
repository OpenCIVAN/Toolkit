# SPDX-License-Identifier: BSD-3-Clause
"""Byte-offset and size pins for the Python codec (Schema §5), and range checks on encode.

These mirror `packages/protocol/src/codec.test.ts`: the layout is pinned by reading raw bytes at the
documented offsets, so a drift in either codec fails a test that does not depend on the other.
"""

from __future__ import annotations

import json
import struct
from dataclasses import replace
from pathlib import Path

import pytest
from protocol_json import message_from_json

from render_worker.protocol import ProtocolError, decode_message, encode_message
from render_worker.protocol.messages import Header, Message, Pong, PoseUp, Viewport

FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "protocol" / "fixtures" / "v1"


def fixture(name: str) -> Message:
    raw = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))["message"]
    return message_from_json(raw)


def u(fmt: str, data: bytes, offset: int) -> object:
    return struct.unpack_from("<" + fmt, data, offset)[0]


def test_header_layout() -> None:
    data = encode_message(fixture("ping"))
    assert len(data) == 16
    assert data[:2] == b"\xa0\xc1"  # 0xC1A0 little-endian on the wire
    assert u("B", data, 2) == 1
    assert u("B", data, 3) == 4
    assert u("I", data, 4) == 7
    assert u("d", data, 8) == 1234.5


def test_pose_up_layout() -> None:
    data = encode_message(fixture("pose_up_desktop_peek"))
    o = 16
    assert len(data) == 16 + 104
    assert [u("f", data, o + i * 4) for i in range(3)] == [-1, 0.5, 2]
    assert u("f", data, o + 28) == -1  # predicted head position
    assert u("f", data, o + 64) == 0.5  # fov left
    assert u("H", data, o + 80) == 1280 and u("H", data, o + 82) == 720
    assert u("Q", data, o + 84) == 0xFFFFFFFFFFFFFFFF
    assert u("I", data, o + 92) == 0b111
    assert u("H", data, o + 96) == 3
    assert data[o + 98 : o + 104] == bytes(6)


def test_pose_up_ignores_reserved_bytes_and_unknown_flag_bits() -> None:
    data = bytearray(encode_message(fixture("pose_up_desktop_peek")))
    data[16 + 98 : 16 + 104] = b"\xff" * 6
    struct.pack_into("<I", data, 16 + 92, 0xFFFFFFF8 | 0b001)
    body = decode_message(bytes(data)).body
    assert isinstance(body, PoseUp)
    flags = body.flags
    assert (flags.peek_active, flags.request_keyframe, flags.desktop) == (True, False, False)


def test_frame_layout() -> None:
    data = encode_message(fixture("frame_t2"))
    o = 16
    assert len(data) == 16 + 172 + 2 * 16 + 10 + 2
    assert u("H", data, o) == 65535
    assert u("B", data, o + 2) == 2 and u("B", data, o + 3) == 0b110
    assert u("Q", data, o + 4) == 0x8000000000000001
    assert u("Q", data, o + 12) == 0xFFFFFFFF
    assert u("f", data, o + 48) == 1.5  # proj[0]
    assert u("f", data, o + 112) == 0.25 and u("f", data, o + 116) == 64
    assert u("d", data, o + 120) == 1030 and u("d", data, o + 144) == 1039.5
    assert u("I", data, o + 152) == 10  # colorLen
    assert u("H", data, o + 156) == 8 and u("H", data, o + 158) == 8
    assert u("B", data, o + 160) == 2  # depthEnc
    assert data[o + 161 : o + 164] == bytes(3)
    assert u("I", data, o + 164) == 2  # depthLen
    assert u("B", data, o + 168) == 2  # layerCount
    assert data[o + 169 : o + 172] == bytes(3)
    assert [u("H", data, o + 172 + 2 * i) for i in range(4)] == [0, 0, 512, 512]
    assert u("f", data, o + 180) == 0.25 and u("f", data, o + 184) == 2.5


def test_pong_layout_and_empty_ping_body() -> None:
    data = encode_message(fixture("pong"))
    assert len(data) == 32
    assert u("d", data, 16) == 1234.5 and u("d", data, 24) == 2300.75
    assert len(encode_message(fixture("ping"))) == 16


@pytest.mark.parametrize("seq", [-1, 2**32], ids=["negative_seq", "seq_too_big"])
def test_header_seq_must_fit_a_u32(seq: int) -> None:
    with pytest.raises(ProtocolError) as raised:
        encode_message(Message("PING", Header(seq, 0.0)))
    assert raised.value.code == "invalid_field"


def test_encode_rejects_values_that_do_not_fit_a_field() -> None:
    pose = fixture("pose_up_vr")
    body = pose.body
    assert isinstance(body, PoseUp)
    too_wide = replace(body, viewport_px=Viewport(70000, 1))
    too_big_hash = replace(body, spec_hash=2**64)
    for bad in (too_wide, too_big_hash):
        with pytest.raises(ProtocolError) as raised:
            encode_message(Message("POSE_UP", pose.header, bad))
        assert raised.value.code == "invalid_field"


def test_encode_rejects_a_message_whose_body_does_not_match_its_type() -> None:
    with pytest.raises(ProtocolError) as raised:
        encode_message(Message("POSE_UP", Header(0, 0.0), Pong(0.0, 0.0)))
    assert raised.value.code == "invalid_field"
    with pytest.raises(ProtocolError) as unknown:
        encode_message(Message("NOPE", Header(0, 0.0)))
    assert unknown.value.code == "unknown_type"
