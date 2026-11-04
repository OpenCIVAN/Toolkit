# CIVA Toolkit

**Collaborative Immersive Visualization & Analytics** (working name). A web-based, VR-first toolkit for exploring VTK scientific data (VTI, VTU, VTP) together, from a headset or a browser, with no application install and no local scientific-data rendering requirement. Clients still need a GPU for browser rendering and reprojection.

> **Status: P0, monorepo bootstrapped (M0.1).** Packages are skeletons; the P0 risk spikes come next, module by module per [`docs/10_BUILD_PLAN.md`](docs/10_BUILD_PLAN.md).

## What it is

A ParaView-based render worker on a GPU server renders the data. Headsets and browsers receive video of colour and depth, then reproject it to the latest head pose on the device. Raw data stays on the server. Shared state, presence and voice travel on separate channels.

Planned capabilities:

- **Immersive engine:** server-side ParaView rendering, streamed in tiers T0 (stereo video), T1 (colour + depth) and T2 (depth layers).
- **Collaboration:** real-time shared pipeline state, avatars, pointing, spatial voice, roles, annotations.
- **Branching:** fork the analysis, compare, and merge with a server-rendered preview.
- **Adaptive streaming (planned):** users with equal render states and quality-compatible views may share rendering; independent analysis remains separate. Rendering/encoding savings and actual network traffic will be measured separately.
- **Devices:** Meta Quest 2 (primary), Apple Vision Pro (from phase 2), desktop browser.

The research contribution is a hypothesis about coordinating analysis branching, awareness, and render allocation, not a demonstrated novelty claim. See [candidate contributions and verified precedents](docs/01_PRD.md) and the [controlled evaluation plan](docs/07_TESTING.md).

## Architecture

```
Browser clients (WebXR)  ──state + presence (Loro CRDT, WSS)──►  Gateway ──► PostgreSQL
 Quest 2 · Vision Pro    ──poses up / frames down (WSS)──────►  Render Worker (ParaView + NVENC) ◄── Datasets
 · Desktop               ──voice (WebRTC)────────────────────►  LiveKit
```

Details: [`02_ARCHITECTURE.md`](docs/02_ARCHITECTURE.md).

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

Minimum versions: [`03_TRD.md`](docs/03_TRD.md).

## Documentation

All in [`docs/`](docs/); ADRs in [`docs/adr/`](docs/adr/), spike reports in `docs/spikes/`. Read in this order:

| # | Document | Purpose |
|---|---|---|
| 00 | [Memory](docs/00_MEMORY.md) | Decisions, change log, open questions |
| 01 | [PRD](docs/01_PRD.md) | Problem, users, features, success metrics |
| 02 | [Architecture](docs/02_ARCHITECTURE.md) | Components, CRDT branching, scheduler, ADRs |
| 03 | [TRD](docs/03_TRD.md) | Stack, interfaces, performance budgets |
| 04 | [Backend schema](docs/04_BACKEND_SCHEMA.md) | Database, session document, wire formats |
| 05 | [App flow](docs/05_APP_FLOW.md) | User flows and states |
| 06 | [UI/UX brief](docs/06_UIUX_BRIEF.md) | Immersive-first interface |
| 07 | [Testing](docs/07_TESTING.md) | Test pyramid, evaluation plan |
| 08 | [Dev rules](docs/08_DEV_RULES.md) | Layout, git workflow, conventions |
| 09 | [Implementation plan](docs/09_IMPLEMENTATION_PLAN.md) | Phases P0–P5 and timeline |
| 10 | [Build plan](docs/10_BUILD_PLAN.md) | Modules, CI, Quest testing |

## Roadmap

| Phase | Goal |
|---|---|
| P0 | Risk spikes and repo bootstrap |
| P1 | Single-user server-rendered XR |
| P2 | Multi-user: state, presence, avatars, voice, roles |
| P3 | Branching: fork, compare, merge, annotations |
| P4 | Divergence-aware streaming and awareness cues |
| P5 | Evaluation, release, paper |

## Development

Needs Node 24, pnpm 10 and [pixi](https://pixi.sh).

```bash
pnpm install
pnpm test          # Vitest across all workspaces
pnpm lint && pnpm format:check && pnpm typecheck
```

```bash
cd services/render-worker
pixi run test      # pytest; also: pixi run lint, pixi run typecheck
```

Layout: `apps/client`, `apps/gateway`, `packages/{protocol,merge,ui}`, `services/render-worker`, `tools/quest`, `bench`, `deploy` ([Dev Rules §2](docs/08_DEV_RULES.md)).

## Contributing

Follow [`08_DEV_RULES.md`](docs/08_DEV_RULES.md). Work goes module by module; every module ends in a test. Changes to the baseline docs are logged in `00_MEMORY.md`.

## License

BSD-3-Clause, see [`LICENSE`](LICENSE).
