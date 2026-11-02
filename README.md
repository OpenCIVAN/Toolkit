# CIVA Toolkit

**Collaborative Immersive Visualization & Analytics** (working name). A web-based, VR-first toolkit for exploring VTK scientific data (VTI, VTU, VTP) together, from a headset or a browser, with nothing to install and no local GPU.

> **Status: planning complete, no code yet.** The baseline documents are final. Implementation starts with the P0 risk spikes in [`Docs/baseline/10_BUILD_PLAN.md`](Docs/baseline/10_BUILD_PLAN.md).

## What it is

A ParaView-based render worker on a GPU server renders the data. Headsets and browsers receive video of colour and depth, then reproject it to the latest head pose on the device. Raw data stays on the server. Shared state, presence and voice travel on separate channels.

Planned capabilities:

- **Immersive engine:** server-side ParaView rendering, streamed in tiers T0 (stereo video), T1 (colour + depth) and T2 (depth layers).
- **Collaboration:** real-time shared pipeline state, avatars, pointing, spatial voice, roles, annotations.
- **Branching:** fork the analysis, compare, and merge with a server-rendered preview.
- **Divergence-aware streaming:** users looking at the same state share one server render; those who diverge get their own.
- **Devices:** Meta Quest 2 (primary), Apple Vision Pro (from phase 2), desktop browser.

## Architecture

```
Browser clients (WebXR)  ──state + presence (Loro CRDT, WSS)──►  Gateway ──► PostgreSQL
 Quest 2 · Vision Pro    ──poses up / frames down (WSS)──────►  Render Worker (ParaView + NVENC) ◄── Datasets
 · Desktop               ──voice (WebRTC)────────────────────►  LiveKit
```

Details: [`02_ARCHITECTURE.md`](Docs/baseline/02_ARCHITECTURE.md).

## Tech stack

| Layer | Technology |
|---|---|
| Client | three.js (WebGL2), React + R3F, @react-three/xr, uikit, Zustand |
| Video decode | WebCodecs (H.264) |
| Sync | Loro CRDT |
| Gateway | Node, Fastify, ws, zod |
| Render | ParaView 6 (offscreen), Python |
| Encode | NVENC H.264 (software x264 for CI) |
| Voice | LiveKit SFU |
| Store | PostgreSQL |
| Deploy | Docker Compose, Caddy (HTTPS); worker native on Windows |

Minimum versions: [`03_TRD.md`](Docs/baseline/03_TRD.md).

## Documentation

All in [`Docs/baseline/`](Docs/baseline/). Read in this order:

| # | Document | Purpose |
|---|---|---|
| 00 | [Memory](Docs/baseline/00_MEMORY.md) | Decisions, change log, open questions |
| 01 | [PRD](Docs/baseline/01_PRD.md) | Problem, users, features, success metrics |
| 02 | [Architecture](Docs/baseline/02_ARCHITECTURE.md) | Components, CRDT branching, scheduler, ADRs |
| 03 | [TRD](Docs/baseline/03_TRD.md) | Stack, interfaces, performance budgets |
| 04 | [Backend schema](Docs/baseline/04_BACKEND_SCHEMA.md) | Database, session document, wire formats |
| 05 | [App flow](Docs/baseline/05_APP_FLOW.md) | User flows and states |
| 06 | [UI/UX brief](Docs/baseline/06_UIUX_BRIEF.md) | Immersive-first interface |
| 07 | [Testing](Docs/baseline/07_TESTING.md) | Test pyramid, evaluation plan |
| 08 | [Dev rules](Docs/baseline/08_DEV_RULES.md) | Layout, git workflow, conventions |
| 09 | [Implementation plan](Docs/baseline/09_IMPLEMENTATION_PLAN.md) | Phases P0–P5 and timeline |
| 10 | [Build plan](Docs/baseline/10_BUILD_PLAN.md) | Modules, CI, Quest testing |

## Roadmap

| Phase | Goal |
|---|---|
| P0 | Risk spikes and repo bootstrap |
| P1 | Single-user server-rendered XR |
| P2 | Multi-user: state, presence, avatars, voice, roles |
| P3 | Branching: fork, compare, merge, annotations |
| P4 | Divergence-aware streaming and awareness cues |
| P5 | Evaluation, release, paper |

## Contributing

Follow [`08_DEV_RULES.md`](Docs/baseline/08_DEV_RULES.md). Work goes module by module; every module ends in a test. Changes to the baseline docs are logged in `00_MEMORY.md`.

## License

BSD-3-Clause (planned).
