# SPDX-License-Identifier: BSD-3-Clause
import shutil
import subprocess
import time

import pytest

from render_worker.encode import AccessUnitSplitter, EncoderConfig, X264Encoder
from render_worker.loop import (
    HEADER,
    LoopServer,
    Pose,
    PoseMailbox,
    has_idr,
    pack_message,
    parse_pose,
    unpack_header,
)
from render_worker.synthetic_source import SyntheticFrameSource, yaw_of

AUD = b"\x00\x00\x00\x01\x09\xf0"
IDR = b"\x00\x00\x00\x01\x65\x88"
P_SLICE = b"\x00\x00\x00\x01\x41\x9a"

needs_x264 = pytest.mark.skipif(
    shutil.which("ffmpeg") is None
    or "libx264"
    not in subprocess.run(
        ["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True, check=False
    ).stdout,
    reason="ffmpeg with libx264 not available",
)


def test_splitter_emits_a_unit_when_the_next_delimiter_arrives() -> None:
    splitter = AccessUnitSplitter()
    assert splitter.feed(AUD + IDR + b"aa", 0.0) == []
    units = splitter.feed(AUD + P_SLICE + b"bb", 0.001)
    assert units == [AUD + IDR + b"aa"]


def test_splitter_emits_a_complete_unit_after_a_quiet_period_without_waiting_for_the_next() -> None:
    splitter = AccessUnitSplitter(idle_s=0.0015)
    splitter.feed(AUD + IDR + b"aa", 1.0)
    assert splitter.poll(1.0005) == []  # still arriving
    assert splitter.poll(1.002) == [AUD + IDR + b"aa"]
    assert splitter.poll(1.01) == []  # nothing left


def test_splitter_handles_a_delimiter_cut_across_chunks() -> None:
    splitter = AccessUnitSplitter()
    stream = AUD + IDR + b"aa" + AUD + P_SLICE + b"bb"
    units: list[bytes] = []
    for i in range(0, len(stream), 4):
        units += splitter.feed(stream[i : i + 4], i * 1e-4)
    units += splitter.poll(10.0)
    assert units == [AUD + IDR + b"aa", AUD + P_SLICE + b"bb"]


def test_splitter_is_safe_to_feed_and_poll_from_two_threads() -> None:
    import threading

    splitter = AccessUnitSplitter(idle_s=0.0)
    units: list[bytes] = []
    stop = threading.Event()

    def poller() -> None:
        while not stop.is_set():
            units.extend(splitter.poll(time.perf_counter()))

    thread = threading.Thread(target=poller)
    thread.start()
    for _ in range(2000):
        units.extend(splitter.feed(AUD + P_SLICE + b"x" * 50, time.perf_counter()))
    stop.set()
    thread.join()
    units.extend(splitter.poll(time.perf_counter() + 1))
    assert b"".join(units).count(AUD) == 2000  # nothing lost, nothing crashed


def test_has_idr() -> None:
    assert has_idr(AUD + IDR + b"x")
    assert not has_idr(AUD + P_SLICE + b"x")


def test_parse_pose_and_reject_bad_input() -> None:
    pose = parse_pose('{"poseId": 7, "pos": [0, 1.6, 0], "quat": [0, 0, 0, 1]}', 5.0)
    assert pose == Pose(7, (0.0, 1.6, 0.0), (0.0, 0.0, 0.0, 1.0), 5.0)
    with pytest.raises(ValueError, match="pos"):
        parse_pose('{"poseId": 1, "pos": [0], "quat": [0, 0, 0, 1]}', 0.0)
    with pytest.raises(KeyError):
        parse_pose('{"poseId": 1}', 0.0)


def test_mailbox_keeps_only_the_newest_pose() -> None:
    box = PoseMailbox()
    box.put(Pose(1, (0, 0, 0), (0, 0, 0, 1), 0.0))
    box.put(Pose(2, (0, 0, 0), (0, 0, 0, 1), 0.0))
    taken = box.take(0.01)
    assert taken is not None and taken.pose_id == 2
    assert box.skipped == 1
    assert box.take(0.01) is None


def test_header_round_trip() -> None:
    message = pack_message(42, 1.5, 12.25, 3.75, 20.0, AUD + IDR + b"x")
    assert len(message) == HEADER.size + len(AUD + IDR + b"x")
    header = unpack_header(message)
    assert header == {
        "poseId": 42,
        "poseWaitMs": 1.5,
        "renderMs": 12.25,
        "encodeMs": 3.75,
        "serverMs": 20.0,
        "key": True,
    }


def test_synthetic_frame_follows_the_pose() -> None:
    source = SyntheticFrameSource(64, 36)
    straight = bytes(source.render(Pose(1, (0, 1.6, 0), (0, 0, 0, 1), 0.0)))
    # 90 degrees about y
    s = 0.7071067811865476
    turned = bytes(source.render(Pose(2, (0, 1.6, 0), (0, s, 0, s), 0.0)))
    assert len(straight) == 64 * 36 * 4
    assert straight != turned
    assert yaw_of((0, s, 0, s)) == pytest.approx(3.14159265 / 2, abs=1e-6)


@needs_x264
def test_loop_answers_every_pose_with_a_decodable_unit(tmp_path) -> None:  # type: ignore[no-untyped-def]
    cfg = EncoderConfig(width=320, height=180, fps=60, gop=30)
    mailbox = PoseMailbox()
    messages: list[bytes] = []
    server = LoopServer(SyntheticFrameSource(320, 180), X264Encoder(cfg), mailbox, messages.append)
    server.start()
    count = 24
    for i in range(count):
        mailbox.put(Pose(100 + i, (0.0, 1.6, 0.0), (0, 0, 0, 1), time.perf_counter()))
        assert server.render_one(timeout=1.0)
        time.sleep(0.016)  # a client sending at about 60 Hz
    deadline = time.time() + 5
    while len(messages) < count and time.time() < deadline:
        time.sleep(0.01)
    server.stop()

    assert len(messages) == count
    headers = [unpack_header(m) for m in messages]
    assert [h["poseId"] for h in headers] == list(range(100, 100 + count))
    assert headers[0]["key"] is True
    assert all(float(h["serverMs"]) >= float(h["renderMs"]) for h in headers)

    stream = b"".join(m[HEADER.size :] for m in messages)
    path = tmp_path / "loop.h264"
    path.write_bytes(stream)
    probed = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=nb_read_frames",
            "-of",
            "default=nw=1",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    assert f"nb_read_frames={count}" in probed
