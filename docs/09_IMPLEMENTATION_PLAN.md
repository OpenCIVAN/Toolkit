# 09 — Implementation Plan

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** all previous docs · **Tracks:** PRD features (F-xx), Testing gates (Testing §12)

---

> Module-level breakdown, dev cycle, CI and device testing: see **`10_BUILD_PLAN.md`**.

## 1. Strategy

1. **Kill the biggest risks first.** P0 is spikes only: if headless ParaView → NVENC → WebCodecs → reprojection on Quest 2 doesn't hit budget, everything else changes.
2. **Vertical slices.** Each phase ends with something usable in a headset, not a finished layer.
3. **Research features on a working base.** Branching (C1) comes after multi-user works; divergence-aware streaming (C2) after branching, because it needs `specHash` from branches; awareness (C3) after both.
4. **Instrument from day one.** Telemetry ships in P1 so every later phase produces paper data.

Assumed team: 2–3 graduate developers + PI/advisors; one GPU workstation; Quest 2 ×2+ and one Vision Pro. Durations below assume that; adjust after P0.

---

## 2. Timeline overview

| Phase | Goal | Duration | Target window* |
|---|---|---|---|
| **P0** | Risk spikes + repo bootstrap | 4–5 wks | Nov – mid Dec 2026 |
| **P1** | Single-user server-rendered XR (T0/T1) + desktop | 7–8 wks | Jan – Feb 2027 |
| **P2** | Multi-user: shared state, presence, avatars, voice, roles, persistence | 7–8 wks | Mar – Apr 2027 |
| **P3** | Branching (C1): fork, compare, merge, timeline, annotations, co-located | 8 wks | May – Jun 2027 |
| **P4** | Divergence-aware streaming (C2) + awareness cues (C3) + T2 | 10–12 wks | Jul – Sep 2027 |
| **P5** | Evaluation (bench + user study), artefact, paper | 16–20 wks | Oct 2027 – Mar 2028 |

\* Project target: **IEEE VIS 2027**. The full-scope estimate above extends to 2028 and is retained as a feasibility warning. No CFP deadline is asserted. At the P0/trace-feasibility gate, assess whether a narrower evidence-backed contribution is viable for 2027 or revise the venue/year; do not compress validation to fit the target.

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title CIVA phases (planning estimate)
  section Build
  P0 Spikes + bootstrap      :p0, 2026-11-09, 5w
  P1 Single-user XR          :p1, after p0, 8w
  P2 Multi-user              :p2, after p1, 8w
  P3 Branching (C1)          :p3, after p2, 8w
  P4 Divergence-aware (C2,C3):p4, after p3, 12w
  section Evaluate
  IRB prep + approval        :irb, 2027-03-01, 12w
  Pilots (usability)         :pil, after p2, 2w
  P5 Bench + study + paper   :p5, after p4, 20w
```

Holiday breaks and academic calendar not modelled; add buffer of ~15%.

---

## 3. Phase details

Task IDs: `P<phase>-<n>`. Owner roles: **CL** client lead, **SL** server/worker lead, **RS** research/study lead (may overlap).

### P0 — Risk spikes + bootstrap (4–5 weeks)

| ID | Task | Owner | Output |
|---|---|---|---|
| P0-1 | Workstation setup: Ubuntu 24.04, NVIDIA driver, Container Toolkit; record GPU model/VRAM/NVENC limits (closes Q-002) | SL | Setup doc |
| P0-2 | Domain + Caddy DNS-01 cert; verify trusted HTTPS on Quest 2 and Vision Pro (closes Q-007) | SL | Working `https://` + `wss://` from both headsets |
| P0-3 | **Spike TR-1:** pixi env with ParaView 6 EGL + PyNvVideoCodec; render 512³ VTI volume + encode H.264 headless | SL | Timing report: render ms, readback, encode ms |
| P0-4 | **Spike TR-3:** WebCodecs decode → WebGL texture in WebXR on Quest 2 + AVP | CL | Decode-to-texture latency per device |
| P0-5 | **Spike TR-2 / AQ-1:** T1 mesh-warp reprojection (128² and 256² grids) of a recorded colour+depth frame at 72 Hz on Quest 2 | CL | GPU ms; visual quality vs pose offset |
| P0-6 | End-to-end throwaway loop: pose up → render → encode → WS → decode → reproject (single user) | CL+SL | First content-latency number |
| P0-7 | Monorepo bootstrap per Dev Rules §2; CI skeleton; lint/format; `packages/protocol` v0 with header codec + fixtures | CL | Repo on GitHub |
| P0-8 | Move `Docs/baseline` → `docs/`; ADR files from Arch §14 | RS | Docs in repo |
| P0-9 | Collect test datasets (synthetic + 1–2 real domain datasets, Q-003) | RS | `bench/datasets/` |
| P0-10 | Start IRB application draft | RS | Draft protocol |

**Exit gate:** spike reports with numbers. **Decision point:** if P0-5 shows T1 > 3 ms on Quest 2 → lower grid res / foveated warp; if P0-6 latency > 150 ms → investigate encode settings or WebTransport earlier.

### P1 — Single-user server-rendered XR (7–8 weeks)

| ID | Task | Features | Owner |
|---|---|---|---|
| P1-1 | Gateway skeleton: Fastify, guest auth, sessions, datasets REST, Postgres + Drizzle migrations (Schema §1) | F-01, F-10, F-12 | SL |
| P1-2 | Worker: dataset indexing (arrays, ranges, bounds) → `dataset.indexed` | F-10, F-12 | SL |
| P1-3 | Worker pipeline adapters: dataset source, colour-by, colour maps, volume + TF, contour, slice, clip, threshold | F-20–F-22 | SL |
| P1-4 | RenderSpec v1 (single implicit branch) + `spec.diff` control channel | — | SL |
| P1-5 | Media protocol v1 (POSE_UP, FRAME, CONTROL, PING/PONG); worker media socket via Caddy | F-30 | SL+CL |
| P1-6 | Client XR shell: R3F + @react-three/xr, input abstraction (controllers, hands, transient-pointer, mouse) | F-34 | CL |
| P1-7 | Remote view compositor: decode, T0 timewarp, T1 mesh warp, depth compositing with local scene | F-30, F-33 | CL |
| P1-8 | uikit component library v1 + Pipeline, Properties, TF editor, Data panels; wrist menu | F-20–F-22 | CL |
| P1-9 | Tools: navigate (grab/scale), slice widget, probe | — | CL |
| P1-10 | Desktop mode (same app, orbit controls, docked panels) | F-34 | CL |
| P1-11 | Telemetry: frame timestamps end-to-end, NDJSON writer, DuckDB views for latency | F-61 | RS |
| P1-12 | Image-regression harness vs pvpython references | — | SL |

**Exit gate (Testing §12):** I-1, I-2, I-9; image regression; Quest 2 checklist; content latency ≤ 150 ms p95 LAN. **Demo:** one scientist explores a VTI volume and a VTU dataset in Quest 2 with filters.

### P2 — Multi-user (7–8 weeks)

| ID | Task | Features | Owner |
|---|---|---|---|
| P2-1 | Loro session doc (Schema §2, single `main` branch); sync channel; Gateway authoritative replica + persistence (updates, snapshots) | F-40, F-60 | SL |
| P2-2 | Gateway scratch-import authz (roles); invites + join flow + QR | F-01, F-02 | SL |
| P2-3 | RenderSpec compiler from Loro doc; `specHash` | — | SL |
| P2-4 | Presence (EphemeralStore): poses, rays, branch, mode | F-41, F-42 | CL |
| P2-5 | Avatars (head + hands, name tags, speaking ring); shared laser pointer; markers | F-41, F-42 | CL |
| P2-6 | LiveKit deploy; voice join; WebAudio spatialization from avatar poses | F-43 | CL |
| P2-7 | Worker: per-user streams (policy `per_user`) for N users; one pipeline shared | — | SL |
| P2-8 | Per-user undo/redo (Loro UndoManager) | F-50 | CL |
| P2-9 | Reconnect state machine (App Flow F15) | N-09 | CL |
| P2-10 | Lightweight local accounts | F-03 | SL |
| P2-11 | Pose-trace bots v1 (bench harness) | — | RS |
| P2-12 | Usability pilot #1 (5 users), fix top issues | — | RS |

**Exit gate:** I-3, I-6, I-7, I-8, I-10; P-1, P-7, P-8; pilot report. **Demo:** remote pair on Quest 2 + desktop, voice, shared edits.

### P3 — Branching, C1 (8 weeks)

| ID | Task | Features | Owner |
|---|---|---|---|
| P3-1 | Branch model in doc: fork, switch, visibility, colours; branch chip | F-44 | CL |
| P3-2 | `packages/merge`: 3-way diff plus dependency validation (Schema §2.7), corpus comparison, stale-preview revalidation and atomic commit | F-44 | CL |
| P3-3 | Pipeline per distinct `specHash` in worker; multiple branches live | — | SL |
| P3-4 | Compare: side-by-side (second stream), diff list | F-44 | CL |
| P3-5 | Merge flow: conflict cards, server preview (`preview.start`), commit, undo merge | F-44 | CL+SL |
| P3-6 | Branch timeline / provenance graph panel; time scrub via Loro checkout | F-45 | CL |
| P3-7 | Data-anchored annotations (marker, text; voice later) | F-48 | CL |
| P3-8 | Follow + presenter mode | F-47 | CL |
| P3-9 | Co-located calibration (2-point) + outline avatars | F-49 | CL |
| P3-10 | Time-series datasets + timestep control | F-11 | SL |
| P3-11 | Stream tracer + seed widget | F-23 | SL |
| P3-12 | Vision Pro pass: gaze-pinch flows, text legibility, perf | — | CL |
| P3-13 | Merge UX pilot (3–5 pairs) | — | RS |

**Exit gate:** P-2..P-6; I-4, I-5; merge pilot report. **Demo:** scenario S1 (diverge–converge) end to end.

### P4 — Divergence-aware streaming (C2) + awareness (C3) (10–12 weeks)

| ID | Task | Owner |
|---|---|---|
| P4-1 | Implement B0 independent, B1 exact-state camera clustering, B2 adaptive; preserve canonical-state and quality invariants (Testing §9) | SL |
| P4-2 | Cluster camera (wide FOV covering members) + per-member reprojection | SL+CL |
| P4-3 | Pose prediction (constant velocity → evaluate alternatives, AQ-4) | SL |
| P4-4 | T2 depth layers: VDI-style supersegments for volumes; depth peeling for meshes; client layered warp | SL+CL |
| P4-5 | Reprojection-quality harness (Testing §6.2) → set `θ_T1`, `θ_T2` | RS |
| P4-6 | Peek via stream reuse (`peek.sub`) + peek window | CL |
| P4-7 | Divergence cues: branch rings (done), divergence meter, ghost frusta, attention markers, off-screen indicators, branch-diff overlay; fade-when-coupled logic | CL |
| P4-8 | WebTransport media upgrade (aioquic) with WS fallback | SL |
| P4-9 | Bench matrix plus component ablations, held-out natural traces, wire accounting, ROI fidelity, and fallback overhead; regression gates on | RS |
| P4-10 | Study mode (App Flow F17) + researcher console | CL+RS |
| P4-11 | Pilot of full study protocol (3 pairs); finalize tasks | RS |

**Exit gate:** B0/B1/B2 comparisons, scientific fidelity, cost accounting, ablations, and held-out trace results (Testing §9). **Decision point:** if B2 does not improve on B1, narrow C2; if useful sharing is rare, report that limitation. C1/C3 remain candidates requiring their own controlled evidence. Do not tune against held-out outcomes to reach a preset savings percentage.

### P5 — Evaluation, artefact, paper (16–20 weeks)

| ID | Task | Owner |
|---|---|---|
| P5-1 | Final system benchmarks (Testing §9), 5 reps/cell | RS+SL |
| P5-2 | Controlled interaction comparisons (Testing §10); recruitment justified by pilot power/precision analysis | RS |
| P5-3 | Analysis: mixed-effects models, thematic analysis, coupling transitions | RS |
| P5-4 | Artefact: tagged release, Docker images, traces, scripts reproducing all figures | SL |
| P5-5 | Paper writing: related work (refresh novelty scan), system, techniques, evaluation | All |
| P5-6 | Supplementary video (Quest 2 + AVP captures) | CL |
| P5-7 | Export: history JSON, ParaView `.pvsm` | SL |
| P5-8 | Public docs site + contributor guide | All |

**Exit gate:** paper submitted; artefact reproduces figures from raw traces.

---

## 4. Critical path

```
P0 spikes → media loop (P1-5/7) → Loro doc + RenderSpec (P2-1/3) → branches + merge (P3-1/2/3)
→ scheduler + cluster camera (P4-1/2) → bench (P4-9) → study (P5-2) → paper
```
IRB runs in parallel from P2 and must be approved before P2-12 pilots involving recording, and certainly before P4-11.

---

## 5. Work that can run in parallel

| Stream | Can proceed independently during |
|---|---|
| UI component library + TF editor | P1–P2 (desktop first, then XR) |
| Bench harness + trace library | From P2 |
| T2 layer research (offline, Python + NumPy) | From P2, merges into P4 |
| IRB + study task design | From P2 |
| Vision Pro adaptation | P3 (after core input abstraction is stable) |

---

## 6. Milestone checklist

| Milestone | Evidence |
|---|---|
| M0 Spikes done | 3 spike reports with numbers in `docs/spikes/` |
| M1 First scientist in VR | Video + latency report |
| M2 First remote pair | Pilot report |
| M3 First diverge–converge session | Merge pilot report |
| M4 Divergence-aware streaming works | Bench report (cost vs per-user baseline) |
| M5 Study complete | Dataset + analysis |
| M6 Paper submitted | Submission + artefact |

---

## 7. Risks to schedule

| Risk | Early signal | Response |
|---|---|---|
| Spikes fail budget | P0 numbers | Re-plan tiers; desktop-first research flow while optimizing |
| Team bandwidth | Phase slips > 2 wks | Cut Could/Should features (PRD §8) before research features |
| IRB delay | No approval by end of P3 | Run system benchmarks first; submit systems spin-off (X-1) |
| Novelty threat (new paper appears) | Monthly arXiv/VIS scan | Refresh primary sources and reassess each contribution against its own evidence |
| Hardware (Quest 2 support ends ~2027) | Browser updates stop | Validate on Quest 3 if obtainable; keep AVP results |

---

## 8. Immediate next actions (week 1)

1. Answer open questions Q-002 (GPU), Q-003 (datasets/partners), Q-004 (headset count), Q-007 (domain).
2. Create GitHub repo + project board with P0 tasks.
3. Start P0-1, P0-2, P0-3 in parallel (server) and P0-4 (client).
4. Book weekly sync; first decision review at end of P0.

## 9. Research gap closure checkpoints

| Gate | Deliverable | Decision |
|---|---|---|
| Before P3 merge claim | Labeled dependency-conflict corpus and generic three-way comparator | Retain C1 as supporting engineering unless domain-specific benefits are demonstrated |
| Before P4 tuning | Consented natural traces and frozen calibration/test split | Establish sharing opportunity; reconsider scheduler investment if opportunity is scarce |
| Before P5 participant study | B0/B1/B2, independent interface flags, pilot task/precision report | Freeze protocol and scope; separate interaction and system effects |
| Before submission | Claim-to-evidence table, verified references, implementation status, reproducible figures | Remove claims unsupported by implementation or results; report failures |

These checkpoints are documentation requirements for future implementation. This revision does not claim that the algorithms, corpus, traces, or study already exist.
