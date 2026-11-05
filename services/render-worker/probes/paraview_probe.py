# SPDX-License-Identifier: BSD-3-Clause
"""M0.4 probe 1: does pvpython render offscreen on the GPU, and how fast are render and readback?

Run it with the installed ParaView's Python. Nothing is installed or changed on the machine:

    & "C:\\Program Files\\ParaView 6.2.0\\bin\\pvpython.exe" paraview_probe.py

It renders a lit sphere into a hidden (offscreen) window at 512x512 and 1920x1080, prints the
OpenGL renderer string (it must name the NVIDIA GPU; a software renderer means no GPU
rendering), times Render() and the pixel readback into numpy for 100 frames each, saves a PNG
per size and prints one JSON line (PROBE_JSON) to paste back.
"""

from __future__ import annotations

import argparse
import json
import platform
import re
import sys
import time
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1])
)  # finds render_worker without installing

import numpy as np
import vtk
from vtk.util.numpy_support import vtk_to_numpy

from render_worker.stats import summarize

SIZES = ((512, 512), (1920, 1080))
WARMUP_FRAMES = 10
# Renderer strings that mean "the CPU is drawing", not the GPU.
SOFTWARE_MARKERS = (
    "llvmpipe",
    "softpipe",
    "swrast",
    "microsoft basic render",
    "gdi generic",
    "warp",
)


def capabilities(window: vtk.vtkRenderWindow) -> dict[str, str]:
    """OpenGL vendor, renderer and version as VTK reports them (call after the first Render())."""
    text = window.ReportCapabilities()
    found: dict[str, str] = {}
    for key, label in (
        ("vendor", "OpenGL vendor string"),
        ("renderer", "OpenGL renderer string"),
        ("version", "OpenGL version string"),
    ):
        match = re.search(rf"{label}:\s*(.+)", text)
        found[key] = match.group(1).strip() if match else "unknown"
    return found


def build_window(width: int, height: int) -> tuple[vtk.vtkRenderWindow, vtk.vtkRenderer]:
    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0.1, 0.12, 0.16)
    renderer.SetBackgroundAlpha(1.0)  # VTK's default background is transparent
    source = vtk.vtkSphereSource()
    source.SetThetaResolution(128)
    source.SetPhiResolution(128)
    mapper = vtk.vtkPolyDataMapper()
    mapper.SetInputConnection(source.GetOutputPort())
    actor = vtk.vtkActor()
    actor.SetMapper(mapper)
    actor.GetProperty().SetColor(0.3, 0.7, 1.0)
    renderer.AddActor(actor)
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)  # hidden window; nothing appears on screen
    window.SetSize(width, height)
    window.AddRenderer(renderer)
    return window, renderer


def measure(width: int, height: int, frames: int, out_dir: Path) -> dict[str, object]:
    window, renderer = build_window(width, height)
    window.Render()
    caps = capabilities(window)
    renderer_name = caps["renderer"].lower()
    software = any(marker in renderer_name for marker in SOFTWARE_MARKERS)

    grabber = vtk.vtkWindowToImageFilter()
    grabber.SetInput(window)
    grabber.SetInputBufferTypeToRGBA()
    grabber.ReadFrontBufferOff()
    grabber.ShouldRerenderOff()

    camera = renderer.GetActiveCamera()
    render_ms: list[float] = []
    readback_ms: list[float] = []
    pixels = np.zeros(0, dtype=np.uint8)
    for frame in range(frames + WARMUP_FRAMES):
        camera.Azimuth(3)  # the picture changes every frame, so nothing can be cached
        t0 = time.perf_counter()
        window.Render()
        t1 = time.perf_counter()
        grabber.Modified()
        grabber.Update()
        pixels = vtk_to_numpy(grabber.GetOutput().GetPointData().GetScalars())
        t2 = time.perf_counter()
        if frame >= WARMUP_FRAMES:
            render_ms.append((t1 - t0) * 1000)
            readback_ms.append((t2 - t1) * 1000)

    image = grabber.GetOutput()
    rgba = pixels.reshape(height, width, 4)
    # a picture that is all one colour means the readback did not capture the rendering
    blank = bool((rgba == rgba[0, 0]).all())
    png = out_dir / f"probe-{width}x{height}.png"
    writer = vtk.vtkPNGWriter()
    writer.SetFileName(str(png))
    writer.SetInputData(image)
    writer.Write()

    return {
        "size": f"{width}x{height}",
        "opengl": caps,
        "software_renderer": software,
        "blank_image": blank,
        "render_ms": summarize(render_ms),
        "readback_ms": summarize(readback_ms),
        "png": str(png),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--frames", type=int, default=100, help="timed frames per size")
    parser.add_argument("--out", type=Path, default=Path("probe-out"), help="where PNGs go")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    print(f"python   : {sys.version.split()[0]} ({sys.executable})")
    print(f"platform : {platform.platform()}")
    print(f"vtk      : {vtk.vtkVersion.GetVTKVersion()}")
    print(f"numpy    : {np.__version__}")

    results = [measure(w, h, args.frames, args.out) for w, h in SIZES]
    for r in results:
        print(f"\n=== {r['size']} ===")
        print(f"OpenGL renderer : {r['opengl']['renderer']}")  # type: ignore[index]
        print(f"OpenGL version  : {r['opengl']['version']}")  # type: ignore[index]
        print(f"software render : {r['software_renderer']}   blank image: {r['blank_image']}")
        print(f"Render()  ms    : {r['render_ms']}")
        print(f"readback  ms    : {r['readback_ms']}  (includes waiting for the GPU)")
        print(f"picture         : {r['png']}")

    print("\nPROBE_JSON " + json.dumps({"probe": "paraview", "results": results}))
    on_gpu = all(not r["software_renderer"] and not r["blank_image"] for r in results)
    print("\nVERDICT: " + ("offscreen GPU rendering works" if on_gpu else "CHECK THE LINES ABOVE"))
    return 0 if on_gpu else 1


if __name__ == "__main__":
    raise SystemExit(main())
