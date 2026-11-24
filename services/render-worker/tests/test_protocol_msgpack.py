# SPDX-License-Identifier: BSD-3-Clause
"""The in-tree msgpack codec against vectors from the msgpack specification."""

from __future__ import annotations

import random
from typing import Any

import pytest

from render_worker.protocol import ProtocolError, msgpack_min

# (value, bytes) pairs, from the msgpack format specification
VECTORS: list[tuple[Any, str]] = [
    (None, "c0"),
    (False, "c2"),
    (True, "c3"),
    (0, "00"),
    (127, "7f"),
    (128, "cc80"),
    (255, "ccff"),
    (256, "cd0100"),
    (65535, "cdffff"),
    (65536, "ce00010000"),
    (4294967295, "ceffffffff"),
    (4294967296, "cf0000000100000000"),
    (2**64 - 1, "cfffffffffffffffff"),
    (-1, "ff"),
    (-32, "e0"),
    (-33, "d0df"),
    (-128, "d080"),
    (-129, "d1ff7f"),
    (-32768, "d18000"),
    (-32769, "d2ffff7fff"),
    (-(2**31), "d280000000"),
    (-(2**31) - 1, "d3ffffffff7fffffff"),
    (-(2**63), "d38000000000000000"),
    (1.5, "cb3ff8000000000000"),
    ("", "a0"),
    ("a", "a161"),
    ("x" * 31, "bf" + "78" * 31),
    ("x" * 32, "d920" + "78" * 32),
    ("x" * 256, "da0100" + "78" * 256),
    ("é", "a2c3a9"),
    (b"", "c400"),
    (b"\x01\x02", "c4020102"),
    (b"\x00" * 256, "c50100" + "00" * 256),
    ([], "90"),
    ([1, 2, 3], "93010203"),
    (list(range(16)), "dc0010" + "".join(f"{i:02x}" for i in range(16))),
    ({}, "80"),
    ({"a": 1}, "81a161" + "01"),
    ({"op": "keyframe.req"}, "81a26f70ac6b65796672616d652e726571"),
]


@pytest.mark.parametrize(("value", "expected"), VECTORS, ids=lambda v: str(v)[:24])
def test_encodes_to_the_specified_bytes_and_back(value: Any, expected: str) -> None:
    assert msgpack_min.encode(value).hex() == expected
    assert msgpack_min.decode(bytes.fromhex(expected)) == value


def test_decodes_forms_the_encoder_never_writes() -> None:
    assert msgpack_min.decode(bytes.fromhex("ca3fc00000")) == 1.5  # float32
    assert msgpack_min.decode(bytes.fromhex("cd0001")) == 1  # a wider int than needed
    assert msgpack_min.decode(bytes.fromhex("d9026162")) == "ab"  # str8 for a short string


@pytest.mark.parametrize(
    "hex_data",
    [
        "",  # nothing
        "c1",  # the byte msgpack never uses
        "cd01",  # uint16 cut short
        "a2c3",  # string cut short
        "81a161",  # map with a key and no value
        "c0c0",  # trailing byte
        "81c0c0",  # non-string key
        "a1ff",  # not UTF-8
        "c7010000",  # ext type: unsupported
    ],
)
def test_rejects_malformed_input(hex_data: str) -> None:
    with pytest.raises(ProtocolError) as raised:
        msgpack_min.decode(bytes.fromhex(hex_data))
    assert raised.value.code == "invalid_field"


def test_rejects_values_it_cannot_encode() -> None:
    for bad in (2**64, -(2**63) - 1, object(), {1: 2}):
        with pytest.raises(ProtocolError):
            msgpack_min.encode(bad)


def test_deep_nesting_is_refused_not_crashed() -> None:
    value: Any = 1
    for _ in range(40):
        value = [value]
    with pytest.raises(ProtocolError):
        msgpack_min.encode(value)
    with pytest.raises(ProtocolError):
        msgpack_min.decode(b"\x91" * 40 + b"\x01")


def test_random_round_trips() -> None:
    rng = random.Random(20261124)

    def make(depth: int) -> Any:
        kind = rng.randrange(8 if depth < 3 else 6)
        if kind == 0:
            return None
        if kind == 1:
            return rng.random() < 0.5
        if kind == 2:
            return rng.randrange(-(2**63), 2**64)
        if kind == 3:
            return rng.uniform(-1e6, 1e6)
        if kind == 4:
            return "".join(chr(rng.randrange(32, 0x2FF)) for _ in range(rng.randrange(0, 40)))
        if kind == 5:
            return bytes(rng.randrange(256) for _ in range(rng.randrange(0, 40)))
        if kind == 6:
            return [make(depth + 1) for _ in range(rng.randrange(0, 5))]
        return {f"k{i}": make(depth + 1) for i in range(rng.randrange(0, 5))}

    for _ in range(300):
        value = make(0)
        assert msgpack_min.decode(msgpack_min.encode(value)) == value
