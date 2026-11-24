# SPDX-License-Identifier: BSD-3-Clause
"""Why a message could not be decoded or encoded.

The codes are the same as in `packages/protocol/src/errors.ts` and `fixtures/v1/invalid.json`, so
both languages reject the same bytes for the same reason.
"""

from __future__ import annotations

from typing import Literal, get_args

ProtocolErrorCode = Literal[
    "truncated",  # fewer bytes than the header or the fixed part of the body need
    "bad_magic",
    "unsupported_version",
    "unknown_type",
    "length_mismatch",  # the byte count does not match what the message says it holds
    "invalid_field",  # out of range, not an allowed enum value, or fails validation
]

ERROR_CODES: tuple[str, ...] = get_args(ProtocolErrorCode)


class ProtocolError(Exception):
    def __init__(self, code: ProtocolErrorCode, message: str) -> None:
        super().__init__(f"{code}: {message}")
        self.code: ProtocolErrorCode = code
        self.message = message
