# SPDX-License-Identifier: BSD-3-Clause
"""Volume rendering through ParaView's VTK, offscreen on the GPU (Dev Rules §4: ParaView is only
reached from this package). Runs under the installed ParaView's `pvpython`; `vtk` is imported
lazily so the rest of the worker imports without it (CI has no ParaView).

The camera follows a WebXR pose. The dataset is placed in world space: its centre sits at
`ANCHOR` metres and its longest side is `SIZE_M` metres, so a viewer stepping toward the anchor
gets closer to the data.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np

from render_worker.loop import Pose

ANCHOR = (0.0, 1.6, -1.5)  # world metres: where the dataset's centre appears
SIZE_M = 0.8  # world metres: the dataset's longest side
VIEW_ANGLE_DEG = 60.0  # vertical field of view, shared with the client's quad


def rotate(
    quat: tuple[float, float, float, float], v: tuple[float, float, float]
) -> tuple[float, float, float]:
    """Rotates `v` by the unit quaternion (x, y, z, w)."""
    x, y, z, w = quat
    # v' = v + 2w(q x v) + 2 q x (q x v)
    cx = y * v[2] - z * v[1]
    cy = z * v[0] - x * v[2]
    cz = x * v[1] - y * v[0]
    dx = y * cz - z * cy
    dy = z * cx - x * cz
    dz = x * cy - y * cx
    return (v[0] + 2 * (w * cx + dx), v[1] + 2 * (w * cy + dy), v[2] + 2 * (w * cz + dz))


class VolumeFrameSource:
    def __init__(self, vti: Path, width: int, height: int, shading: bool = False) -> None:
        import vtk
        from vtk.util.numpy_support import vtk_to_numpy

        self.width = width
        self.height = height
        self._vtk = vtk
        self._to_numpy = vtk_to_numpy
        reader = vtk.vtkXMLImageDataReader()
        reader.SetFileName(str(vti))
        reader.Update()
        image = reader.GetOutput()
        bounds = image.GetBounds()
        self._centre = [(bounds[2 * i] + bounds[2 * i + 1]) / 2 for i in range(3)]
        longest = max(bounds[2 * i + 1] - bounds[2 * i] for i in range(3))
        self._scale = SIZE_M / longest  # world metres per data unit
        low, high = image.GetScalarRange()

        colour = vtk.vtkColorTransferFunction()
        colour.AddRGBPoint(low, 0.1, 0.2, 0.8)
        colour.AddRGBPoint(low + 0.5 * (high - low), 0.95, 0.95, 0.9)
        colour.AddRGBPoint(high, 0.9, 0.2, 0.1)
        opacity = vtk.vtkPiecewiseFunction()
        opacity.AddPoint(low, 0.0)
        opacity.AddPoint(low + 0.35 * (high - low), 0.0)
        opacity.AddPoint(low + 0.6 * (high - low), 0.4)
        opacity.AddPoint(high, 0.9)
        prop = vtk.vtkVolumeProperty()
        prop.SetColor(colour)
        prop.SetScalarOpacity(opacity)
        prop.SetInterpolationTypeToLinear()
        prop.SetShade(1 if shading else 0)
        mapper = vtk.vtkSmartVolumeMapper()
        mapper.SetRequestedRenderModeToGPU()
        mapper.SetInputConnection(reader.GetOutputPort())
        volume = vtk.vtkVolume()
        volume.SetMapper(mapper)
        volume.SetProperty(prop)

        self._renderer = vtk.vtkRenderer()
        self._renderer.SetBackground(0.05, 0.06, 0.09)
        self._renderer.SetBackgroundAlpha(1.0)
        self._renderer.AddVolume(volume)
        self._window = vtk.vtkRenderWindow()
        self._window.SetOffScreenRendering(1)
        self._window.SetSize(width, height)
        self._window.AddRenderer(self._renderer)
        self._grabber = vtk.vtkWindowToImageFilter()
        self._grabber.SetInput(self._window)
        self._grabber.SetInputBufferTypeToRGBA()
        self._grabber.ReadFrontBufferOff()
        self._grabber.ShouldRerenderOff()
        cam: Any = self._renderer.GetActiveCamera()
        cam.SetViewAngle(VIEW_ANGLE_DEG)

    def _to_data(self, world: tuple[float, float, float]) -> list[float]:
        return [self._centre[i] + (world[i] - ANCHOR[i]) / self._scale for i in range(3)]

    def render(self, pose: Pose) -> memoryview:
        forward = rotate(pose.quat, (0.0, 0.0, -1.0))
        up = rotate(pose.quat, (0.0, 1.0, 0.0))
        cam: Any = self._renderer.GetActiveCamera()
        cam.SetPosition(*self._to_data(pose.pos))
        cam.SetFocalPoint(
            *self._to_data(
                (pose.pos[0] + forward[0], pose.pos[1] + forward[1], pose.pos[2] + forward[2])
            )
        )
        cam.SetViewUp(*up)
        self._renderer.ResetCameraClippingRange()
        self._window.Render()
        self._grabber.Modified()
        self._grabber.Update()
        pixels = self._to_numpy(self._grabber.GetOutput().GetPointData().GetScalars())
        top_first = np.ascontiguousarray(pixels.reshape(self.height, self.width, 4)[::-1])
        return memoryview(top_first)


def view_height_m(distance_m: float) -> float:
    """World height of the frustum slice at `distance_m` (the client sizes its quad with this)."""
    return 2 * distance_m * math.tan(math.radians(VIEW_ANGLE_DEG) / 2)
