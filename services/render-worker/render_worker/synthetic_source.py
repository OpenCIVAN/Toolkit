# SPDX-License-Identifier: BSD-3-Clause
"""A frame source that needs no GPU and no ParaView, so the M0.7 loop can be tested anywhere.

The picture depends on the pose (yaw moves the bars, height moves the horizon) so a viewer can
see that the frame answers the pose it sent.
"""

from __future__ import annotations

import math

import numpy as np

from render_worker.loop import Pose


def yaw_of(quat: tuple[float, float, float, float]) -> float:
    """Heading about the y axis, radians, from a unit quaternion (x, y, z, w)."""
    x, y, z, w = quat
    return math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x))


class SyntheticFrameSource:
    def __init__(self, width: int, height: int) -> None:
        self.width = width
        self.height = height
        self._columns = np.arange(width, dtype=np.float32)

    def render(self, pose: Pose) -> memoryview:
        shift = yaw_of(pose.quat) / (2 * math.pi) * self.width * 4
        bars = (((self._columns + shift) // 64) % 2 * 120 + 40).astype(np.uint8)
        frame = np.empty((self.height, self.width, 4), dtype=np.uint8)
        frame[:, :, 0] = bars
        frame[:, :, 1] = 90
        frame[:, :, 2] = 255 - bars
        frame[:, :, 3] = 255
        horizon = int(np.clip(self.height / 2 - (pose.pos[1] - 1.6) * 400, 0, self.height - 1))
        frame[horizon : horizon + 4, :, :3] = 255
        return memoryview(frame)
