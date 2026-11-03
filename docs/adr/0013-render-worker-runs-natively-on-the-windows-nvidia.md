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
