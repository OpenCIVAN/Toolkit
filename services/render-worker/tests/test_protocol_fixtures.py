# SPDX-License-Identifier: BSD-3-Clause
"""Contract tests: the Python codec against the fixtures the TypeScript codec wrote.

For every valid fixture, decoding the `.bin` must give the `.json` message, and encoding the
`.json` message must give the identical `.bin`. Together with the TypeScript tests over the same
files, that proves each language decodes what the other encodes. The invalid cases must be rejected
with the same error code in both languages.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from protocol_json import message_from_json, message_to_json

from render_worker.protocol import (
    PROTOCOL_VERSION,
    ProtocolError,
    decode_message,
    encode_message,
)

FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "protocol" / "fixtures" / "v1"
MANIFEST: dict[str, Any] = json.loads((FIXTURES / "manifest.json").read_text(encoding="utf-8"))
VALID: list[str] = MANIFEST["valid"]
INVALID: list[dict[str, str]] = json.loads((FIXTURES / "invalid.json").read_text(encoding="utf-8"))[
    "cases"
]


def test_fixtures_are_where_the_tests_expect_them() -> None:
    assert FIXTURES.is_dir(), f"{FIXTURES} not found: the contract tests need the whole repository"
    assert len(VALID) >= 12 and len(INVALID) >= 20


def test_protocol_version_matches_the_typescript_package() -> None:
    assert MANIFEST["protocolVersion"] == PROTOCOL_VERSION


@pytest.mark.parametrize("name", VALID)
def test_decodes_what_typescript_encoded(name: str) -> None:
    binary = (FIXTURES / f"{name}.bin").read_bytes()
    expected = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))["message"]
    assert message_to_json(decode_message(binary)) == expected


@pytest.mark.parametrize("name", VALID)
def test_encodes_to_the_bytes_typescript_wrote(name: str) -> None:
    binary = (FIXTURES / f"{name}.bin").read_bytes()
    fixture = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))["message"]
    assert encode_message(message_from_json(fixture)).hex() == binary.hex()


@pytest.mark.parametrize("case", INVALID, ids=lambda c: c["name"])
def test_rejects_invalid_input_with_the_same_code_as_typescript(case: dict[str, str]) -> None:
    with pytest.raises(ProtocolError) as raised:
        decode_message(bytes.fromhex(case["hex"]))
    assert raised.value.code == case["error"], case["description"]


def test_manifest_sizes_match_the_constants() -> None:
    from render_worker.protocol import constants

    assert MANIFEST["headerBytes"] == constants.HEADER_BYTES
    assert MANIFEST["poseUpBodyBytes"] == constants.POSE_UP_BODY_BYTES
    assert MANIFEST["frameFixedBytes"] == constants.FRAME_FIXED_BYTES
    assert MANIFEST["layerBytes"] == constants.LAYER_BYTES
    assert MANIFEST["pongBodyBytes"] == constants.PONG_BODY_BYTES
    assert int(MANIFEST["magic"], 16) == constants.MAGIC
