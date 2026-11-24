# SPDX-License-Identifier: BSD-3-Clause
"""M0.7 renderer process: poses in on stdin (JSON lines), framed frames out on stdout.

Started by the bridge (tools/e2e-loop), not by hand. Volume mode needs the installed ParaView's
Python; synthetic mode runs with any Python that has numpy and a local ffmpeg.

    pvpython serve_loop.py --source volume --file <256^3 .vti> --encoder nvenc
    python serve_loop.py --source synthetic --encoder x264
"""

from __future__ import annotations

import argparse
import os
import struct
import sys
import threading
from pathlib import Path
from typing import BinaryIO

sys.path.insert(0, str(Path(__file__).resolve().parent))

from render_worker.encode import EncoderConfig, FfmpegEncoder, NvencEncoder, X264Encoder
from render_worker.loop import FrameSource, LoopServer, PoseMailbox, read_poses
from render_worker.synthetic_source import SyntheticFrameSource


def binary_stdio() -> tuple[BinaryIO, BinaryIO]:
    """stdin and stdout as raw binary streams.

    pvpython replaces `sys.stdout` with a VTK capture object that has no `.buffer`, and on Windows
    the C-level descriptors default to text mode, which would turn every 0x0A byte of a frame into
    0x0D 0x0A. So the descriptors are switched to binary and opened directly.
    """
    if sys.platform == "win32":
        import msvcrt

        msvcrt.setmode(0, os.O_BINARY)
        msvcrt.setmode(1, os.O_BINARY)
    return os.fdopen(0, "rb", closefd=False), os.fdopen(1, "wb", closefd=False)


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--source", choices=("volume", "synthetic"), default="synthetic")
    p.add_argument("--file", type=Path, help="a .vti (volume source)")
    p.add_argument("--width", type=int, default=1280)
    p.add_argument("--height", type=int, default=720)
    p.add_argument("--encoder", choices=("nvenc", "x264"), default="x264")
    p.add_argument("--fps", type=int, default=72)
    p.add_argument("--bitrate-kbps", type=int, default=15000)
    p.add_argument("--shading", choices=("on", "off"), default="off")
    p.add_argument("--ffmpeg", default="ffmpeg")
    args = p.parse_args()

    source: FrameSource
    if args.source == "volume":
        if args.file is None:
            p.error("--file is required for the volume source")
        from render_worker.pipeline.volume import VolumeFrameSource

        source = VolumeFrameSource(args.file, args.width, args.height, args.shading == "on")
    else:
        source = SyntheticFrameSource(args.width, args.height)

    cfg = EncoderConfig(
        args.width, args.height, fps=args.fps, bitrate_kbps=args.bitrate_kbps, ffmpeg=args.ffmpeg
    )
    encoder: FfmpegEncoder = NvencEncoder(cfg) if args.encoder == "nvenc" else X264Encoder(cfg)
    mailbox = PoseMailbox()
    stdin, out = binary_stdio()
    out_lock = threading.Lock()

    def emit(message: bytes) -> None:
        with out_lock:
            out.write(struct.pack(">I", len(message)) + message)
            out.flush()

    server = LoopServer(source, encoder, mailbox, emit)
    server.start()
    threading.Thread(target=read_poses, args=(stdin, mailbox), daemon=True).start()
    print(
        f"ready {args.source} {args.width}x{args.height} {encoder.name}",
        file=sys.stderr,
        flush=True,
    )
    try:
        while True:
            server.render_one(timeout=0.5)
    except (KeyboardInterrupt, BrokenPipeError):
        pass
    finally:
        server.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
