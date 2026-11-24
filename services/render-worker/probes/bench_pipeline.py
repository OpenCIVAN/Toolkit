# SPDX-License-Identifier: BSD-3-Clause
"""M0.4 benchmark: ParaView volume render -> readback -> ffmpeg H.264 encode, frame by frame.

Run with the installed ParaView's Python (needs ffmpeg on PATH, or --ffmpeg):

    & "C:\\Program Files\\ParaView 6.2.0\\bin\\pvpython.exe" bench_pipeline.py
    ... bench_pipeline.py --file <512^3 .vti> --encoder nvenc --frames 360

Each frame is rendered while the camera orbits, read back into numpy, flipped to top-row-first
and written to the encoder. Reports the stage times separately (render, readback, flip, write),
the encoder's own latency (write start to the encoded frame arriving back, which includes the
pipe, the RGBA to YUV conversion and the encode) and the end-to-end rate. Writes the stream to a
.h264 file so it can be played and checked. The encoder name is printed with the numbers: software
x264 numbers are never NVENC numbers.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # finds render_worker
sys.path.insert(0, str(Path(__file__).resolve().parent))  # finds volume_probe

import numpy as np
import vtk
from volume_probe import (
    DEFAULT_FILE,
    SOFTWARE_MARKERS,
    build_volume,
    opengl_renderer,
    parse_size,
)
from vtk.util.numpy_support import vtk_to_numpy

from render_worker.encode import EncoderConfig, FfmpegEncoder, NvencEncoder, X264Encoder
from render_worker.stats import summarize

WARMUP_FRAMES = 10


def make_encoder(kind: str, cfg: EncoderConfig) -> FfmpegEncoder:
    return NvencEncoder(cfg) if kind == "nvenc" else X264Encoder(cfg)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE, help="a .vti from make_vti.py")
    parser.add_argument("--size", type=parse_size, default=(1920, 1080))
    parser.add_argument("--frames", type=int, default=360, help="timed frames (360 = 5 s at 72)")
    parser.add_argument("--encoder", choices=("nvenc", "x264"), default="nvenc")
    parser.add_argument("--shading", choices=("on", "off"), default="off")
    parser.add_argument(
        "--step", type=float, default=None, help="ray step in voxels (default: VTK)"
    )
    parser.add_argument("--fps", type=int, default=72, help="frame rate written into the stream")
    parser.add_argument("--bitrate-kbps", type=int, default=20000)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument(
        "--pace-fps",
        type=float,
        default=0.0,
        help="send frames at this rate instead of as fast as possible (0 = unpaced); measures "
        "encoder latency without a queue building up",
    )
    parser.add_argument(
        "--encoder-args",
        default="",
        help='extra ffmpeg encoder options, one quoted string, e.g. "-zerolatency 1"',
    )
    parser.add_argument("--out", type=Path, default=Path("probe-out"))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if not args.file.exists():
        print(f"{args.file} not found. Run make_vti.py first.")
        return 2
    width, height = args.size

    reader = vtk.vtkXMLImageDataReader()
    reader.SetFileName(str(args.file))
    reader.Update()
    dims = reader.GetOutput().GetDimensions()
    print(f"vtk {vtk.vtkVersion.GetVTKVersion()}, numpy {np.__version__}")
    print(f"volume : {args.file.name} {dims}", flush=True)

    volume, _, _ = build_volume(reader, args.step, args.shading == "on")
    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0.05, 0.06, 0.09)
    renderer.SetBackgroundAlpha(1.0)
    renderer.AddVolume(volume)
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)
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

    window.Render()
    grab()  # first frame: data upload and shader build, not timed
    gpu_name = opengl_renderer(window)

    cfg = EncoderConfig(
        width=width,
        height=height,
        fps=args.fps,
        bitrate_kbps=args.bitrate_kbps,
        ffmpeg=args.ffmpeg,
        extra_args=tuple(args.encoder_args.split()),
    )
    encoder = make_encoder(args.encoder, cfg)
    encoder.start()
    camera = renderer.GetActiveCamera()
    render_ms: list[float] = []
    readback_ms: list[float] = []
    flip_ms: list[float] = []
    write_ms: list[float] = []
    frame_ms: list[float] = []
    started = 0.0
    total = args.frames + WARMUP_FRAMES
    print(f"encoding {total} frames ({WARMUP_FRAMES} warm-up) with {encoder.name}...", flush=True)
    interval = 1.0 / args.pace_fps if args.pace_fps > 0 else 0.0
    deadline = time.perf_counter()
    for frame in range(total):
        camera.Azimuth(1.5)
        if interval:
            deadline += interval
            time.sleep(max(0.0, deadline - time.perf_counter()))
        t0 = time.perf_counter()
        window.Render()
        t1 = time.perf_counter()
        pixels = grab()
        t2 = time.perf_counter()
        top_first = np.ascontiguousarray(pixels.reshape(height, width, 4)[::-1])
        t3 = time.perf_counter()
        encoder.write(top_first.data)
        t4 = time.perf_counter()
        if frame == WARMUP_FRAMES:
            started = t0
        if frame >= WARMUP_FRAMES:
            render_ms.append((t1 - t0) * 1000)
            readback_ms.append((t2 - t1) * 1000)
            flip_ms.append((t3 - t2) * 1000)
            write_ms.append((t4 - t3) * 1000)
            frame_ms.append((t4 - t0) * 1000)
    elapsed = time.perf_counter() - started
    stream = encoder.close()
    out_file = args.out / f"bench-{dims[0]}-{width}x{height}-{encoder.name}.h264"
    out_file.write_bytes(stream)
    encode_ms = encoder.latencies_ms()[WARMUP_FRAMES:]

    result = {
        "probe": "bench_pipeline",
        "volume": list(dims),
        "size": f"{width}x{height}",
        "encoder": encoder.name,
        "shading": args.shading,
        "pace_fps": args.pace_fps,
        "encoder_args": args.encoder_args,
        "step_voxels": args.step,
        "renderer": gpu_name,
        "software_renderer": any(m in gpu_name.lower() for m in SOFTWARE_MARKERS),
        "frames": args.frames,
        "render_ms": summarize(render_ms),
        "readback_ms": summarize(readback_ms),
        "flip_ms": summarize(flip_ms),
        "encoder_write_ms": summarize(write_ms),
        "encoder_latency_ms": summarize(encode_ms),
        "frame_ms": summarize(frame_ms),
        "fps_achieved": round(args.frames / elapsed, 1),
        "stream_bytes": len(stream),
        "stream_kbps_at_target_fps": round(len(stream) * 8 / 1000 / (total / args.fps), 0),
        "file": str(out_file),
    }
    print(f"OpenGL renderer   : {gpu_name}")
    print(f"encoder           : {encoder.name}")
    for key in ("render_ms", "readback_ms", "flip_ms", "encoder_write_ms", "encoder_latency_ms"):
        print(f"{key:<18}: {result[key]}")
    print(f"frame_ms (loop)   : {result['frame_ms']}")
    pace = f"paced at {args.pace_fps} fps" if interval else "unpaced"
    print(f"achieved          : {result['fps_achieved']} fps ({pace})")
    print(
        f"stream            : {len(stream)} bytes, about {result['stream_kbps_at_target_fps']} kbps"
    )
    print(f"file              : {out_file}   (play it, then run ffprobe on it)")
    print("\nPROBE_JSON " + json.dumps(result))
    ok = not result["software_renderer"] and len(stream) > 0
    print("\nVERDICT: " + ("pipeline ran" if ok else "CHECK THE LINES ABOVE"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
