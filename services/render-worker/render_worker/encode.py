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
import sys
import threading
import time
from bisect import bisect_left
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import BinaryIO, cast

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
        # called from the reader thread when the pipe has been quiet for idle_s (see pump_stream)
        self.on_idle: Callable[[], None] | None = None
        self.idle_s = 0.0015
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
            bufsize=0,
        )
        self._reader = threading.Thread(target=self._read, daemon=True)
        self._reader.start()

    def _read(self) -> None:
        assert self._proc is not None and self._proc.stdout is not None
        # bufsize=0 (set in start) makes this a raw pipe: read(n) returns what is there, so
        # arrival times are not batched and the pipe can be checked for waiting bytes
        stdout = cast(BinaryIO, self._proc.stdout)

        def on_chunk(chunk: bytes) -> None:
            now = time.perf_counter()
            if self.keep_output:
                self.output += chunk
                self._chunk_end.append(len(self.output))
                self._chunk_at.append(now)
            if self.on_bytes is not None:
                self.on_bytes(chunk)

        pump_stream(
            stdout.read,
            pipe_available(stdout) if self.on_idle is not None else None,
            time.perf_counter,
            time.sleep,
            self.idle_s,
            on_chunk,
            self.on_idle or (lambda: None),
        )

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
    """Cuts a live Annex B stream into access units.

    A unit ends where the next access unit delimiter begins, but that delimiter only arrives with
    the NEXT frame, which would add a frame interval of latency. So `drain()` also returns the
    buffered bytes as one unit; the caller calls it only when the encoder's pipe is provably empty
    (see `pump_stream`), which means the packet is complete.
    """

    def __init__(self) -> None:
        self._buffer = bytearray()

    def feed(self, chunk: bytes) -> list[bytes]:
        """Adds bytes; returns the units completed by the next delimiter."""
        self._buffer += chunk
        units: list[bytes] = []
        offsets = [o for o in aud_offsets(self._buffer) if o > 0]
        if offsets:
            start = 0
            for offset in offsets:
                units.append(bytes(self._buffer[start:offset]))
                start = offset
            del self._buffer[:start]
        return units

    def drain(self) -> list[bytes]:
        """The buffered bytes as one unit (empty list if there are none)."""
        if not self._buffer:
            return []
        unit = bytes(self._buffer)
        self._buffer.clear()
        return [unit]


# A pipe check that itself took longer than this was probably descheduled in the middle (for
# example while ParaView held Python's GIL), so its answer may be stale.
_STALE_CHECK_S = 0.0005


def pump_stream(
    read: Callable[[int], bytes],
    available: Callable[[], int] | None,
    clock: Callable[[], float],
    sleep: Callable[[float], None],
    idle_s: float,
    on_chunk: Callable[[bytes], None],
    on_idle: Callable[[], None],
) -> None:
    """Reads a pipe to its end, reporting each chunk and every moment the pipe has gone quiet.

    `on_idle` fires when `available()` has said "nothing waiting" continuously for `idle_s` of
    real time AND the checks themselves were not stalled. A thread that is starved of the GIL
    cannot be mistaken for a quiet pipe: after any stall it looks at the pipe BEFORE it looks at
    the clock. With `available=None` (no way to peek at the pipe) `on_idle` never fires and the
    caller falls back to waiting for the next delimiter.
    """
    while True:
        chunk = read(1 << 20)
        if not chunk:
            return
        on_chunk(chunk)
        if available is None:
            continue
        last_data = clock()
        while True:
            before = clock()
            waiting = available()
            after = clock()
            if waiting > 0:
                chunk = read(waiting)
                if not chunk:
                    on_idle()
                    return
                on_chunk(chunk)
                last_data = clock()
                continue
            if after - before > _STALE_CHECK_S:
                continue  # the check stalled: ask again before trusting "empty"
            if after - last_data >= idle_s:
                on_idle()
                break
            sleep(0.0002)


def pipe_available(stream: BinaryIO) -> Callable[[], int] | None:
    """A function returning how many bytes can be read from `stream` right now, or None."""
    try:
        fd = stream.fileno()
        if sys.platform == "win32":
            import ctypes
            import msvcrt
            from ctypes import wintypes

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            peek = kernel32.PeekNamedPipe
            peek.argtypes = [
                wintypes.HANDLE,
                wintypes.LPVOID,
                wintypes.DWORD,
                wintypes.LPVOID,
                ctypes.POINTER(wintypes.DWORD),
                wintypes.LPVOID,
            ]
            peek.restype = wintypes.BOOL
            handle = msvcrt.get_osfhandle(fd)

            def available_windows() -> int:
                count = wintypes.DWORD(0)
                ok = peek(handle, None, 0, None, ctypes.byref(count), None)
                return int(count.value) if ok else 0

            return available_windows

        import array
        import fcntl
        import termios

        def available_posix() -> int:
            buffer = array.array("i", [0])
            fcntl.ioctl(fd, termios.FIONREAD, buffer, True)
            return int(buffer[0])

        return available_posix
    except (ImportError, OSError, AttributeError, ValueError):
        return None
