# SPDX-License-Identifier: BSD-3-Clause
"""Typed messages of the media channel. Field names mirror `packages/protocol` in snake case.

Poses are in session space: metres, right-handed, y up, rotations as unit quaternions (x, y, z, w).
Times are milliseconds on the sender's clock. `spec_hash` and `doc_seq` are unsigned 64-bit ints.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

Vec3 = tuple[float, float, float]
Quat = tuple[float, float, float, float]


@dataclass(frozen=True, slots=True)
class Header:
    seq: int  # per-direction sequence number, u32
    t_send_ms: float  # sender clock, f64


@dataclass(frozen=True, slots=True)
class Fov:
    left: float
    right: float
    up: float
    down: float


@dataclass(frozen=True, slots=True)
class Viewport:
    width: int
    height: int


@dataclass(frozen=True, slots=True)
class PoseUpFlags:
    peek_active: bool
    request_keyframe: bool
    desktop: bool


@dataclass(frozen=True, slots=True)
class PoseUp:
    head_pos_session: Vec3
    head_quat_session: Quat
    predicted_head_pos_session: Vec3
    predicted_head_quat_session: Quat
    prediction_dt_ms: float
    ipd_meters: float
    fov_rad: Fov
    viewport_px: Viewport
    spec_hash: int
    flags: PoseUpFlags
    peek_target_cluster_id: int


@dataclass(frozen=True, slots=True)
class FrameFlags:
    keyframe: bool
    peek_stream: bool
    merge_preview: bool


@dataclass(frozen=True, slots=True)
class DepthInfo:
    width: int
    height: int
    encoding: int  # 0 none, 1 u16 linear + zstd, 2 u16 log + zstd


@dataclass(frozen=True, slots=True)
class Layer:
    atlas_rect: tuple[int, int, int, int]  # x, y, width, height in atlas pixels
    z_near: float
    z_far: float


@dataclass(frozen=True, slots=True)
class Frame:
    cluster_id: int
    tier: int  # 0, 1 or 2
    flags: FrameFlags
    spec_hash: int
    doc_seq: int
    cam_pos_session: Vec3
    cam_quat_session: Quat
    proj_column_major: tuple[float, ...]  # 16 numbers
    near: float
    far: float
    t_pose_recv_ms: float
    t_render_start_ms: float
    t_render_end_ms: float
    t_encode_end_ms: float
    depth: DepthInfo
    layers: tuple[Layer, ...]
    color_chunk: bytes  # one H.264 Annex B access unit
    depth_chunk: bytes  # zstd-compressed u16 grid, or empty


@dataclass(frozen=True, slots=True)
class Pong:
    ping_t_send_ms: float  # the PING's header time, copied unchanged
    t_recv_ms: float  # when the PING arrived, on the ponger's clock


@dataclass(frozen=True, slots=True)
class Control:
    """A CONTROL body: `op` plus its fields, validated (see `control.py`)."""

    op: str
    fields: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class Message:
    type: str  # POSE_UP, FRAME, CONTROL, PING or PONG
    header: Header
    body: PoseUp | Frame | Control | Pong | None = None
