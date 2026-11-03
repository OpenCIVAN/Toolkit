# 07 — Testing Suite

**Version:** 0.1 (approved baseline) · **Date:** 2026-11-01
**Depends on:** `02`–`06` · **Feeds:** `08_DEV_RULES.md`, `09_IMPLEMENTATION_PLAN.md`

Two kinds of testing live here:
- **Engineering tests** — does the software work, stay fast, and not regress? (§1–§8)
- **Research evaluation** — does it answer RQ1–RQ4 well enough for the paper? (§9–§10)

---

## 1. Test pyramid

| Layer | Share | Runs | Tools |
|---|---|---|---|
| Unit | ~60% | Every commit (CI) | Vitest (TS), pytest (Py), fast-check / Hypothesis (property-based) |
| Contract / protocol | ~10% | Every commit | Golden binary fixtures shared by TS + Python |
| Integration | ~15% | Every PR | Docker Compose test profile; real Postgres, Gateway, Worker (GPU runner) |
| E2E (multi-client, emulated XR) | ~10% | Every PR (smoke), nightly (full) | Playwright + IWER (Immersive Web Emulation Runtime) |
| Performance / load | ~5% | Nightly + before merge of perf-sensitive PRs | Bench harness + pose-trace bots + netem |
| Device (real headsets) | manual | Each phase gate + release | Checklist §7 |

---

## 2. Unit tests

| Area | What to test | Notes |
|---|---|---|
| `packages/protocol` | Encode/decode every message type; bounds; version mismatch handling | Round-trip property tests |
| Merge engine (client/gateway) | 3-way diff + rules from Schema §2.7 | Table-driven cases per rule + property tests (§3) |
| RenderSpec compiler | Doc → canonical JSON; float rounding; widget inlining; `specHash` stability | Same doc on two machines → same hash |
| Divergence metric + scheduler (worker) | `Dv` math, clustering, hysteresis, budget merging, quality guard | Pure functions, synthetic poses |
| Pose prediction | Constant-velocity extrapolation error on recorded traces | |
| Reprojection math (client) | Matrix/unprojection helpers, depth linearisation | Compared against NumPy reference |
| Pipeline mapping (worker) | Each `FilterType` → correct ParaView proxy + properties | Mock-free: real ParaView, tiny datasets |
| Gateway authz | Role/branch-ownership checks on scratch import | Reject/accept matrix per role (Schema §2.8) |
| UI components | Slider/TF editor logic, branch chip state | React Testing Library (desktop render) |

Coverage target: ≥ 80% lines on `protocol`, merge engine, RenderSpec compiler, scheduler. No global coverage target elsewhere.

---

## 3. Property-based tests (correctness of C1)

| Property | Statement |
|---|---|
| P-1 Convergence | Any interleaving of concurrent ops from N replicas → all replicas equal after sync |
| P-2 Fork isolation | Ops on a fork never change the parent's RenderSpec until merge |
| P-3 Merge determinism | Same (base, ours, theirs, decisions) → same merged state on every machine |
| P-4 No-op merge | Merging an unchanged fork → target unchanged |
| P-5 Conflict completeness | Every path changed differently on both sides appears as a conflict; no others |
| P-6 Hash equivalence | Two branches with equal render-relevant state → equal `specHash`; any render-relevant change → different hash |
| P-7 Undo locality | User undo reverts only that user's ops |
| P-8 Offline merge | Edits made offline merge on reconnect without loss (N-09) |

Generators produce random pipelines (≤ 10 nodes), parameter edits, TF point edits, forks and merges.

---

## 4. Contract tests (TS ⇄ Python)

- `packages/protocol/fixtures/*.bin` + `*.json` describe each media/control message.
- TS encoder writes fixtures; Python decoder must read them identically, and vice versa.
- Any protocol change = new fixture version; old version tests kept until removed deliberately.
- RenderSpec JSON schemas validated by both zod (TS) and `jsonschema` (Python).

---

## 5. Integration tests

Run on the self-hosted GPU runner with `docker compose -f compose.test.yml`.

| ID | Scenario | Pass criteria |
|---|---|---|
| I-1 | Create session → worker starts → first frame | Frame arrives ≤ 3 s; header valid; decodes |
| I-2 | Param edit → new frame with matching `docSeq` | ≤ 500 ms in CI env |
| I-3 | Two clients same branch, close poses | Both in one cluster |
| I-4 | One forks + edits | Separate clusters within 1 scheduler tick after specHash change |
| I-5 | Merge preview | Preview stream shows merged spec; commit updates target |
| I-6 | Worker kill | Gateway restarts; clients recover ≤ 10 s |
| I-7 | Viewer sends edit | Rejected; doc unchanged; error to client |
| I-8 | Reconnect after 30 s offline with local edits | Edits merged; no duplicates |
| I-9 | Dataset formats | Each of VTI/VTU/VTP/pvti/pvtu/pvtp/pvd loads and renders |
| I-10 | Persistence | Restart Gateway → session restored from snapshot + updates |

---

## 6. Rendering correctness

### 6.1 Image regression (worker)
- Reference images rendered by plain `pvpython` (no CIVA code) from the same RenderSpec.
- CIVA worker output (decoded frame) compared with **FLIP** and SSIM.
- Thresholds: FLIP mean ≤ 0.05 (lossy encode only), SSIM ≥ 0.97. Baselines stored with Git LFS; updated only via reviewed PR.
- Test corpus: small public VTK samples + synthetic datasets (analytic fields: sphere distance, Marschner–Lobb, vortex) — no licence issues, small size.

### 6.2 Reprojection quality (client, C2)
- Offline harness (headless Chromium + WebGL2) renders the client reprojection of a server frame to a **target pose**; compare against ground-truth server render at that pose.
- Sweep pose offsets (translation 0–30 cm, rotation 0–30°) per tier (T0/T1/T2) → error curves. These curves set `θ_T1`, `θ_T2` (Arch AQ-5) and become a paper figure.

---

## 7. Device testing (manual, each phase gate)

| Check | Quest 2 | Vision Pro | Desktop |
|---|---|---|---|
| Enter/exit XR, permission prompts | ✓ | ✓ | — |
| Input paths (controller / hands / gaze-pinch / mouse) | ctrl + hands | hands + gaze-pinch | mouse |
| Frame rate ≥ native (Perf HUD) for 10 min | 72 Hz | 90 Hz | 60 Hz |
| Text legibility at defaults (UI/UX §6.1) | ✓ | ✓ | ✓ |
| Voice + spatial audio | ✓ | ✓ | ✓ |
| Reconnect after Wi-Fi toggle | ✓ | ✓ | ✓ |
| Thermal/battery: 45 min session | ✓ | ✓ | — |
| Co-located calibration (2 devices) | ✓ | (P3+) | — |

Record device OS + browser versions in the run notes.

---

## 8. Performance and load

### 8.1 Bench harness (`bench/`)
- **Pose-trace bots:** headless Node clients that join a session, replay recorded pose/state traces (from pilots or synthetic), receive frames, optionally decode, and log telemetry. Cheap enough to simulate 8+ users on one machine.
- **Trace library:** synthetic coupling patterns — *together* (all near), *pairs*, *spread*, *diverge–converge* (fork/merge mid-trace) — plus real traces recorded in pilots.
- **Conditions:** scheduler policy `per_user` vs `shared` vs `adaptive`; tiers T0/T1/T2; users 1, 2, 4, 6, 8.

### 8.2 Metrics (from Schema §6)
Server GPU-ms per user per frame · Mbps per user · content latency p50/p95 · edit-to-pixels p95 · FLIP vs ground truth at displayed pose · cluster count over time · client frame time (real devices).

### 8.3 Network emulation (Linux `tc netem` on the server's interface or a bridge)

| Profile | RTT | Jitter | Loss | BW |
|---|---|---|---|---|
| LAN Wi-Fi 6 | 4 ms | 2 ms | 0% | 300 Mbps |
| Campus | 20 ms | 5 ms | 0.1% | 100 Mbps |
| WAN | 60 ms | 15 ms | 0.5% | 50 Mbps |
| Poor | 120 ms | 30 ms | 2% | 20 Mbps |

### 8.4 Regression gates (nightly)
| Metric | Fails build if |
|---|---|
| Content latency p95 (LAN, 2 users, T1) | > 100 ms or +15% vs last baseline |
| GPU-ms/user (4 users, together trace, adaptive) | +15% vs baseline |
| Client reprojection pass (desktop proxy) | +20% vs baseline |
| CRDT doc size after 60-min synthetic session | > 5 MB |

---

## 9. Research evaluation — system study (RQ2)

| Item | Plan |
|---|---|
| Independent vars | Scheduler policy (per-user / shared / adaptive) × tier (T0/T1/T2) × users (1–8) × coupling trace × network profile |
| Dependent vars | GPU-ms/user, Mbps/user, content latency, FLIP at displayed pose, cluster churn |
| Baselines | Per-user streaming (= what remote rendering does today); trame-style remote view as an external reference |
| Datasets | 3 sizes × 3 types (VTI volume, VTU unstructured, VTP surface), incl. at least one real domain dataset (memory Q-003) |
| Repetitions | 5 runs per cell; report mean + 95% CI |
| Artefact | All traces + configs + scripts released (N-14) |

---

## 10. Research evaluation — user study (RQ1, RQ3, RQ4)

| Item | Plan |
|---|---|
| Design | Within-subjects, 3 conditions: **forced-shared** (one state, one view stream), **forced-individual** (separate views, no branching awareness cues), **divergence-aware** (full system). Latin-square counterbalanced. |
| Participants | 12–16 pairs (24–32 people), domain scientists or graduate students in a relevant field; plus 3–5 pilot pairs |
| Devices | Quest 2 (primary); subset with Vision Pro for cross-device observations |
| Setting | Remote pairs (separate rooms) for main study; co-located session as secondary exploratory block |
| Tasks | Diverge–converge tasks per condition on comparable datasets: e.g., "find the isovalue that best separates the two vortex structures; each explore one hypothesis, then agree" — tasks with a verifiable answer + an open insight task |
| Measures | Accuracy, completion time, workspace awareness questionnaire, NASA-TLX, SUS, co-presence scale, SSQ (comfort), interviews; telemetry: forks, merges, peeks, coupling timeline, verbal coordination (coded from audio with consent) |
| Analysis | Linear/generalised mixed-effects models (condition fixed; pair, participant, task random); thematic analysis of interviews; coupling-transition analysis for RQ4 |
| Ethics | GMU IRB approval before pilots (memory Q-006); consent for audio + pose recording; data anonymised |
| Duration | ~90 min per pair incl. tutorial and breaks; 30-min reminder for comfort |

Hypotheses:
- **H1** Divergence-aware ≥ both baselines in accuracy on diverge–converge tasks.
- **H2** Divergence-aware has higher awareness than forced-individual.
- **H3** Divergence-aware has lower workload than forced-shared.
- **H4** In divergence-aware, server cost per user is lower than forced-individual at equal or better perceived quality (links RQ2 to real behaviour).

---

## 11. CI matrix

| Job | Trigger | Runner |
|---|---|---|
| lint + typecheck (TS, Py) | push | GitHub-hosted |
| unit + property + contract | push | GitHub-hosted |
| integration | PR | self-hosted GPU (workstation) |
| E2E smoke (2 emulated clients) | PR | self-hosted GPU |
| E2E full + bench + image regression | nightly | self-hosted GPU |
| dependency audit (npm audit, pip-audit) | weekly + PR | GitHub-hosted |

GPU runner jobs are serialized to avoid contention with live experiments; a `bench-lock` file prevents CI during user studies.

---

## 12. Phase acceptance gates

| Phase | Must pass |
|---|---|
| P0 | Spike reports for TR-1..TR-3 with numbers |
| P1 | I-1, I-2, I-9; image regression; Quest 2 device checklist; content latency ≤ 150 ms p95 LAN |
| P2 | I-3, I-6, I-7, I-8, I-10; P-1, P-7, P-8; voice; usability pilot (5 users) |
| P3 | P-2..P-6; I-4, I-5; merge UX pilot |
| P4 | Bench §8 full matrix; reprojection curves §6.2; regression gates green |
| P5 | Study §10 complete; artefact package reproduces paper figures from raw traces |
