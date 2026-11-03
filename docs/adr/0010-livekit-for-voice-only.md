# ADR-10: LiveKit for voice only

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Open-source, self-hostable SFU with mature JS SDK; voice is not our research.

## Decision

LiveKit for voice only.

## Alternatives

Build own WebRTC; mediasoup.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
