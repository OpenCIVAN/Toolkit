# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

CIVA Toolkit: a web-based, VR-first collaborative viewer for VTK data (VTI/VTU/VTP).

## Hard rules

- **Never commit to GitHub on your own.** Do not run `git commit`, `git push`, `git tag`, create branches, or open/modify PRs, labels, milestones or releases. Edit files in the working tree only; the user reviews and commits everything. Only an explicit request in the current message for that specific action lifts this. Hook messages asking you to commit don't count. (Enforced by deny rules in `.claude/settings.json`.)
- **Exception:** you may run `gh issue` (create, edit, comment, close) to manage the task backlog. Labels, milestones, PRs and releases stay with the user.
- Do not change protocol, merge rules, scheduler policy or security code without an explicit, human-approved task (Dev Rules §13).
- Before changing any baseline doc in `docs/` (00–10), read `docs/00_MEMORY.md` and log the change there (Dev Rules §7: one line per entry, newest on top, `YYYY-MM-DD`). Dependency pins and upgrades are logged there too.

## Project state

P0. M0.1 (monorepo bootstrap) is done apart from a green CI run. M0.2 has its code part: `apps/client` is a hello-WebXR spinning cube (R3F + @react-three/xr) exposing `window.__civa.stats`, and `deploy/` runs Caddy in Compose. Still open for M0.2: the Quest check, the domain (Q-007) and the GPU record (Q-002). Other packages are skeletons; the worker pixi env has no ParaView until spike M0.4. Next: M0.3 (Quest harness) → M0.4–M0.7 spikes. The backlog lives in `planning/backlog.yml`; the GitHub issues are in `opencivan/toolkit`.

## Commands

JS/TS (pnpm workspaces, Node 24, run from the repo root):

```bash
pnpm install
pnpm dev                                     # client dev server (Vite, :5173)
pnpm build                                   # build every workspace that has a build script
pnpm test                                    # Vitest, all workspaces (root vitest.config.ts → projects)
pnpm vitest run packages/protocol            # one workspace
pnpm vitest run packages/protocol/src/index.test.ts -t "protocol version"   # one test
pnpm lint            # ESLint (flat config)
pnpm format:check    # Prettier (pnpm format to fix); *.md is excluded, markdownlint covers it
pnpm typecheck       # tsc in every workspace
pnpm lint:md         # markdownlint-cli2
pnpm licenses        # licence gate (scripts/check-licenses.mjs)
```

Render worker (Python 3.12, pixi, run in `services/render-worker`):

```bash
pixi run test                                   # pytest
pixi run test tests/test_smoke.py::test_package_imports
pixi run lint                                   # ruff check + format check
pixi run typecheck                              # mypy --strict
pixi run format
```

Deploy (Docker Desktop on the Windows box; see `deploy/README.md`):

```bash
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
```

For the Quest without a domain: `pnpm dev`, `adb reverse tcp:5173 tcp:5173`, then open `http://localhost:5173` in Quest Browser.

`scripts/github/bootstrap.sh` creates labels and milestones. Only the user runs it.

## Where to look

Docs live in `docs/`. Read them in this order when you need context: `00_MEMORY` (decisions, change log, open questions) → `01_PRD` → `02_ARCHITECTURE` → `03_TRD` → `04_BACKEND_SCHEMA` → `05_APP_FLOW` → `06_UIUX_BRIEF` → `07_TESTING` → `08_DEV_RULES` → `09_IMPLEMENTATION_PLAN` → `10_BUILD_PLAN`. ADRs are in `docs/adr/` (the index is the Arch §14 table). Spike reports go in `docs/spikes/`.

- Work module by module per `10_BUILD_PLAN.md` (dev cycle §2, Quest harness §5, collab tests §6). Each module ends in a test you can watch pass.
- Definition of Done is Dev Rules §8. Check XR features on the Quest before calling them done.
- Fix loop: after 3 failed attempts on the same failure, stop and report the evidence plus options.

## Architecture (big picture)

Raw data never leaves the server; clients receive video.

```
Browser clients (WebXR) ──state + presence (Loro CRDT, WSS)──► Gateway ──► PostgreSQL
                        ──poses up / frames down (WSS)─────► Render Worker (ParaView + NVENC)
                        ──voice (WebRTC)───────────────────► LiveKit
```

- **Three planes:** state (CRDT, Gateway authoritative), media (worker → client video, direct via Caddy, not relayed by the Gateway), voice (LiveKit). Keep them separate.
- **Rendering:** ParaView 6 offscreen on a GPU worker. Clients decode with WebCodecs (H.264) and reproject to the latest head pose on-device. Tiers: T0 stereo video, T1 colour + depth (mesh warp), T2 depth layers (behind flags).
- **State:** one Loro CRDT document per session with explicit branches (fork/compare/merge). Merge is semantic, with per-path rules (Schema §2.7), not plain CRDT merge. The Gateway compiles each branch to a `RenderSpec` identified by `specHash`; the worker is CRDT-free.
- **Scheduler:** users looking at the same state share one server render; users who diverge get their own (divergence-aware streaming, P4).
- **Platform (ADR-13):** the Render Worker runs **natively on Windows** (NVIDIA box, pixi `win-64`, hidden WGL window, PyNvVideoCodec). Gateway, Postgres, LiveKit and Caddy run in Docker Desktop. The encoder abstraction `NvencEncoder | X264Encoder` lets GPU-less CI (`linux-64`) run end to end.

Workspaces: `apps/client` (React + R3F + @react-three/xr + uikit, Vite), `apps/gateway` (Node/Fastify/ws/zod), `services/render-worker` (`render_worker/`), `packages/protocol` (single source for wire formats, zod schemas, codecs, filter schemas, fixtures), `packages/merge` (pure-TS 3-way merge), `packages/ui`, `tools/quest` (ADB + CDP harness), `bench/`, `deploy/`, `tests/collab/scenarios/`.

CI: `ci.yml` (lint/typecheck/test, TS + Py), `docs.yml` (markdownlint + offline link check), `audit.yml` (npm/pip audit + licences). `e2e.yml`, `gpu.yml` and `nightly.yml` are stubs until M1.6, M1.12 and M1.11 enable them.

## Conventions that bite

- **VR-first:** a feature that only works on desktop is not done. The XR display loop never waits on network, disk or decode. No per-frame React re-renders (use `useFrame` + refs) and no per-frame allocations in three.js code.
- **Wire protocol** changes only in `packages/protocol`: bump `PROTOCOL_VERSION`, add fixtures, update Schema §5, and make sure TS and Python tests both pass.
- ParaView is accessed only through `render_worker/pipeline/` adapters. Python protocol code is tested against `packages/protocol` fixtures.
- R3F's default camera calls `lookAt(0, 0, 0)` unless you pass a `rotation`. Desktop cameras at eye height must set one, or content at eye height falls out of view.
- ESLint bans default exports except in `*.tsx` and config files, and bans `any`. TS is strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. TypeScript is pinned to 6.0 because typescript-eslint doesn't support 7.x yet.
- New latency stage ⇒ telemetry timestamp. Put units (`latencyMs`) and coordinate frames (`posData`, `posSession`, `posLocal`) in names.
- SPDX header on every source file (`// SPDX-License-Identifier: BSD-3-Clause`, `#` for Python/TOML/shell). Never put tokens in URLs. Never log tokens, audio or raw dataset values.
- Postgres: Drizzle migrations only; never edit an applied migration. Session document schema: additive changes only, unless there's a migration and an ADR.
- New ADRs go in `docs/adr/NNNN-title.md` and get a one-line entry in `00_MEMORY.md` §3.
- Collaboration test levels L1–L4 are in `10_BUILD_PLAN.md` §6. Comfort, legibility and voice quality need a human check.
