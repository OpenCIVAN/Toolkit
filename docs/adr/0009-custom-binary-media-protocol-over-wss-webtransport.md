# ADR-09: Custom binary media protocol over WSS → WebTransport

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Need per-frame pose/metadata, depth/layers, and control over scheduling; CloudXR has no web client on Vision Pro and is closed.

## Decision

Custom binary media protocol over WSS → WebTransport.

## Alternatives

WebRTC video; CloudXR.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
