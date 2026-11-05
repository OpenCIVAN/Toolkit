# ADR-13: Render Worker runs natively on the Windows NVIDIA box (ParaView WGL offscreen + NVENC); other services in Docker Desktop; `Encoder` interface with x264 fallback

- **Status:** Accepted (verify in spike M0.4)
- **Date:** 2026-11-02
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Hardware available is a Windows desktop (2026-11-02). Verified/overturned by spike M0.4.

## Decision

Render Worker runs natively on the Windows NVIDIA box (ParaView WGL offscreen + NVENC); other services in Docker Desktop; `Encoder` interface with x264 fallback.

## Alternatives

Worker in a Linux container on WSL2 (NVIDIA OpenGL in WSL2 containers unreliable); separate Linux box (not available).

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.

## Update 2026-11-05

- The Windows machine is confirmed as the GPU machine: NVIDIA GeForce RTX 3060, 12 GB, driver 610.60 (`docs/00_MEMORY.md`, Q-002).
- Smart App Control (enforcing) blocked the unsigned conda-forge Python. The installed ParaView 6.2.0 `pvpython` is Kitware-signed and runs, so the worker uses it as its ParaView on Windows (D-029). The decision itself (native Windows worker, `Encoder` interface with an x264 fallback) is unchanged.
- Verified on the machine: `pvpython` renders offscreen on the RTX 3060; ffmpeg 9.0.2 (per-user install) runs under Smart App Control and `h264_nvenc` works, with at least 12 concurrent sessions (D-030). The worker encodes through an ffmpeg subprocess; x264 through the same subprocess is the fallback.
- Still open: the end-to-end render, readback and encode timings (M0.4 benchmark).
