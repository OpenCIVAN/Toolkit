# SPDX-License-Identifier: BSD-3-Clause
"""H.264 encoding through an ffmpeg subprocess (D-030).

Raw RGBA frames go in on stdin; Annex B comes out on stdout, with an access unit delimiter in
front of every frame (`-aud 1`) so the stream can be split the way the browser parser does it.
`NvencEncoder` uses `h264_nvenc`; `X264Encoder` is the software fallback behind the same
interface. Software timings must never be reported as NVENC timings.

Only the standard library is used, so this also runs inside ParaView's bundled Python.
"""

from __future__ import annotations

import shutil
import subprocess
import threading
import time
from bisect import bisect_left
from collections.abc import Callable
from dataclasses import dataclass, replace
from io import BufferedReader
from typing import cast

# 00 00 01 09 is the start of an access unit delimiter NAL unit (nal_unit_type 9)
_AUD = b"\x00\x00\x01\x09"


@dataclass(frozen=True)
class EncoderConfig:
    width: int
    height: int
    fps: int = 72
    bitrate_kbps: int = 20000
    gop: int = 72  # one IDR per second at 72 fps
    ffmpeg: str = "ffmpeg"
    # extra encoder options appended after the defaults (later options win), for experiments
    extra_args: tuple[str, ...] = ()


def aud_offsets(stream: bytes | bytearray) -> list[int]:
    """Byte offsets at which each access unit delimiter's start code begins."""
    offsets = []
    pos = stream.find(_AUD)
    while pos != -1:
        offsets.append(pos - 1 if pos > 0 and stream[pos - 1] == 0 else pos)  # 4-byte start code
        pos = stream.find(_AUD, pos + 1)
    return offsets


def common_args(cfg: EncoderConfig) -> list[str]:
    """Input and output plumbing shared by every encoder."""
    return [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        f"{cfg.width}x{cfg.height}",
        "-r",
        str(cfg.fps),
        "-i",
        "pipe:0",
        "-an",
        "-pix_fmt",
        "yuv420p",
    ]


def nvenc_args(cfg: EncoderConfig) -> list[str]:
    return [
        "-c:v",
        "h264_nvenc",
        "-preset",
        "p4",
        "-tune",
        "ll",
        "-profile:v",
        "high",
        "-bf",
        "0",
        # ffmpeg's NVENC wrapper otherwise holds output back by about three frames (measured:
        # 39 ms per frame at 72 fps, 12 ms with this)
        "-delay",
        "0",
        "-g",
        str(cfg.gop),
        "-b:v",
        f"{cfg.bitrate_kbps}k",
        "-aud",
        "1",
        "-forced-idr",
        "1",
    ]


def x264_args(cfg: EncoderConfig) -> list[str]:
    return [
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-tune",
        "zerolatency",
        "-profile:v",
        "high",
        "-bf",
        "0",
        "-g",
        str(cfg.gop),
        "-b:v",
        f"{cfg.bitrate_kbps}k",
        "-x264-params",
        "aud=1:repeat-headers=1",
    ]


def command(cfg: EncoderConfig, codec_args: list[str]) -> list[str]:
    return [
        cfg.ffmpeg,
        *common_args(cfg),
        *codec_args,
        *cfg.extra_args,
        "-flush_packets",
        "1",
        "-f",
        "h264",
        "pipe:1",
    ]


class FfmpegEncoder:
    """Streams frames to ffmpeg and collects the Annex B output with arrival times."""

    name = "ffmpeg"

    def __init__(self, cfg: EncoderConfig) -> None:
        self.cfg = cfg
        self.frame_bytes = cfg.width * cfg.height * 4
        self.output = bytearray()
        self.keep_output = True  # False for a live stream: only on_bytes sees the data
        # perf_counter() at which each frame's write started / each access unit finished arriving
        self.written_at: list[float] = []
        self._chunk_end: list[int] = []  # stream length after each chunk ...
        self._chunk_at: list[float] = []  # ... and when it arrived
        # called from the reader thread with every chunk of encoder output, if set
        self.on_bytes: Callable[[bytes], None] | None = None
        self._proc: subprocess.Popen[bytes] | None = None
        self._reader: threading.Thread | None = None

    def codec_args(self) -> list[str]:
        raise NotImplementedError

    def start(self) -> None:
        exe = shutil.which(self.cfg.ffmpeg)
        if exe is None:
            raise FileNotFoundError(
                f"ffmpeg not found: {self.cfg.ffmpeg!r} is not on this process's PATH. "
                "Pass the full path (PowerShell: (Get-Command ffmpeg).Source) with --ffmpeg."
            )
        self._proc = subprocess.Popen(
            command(replace(self.cfg, ffmpeg=exe), self.codec_args()),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        self._reader = threading.Thread(target=self._read, daemon=True)
        self._reader.start()

    def _read(self) -> None:
        assert self._proc is not None and self._proc.stdout is not None
        stdout = cast(BufferedReader, self._proc.stdout)
        # read1 returns as soon as any bytes are available, so arrival times are not batched
        while chunk := stdout.read1(1 << 20):
            now = time.perf_counter()
            if self.keep_output:
                self.output += chunk
                self._chunk_end.append(len(self.output))
                self._chunk_at.append(now)
            if self.on_bytes is not None:
                self.on_bytes(chunk)

    def write(self, frame: bytes | memoryview) -> None:
        """One RGBA frame, top row first, exactly width * height * 4 bytes."""
        size = memoryview(frame).nbytes  # len() of a multi-dimensional view is only its first axis
        if size != self.frame_bytes:
            raise ValueError(f"expected {self.frame_bytes} bytes, got {size}")
        assert self._proc is not None and self._proc.stdin is not None
        self.written_at.append(time.perf_counter())
        self._proc.stdin.write(frame)

    def close(self) -> bytes:
        """Flushes the encoder and returns the whole stream. Raises if ffmpeg failed."""
        assert self._proc is not None and self._proc.stdin is not None
        assert self._proc.stderr is not None and self._reader is not None
        self._proc.stdin.close()
        self._reader.join()
        message = self._proc.stderr.read().decode("utf-8", "replace").strip()
        code = self._proc.wait()
        if code != 0:
            raise RuntimeError(f"ffmpeg exited with {code}: {message}")
        return bytes(self.output)

    def latencies_ms(self) -> list[float]:
        """Per frame: write start to the moment its last byte came back from ffmpeg.

        A frame ends where the next delimiter begins (the last one at the end of the stream), and
        its arrival is the first read that reached that offset. The value includes the pipe, the
        RGBA to YUV conversion and the encode, which is what the worker pays.
        """
        starts = aud_offsets(self.output)
        ends = [*starts[1:], len(self.output)]
        values = []
        for written, end in zip(self.written_at, ends, strict=False):
            index = bisect_left(self._chunk_end, end)
            if index >= len(self._chunk_at):
                break
            values.append((self._chunk_at[index] - written) * 1000)
        return values


class NvencEncoder(FfmpegEncoder):
    name = "h264_nvenc"

    def codec_args(self) -> list[str]:
        return nvenc_args(self.cfg)


class X264Encoder(FfmpegEncoder):
    name = "libx264"

    def codec_args(self) -> list[str]:
        return x264_args(self.cfg)


class AccessUnitSplitter:
    """Cuts a live Annex B stream into access units without waiting a whole frame for the next one.

    A unit normally ends where the next access unit delimiter begins, but that delimiter only
    arrives when the NEXT frame is encoded, which would add a frame interval of latency. So a unit
    is also emitted when no bytes have arrived for `idle_s`: the encoder writes a packet in one go,
    so a pause that long means the packet is complete. If a packet were ever cut by a stall longer
    than `idle_s`, the decoder reports the broken unit and the run says so.
    """

    def __init__(self, idle_s: float = 0.0015) -> None:
        self.idle_s = idle_s
        self._buffer = bytearray()
        self._last_byte_at = 0.0
        self._lock = threading.Lock()  # feed() and poll() run on different threads

    def feed(self, chunk: bytes, now: float) -> list[bytes]:
        """Adds bytes; returns the units this completed (delimiter-terminated ones)."""
        with self._lock:
            self._buffer += chunk
            self._last_byte_at = now
            units: list[bytes] = []
            offsets = [o for o in aud_offsets(self._buffer) if o > 0]
            if offsets:
                start = 0
                for offset in offsets:
                    units.append(bytes(self._buffer[start:offset]))
                    start = offset
                del self._buffer[:start]
            return units

    def poll(self, now: float) -> list[bytes]:
        """Returns the buffered unit once the stream has been quiet for `idle_s`."""
        with self._lock:
            if self._buffer and now - self._last_byte_at >= self.idle_s:
                unit = bytes(self._buffer)
                self._buffer.clear()
                return [unit]
            return []
