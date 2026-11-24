# SPDX-License-Identifier: BSD-3-Clause
"""A small msgpack codec for CONTROL bodies (standard library only).

The worker runs in ParaView's Python on Windows, where installing packages is awkward, and CONTROL
needs only maps, arrays, strings, integers, floats, booleans, nil and binary. Integers and lengths
use the smallest encoding, the same choice `@msgpack/msgpack` makes, so equal messages have equal
bytes in both languages (the fixtures check this). Extension types are not supported.
"""

from __future__ import annotations

import struct
from typing import Any

from render_worker.protocol.errors import ProtocolError

_MAX_DEPTH = 32


def _fail(message: str) -> ProtocolError:
    return ProtocolError("invalid_field", f"msgpack: {message}")


def encode(value: object) -> bytes:
    out = bytearray()
    _encode(value, out, 0)
    return bytes(out)


def _encode(value: object, out: bytearray, depth: int) -> None:
    if depth > _MAX_DEPTH:
        raise _fail("nested too deeply")
    if value is None:
        out.append(0xC0)
    elif value is True:
        out.append(0xC3)
    elif value is False:
        out.append(0xC2)
    elif isinstance(value, int):
        _encode_int(value, out)
    elif isinstance(value, float):
        out += b"\xcb" + struct.pack(">d", value)
    elif isinstance(value, str):
        data = value.encode("utf-8")
        _encode_length(len(data), out, 0xA0, 31, ((0xD9, ">B"), (0xDA, ">H"), (0xDB, ">I")))
        out += data
    elif isinstance(value, (bytes, bytearray, memoryview)):
        data = bytes(value)
        _encode_length(len(data), out, None, 0, ((0xC4, ">B"), (0xC5, ">H"), (0xC6, ">I")))
        out += data
    elif isinstance(value, (list, tuple)):
        _encode_length(len(value), out, 0x90, 15, ((0xDC, ">H"), (0xDD, ">I")))
        for item in value:
            _encode(item, out, depth + 1)
    elif isinstance(value, dict):
        _encode_length(len(value), out, 0x80, 15, ((0xDE, ">H"), (0xDF, ">I")))
        for key, item in value.items():
            if not isinstance(key, str):
                raise _fail("map keys must be strings")
            _encode(key, out, depth + 1)
            _encode(item, out, depth + 1)
    else:
        raise _fail(f"cannot encode {type(value).__name__}")


def _encode_length(
    n: int,
    out: bytearray,
    fix_base: int | None,
    fix_max: int,
    wide: tuple[tuple[int, str], ...],
) -> None:
    if fix_base is not None and n <= fix_max:
        out.append(fix_base | n)
        return
    for tag, fmt in wide:
        if n < 1 << (8 * struct.calcsize(fmt)):
            out.append(tag)
            out += struct.pack(fmt, n)
            return
    raise _fail("length does not fit in 32 bits")


def _encode_int(v: int, out: bytearray) -> None:
    if v >= 0:
        if v <= 0x7F:
            out.append(v)
        elif v <= 0xFF:
            out += struct.pack(">BB", 0xCC, v)
        elif v <= 0xFFFF:
            out += struct.pack(">BH", 0xCD, v)
        elif v <= 0xFFFFFFFF:
            out += struct.pack(">BI", 0xCE, v)
        elif v <= 0xFFFFFFFFFFFFFFFF:
            out += struct.pack(">BQ", 0xCF, v)
        else:
            raise _fail("integer does not fit in 64 bits")
    elif v >= -0x20:
        out.append(v & 0xFF)
    elif v >= -0x80:
        out += struct.pack(">Bb", 0xD0, v)
    elif v >= -0x8000:
        out += struct.pack(">Bh", 0xD1, v)
    elif v >= -0x80000000:
        out += struct.pack(">Bi", 0xD2, v)
    elif v >= -0x8000000000000000:
        out += struct.pack(">Bq", 0xD3, v)
    else:
        raise _fail("integer does not fit in 64 bits")


def decode(data: bytes) -> Any:
    """Decodes exactly one msgpack value; trailing bytes are an error."""
    value, end = _decode(data, 0, 0)
    if end != len(data):
        raise _fail(f"{len(data) - end} trailing byte(s)")
    return value


def _take(data: bytes, pos: int, n: int) -> tuple[bytes, int]:
    if pos + n > len(data):
        raise _fail("unexpected end of data")
    return data[pos : pos + n], pos + n


def _decode(data: bytes, pos: int, depth: int) -> tuple[Any, int]:
    if depth > _MAX_DEPTH:
        raise _fail("nested too deeply")
    chunk, pos = _take(data, pos, 1)
    tag = chunk[0]
    if tag <= 0x7F:
        return tag, pos
    if tag >= 0xE0:
        return tag - 0x100, pos
    if 0xA0 <= tag <= 0xBF:
        return _decode_str(data, pos, tag & 0x1F)
    if 0x90 <= tag <= 0x9F:
        return _decode_array(data, pos, tag & 0x0F, depth)
    if 0x80 <= tag <= 0x8F:
        return _decode_map(data, pos, tag & 0x0F, depth)
    fixed = {
        0xC0: None,
        0xC2: False,
        0xC3: True,
    }
    if tag in fixed:
        return fixed[tag], pos
    ints = {
        0xCC: ">B", 0xCD: ">H", 0xCE: ">I", 0xCF: ">Q",
        0xD0: ">b", 0xD1: ">h", 0xD2: ">i", 0xD3: ">q",
        0xCA: ">f", 0xCB: ">d",
    }  # fmt: skip
    if tag in ints:
        fmt = ints[tag]
        raw, pos = _take(data, pos, struct.calcsize(fmt))
        return struct.unpack(fmt, raw)[0], pos
    lengths = {
        0xD9: ">B", 0xDA: ">H", 0xDB: ">I",  # str
        0xC4: ">B", 0xC5: ">H", 0xC6: ">I",  # bin
        0xDC: ">H", 0xDD: ">I",  # array
        0xDE: ">H", 0xDF: ">I",  # map
    }  # fmt: skip
    if tag in lengths:
        fmt = lengths[tag]
        raw, pos = _take(data, pos, struct.calcsize(fmt))
        n = struct.unpack(fmt, raw)[0]
        if tag in (0xD9, 0xDA, 0xDB):
            return _decode_str(data, pos, n)
        if tag in (0xC4, 0xC5, 0xC6):
            return _take(data, pos, n)
        if tag in (0xDC, 0xDD):
            return _decode_array(data, pos, n, depth)
        return _decode_map(data, pos, n, depth)
    raise _fail(f"unsupported type byte 0x{tag:02x}")


def _decode_str(data: bytes, pos: int, n: int) -> tuple[str, int]:
    raw, pos = _take(data, pos, n)
    try:
        return raw.decode("utf-8"), pos
    except UnicodeDecodeError:
        raise _fail("string is not valid UTF-8") from None


def _decode_array(data: bytes, pos: int, n: int, depth: int) -> tuple[list[Any], int]:
    items: list[Any] = []
    for _ in range(n):
        item, pos = _decode(data, pos, depth + 1)
        items.append(item)
    return items, pos


def _decode_map(data: bytes, pos: int, n: int, depth: int) -> tuple[dict[Any, Any], int]:
    result: dict[Any, Any] = {}
    for _ in range(n):
        key, pos = _decode(data, pos, depth + 1)
        if not isinstance(key, str):
            raise _fail("map keys must be strings")
        result[key], pos = _decode(data, pos, depth + 1)
    return result, pos
