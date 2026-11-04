# 07 — Testing Suite

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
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
| P-5 Conflict completeness | Every incompatible same-path edit appears as a structural conflict; dependency issues are validated separately, including disjoint edits |
| P-6 Hash equivalence | Equal canonical render state yields equal hashes; canonical equality is checked on a hash match. Test quantization boundaries and forced collisions; hashing is not a proof of equality |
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
- **Conditions:** independent streams, exact-state camera clustering, and adaptive sharing (defined in §9); tiers T0/T1/T2 where implemented; users 1, 2, 4, 6, 8. Forced sharing is a constrained reference, not a valid substitute for different scientific states.

### 8.2 Metrics (from Schema §6)
Report rendering GPU time, encoding time, scheduler CPU time, total worker egress, per-client ingress, unique encoded bytes, frame rate/drops, content latency p50/p95, edit-to-pixels p95, target-pose fidelity, cluster churn, fallback time, and client frame time. Use Schema §6.1 measurement boundaries.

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

## 9. Research evaluation - system study (RQ2, RQ4)

All mechanisms and experiments in this section are planned. Numerical targets in the PRD are not results.

### 9.1 Required comparators

| Condition | Configuration | Purpose |
|---|---|---|
| B0: independent | One stream per user, same tier and reconstruction path as other policies | Isolate sharing from stereo-versus-depth representation changes |
| B1: simple sharing | Equal canonical RenderSpecs, fixed calibrated camera-distance threshold, current poses, fixed tier; common safety guard and independent fallback | Establish the benefit of exact-state sharing and simple camera clustering |
| B2: adaptive | B1 plus prediction, hysteresis, and quality-constrained budget/tier policy | Test incremental policy value beyond B1 |
| Constrained shared reference | One state/view only when the task actually permits it | Cost reference; not a fair independent-exploration baseline |

B1 uses the same per-member quality limits as B2; safety is not withheld to manufacture gains. Primary comparison uses a fixed tier. Tier adaptation is a separate experiment against a fixed-tier cost/quality frontier. Match resolution, codec, target rate, dataset, and network; report changes needed to meet constraints. An external trame implementation is contextual unless its capabilities and measurement conditions are matched.

### 9.2 Workloads and calibration

- Collect consented natural collaboration traces before scheduler tuning: joint inspection, independent hypotheses, and reconvergence. Include different timesteps/transfer functions, opposite viewpoints, rapid motion, and prolonged solo work. Do not instruct participants to remain close for efficiency.
- Separate pilot/calibration sessions from held-out test sessions by pair and dataset/task where feasible. Freeze thresholds and the analysis plan before held-out evaluation. Synthetic together/pairs/spread traces are stress tests, not evidence of normal behavior.
- Report time spent in equal render states, pose-compatible states, and quality-safe sharing; cluster occupancy and duration; branch transitions; rejection and fallback reasons. These measurements determine whether the central opportunity exists.
- Cover VTI volumes, VTU meshes, and VTP surfaces at multiple sizes, including at least one real domain dataset. Report dataset licenses and all exclusions. Test 1–8 users within supported capacity; record overload rather than omit it.
- Pilot repeated runs to estimate variance; five runs per selected cell are a starting budget, not a power justification. Predefine the primary matrix and justify reduced secondary sweeps.

### 9.3 Fidelity and costs

Use independent renders at each actual displayed pose/state as image references. Report FLIP/SSIM together with ROI errors, disocclusion, and scientifically relevant feature measures: boundary displacement for surfaces/isosurfaces, visibility of thin structures, and landmark or feature-detection errors for volumes. Domain review defines task-specific tolerances before testing; whole-image averages cannot certify scientific correctness.

Measure total render/encode/scheduler cost, state-update work, keyframes, preview and peek, queueing, and client decoding/reprojection. Count each shared render once. Report GPU-ms per wall-second and per delivered valid frame, alongside frame rate and latency. Measure actual worker egress and per-client ingress; unique encoded bytes are a separate statistic. Unicast sharing has no assumed bandwidth gain.

### 9.4 Ablations and analysis

Ablate prediction, hysteresis, and budget/tier adaptation individually. Keep the common quality guard in all live conditions; evaluate guard-disabled failure cases offline only. Include no-sharing workloads to quantify fallback and churn overhead, and budget exhaustion to check that incompatible states are never merged.

Report B2–B1 and B1–B0 effects with confidence intervals at the independent trace/session level; frames are not independent replicates. Show cost/quality/latency tradeoffs and per-workload failures. Replay estimates technical cost under recorded behavior; it cannot establish how a different policy would change that behavior. Confirm comfort and task effects in live sessions.

**C2 decision gate:** if B2 does not improve on B1 at matched constraints, narrow the technique claim. If natural traces rarely permit sharing, report that limitation; do not retune on the held-out set or require a favorable 40% result.

## 10. Research evaluation - merge and interaction studies (RQ1, RQ3, RQ4)

### 10.1 Scientific merge corpus

Compare generic stable-ID three-way merging with the proposed dependency-validation stage using identical edits and user decisions. Include compatible controls, same-path conflicts, deleted upstream nodes, cycles introduced by combined edits, array/association mismatches, transfer-function domain changes, invalid timesteps, and stale annotation anchors. Include disjoint edits that each execute separately but fail or change interpretation when combined.

Have domain-informed reviewers label expected handling before the evaluation; record disagreements. Measure invalid merges accepted, valid merges blocked, issue localization, resolution time, and recovery success. Distinguish executable validity from analytical meaning: the latter requires review and cannot be certified by schema checks. Test stale-preview revalidation and atomic rollback. Report held-out cases and failures, not only handpicked demonstrations.

### 10.2 Controlled interaction comparisons

| Comparison | Vary | Hold fixed | Primary outcome |
|---|---|---|---|
| Awareness | Analysis-difference cues and peek enabled/disabled | Branching enabled, independent streams, voice, roles, dataset/task, basic presence | Workspace awareness and coordination errors |
| Branching | Shared-state workflow versus fork/compare/validated merge | Independent streams, same basic awareness/presence and voice | Task accuracy and completion time |
| Integrated validation | Adaptive versus independent rendering with full interface | Branching, awareness, task, and fidelity constraints | Server cost, task performance, and comfort |

A forced-shared / forced-individual / full-system comparison may be supplementary, but cannot isolate mechanisms. The awareness contrast evaluates a cue bundle; individual cue claims require additional ablations. Rendering policy and interface conditions are independent configuration factors (Schema §5.6 and Flow F17), not three interchangeable presets.

Plan counterbalanced matched tasks with verifiable outcomes and an exploratory insight task, training to a common criterion, breaks, and randomized order. The initial recruitment budget of 12–16 pairs plus 3–5 pilot pairs must be revised using power or precision analysis for the primary pair-level contrast. Do not assume it powers every comparison; split studies or narrow questions if necessary.

Use pair/task as the unit for collaborative outcomes and model participant ratings with their nesting within pairs. Predefine primary outcomes, exclusion rules, multiplicity handling, and smallest meaningful effects. Report confidence intervals and effect sizes. A nonsignificant difference does not establish preserved performance; use a justified noninferiority margin and adequate precision when making that claim. Treat SUS, NASA-TLX, comfort questionnaires, and interviews as complementary measures; historical usability scores are not matched controls.

Obtain GMU IRB approval before participant pilots; consent separately for audio and pose recording, minimize identifying data, and define retention. Include remote Quest pairs as the main setting; cross-device and co-located results are exploratory unless separately powered.

### 10.3 Hypotheses and limits

- H1: Branching improves the selected task outcome relative to shared-state work with rendering and awareness fixed.
- H2: The awareness bundle improves awareness with branching and rendering fixed.
- H3: Adaptive sharing reduces server cost beyond B1 on held-out traces at the predefined fidelity/latency constraints.
- H4: Integrated adaptive operation preserves task performance and comfort within predefined margins while reducing server cost compared with independent rendering.

These are hypotheses, not expected findings. C1/C3 require their own evidence if C2 fails. Release consent-compatible traces, run manifests, analysis scripts, and negative cases with the artifact.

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
| P3 | P-2..P-6; I-4, I-5; dependency-validation corpus; stale-preview/atomicity checks; merge UX pilot |
| P4 | B0/B1/B2 comparison and ablations; held-out trace feasibility; ROI fidelity; wire accounting; fallback overhead; regression gates green |
| P5 | Study §10 complete; artefact package reproduces paper figures from raw traces |
