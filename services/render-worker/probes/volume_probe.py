# SPDX-License-Identifier: BSD-3-Clause
"""M0.4 probe 4: volume ray casting on the GPU, with the render + readback time per frame.

Needs a .vti from make_vti.py. Run with the installed ParaView's Python:

    & "C:\\Program Files\\ParaView 6.2.0\\bin\\pvpython.exe" volume_probe.py
    ... volume_probe.py --file <path to another .vti>   (for example the 512^3 volume)

For each frame size it renders the volume with ray casting into a hidden window while the
camera orbits, reads the pixels back into numpy, and reports the time of the first frame (data
upload and shader build), then Render() and the readback separately and together. Saves a PNG of
the first frame and prints one PROBE_JSON line. The scene is a plain colour/opacity ramp: this
measures cost, not picture quality.
"""

from __future__ import annotations

import argparse
import json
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

DEFAULT_FILE = (
    Path(__file__).resolve().parents[3]
    / "bench"
    / "datasets"
    / "generated"
    / "marschner-lobb-256.vti"
)
SOFTWARE_MARKERS = (
    "llvmpipe",
    "softpipe",
    "swrast",
    "microsoft basic render",
    "gdi generic",
    "warp",
)
WARMUP_FRAMES = 10
# vtkSmartVolumeMapper render modes
RENDER_MODES = {
    0: "default",
    1: "cpu ray cast (software)",
    2: "gpu ray cast",
    3: "undefined",
    4: "invalid",
}


def parse_size(text: str) -> tuple[int, int]:
    match = re.fullmatch(r"(\d+)x(\d+)", text)
    if not match:
        raise argparse.ArgumentTypeError(f"size must look like 1920x1080, got {text!r}")
    return int(match.group(1)), int(match.group(2))


def parse_step(text: str) -> float | None:
    """A ray sampling distance in voxels, or 'default' for VTK's own choice."""
    if text == "default":
        return None
    try:
        value = float(text)
    except ValueError:
        raise argparse.ArgumentTypeError(
            f"step must be a number or 'default', got {text!r}"
        ) from None
    if value <= 0:
        raise argparse.ArgumentTypeError("step must be positive")
    return value


def opengl_renderer(window: vtk.vtkRenderWindow) -> str:
    match = re.search(r"OpenGL renderer string:\s*(.+)", window.ReportCapabilities())
    return match.group(1).strip() if match else "unknown"


def build_volume(
    reader: vtk.vtkXMLImageDataReader, step: float | None, shading: bool
) -> tuple[vtk.vtkVolume, vtk.vtkAbstractVolumeMapper, tuple[float, float]]:
    """`step`: ray sampling distance in voxels (None = VTK's default). `shading`: lighting.

    With `step=None` this is ParaView's default volume mapper (vtkSmartVolumeMapper). That mapper
    ignores SetSampleDistance on its GPU path (measured: no change in render time at steps 1, 2
    and 4), so a numeric step uses vtkGPUVolumeRayCastMapper directly, where it does take effect.
    """
    low, high = reader.GetOutput().GetScalarRange()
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
    if step is None:
        mapper = vtk.vtkSmartVolumeMapper()
        mapper.SetRequestedRenderModeToGPU()
    else:
        mapper = vtk.vtkGPUVolumeRayCastMapper()
        mapper.SetAutoAdjustSampleDistances(0)
        mapper.SetLockSampleDistanceToInputSpacing(0)
        mapper.SetSampleDistance(step * min(reader.GetOutput().GetSpacing()))
    mapper.SetInputConnection(reader.GetOutputPort())
    volume = vtk.vtkVolume()
    volume.SetMapper(mapper)
    volume.SetProperty(prop)
    return volume, mapper, (low, high)


def measure(
    reader: vtk.vtkXMLImageDataReader,
    width: int,
    height: int,
    frames: int,
    out_dir: Path,
    step: float | None,
    shading: bool,
) -> dict[str, object]:
    volume, mapper, _ = build_volume(reader, step, shading)
    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0.05, 0.06, 0.09)
    renderer.SetBackgroundAlpha(1.0)
    renderer.AddVolume(volume)
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)  # hidden window
    window.SetSize(width, height)
    window.AddRenderer(renderer)
    renderer.ResetCamera()

    grabber = vtk.vtkWindowToImageFilter()
    grabber.SetInput(window)
    grabber.SetInputBufferTypeToRGBA()
    grabber.ReadFrontBufferOff()
    grabber.ShouldRerenderOff()

    def grab() -> np.ndarray:
        grabber.Modified()
        grabber.Update()
        return vtk_to_numpy(grabber.GetOutput().GetPointData().GetScalars())

    t0 = time.perf_counter()
    window.Render()  # uploads the volume to the GPU and builds the shaders
    grab()  # waits until the GPU has finished that first frame
    first_frame_ms = (time.perf_counter() - t0) * 1000
    # vtkGPUVolumeRayCastMapper is GPU-only; the smart mapper reports which path it used
    mode = int(mapper.GetLastUsedRenderMode()) if mapper.IsA("vtkSmartVolumeMapper") else 2
    renderer_name = opengl_renderer(window)
    step_label = "default" if step is None else f"{step:g}"
    png = (
        out_dir / f"volume-{width}x{height}-step{step_label}-{'shaded' if shading else 'flat'}.png"
    )
    writer = vtk.vtkPNGWriter()
    writer.SetFileName(str(png))
    writer.SetInputData(grabber.GetOutput())
    writer.Write()

    camera = renderer.GetActiveCamera()
    render_ms: list[float] = []
    readback_ms: list[float] = []
    total_ms: list[float] = []
    pixels = np.zeros(0, dtype=np.uint8)
    for frame in range(frames + WARMUP_FRAMES):
        camera.Azimuth(2)
        t1 = time.perf_counter()
        window.Render()
        t2 = time.perf_counter()
        pixels = grab()
        t3 = time.perf_counter()
        if frame >= WARMUP_FRAMES:
            render_ms.append((t2 - t1) * 1000)
            readback_ms.append((t3 - t2) * 1000)
            total_ms.append((t3 - t1) * 1000)
    rgba = pixels.reshape(height, width, 4)
    return {
        "size": f"{width}x{height}",
        "mapper": mapper.GetClassName(),
        "step_voxels": step,
        "shading": shading,
        "renderer": renderer_name,
        "software_renderer": any(m in renderer_name.lower() for m in SOFTWARE_MARKERS),
        "volume_mode": RENDER_MODES.get(mode, str(mode)),
        "gpu_ray_cast": mode == 2,
        "blank_image": bool((rgba == rgba[0, 0]).all()),
        "first_frame_ms": round(first_frame_ms, 1),
        "render_ms": summarize(render_ms),
        "readback_ms": summarize(readback_ms),
        "render_plus_readback_ms": summarize(total_ms),
        "png": str(png),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE, help="a .vti from make_vti.py")
    parser.add_argument("--sizes", type=parse_size, nargs="+", default=[(1920, 1080), (2048, 2048)])
    parser.add_argument("--frames", type=int, default=100, help="timed frames per case")
    parser.add_argument(
        "--steps",
        type=parse_step,
        nargs="+",
        default=[None],
        help="ray sampling distance in voxels: numbers, or 'default' for VTK's own (try 1 2 4)",
    )
    parser.add_argument(
        "--shading",
        choices=("on", "off"),
        nargs="+",
        default=["on"],
        help="lighting on the volume; 'on off' measures both",
    )
    parser.add_argument("--out", type=Path, default=Path("probe-out"))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if not args.file.exists():
        print(
            f"{args.file} not found. Run make_vti.py first (add --sizes 256 512 for the big one)."
        )
        return 2

    reader = vtk.vtkXMLImageDataReader()
    reader.SetFileName(str(args.file))
    t0 = time.perf_counter()
    reader.Update()
    load_s = time.perf_counter() - t0
    dims = reader.GetOutput().GetDimensions()
    print(f"vtk {vtk.vtkVersion.GetVTKVersion()}, numpy {np.__version__}")
    print(f"volume : {args.file.name} {dims}, loaded in {load_s:.2f} s", flush=True)

    cases = [
        (w, h, step, shade == "on")
        for w, h in args.sizes
        for step in args.steps
        for shade in args.shading
    ]
    results = []
    for w, h, step, shading in cases:
        label = "default" if step is None else f"{step:g}"
        mode = "on" if shading else "off"
        print(
            f"\nrendering {w}x{h}, step {label}, shading {mode} "
            f"({WARMUP_FRAMES} warm-up + {args.frames} timed frames)...",
            flush=True,
        )
        r = measure(reader, w, h, args.frames, args.out, step, shading)
        results.append(r)
        print(f"=== {r['size']}  step {label}  shading {mode} ===")
        print(f"OpenGL renderer : {r['renderer']}")
        print(f"volume mapper   : {r['mapper']} ({r['volume_mode']})")
        print(f"software GL     : {r['software_renderer']}")
        print(f"first frame ms  : {r['first_frame_ms']}  (data upload + shader build)")
        print(f"Render()  ms    : {r['render_ms']}")
        print(f"readback  ms    : {r['readback_ms']}")
        print(f"render + readback ms : {r['render_plus_readback_ms']}")
        print(f"picture         : {r['png']}   blank: {r['blank_image']}", flush=True)

    print(
        "\nPROBE_JSON "
        + json.dumps(
            {"probe": "volume", "file": args.file.name, "dims": list(dims), "results": results}
        )
    )
    good = all(
        r["gpu_ray_cast"] and not r["software_renderer"] and not r["blank_image"] for r in results
    )
    print("\nVERDICT: " + ("GPU volume rendering works" if good else "CHECK THE LINES ABOVE"))
    return 0 if good else 1


if __name__ == "__main__":
    raise SystemExit(main())
