# SPDX-License-Identifier: BSD-3-Clause
"""CONTROL bodies (Schema §5.4): one msgpack map whose `op` picks the shape.

Unknown ops and unknown keys are rejected, like the zod schemas in `packages/protocol`. Keys are
written in a fixed order so equal messages have equal bytes in both languages.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from render_worker.protocol import msgpack_min
from render_worker.protocol.errors import ProtocolError
from render_worker.protocol.messages import Control


def _invalid(message: str) -> ProtocolError:
    return ProtocolError("invalid_field", f"CONTROL: {message}")


def _u16(v: object) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 0xFFFF


def _tier(v: object) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v in (0, 1, 2)


def _str(v: object) -> bool:
    return isinstance(v, str)


def _str_list(v: object) -> bool:
    return isinstance(v, list) and all(isinstance(x, str) for x in v)


def _bytes(v: object) -> bool:
    return isinstance(v, bytes)


# op -> ordered (key, validator, required); `op` itself is implied and always first
_SPECS: dict[str, tuple[tuple[str, Callable[[object], bool], bool], ...]] = {
    "cluster.assign": (
        ("clusterId", _u16, True),
        ("tier", _tier, True),
        ("members", _str_list, True),
    ),
    "tier.set": (("tier", _tier, True), ("reason", _str, True)),
    "keyframe.req": (),
    "peek.sub": (("targetUserId", _str, True),),
    "peek.unsub": (("targetUserId", _str, True),),
    "decoder.config": (
        ("codec", _str, True),
        ("width", _u16, True),
        ("height", _u16, True),
        ("description", _bytes, False),
    ),
    "error": (("code", _str, True), ("message", _str, True)),
}

# who sends each op: W = render worker, C = client
CONTROL_DIRECTION: dict[str, str] = {
    "cluster.assign": "W→C",
    "tier.set": "W→C",
    "keyframe.req": "C→W",
    "peek.sub": "C→W",
    "peek.unsub": "C→W",
    "decoder.config": "W→C",
    "error": "W→C",
}


def validate_control(raw: object) -> Control:
    """Checks a decoded map and returns it as a `Control`; raises `invalid_field` otherwise."""
    if not isinstance(raw, dict):
        raise _invalid("body is not a map")
    op = raw.get("op")
    if not isinstance(op, str) or op not in _SPECS:
        raise _invalid(f"unknown op {op!r}")
    spec = _SPECS[op]
    allowed = {"op", *(key for key, _, _ in spec)}
    extra = set(raw) - allowed
    if extra:
        raise _invalid(f"{op}: unknown key(s) {sorted(extra)}")
    fields: dict[str, Any] = {}
    for key, check, required in spec:
        if key not in raw:
            if required:
                raise _invalid(f"{op}: missing {key}")
            continue
        if not check(raw[key]):
            raise _invalid(f"{op}: invalid {key}")
        fields[key] = raw[key]
    return Control(op, fields)


def encode_control(control: Control) -> bytes:
    validate_control({"op": control.op, **control.fields})
    ordered: dict[str, Any] = {"op": control.op}
    for key, _, _ in _SPECS[control.op]:
        if key in control.fields:
            ordered[key] = control.fields[key]
    return msgpack_min.encode(ordered)


def decode_control(body: bytes) -> Control:
    try:
        raw = msgpack_min.decode(body)
    except ProtocolError as error:
        raise _invalid(error.message) from None
    return validate_control(raw)
