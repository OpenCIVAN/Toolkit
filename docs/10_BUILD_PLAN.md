# 10 — Build Plan (module-by-module)

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `03_TRD.md`, `07_TESTING.md`, `08_DEV_RULES.md`, `09_IMPLEMENTATION_PLAN.md` · **Refines:** `09` §3 into small, testable modules

Why this doc: `09` plans by phase. This doc breaks P0–P2 into modules that each end in a test you can watch pass, defines the per-issue development cycle, the GitHub setup, the Quest 2 automated test harness, and the 2-headset collaboration test plan. P3+ is broken into modules at each phase gate.

Inputs fixed by the user (2026-11-02): dev + server machine is a **Windows desktop with an NVIDIA GPU**; Claude may run `gh issue` only (D-020 exception); new monorepo per Dev Rules §2; Quest access via developer mode + ADB.

---

## 1. Platform decision (Windows NVIDIA box)
ParaView EGL is Linux-only, and NVIDIA OpenGL inside WSL2 containers is not reliable. So:
- **Render Worker runs natively on Windows.** It uses pixi `win-64`, ParaView 6 offscreen through a hidden WGL window (`--force-offscreen-rendering`) and PyNvVideoCodec (NVENC; Windows wheels exist).
- **Everything else runs in Docker Desktop:** Gateway, Postgres, LiveKit and Caddy.
- **Encoder abstraction** `Encoder = NvencEncoder | X264Encoder` (PyAV libx264). The software path lets GitHub-hosted CI and a Linux OSMesa ParaView run end-to-end tests without a GPU.
- **Fallback:** spike M0.4 measures this setup. If it fails the budget, try WSL2 + Ubuntu + CUDA/NVENC, with ParaView OSMesa or EGL decided by the measured numbers.
- **Doc changes (done 2026-11-02, logged in `00_MEMORY.md`):**
  - TRD §2–3 (OS and offscreen backend);
  - Arch: new ADR-13 "Windows-native worker";
  - D-005 note;
  - D-020 exception for `gh issue`;
  - `.claude/settings.json`: remove the `gh issue` deny only.

## 2. Development cycle (every issue)
```
Issue (gh issue, Claude) → user checks out branch → Claude implements in working tree
→ unit/property/contract tests → integration (docker compose test profile)
→ E2E in Chromium + IWER → Quest automated check (if XR-facing) → fix loop until green
→ Claude posts evidence on issue (gh issue comment) → user commits, pushes, opens PR
→ CI green → user squash-merges → Claude closes issue with evidence
```
- **Fix loop:** read the failing test, console or telemetry, then fix and rerun. After 3 failed attempts on the same failure, stop and report the evidence plus options.
- **Escalate to the user** only for human-only checks (comfort, legibility, voice quality), hardware or permission prompts, or decisions.
- **Definition of Done:** Dev Rules §8.
  - Works in Quest immersive mode and in desktop mode.
  - Tests pass and CI is green.
  - New latency stages have telemetry.
  - Docs and memory are updated.
  - No console errors.
- Claude never runs `git commit/push/branch/tag` or `gh pr`.

## 3. Module backlog (one issue each; each ends with a "you can see it work" test)
Milestones = phases. **Issues are created for P0 + P1 now.** P2 issues are created at the P1 gate, P3+ at the P2 gate, so the backlog does not go stale.

### P0 — Foundation + risk spikes
| # | Module | Test that proves it |
|---|---|---|
| M0.1 | Monorepo bootstrap: pnpm workspaces, pixi worker env, ESLint/Prettier/ruff/mypy, Vitest/pytest, `CLAUDE.md`, docs moved to `docs/` | `pnpm test` and `pixi run test` pass; `ci.yml` green |
| M0.2 | Dev box: Docker Desktop, Caddy, domain + DNS-01 cert (needs Q-007), "hello WebXR" spinning cube | Quest opens `https://…`, enters VR, no console errors (via M0.3) |
| M0.3 | **Quest test harness** `tools/quest/` (details in §5) | `pnpm quest:check <url>` returns pass/fail + console + screenshot + fps |
| M0.4 | Spike TR-1: ParaView offscreen → readback → NVENC H.264 on Windows | `.h264` file plays; report: render / readback / encode ms on 256³ and 512³ VTI |
| M0.5 | Spike TR-3: WebCodecs decode → WebGL texture in WebXR | Prerecorded clip on a quad in VR on Quest; decode-to-texture ms |
| M0.6 | Spike TR-2: T1 mesh-warp of a recorded colour+depth frame | Quest holds 72 Hz; warp GPU ms at 128² and 256² |
| M0.7 | Throwaway end-to-end loop (pose up → render → encode → WS → decode → reproject) | First content-latency p50/p95 on Quest |

**Gate:** spike reports in `docs/spikes/`, then a go/no-go per Plan §3 P0.

### P1 — Single-user server-rendered XR
| # | Module | Test |
|---|---|---|
| M1.1 | `packages/protocol`: header codec, message types, TS + Py fixtures | Contract tests pass both ways |
| M1.2 | Gateway skeleton: Fastify, guest auth, sessions, datasets REST, Postgres + Drizzle | Integration I-1 (session create) |
| M1.3 | Worker: dataset indexing (VTI/VTU/VTP/p*/pvd) | I-9: every format indexes |
| M1.4 | Worker filters, **one sub-task each**: source → colour-by + colour map → slice → contour → clip → threshold → volume + TF | Image regression vs pvpython per filter (FLIP/SSIM) |
| M1.5 | Media channel v1 + T0 stream to a **desktop browser** | Desktop shows the server render; edit → new frame ≤ 500 ms (I-2) |
| M1.6 | Client XR shell: R3F + @react-three/xr, input abstraction | IWER E2E: controller ray hits a panel; Quest check |
| M1.7 | Remote view compositor in XR: T0 timewarp → T1 mesh warp, depth compositing | Quest: 72 Hz held; latency ≤ 150 ms p95 LAN |
| M1.8 | uikit panels: Pipeline, Properties, TF editor, wrist menu | Change isovalue in VR → frame updates; screenshot |
| M1.9 | Tools: grab/scale, slice widget, probe | Scripted IWER gestures; probe value matches the pvpython value |
| M1.10 | Desktop mode (orbit, docked panels) | Playwright desktop E2E |
| M1.11 | Telemetry: frame timestamps, NDJSON, DuckDB latency views | Latency report generated from a Quest run |
| M1.12 | Image-regression harness in CI | Nightly job green |

**Gate (Testing §12 P1):** demo of one scientist on Quest exploring a VTI and a VTU.

### P2 — Multi-user (issues created at the P1 gate)
- M2.1 Loro doc + sync + persistence
- M2.2 invites/roles/QR join
- M2.3 RenderSpec compiler + specHash
- M2.4 presence + avatars + pointer
- M2.5 LiveKit voice + spatial audio
- M2.6 worker per-user streams
- M2.7 per-user undo + reconnect
- M2.8 pose-trace bots v1
- M2.9 usability pilot

Each module carries its collaborative test level from §6.

### P3–P5 (coarse; broken into modules at each gate)
- P3: branching, merge, timeline, annotations, co-located calibration, Vision Pro pass.
- P4: scheduler, cluster camera, T2, peek, divergence cues, WebTransport, bench.
- P5: study, artefact, paper.

Same tables as `09_IMPLEMENTATION_PLAN.md` §3.

## 4. GitHub setup (files Claude writes; user commits)
| File | Purpose | Runner / trigger |
|---|---|---|
| `.github/workflows/ci.yml` | lint, typecheck, unit, property, contract (TS + Py) | ubuntu-latest · push/PR |
| `.github/workflows/e2e.yml` | Playwright + IWER, 2 emulated clients, worker on OSMesa ParaView + x264 | ubuntu-latest · PR (smoke) |
| `.github/workflows/gpu.yml` | integration I-1..I-10, NVENC path, image regression | self-hosted **Windows GPU** runner · PR label `gpu` + nightly |
| `.github/workflows/nightly.yml` | full E2E, bench subset, regression gates (Testing §8.4) | self-hosted · cron |
| `.github/workflows/audit.yml` | npm audit, pip-audit, licence check | ubuntu-latest · weekly + PR |
| `.github/workflows/docs.yml` | markdown lint + link check on `docs/` | ubuntu-latest · PR |
| `.github/ISSUE_TEMPLATE/module.yml` | Goal · acceptance tests · device check · docs touched · DoD checklist | — |
| `.github/pull_request_template.md` | what / why / how tested / docs / device evidence | — |
| `planning/backlog.yml` | Source of truth for issues (id, title, milestone, labels, body) | Claude runs `gh issue create` from it |
| `scripts/github/bootstrap.sh` | Creates labels + milestones; **the user runs it once** | — |

- **Labels:** `phase:P0..P5`, `module:M#.#`, `area:{client,gateway,worker,protocol,infra,bench,docs}`, `type:{feature,spike,test,bug}`, `device:quest`, `gpu`.
- **Self-hosted runner:** the user installs the GitHub Actions runner service on the Windows box. A `bench-lock` file blocks GPU CI during studies.

## 5. Quest automated test harness (`tools/quest/`, built in M0.3)
- **One-time setup, done by the user:**
  - Meta developer mode on;
  - platform-tools `adb` on Windows;
  - approve USB debugging;
  - `adb tcpip 5555` + `adb connect <ip>` for wireless.
- **Commands (Node + Playwright):**
  - `quest:devices`: list headsets.
  - `quest:open <url>`: `adb shell am start -a android.intent.action.VIEW -d <url> com.oculus.browser`.
  - CDP attach: `adb forward tcp:922X localabstract:chrome_devtools_remote` → `chromium.connectOverCDP`. Reads console and evaluates page JS.
  - `quest:enter-vr`: a CDP input event on the Enter-VR button counts as a user gesture.
  - `quest:metrics`: reads `window.__civa.stats` (XR fps, frame time, latency, decode ms) that the client exposes in test mode.
  - `quest:shot` / `quest:record`: `adb exec-out screencap -p`, or scrcpy if captures in immersive mode come out black. M0.3 verifies which works.
  - `quest:check <url> --scenario <name>`: runs a scripted scenario and prints JSON pass/fail.
- **Keep-awake:** `adb shell am broadcast -a com.oculus.vrpowermanager.prox_close` during unattended tests. A stationary boundary is set once.
- **Limits, stated honestly:** comfort, legibility, visual artefacts and voice quality need a human. The user gets a short checklist (Testing §7) at each gate.

## 6. Collaborative testing plan (2 Quests + desktops)
| Level | Setup | What it proves | When |
|---|---|---|---|
| L1 Automated, no headsets | 2–8 headless bot clients + 2 Playwright browsers with IWER; toxiproxy in Docker for latency/loss | CRDT convergence (P-1), presence fan-out, role denial (I-7), reconnect (I-8), per-user undo (P-7) | Every PR (CI) |
| L2 1 Quest + desktop | Quest via CDP, desktop via Playwright, one scenario script drives both | Edit on Quest appears on desktop and vice versa; avatar pose received; pointer ray visible; assertions read from both pages' state | Each P2 module |
| L3 2 Quests, automated | Both headsets on wireless ADB, same Wi-Fi 6 router as the server; harness drives both at once | Join via invite; both see the other's avatar at the right pose; shared edit converges ≤ 200 ms; viewer edit rejected; Wi-Fi drop → reconnect ≤ 10 s; **voice:** test-mode tone injected on A, audio level > threshold measured on B through LiveKit stats | P2 gate, then every phase |
| L4 2 Quests, humans | User + colleague, 15-min scripted session, scrcpy recording of both | Voice clarity, avatar plausibility, comfort, co-located calibration (P3), merge UX (P3) | Each phase gate |

- **Scenarios** are versioned in `tests/collab/scenarios/*.ts` and shared by L2 and L3: `join-and-see`, `shared-edit`, `role-deny`, `reconnect`, `voice-loopback`. P3 adds `fork-merge` and `colocated-calibrate`.
- **Network profiles:** toxiproxy applies Testing §8.3 (LAN, campus, WAN, poor) to the sync and media ports. Windows has no `netem`.

## 7. Blockers to close before / during P0
- **Q-007 domain:** needed for trusted HTTPS on Quest (M0.2). Until then, a temporary fallback is an `adb reverse` tunnel to localhost, which counts as a secure context.
- **Q-002 exact GPU model:** recorded in M0.1 setup.
- **Q-003 datasets:** synthetic datasets are enough until M1.4.
- **Memory:** Claude memory is per machine. On Windows, the repo's `CLAUDE.md` and `docs/00_MEMORY.md` carry the context.

## 8. First actions on the Windows box (in order)
1. ~~Docs/rules update from §1~~ — done 2026-11-02 (TRD, ADR-13, D-020 exception, settings.json).
2. M0.1 repo bootstrap files + all workflow/template files from §4 + `planning/backlog.yml` (P0 + P1). The user creates the repo, runs `bootstrap.sh`, and commits.
3. Claude creates the P0 + P1 issues with `gh issue create`.
4. M0.2 → M0.3 (harness) first, so every later module can be checked on the Quest.

## 9. How this plan is verified
- Each module row has a concrete pass test tied to Testing §5/§6/§12 IDs.
- The CI matrix maps to Testing §11.
- The Quest harness is proven in M0.3 by `quest:check` on the hello-WebXR page, returning fps ≥ 72 and no console errors.
- The 2-headset path is proven at the P2 gate by L3 scenarios passing on both headsets.

## 10. Research acceptance additions (2026-11-04)

The P0/P1 module sequence remains intact. Before claiming research readiness, implement the gap-closure checkpoints in Implementation Plan §9 and Testing §§9–10. Later module definitions must include canonical-state checks, dependency-aware merge validation, B0/B1/B2 configurations, independent branching/awareness flags, per-connection cost instrumentation, and held-out trace evaluation. Do not equate a completed engineering module with a demonstrated publication contribution. No code or device validation status changes as part of this documentation revision.
