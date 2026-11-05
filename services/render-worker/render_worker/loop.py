# SPDX-License-Identifier: BSD-3-Clause
"""M0.7 throwaway end-to-end loop: pose in, rendered + encoded frame out.

NOT the real media protocol (that is `packages/protocol`, M1.1). The messages here exist only so
the Quest can measure content latency; they are deleted or replaced after the P0 gate.

Wire format, renderer -> bridge (stdout) and bridge -> client (one WebSocket binary message):

    header (28 bytes, big endian):
        u32 poseId          the pose this frame answers
        f32 poseWaitMs      pose arrived at the renderer -> render started (queueing)
        f32 renderMs        render + readback
        f32 encodeMs        frame written to the encoder -> encoded unit complete
        f32 serverMs        pose arrived at the renderer -> encoded unit complete
        u32 flags           bit 0: key frame
        f32 reserved
    payload: one Annex B access unit

Client -> renderer: one JSON line per pose, {"poseId": n, "pos": [x, y, z], "quat": [x, y, z, w]}
in world metres, WebXR conventions (right-handed, y up, -z forward).

Frame times are durations measured inside the renderer; no clock is shared with the headset.
"""

from __future__ import annotations

import json
import struct
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import BinaryIO, Protocol

from render_worker.encode import AccessUnitSplitter, FfmpegEncoder

HEADER = struct.Struct(">IffffIf")
FLAG_KEY = 1
_NAL_IDR = 5


@dataclass(frozen=True)
class Pose:
    pose_id: int
    pos: tuple[float, float, float]
    quat: tuple[float, float, float, float]
    received_at: float  # time.perf_counter() when it reached the renderer


def parse_pose(line: str, received_at: float) -> Pose:
    data = json.loads(line)
    pos = data["pos"]
    quat = data["quat"]
    if len(pos) != 3 or len(quat) != 4:
        raise ValueError("pose needs pos[3] and quat[4]")
    return Pose(
        int(data["poseId"]),
        (float(pos[0]), float(pos[1]), float(pos[2])),
        (float(quat[0]), float(quat[1]), float(quat[2]), float(quat[3])),
        received_at,
    )


class FrameSource(Protocol):
    """Renders a top-row-first RGBA frame (width * height * 4 bytes) for a pose."""

    width: int
    height: int

    def render(self, pose: Pose) -> bytes | memoryview: ...


class PoseMailbox:
    """Holds only the newest pose: a renderer that falls behind skips stale poses."""

    def __init__(self) -> None:
        self._pose: Pose | None = None
        self._cond = threading.Condition()
        self.skipped = 0

    def put(self, pose: Pose) -> None:
        with self._cond:
            if self._pose is not None:
                self.skipped += 1
            self._pose = pose
            self._cond.notify()

    def take(self, timeout: float | None = None) -> Pose | None:
        with self._cond:
            if self._pose is None:
                self._cond.wait(timeout)
            pose, self._pose = self._pose, None
            return pose


def pack_message(
    pose_id: int,
    pose_wait_ms: float,
    render_ms: float,
    encode_ms: float,
    server_ms: float,
    unit: bytes,
) -> bytes:
    key = FLAG_KEY if has_idr(unit) else 0
    return HEADER.pack(pose_id, pose_wait_ms, render_ms, encode_ms, server_ms, key, 0.0) + unit


def unpack_header(message: bytes) -> dict[str, float | int | bool]:
    pose_id, wait, render, encode, server, flags, _ = HEADER.unpack_from(message)
    return {
        "poseId": pose_id,
        "poseWaitMs": wait,
        "renderMs": render,
        "encodeMs": encode,
        "serverMs": server,
        "key": bool(flags & FLAG_KEY),
    }


def has_idr(unit: bytes) -> bool:
    """True if the access unit contains an IDR slice (NAL type 5)."""
    pos = unit.find(b"\x00\x00\x01")
    while pos != -1 and pos + 3 < len(unit):
        if unit[pos + 3] & 0x1F == _NAL_IDR:
            return True
        pos = unit.find(b"\x00\x00\x01", pos + 3)
    return False


@dataclass
class _InFlight:
    pose: Pose
    render_started: float
    written_at: float
    render_ms: float


class LoopServer:
    """Renders the newest pose, encodes it, and emits one framed message per frame."""

    def __init__(
        self,
        source: FrameSource,
        encoder: FfmpegEncoder,
        mailbox: PoseMailbox,
        emit: Callable[[bytes], None],
    ) -> None:
        self.source = source
        self.encoder = encoder
        self.mailbox = mailbox
        self.emit = emit
        self.frames_sent = 0
        self._inflight: deque[_InFlight] = deque()
        self._splitter = AccessUnitSplitter()
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._flusher: threading.Thread | None = None

    def _on_units(self, units: list[bytes], now: float) -> None:
        for unit in units:
            with self._lock:
                if not self._inflight:
                    continue  # a stray unit (should not happen with one unit per frame)
                f = self._inflight.popleft()
            encode_ms = (now - f.written_at) * 1000
            server_ms = (now - f.pose.received_at) * 1000
            wait_ms = (f.render_started - f.pose.received_at) * 1000
            self.emit(
                pack_message(f.pose.pose_id, wait_ms, f.render_ms, encode_ms, server_ms, unit)
            )
            self.frames_sent += 1

    def on_encoder_bytes(self, chunk: bytes) -> None:
        now = time.perf_counter()
        self._on_units(self._splitter.feed(chunk, now), now)

    def _flush_loop(self) -> None:
        while not self._stop.is_set():
            time.sleep(0.0005)
            now = time.perf_counter()
            self._on_units(self._splitter.poll(now), now)

    def start(self) -> None:
        self.encoder.on_bytes = self.on_encoder_bytes
        self.encoder.keep_output = False  # a live stream is not kept in memory
        self.encoder.start()
        self._flusher = threading.Thread(target=self._flush_loop, daemon=True)
        self._flusher.start()

    def render_one(self, timeout: float | None = 0.5) -> bool:
        """Renders and encodes the newest pose if there is one. Returns True if a frame was sent."""
        pose = self.mailbox.take(timeout)
        if pose is None:
            return False
        started = time.perf_counter()
        frame = self.source.render(pose)
        written = time.perf_counter()
        with self._lock:
            self._inflight.append(_InFlight(pose, started, written, (written - started) * 1000))
        self.encoder.write(frame)
        return True

    def stop(self) -> None:
        self._stop.set()
        if self._flusher is not None:
            self._flusher.join(timeout=1)
        self.encoder.close()


def read_poses(stream: BinaryIO, mailbox: PoseMailbox) -> None:
    """Thread body: JSON lines from `stream` into the mailbox; bad lines are skipped."""
    for raw in stream:
        line = raw.decode("utf-8", "replace").strip()
        if not line:
            continue
        try:
            mailbox.put(parse_pose(line, time.perf_counter()))
        except (ValueError, KeyError, TypeError):
            continue
