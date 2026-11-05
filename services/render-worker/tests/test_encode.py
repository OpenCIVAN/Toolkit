# SPDX-License-Identifier: BSD-3-Clause
import shutil
import subprocess

import numpy as np
import pytest

from render_worker.encode import (
    EncoderConfig,
    NvencEncoder,
    X264Encoder,
    aud_offsets,
    command,
)

needs_x264 = pytest.mark.skipif(
    shutil.which("ffmpeg") is None
    or "libx264"
    not in subprocess.run(
        ["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True, check=False
    ).stdout,
    reason="ffmpeg with libx264 not available",
)


def test_aud_offsets_finds_three_and_four_byte_start_codes() -> None:
    stream = b"\x00\x00\x00\x01\x09\xf0AAAA\x00\x00\x01\x09\xf0BBBB"
    assert aud_offsets(stream) == [0, 10]


def test_aud_offsets_ignores_other_nal_units() -> None:
    assert aud_offsets(b"\x00\x00\x00\x01\x67abc\x00\x00\x00\x01\x65def") == []


def test_nvenc_command_asks_for_high_profile_aud_and_no_b_frames() -> None:
    cmd = command(EncoderConfig(64, 64), NvencEncoder(EncoderConfig(64, 64)).codec_args())
    joined = " ".join(cmd)
    assert "h264_nvenc" in joined
    assert "-aud 1" in joined
    assert "-profile:v high" in joined
    assert "-bf 0" in joined
    assert "-delay 0" in joined  # without it ffmpeg holds NVENC output back about three frames
    assert cmd[-1] == "pipe:1"


def test_extra_args_come_after_the_defaults_so_they_win() -> None:
    cfg = EncoderConfig(64, 64, extra_args=("-zerolatency", "1"))
    cmd = command(cfg, NvencEncoder(cfg).codec_args())
    assert cmd.index("-zerolatency") > cmd.index("-tune")
    assert cmd[cmd.index("-zerolatency") + 1] == "1"
    assert cmd[-1] == "pipe:1"


def test_missing_ffmpeg_gives_an_actionable_error() -> None:
    enc = X264Encoder(EncoderConfig(64, 64, ffmpeg="definitely-not-an-ffmpeg-binary"))
    with pytest.raises(FileNotFoundError, match="--ffmpeg"):
        enc.start()


def test_wrong_frame_size_is_rejected() -> None:
    enc = X264Encoder(EncoderConfig(64, 64))
    with pytest.raises(ValueError, match="expected"):
        enc.write(b"\x00")


@needs_x264
def test_x264_stream_is_annexb_with_one_delimiter_per_frame(tmp_path) -> None:  # type: ignore[no-untyped-def]
    cfg = EncoderConfig(width=128, height=96, fps=30, gop=10)
    enc = X264Encoder(cfg)
    enc.start()
    rng = np.random.default_rng(1)
    frames = 25
    for i in range(frames):
        frame = np.full((cfg.height, cfg.width, 4), i * 9 % 256, dtype=np.uint8)
        frame[:, :, :3] = rng.integers(0, 255, 3, dtype=np.uint8)
        enc.write(frame.tobytes())
    data = enc.close()

    assert data.startswith(b"\x00\x00\x00\x01")
    assert data.count(b"\x00\x00\x01\x09") == frames
    assert len(enc.latencies_ms()) == frames
    assert all(v >= 0 for v in enc.latencies_ms())

    path = tmp_path / "out.h264"
    path.write_bytes(data)
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=profile,width,height,nb_read_frames",
            "-of",
            "default=nw=1",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    assert "profile=High" in probe
    assert "width=128" in probe
    assert f"nb_read_frames={frames}" in probe
