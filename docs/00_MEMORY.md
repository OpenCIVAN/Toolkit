# 00 — Project Memory

Living record of decisions, changes, deferred ideas, and open questions for the CIVA Toolkit baseline. **Every change to any baseline doc gets a line here.** Newest entries on top within each section.

---

## 1. Document status

| # | Document | Status | Batch | Last updated |
|---|---|---|---|---|
| 00 | MEMORY (this file) | Active | 1 | 2026-11-04 |
| 01 | PRD | Research-gap revision | 1 | 2026-11-04 |
| 02 | Architecture | Research-gap revision | 2 | 2026-11-04 |
| 03 | TRD | Research-gap revision | 2 | 2026-11-04 |
| 04 | Backend Schema | Research-gap revision | 3 | 2026-11-04 |
| 05 | App Flow | Research-gap revision | 3 | 2026-11-04 |
| 06 | UI/UX Brief | Research-gap revision | 3 | 2026-11-04 |
| 07 | Testing Suite | Research-gap revision | 4 | 2026-11-04 |
| 08 | Development Rules | Research-gap revision | 4 | 2026-11-04 |
| 09 | Implementation Plan | Research-gap revision | 4 | 2026-11-04 |
| 10 | Build Plan (modules, CI, Quest testing) | Research-gap revision  | 5 | 2026-11-04 |

Order is by dependency, not by importance: PRD → Architecture → TRD → Schema → Flow → UI/UX → Testing → Rules → Plan.

---

## 2. Change log

| Date | Doc | Change |
|---|---|---|
| 2026-11-05 | 00 | **M0.4 probe 4 on the GPU machine (GPU volume ray casting, 256³ Marschner-Lobb, default VTK sampling):** 1080p render 19.0 ms p50 / 20.5 ms p95, readback 4.1 / 4.5, render + readback 23.2 / 24.7 ms (about 40 fps before encoding, within the 20–30 ms render budget); 2048² render 61.0 / 67.4 ms, readback 7.9 / 8.6, render + readback 69.0 / 75.3 ms (about 13 fps, against the TRD's 30–45 fps target; readback alone fills the 6–8 ms allowed for readback + encode). Readback runs at about 2 GB/s, so it has headroom. The probe-4 readback numbers replace the earlier extrapolation of about 11 ms. New open question Q-009. The NVENC file from probe 3 checked with ffprobe (H.264 High profile, 1920×1080, 360 frames); NVENC's default is High profile while the M0.5 clips were Main, so the M0.5 decode numbers must be repeated on NVENC output. |
| 2026-11-05 | 00, 02, 03, adr/0013 | **Encoder route decided (D-030); Q-008 and Q-002 resolved:** on the GPU machine the per-user ffmpeg 9.0.2 full build (Gyan, installed with winget) runs under Smart App Control and `h264_nvenc` works: a 5 s 1080p72 clip encoded in 1.45 s (360 frames, 249 fps including startup, with a CPU-generated source, so the encoder is at least that fast), 3.9 MB; **12 of 12 concurrent 720p30 NVENC sessions started and stayed up for the 3 s check, so the limit is at least 12** (the probe stopped at 12; throughput with all running was not measured). TRD §5.4 target is 4 clusters. AQ-3 and TRD §5.4 updated, ADR-13 note added. Smart App Control stayed on. |
| 2026-11-05 | 00 | **M0.4 probes 1 and 2 run on the GPU machine:** `pvpython` renders offscreen on the RTX 3060 (OpenGL 4.5, NVIDIA 610.60; not a software renderer); a 1080p RGBA readback costs 5.5 ms p50 / 6.3 ms p95 for a trivial scene (about 11 ms extrapolated for 2048², untested, against a 6–8 ms budget for readback + encode); 256³ synthetic volumes written and verified. ParaView's Python bundles numpy 1.26.4 and Python 3.12.10, so worker code must run on numpy 1.26 and 2.x (pure modules tested on both). Probe 3 did nothing: ffmpeg is not installed (user's decision). Probe 4 (`volume_probe.py`, GPU volume rendering) added. Report started: `docs/spikes/m0.4-paraview-nvenc.md`. |
| 2026-11-05 | 00, adr/0013 | **Q-008 render side unblocked; M0.4 re-planned (D-029):** on the GPU machine the installed ParaView 6.2.0 `pvpython` (Kitware-signed) runs `import socket, numpy, vtk` under Smart App Control (first launch slow, second run `ok`), unlike the conda-forge Python that was blocked. M0.4 will use that `pvpython` as the worker's ParaView; pixi stays for Linux CI and lint/type/test of the non-ParaView Python. Still untested: offscreen GPU rendering through `pvpython` and any NVENC path; probe scripts are in `services/render-worker/probes/`. Smart App Control stays on. ADR-13 gets an update note. |
| 2026-11-05 | 00, 03 | **GPU machine confirmed and recorded (Q-002 answered, partly):** the user will use the Windows work PC as the GPU machine. `nvidia-smi`: NVIDIA GeForce RTX 3060, 12 GB VRAM (12288 MiB), driver 610.60, CUDA 13.3, WDDM; Ampere-generation NVENC. The NVENC concurrent-session limit is driver-enforced on GeForce and not yet measured (AQ-3, to be measured in M0.4). TRD §5.4 now names the reference GPU. **New fact for Q-008:** ParaView 6.2.0 (native installer) is installed on this PC and was running, so Kitware's signed binaries are not blocked by Smart App Control; whether its bundled `pvpython`, and an NVENC encoder path, run under the policy is untested. Smart App Control itself stays on; nobody has been asked to turn it off. |
| 2026-11-05 | 00 | **M0.5 measured on a Quest 2:** all 864 frames decoded and uploaded at 720p and 1080p, no decoder errors. Decode p95 4.6 ms (720p) / 5.6 ms (1080p) against the TRD budget of 5–10 ms; decode → texture p95 18.6 / 19.0 ms against 13–24 ms; upload call 0.4 ms. About 1 % of frames dropped. Slow outliers (decode max 87–99 ms) cannot be classified from summaries; 720p run ended with `inXr: false` unexplained. TR-3 retired for this path; no budget change. Report: `docs/spikes/m0.5-webcodecs.md`. Picture in the headset not yet confirmed by a human. |
| 2026-11-05 | 00 | **First Quest 2 run of the M0.5 spike failed at `enter VR`** (`data` null): the spike page never fed `window.__civa.stats`, so `inXr` could not become true although the session very likely started (the console showed the dom-overlay warning in both runs and the "Can't change size while VR device is presenting" warning in the 1080p run). The headless verification missed it because the desktop profile skips Enter VR. Fixed: the page now drives the tracker; the scenario has a `stats live` check that fails on such a page, a shared `enterVr` helper with separate messages for "could not click" and "clicked but no session", and quest-profile fixture tests. Needs a re-run on the headset. |
| 2026-11-05 | 00 | **M0.3 closed** on the Quest 2 hardware result (user decision); its two unverified items (what `screencap` shows in an immersive session, and `quest:record` with scrcpy) moved to a follow-up issue (#117). `docs.yml` first run failed because the link check scanned `node_modules` (fixed in the workflow: excluded `node_modules`, `.pixi`, `graphify-out`; added `workflow_dispatch`); `audit.yml` has not run yet (#112). |
| 2026-11-05 | 00 | **M0.5 (code part):** WebCodecs → WebGL texture spike built (`apps/client` page `spike-webcodecs.html`, clips in `apps/client/public/clips/`, harness scenario `webcodecs-spike`), verified without a headset; write-up skeleton in `docs/spikes/m0.5-webcodecs.md`, **Quest 2 numbers pending**. Decisions in D-028. |
| 2026-11-05 | 00 | **M0.3 passed on a Quest 2:** `pnpm quest:check http://localhost:5173 --scenario hello-webxr` → pass; stats hook, page rendering, enter VR (`inXr` true) and fps 119.7 (≥ 72) all pass, no failing console entries. Quest 2 can run at 120 Hz, so 72 fps is a floor. Four upstream warnings captured and allowlisted (D-027). Evidence on the M0.3 issue; the issue stays open until the work is merged with CI green. |
| 2026-11-04 | 01, 00 | Added short venue/year labels to comparison entries; retained explicit journal, poster, preprint and software distinctions. |
| 2026-11-04 | 01, 00 | Added verified scientific-data precedents: IEEE Visualization 2005 VisTrails and TVCG neuron tracing / collaborative radiation-treatment planning; strengthened scientific overlap comparison without adding venues to table cells. |
| 2026-11-04 | 01, 00 | Removed venue labels from comparison table columns at user request; publication details retained in the reference list. |
| 2026-11-04 | 01, 00 | Added publication venues or explicit preprint/software/book source types to comparison work entries; clarified differentiation as candidate CIVA contributions requiring evidence. |
| 2026-11-04 | 01, 00 | Added explicit side-by-side comparison of ten prior systems with proposed CIVA in PRD §7.1; marked unsupported capabilities Unverified and CIVA research features Planned. |
| 2026-11-04 | 10 | Added research acceptance requirements; module completion status unchanged. |
| 2026-11-04 | 00 | Updated research decisions and source boundaries; historical log retained. |
| 2026-11-04 | 01 | Narrowed candidate contributions, corrected cost claims, replaced absence matrix with verified precedents and publication types. |
| 2026-11-04 | 02 | Specified exact-state compatibility, quality constraints, safe budget fallback, and conditional peek reuse. |
| 2026-11-04 | 03 | Added matched-policy measurement boundaries and separate network accounting. |
| 2026-11-04 | 04 | Added planned scientific merge validation and research telemetry requirements. |
| 2026-11-04 | 05 | Separated interface study factors from bundled scheduler presets. |
| 2026-11-04 | 06 | Distinguished graded awareness from exact render compatibility. |
| 2026-11-04 | 07 | Added B0/B1/B2 comparisons, ablations, held-out traces, scientific fidelity, merge corpus, and controlled interaction studies. |
| 2026-11-04 | 08 | Added evidence and verified-reference rules. |
| 2026-11-04 | 09 | Added gap-closure gates and documented VIS 2027 target versus 2028 scope estimate. |
| 2026-11-04 | README, CLAUDE, ADR-07 | Aligned summaries with corrected claims; no runtime code changes. |
| 2026-11-04 | 00 | **First Quest 2 run of the M0.3 harness:** attached over CDP and read the page, so the adb + CDP path works on hardware. It failed on (1) a console error `OfferSession promise was cancelled because it was called more than once`, caused by `@react-three/xr` offering a session twice under React StrictMode (fixed: `offerSession: false` in `apps/client`), and (2) `fps: 0` with a click timeout, probably the page not rendering because the headset was not worn (fixed in the harness: keep-awake broadcast per Build Plan §5, a CDP click that does not wait for animation frames, and a `page rendering` check with a clear message). `screenshot.blackRatio` was null on the real PNG (format not analysed yet). Needs a re-run on the headset. |
| 2026-11-04 | 00 | **M0.2 closed on a Quest 2 device check** (cube visible and smooth in immersive mode over USB `adb reverse` + `http://localhost:5173`; Quest Browser 154.1.0.32.541101200317, Chromium 154.0.8037.126; no console errors, other warnings seen but not captured). The HTTPS part of its pass test moved to the Q-007 blocker issue (D-026). |
| 2026-11-04 | 00 | **M0.3 (code part):** Quest harness in `tools/quest/` (`@civa/quest-tools`): adb + CDP commands, `hello-webxr` scenario, JSON reports. Pins and decisions in D-025. Not yet run on a headset. |
| 2026-11-03 | 00 | **Risk for ADR-13 / M0.4:** on the user's Windows work PC, Smart App Control (enforcing) blocks unsigned native files, e.g. `pixi run test` fails with `ImportError: DLL load failed while importing _socket: An Application Control policy has blocked this file`. Added Q-008. No decision change yet. |
| 2026-11-03 | 00 | **M0.2 (code part):** hello-WebXR cube in `apps/client`, `window.__civa.stats` test hook, Caddy compose with `local`/`domain` site modes in `deploy/`. Client pins in D-024. Quest check, domain (Q-007) and GPU record (Q-002) still open. |
| 2026-11-03 | all, 08, 00 | **M0.1 monorepo bootstrap:** `Docs/baseline/*` moved to `docs/` (flat; P0-8); ADR-01..13 extracted from Arch §14 into `docs/adr/0001..0013-*.md` (the Arch §14 table stays the index); `docs/spikes/` added. Dev Rules §1.6 + §2 tree now say `docs/`. README + `CLAUDE.md` links updated. Tooling pins in D-023. |
| 2026-11-02 | 10, 02, 03, 08, 09, 00 | **Build plan approved:** new `10_BUILD_PLAN.md` (modules M0.1–M1.12, dev cycle, GitHub Actions, Quest ADB/CDP harness, 2-headset collab test levels L1–L4). TRD §2.3/§2.4/§9/TR-1 + ADR-13 for Windows-native worker (D-021); D-020 `gh issue` exception; Dev Rules §3/§13 + `CLAUDE.md` + `.claude/settings.json` updated; 09 points to 10. |
| 2026-11-01 | 08, 00 | **New rule D-020:** Claude/AI assistants never run `git commit`, `git push`, open PRs, or otherwise write to GitHub on their own for this project; the user commits. Dev Rules §3 + §13 updated; enforced via project `CLAUDE.md` and `.claude/settings.json` deny rules. |
| 2026-11-01 | all | **Baseline finalized:** headers changed from "draft for review" to "approved baseline" (PRD/TRD v0.1.1); status table updated; D-012..D-016 moved Proposed → Accepted (covered by baseline approval). Ready for the user to commit to GitHub. |
| 2026-10-30 | 01 | PRD §2 evidence: added CHI'26 R2 (data cannot leave site) and R4 (setup > 10 s → abandoned) findings to P1/P3. |
| 2026-10-30 | all | **Baseline v0.1 approved by user.** Further changes go through Dev Rules §1.6 / §7. |
| 2026-10-30 | 07, 08, 09 | Batch 4 created: Testing v0.1 (pyramid, property tests P-1..P-8, TS⇄Py contract fixtures, integration I-1..I-10, image regression vs pvpython w/ FLIP/SSIM, reprojection-quality harness, pose-trace bots, netem profiles, nightly perf gates, system + user study protocol H1–H4, phase gates), Dev Rules v0.1 (golden rules, monorepo, trunk-based git, conventions, critical-area change rules, ADR + memory rules, DoD, flags, security, BSD-3), Implementation Plan v0.1 (P0–P5 tasks, Gantt, critical path, decision points; target IEEE VIS 2028). |
| 2026-10-30 | 01 | F-50 undo/redo moved P3 → P2 to match Implementation Plan P2-8 and Testing P2 gate. |
| 2026-10-30 | 04, 05, 06 | Batch 3 approved by user. |
| 2026-10-30 | 04, 05, 06 | Batch 3 created: Backend Schema v0.1 (Postgres DDL, Loro doc schema w/ branches + merge rules by path, RenderSpec JSON + xxHash64 specHash, presence, byte-level media formats, G⇄W msgs, telemetry events), App Flow v0.1 (F1–F17 flows, 4 state machines, desktop parity, edge cases), UI/UX Brief v0.1 (zones, input intent map for controllers/hands/gaze-pinch/desktop, tools, panels, dmm type scale, avatars, divergence cues, merge UX, comfort, a11y). |
| 2026-10-30 | 03 | TRD media type field: PING=4, PONG=5 (aligned with Schema §5.1). |
| 2026-10-30 | 02, 03 | Batch 2 approved by user. |
| 2026-10-30 | 02, 03 | Batch 2 created: Architecture v0.1 (3 planes, C4 diagrams, CRDT branch model, semantic merge, RenderSpec, view-cluster scheduler, tiers T0–T2, ADR-01..12) and TRD v0.1 (stack w/ min versions, device matrix, REST/sync/media/control interfaces, perf budgets, security, observability). |
| 2026-10-30 | 01 | PRD v0.1 approved by user. |
| 2026-10-30 | 00, 01 | Batch 1 created: memory file and PRD v0.1. |

---

## 3. Decision log (ADR index)

Full ADRs will live in `02_ARCHITECTURE.md`. This is the index.

| ID | Decision | Status | Why (short) |
|---|---|---|---|
| D-001 | Core thesis = **divergence-aware collaborative immersive SciVis** (C1 branchable pipeline state, C2 divergence-aware hybrid streaming, C3 divergence awareness UI) | Accepted | Candidate integration hypothesis; branching and multi-viewer rendering have precedents. PRD §7 and Testing §§9–10 define evidence gates. |
| D-002 | VR-first, web-based (WebXR) client | Accepted | Avoid costly web→XR retrofit; one URL for Quest, Vision Pro, desktop. |
| D-003 | Primary headset **Meta Quest 2**; Apple Vision Pro second (from Phase 2); HoloLens 2 dropped | Accepted | Quest 2: fullest WebXR + Chromium transports, weakest GPU (strongest case for server rendering). AVP: cross-vendor claim, gaze+pinch. HL2: discontinued, support ends Dec 2027, flaky WebXR. |
| D-004 | Client-server with server-side rendering + client-side reprojection | Accepted | Standalone headset GPUs cannot render large VTI/VTU interactively; reprojection hides network latency. |
| D-005 | Single NVIDIA workstation deployment; **no Redis** until >1 node | Accepted | Hardware available is one GPU workstation; Redis adds nothing on a single node. Trigger to add: second gateway or render node. **2026-11-02:** workstation = Windows desktop w/ NVIDIA GPU → see D-021. |
| D-006 | Docs delivered in 4 batches with review gates | Accepted | User request. |
| D-007 | Stack: three.js r184+ / R3F 9 / @react-three/xr 6 / uikit (WebGL2), Loro 1.9+, Node 24 + Fastify 5 Gateway, Python 3.12 + ParaView 6.0 EGL + PyNvVideoCodec 2 worker (pixi), Postgres 17, LiveKit 1.13 (voice), Caddy | Proposed (TRD v0.1) | See TRD §2. Exact pins at P0 bootstrap. |
| D-008 | **Refinement of plan:** branches stored explicitly inside one Loro doc per session; Loro version history used for provenance/time travel (not one Loro fork per branch) | Proposed (Arch §7) | Everyone holds all branches → instant switch/diff/peek; one persistence unit. |
| D-009 | Gateway compiles per-branch **RenderSpec**; worker is CRDT-free; `specHash` = state part of divergence | Proposed (ADR-05) | Single source of truth; renderer swappable. |
| D-010 | One Render Worker per session; one pipeline per distinct RenderSpec; one wide-FOV centre view per cluster (not per eye) | Proposed (ADR-06) | Load data once; ≥2× fewer server renders. |
| D-011 | Media goes client⇄worker directly via Caddy; custom binary protocol over WSS → WebTransport; H.264 colour + zstd u16 depth grid (256²) | Proposed (ADR-08/09) | Per-frame pose metadata, depth, no extra hop. |
| D-017 | Project target IEEE VIS 2027; existing full-scope estimate extends into 2028 | Scope/venue reconciliation required (2026-11-04) | No deadline verified; use feasibility gates to assess a narrower contribution or revise target. |
| D-018 | P0 = risk spikes only (EGL+NVENC, WebCodecs→texture, T1 warp on Quest 2, e2e loop) with go/no-go decision points | Proposed (Plan §3) | Kill largest technical risks before building. |
| D-019 | Separate awareness, branching, and rendering comparisons | Revised plan (2026-11-04; Testing §§9–10) | Bundled presets cannot isolate effects; independent factors and matched comparators required. |
| D-020 | **No autonomous GitHub writes by AI assistants:** Claude never runs `git commit`/`git push`, opens PRs, or creates branches/tags/releases for this project; the user commits everything. **Exception (2026-11-02):** Claude may run `gh issue …` (create/edit/comment/close issues); labels, milestones, PRs, commits, pushes stay with the user | Accepted | User rule (2026-11-01); keeps history and authorship under human control. |
| D-021 | Dev/server box = **Windows + NVIDIA**; Render Worker native on Windows (ParaView WGL offscreen + NVENC), rest in Docker Desktop; x264 software encoder for CI (ADR-13) | Accepted (verify in M0.4) | Hardware available; NVIDIA OpenGL in WSL2 containers unreliable. |
| D-022 | Work proceeds module-by-module per `10_BUILD_PLAN.md`; issues created for current + next phase only; Quest automated harness (ADB + CDP) built in M0.3 before feature work | Accepted | User request (2026-11-02): every step testable, on-device checks, fixed dev cycle. |
| D-023 | **M0.1 tooling pins (TRD §1):** pnpm 10.28.0, Node 24 (`.nvmrc`), TypeScript 6.0.3 (not 7.x: typescript-eslint 8.72 supports TS < 6.1), ESLint 10.14 + typescript-eslint 8.72.1, Prettier 3.9.10, Vitest 5.1.0, markdownlint-cli2 0.24.0. Worker pixi env: Python 3.12, NumPy 2, pytest/ruff/mypy (`pixi.lock` generated on the first `pixi install`). ParaView 6 + PyNvVideoCodec + PyAV are added in spike M0.4, not M0.1, to keep CI light. `e2e.yml`/`gpu.yml`/`nightly.yml` are stubs until M1.6/M1.12/M1.11. MPL-2.0 `lightningcss` (build-time, via Vite) allowed in the licence check | Accepted | Exact pins at bootstrap per TRD §1; skeleton packages carry no runtime deps yet. |
| D-024 | **M0.2 client pins:** React 19.3.1, three 0.187.0, @react-three/fiber 9.8.2, @react-three/xr 6.6.32, Vite 6.4.5 + @vitejs/plugin-react 4.7.0 (plugin-react 6 needs Vite 8; TRD minimum is Vite 6), Caddy 2.10. XR store uses `emulate: false` (the IWER emulator double-installs over native `navigator.xr` and pulls a second three.js; IWER tests come in M1.6). **Known upstream warning:** R3F 9.8.2 constructs `THREE.Clock`, which three ≥ r184 marks deprecated, so one console warning remains until R3F switches to `THREE.Timer`; not suppressed | Accepted | Exact pins per TRD §1; the warning is outside our code and cannot be removed by pinning within the TRD minimum (r184+). |
| D-025 | **M0.3 Quest harness (`tools/quest`):** only new dependency is `playwright-core` 1.64.1 (Apache-2.0; attaches over CDP, downloads no browser, so no unsigned binaries for Smart App Control to block). CLI is TypeScript run directly by Node ≥ 22.18 (type stripping, `erasableSyntaxOnly`, `.ts` import suffixes), no build step. Commands: devices, open, enter-vr, metrics, shot, record, check. Pass = all checks pass and no console error/uncaught exception; warnings fail only with `--strict`; allowlist `KNOWN_CONSOLE` holds the D-024 `THREE.Clock` warning. Quest profile needs fps ≥ 72 (rounded), desktop profile ≥ 30 for the headless stand-in. `screencap` black-frame detection decides when to use scrcpy. **Verified on a Quest 2 (2026-11-05):** CDP attach to Quest Browser, the CDP Enter VR click, the keep-awake override, fps reading and console capture. **Still unverified:** what `screencap` shows in immersive mode (black ratio 0.954 on a mostly black scene; the image has not been inspected), the scrcpy flags of `record`, and which of the first-run fixes mattered on their own | Accepted (partly verified on device) | Build Plan §5; everything that can run without a headset is tested, the rest is the manual device check on the M0.2 and M0.3 issues. |
| D-027 | **Known upstream console warnings on a Quest 2 are allowlisted in `KNOWN_CONSOLE`** (still listed under `console.known`, never failing): `Feature 'dom-overlay' is not supported for mode: immersive-vr` (@react-three/xr optional feature), `THREE.WebGLRenderer: Can't change size while VR device is presenting` (R3F resize during a session), and the zustand `create` deprecation notice (@react-three/xr). Together with the D-024 `THREE.Clock` warning these were the only console output of a passing run. Any other warning still shows, and fails under `--strict` | Accepted | They come from dependencies, not our code, and cannot be fixed by pinning within the TRD minimums; hiding them would only hide real warnings later, so the list is explicit and short. |
| D-028 | **M0.5 spike design:** test clips are H.264 **Annex B** (Main profile, AUDs, no B-frames, IDR every 72 frames, 72 fps), the format NVENC emits, so the parser carries over to M1.5; decoder config uses `avc: { format: 'annexb' }` (not yet in lib.dom types, so typed locally). Playback is paced by wall clock, independent of display rate; only the newest decoded frame is uploaded per render tick and older ones are counted as dropped. Upload uses `VideoFrameTexture` + `renderer.initTexture()` and a GPU fence (`fenceSync`, polled per tick), so reported times have one display frame of granularity. `source=synthetic` feeds canvas-made `VideoFrame`s through the same upload path for browsers without an H.264 decoder (verifies code, says nothing about decoding). Results are reported, not gated, and compared with TRD §5.1 (decode 5–10 ms, upload + next frame 8–14 ms) in the write-up. **Measured on a Quest 2 (2026-11-05):** decode p95 4.6–5.6 ms, decode → texture p95 18.6–19.0 ms, both within the TRD §5.1 budgets; the fence-based total includes up to one display frame of polling granularity | Accepted (measured; picture confirmation and follow-ups open) | Everything that can be verified without a headset is, including picture orientation; the real decode and its latency are the spike's actual output. |
| D-029 | **On Windows the worker's ParaView is the installed ParaView 6.2.0 `pvpython`** (Kitware-signed, runs under Smart App Control), not a conda-forge build. The Windows run path is `pvpython -m render_worker...`; pixi stays for Linux CI and for lint, type check and tests of the non-ParaView Python. The encoder path (ffmpeg `h264_nvenc` as a subprocess, PyNvVideoCodec, or software x264 behind the `Encoder` interface) is decided from the probe results, not assumed. Smart App Control is not turned off | Accepted (render side verified: imports only; offscreen GPU rendering and NVENC untested) | ParaView 6.2.0 satisfies the TRD minimum (6.0.x); the signed install avoids the block that stopped the unsigned conda Python, and the probes show whether it renders on the RTX 3060 and whether any NVENC route is allowed before code is written around it. |
| D-030 | **Encoder route: ffmpeg `h264_nvenc` as a subprocess.** The worker pipes raw RGBA frames into ffmpeg's stdin and reads Annex B back from stdout (`-aud 1` so each access unit starts with an AUD, as the client parser needs; `-bf 0`, low-latency settings). Software x264 through the same subprocess (`libx264`) is the fallback behind the `Encoder` interface; PyNvVideoCodec is not needed. Verified on the GPU machine: ffmpeg runs under Smart App Control, NVENC encodes 1080p72, at least 12 concurrent sessions. **Caveat:** the build is unsigned and was allowed to run (apparently by reputation); a different or locally built binary might be blocked, so the ffmpeg path is configurable and a blocked result must be reported, not worked around | Accepted (route verified; end-to-end timings pending) | It is the one route the probes showed working under the policy with no new native libraries inside the worker's Python, and it keeps the encoder swappable (ADR-13). The extra copy through the pipe is a cost to measure in the benchmark, not a reason to avoid it. |
| D-026 | **M0.2 closed on the localhost device check; HTTPS acceptance moves to Q-007.** M0.2's pass test ("Quest opens the https URL, enters VR, no console errors") is split: the VR + console part passed on a Quest 2 over `adb reverse` (localhost is a secure context); the https part is now an acceptance test of the Q-007 domain issue and is repeated once the domain and certificate exist | Accepted (user decision, 2026-11-04) | The domain is outside the code's control and blocked M0.2 indefinitely; the device check already proves the page, the XR session and the browser path. |
| D-013 | Closed filter catalogue; each filter = JSON schema with params + merge rule (`packages/protocol/filters/`) | Accepted (Schema §2.3) | Predictable worker mapping and semantic merge. |
| D-014 | Grab/scale changes *personal* view by default; "Move for everyone" toggles shared `dataTransform` | Accepted (Flow F12) | Avoids one user yanking the data for all. |
| D-015 | Abstract avatars (head + hands, branch ring), no full body | Accepted (UI/UX §7) | Quest 2 cost, uncanny valley; enough for pointing/awareness. |
| D-016 | Cues reflect coupling; graded analysis differences and exact render compatibility remain distinct | Clarified 2026-11-04 | Candidate C3; evaluate awareness independently of scheduling. |
| D-012 | HTTPS via real subdomain → LAN IP + Let's Encrypt DNS-01 (Caddy); mkcert desktop-only | Accepted (TRD §3) | Headsets reject self-signed certs. |

---

## 4. Deferred directions (keep — user asked to revisit)

| ID | Direction | Target venue | Notes |
|---|---|---|---|
| X-1 | **Systems-only paper:** multi-user shared depth-layered (VDI-style) remote rendering for WebXR scivis | IEEE VR, ACM MobiSys, ACM MMSys | Falls out of C2; can be split later with deeper network/scheduling evaluation. |
| X-2 | **HCI-only paper:** branch/merge of visualization pipeline state in immersive collaboration | ACM CHI, CSCW | Falls out of C1+C3; needs a longer qualitative study. |
| X-3 | Data-space-anchored provenance annotations that survive filter/branch changes | VIS / CHI | Gap G4 from research. |
| X-4 | Per-user network-adaptive QoS and participation equity across heterogeneous links | IEEE VR / MMSys | Gap G5. |
| X-5 | Asymmetric VR / desktop / mobile collaboration on the same pipeline | VIS / CSCW | Gap G6. Desktop mode is in MVP anyway. |
| X-6 | VLM/LLM assistant inside the session | — | Explicitly out of scope now. |
| X-7 | HPC / in-situ data source | SC workshops | Low priority; keep a data-source interface stub. |

---

## 5. Open questions

| ID | Question | Owner | Needed by |
|---|---|---|---|
| Q-001 | Final product name (working name "CIVA Toolkit")? | Team | Batch 3 |
| Q-002 | Exact GPU model / VRAM / NVENC generation of the workstation? Drives cluster cap (NVENC session limit), dataset limits. **Answered 2026-11-05:** NVIDIA GeForce RTX 3060, 12 GB, driver 610.60 (CUDA 13.3, WDDM), Ampere NVENC. **NVENC concurrent sessions: at least 12** (12 of 12 started and held; limit not reached; 2026-11-05). Throughput under load not measured. Resolved. | Team | Closed |
| Q-008 | Smart App Control (enforcing) on the Windows work PC blocks unsigned native libraries (conda-forge Python, and later ParaView / PyNvVideoCodec). Is the render-worker GPU box this machine? If so: can IT grant an exception, is there an unmanaged GPU/dev machine, or do we take the ADR-13 fallback (WSL2 / Linux)? Python tests run on CI (Linux) meanwhile. **2026-11-05:** the user confirmed this PC is the GPU machine. ParaView 6.2.0 (native installer, signed) is installed and runs on it, and its `pvpython` imports `socket`, `numpy` and `vtk` under the policy (verified 2026-11-05, D-029). Render side unblocked. Still open: offscreen GPU rendering through `pvpython`, and whether an NVENC path (ffmpeg `h264_nvenc`, PyNvVideoCodec) can run without turning Smart App Control off; probes in `services/render-worker/probes/`. **Resolved 2026-11-05:** ffmpeg 9.0.2 (per-user winget install) runs under the policy and `h264_nvenc` works (D-030); Smart App Control stayed on. If a binary is blocked later, report it. | Team / IT | Closed |
| Q-009 | T1 colour view size and server frame-rate target versus the measured volume rendering cost on the RTX 3060. The TRD assumes about 2048² at 30–45 fps with 20–30 ms render; default VTK volume rendering of a 256³ volume costs about 19 ms at 1080p but about 61 ms at 2048². Options: coarser ray sampling, shading off, a smaller colour view, cheaper readback, a lower server fps for T1. Do not change the TRD before the tuning sweep and a 512³ run. | Team | M0.4 benchmark |
| Q-007 | Domain name available for the workstation (for trusted HTTPS on headsets)? | Team | P0 |
| Q-003 | Pilot datasets + domain partners for the user study (CFD? space weather? medical?) | Team | Batch 3 |
| Q-004 | How many Quest 2 / AVP units available for multi-user tests? (study needs ≥ 2 Quest 2) | Team | P0 |
| Q-005 | Full text of SIGGRAPH Asia 2025 RaaS poster (Choi et al.) — confirm it has no per-user divergence/shared-proxy logic. | Team (ACM DL access) | Before paper submission |
| Q-006 | IRB timeline for the pairs study? Draft starts P0-10; approval needed before P2 pilots with recording. | PI | P2 |

---

## 6. Current research notes (reviewed 2026-11-04)

These notes supersede earlier novelty assertions. Historical change-log entries describe earlier decisions, not current evidence.

- Candidate contribution: evaluated coordination of scientific branching, awareness, and quality-constrained render sharing. No first-system claim is established.
- Exact-state camera clustering is the required baseline. Graded parameter differences explain analysis changes but do not permit sharing different scientific images.
- Unicast fan-out may save rendering/encoding without reducing wire traffic. Peek, fallback, and preview costs must be measured.
- Stable-ID three-way merging is supporting engineering. Scientific validation requires dependency-conflict cases and controlled comparison (Testing §10.1).
- Verified source records and publication types are maintained in [PRD §14](01_PRD.md#14-references-and-verification-record). Branch-Explore-Merge, VisTrails, VRGit, Hybrid XR RaaS, VDI, Coterie, and effect-based caching establish prior overlap. CoBranchMR and RaivenTracks are cited conservatively as preprints; CrossAtlas is cited as software.
- Earlier unsupported feature-absence and numerical claims are not carried forward. Verify full-text passages before reintroducing them.
- Project remains P0. New validation, instrumentation, algorithms, traces, and studies are planned requirements, not completed work.

### Earlier platform notes (2026-10-30; not reverified in this research revision)

- WebGPU inside WebXR ships on none of our headsets (Oct 2026) → client renders with WebGL2.
- WebSocket works on visionOS Safari; past failures were mixed-content/untrusted-cert issues. WebTransport in Safari since 26.4.
- Vision Pro web: immersive-vr yes, immersive-ar **no**.
