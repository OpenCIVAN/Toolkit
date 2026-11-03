# 01 — Product Requirements Document (PRD)

**Product (working name):** CIVA Toolkit — Collaborative Immersive Visualization & Analytics
**Version:** 0.1.1 (approved baseline) · **Date:** 2026-11-01
**Depends on:** none · **Feeds:** Architecture, TRD, all later docs

---

## 1. One-line thesis

> In collaborative immersive scientific visualization, **how far collaborators have diverged** — in pipeline state and in viewpoint — should be a first-class runtime signal. It should drive what the system shows people about each other *and* how the server spends its rendering and bandwidth.

Everything in this PRD exists to build, test, and publish that idea on a working, open-source, web-based VR toolkit for VTK data (VTI, VTU, VTP).

---

## 2. Problem

Domain scientists analyse large 3D/4D simulation and observation data (volumes, unstructured meshes, surfaces). They increasingly work in distributed teams. Three problems block them today:

| # | Problem | Evidence |
|---|---|---|
| P1 | **Collaborating in immersive scivis is painful.** Existing tools give no voice, poor awareness of what others see, no roles, no persistence, no shared pointing, and no undo. | Usability study of ParaView XR collaboration: collaborative SUS 32.8 (benchmark 68), higher mental demand when collaborating [R1]. Experts reject tools whose setup exceeds ~10 s [R2]. |
| P2 | **Real analysis diverges and re-converges.** Experts explore alternatives in parallel (different isovalues, transfer functions, clip planes) and then compare. Tools force either one shared state (blocks parallel work) or fully separate sessions (loses shared context). No tool tracks or merges the branches. | 20-expert interview study calls for a branch/merge provenance graph; current tools are linear [R2]. Branch-Explore-Merge found users spent 40–80% of time in private views [R12]. |
| P3 | **Headsets cannot render the data.** Standalone headsets (Quest 2 class) cannot interactively render large VTI/VTU data. Server rendering fixes compute but adds network latency, and naive per-user streaming cost grows linearly with users. | Single-user remote volume rendering exists [R8, R9]; no multi-user scheme for scivis. Experts often may not upload raw data off-site [R2], favouring streams of rendered pixels over shipping data to clients. |

**The insight joining P2 and P3:** when collaborators are tightly coupled (same branch, similar viewpoint) they see nearly the same image, so the server can render once and share. When they diverge, they need separate streams. Divergence is both a *collaboration state* and a *cost driver*. No prior system exploits this.

---

## 3. Goals and non-goals

### Goals
- **G1** Domain scientists in different places (remote) or the same room (co-located) analyse the same VTK dataset together in VR, in real time, with voice and avatars.
- **G2** Any collaborator can **fork** a private branch of the visualization pipeline, explore, then **merge** back or **compare** branches.
- **G3** Headsets stay responsive (native frame rate, no head-motion lag) while heavy rendering runs on a GPU server.
- **G4** Server cost per user **drops** when users are tightly coupled, compared with naive per-user streaming.
- **G5** Same web app runs on Quest 2, Apple Vision Pro, and desktop browser with no install.
- **G6** Results are publishable at IEEE VIS/TVCG tier, backed by system benchmarks and a controlled user study.
- **G7** Open source (BSD-3-Clause), self-hostable on one GPU workstation.

### Non-goals (for this project phase)
- Not a general ParaView replacement — a curated filter set only (§8).
- No AR/passthrough-dependent features (Vision Pro web has no immersive-ar).
- No HoloLens 2 support.
- No LLM/VLM assistant (deferred, see memory X-6).
- No HPC/in-situ integration beyond an interface stub (deferred, X-7).
- No production multi-tenant cloud service.

---

## 4. Users and personas

| Persona | Context | Needs | Device |
|---|---|---|---|
| **Lead analyst** — domain scientist (e.g., CFD, space weather, materials) | Owns the dataset and the question; drives the session | Load data, build pipeline quickly, try alternatives, keep a record of what was tried | Quest 2 / Vision Pro |
| **Remote collaborator** — peer scientist at another site | Joins mid-session, explores own hypothesis | See what lead sees, point at features, fork own view, merge findings, talk | Quest 2 / Vision Pro / desktop |
| **Co-located team** — 2–4 people in one lab | Same room, separate headsets | Shared physical alignment of the dataset, no avatar-in-body collisions, natural voice | Quest 2 ×N |
| **Observer / student** | Watches, asks questions | Follow a presenter's view, low cognitive load, no accidental edits | Desktop or headset, viewer role |
| **Toolkit developer / researcher** | Extends or evaluates the system | Clear APIs, telemetry export, reproducible experiments | Desktop |

### Key scenarios
- **S1 Remote pair, diverge–converge.** Two CFD researchers at different universities inspect a VTU turbulence result. Both start on `main`. One forks to try a higher Q-criterion isovalue; the other keeps tuning the clip plane on `main`. They compare side by side, then merge the better isovalue back.
- **S2 Co-located lab session.** Three team members in one room calibrate a shared origin, gather around a VTI volume, and present findings to a remote fourth member.
- **S3 Presenter mode.** Lead walks observers through a pre-saved branch history; observers follow the lead's view (fully coupled = one shared stream).
- **S4 Reconnect.** A collaborator's Wi-Fi drops; they rejoin and land on the same branch and pose with no lost work.

---

## 5. Research questions

| RQ | Question | Answered by |
|---|---|---|
| RQ1 | Can a CRDT-based, branchable visualization-state graph support fluid fork / compare / merge of scivis pipelines (filters, transfer functions, clip planes, timesteps, cameras) with scivis-aware conflict handling? | C1 + study |
| RQ2 | How much server GPU time and bandwidth per user does divergence-aware shared streaming save versus per-user streaming, across coupling levels, while keeping image quality and latency acceptable? | C2 + benchmarks |
| RQ3 | Does making divergence visible (branch-diff, ghost frusta, peek) improve collaborative task outcomes, awareness, and workload versus forced-shared or forced-individual baselines? | C3 + study |
| RQ4 | How do real collaborators move between coupled and divergent states during scivis tasks? (Measured coupling transitions feed back into C2's scheduler design.) | Study logs |

---

## 6. Contributions (paper-level)

| ID | Contribution | Type |
|---|---|---|
| **C1** | **Branchable Visualization State Graph (BVSG).** A CRDT document representing the full vis pipeline (data source, filter DAG, parameters, transfer functions, clip/slice widgets, timestep, cameras, annotations) with native fork, checkout, compare and merge, plus *semantic* merge rules for scivis parameters (e.g., isovalue, TF control points, clip planes) instead of plain last-writer-wins. | Technique + system |
| **C2** | **Divergence-aware hybrid streaming.** The server groups users into *view clusters* by a divergence metric (render-affecting state difference + viewpoint difference). Each cluster gets one depth-augmented proxy stream; the headset reprojects locally at native frame rate. Proxy tiers: T0 stereo video, T1 colour+depth warp, T2 depth-layered proxies (VDI-style for volumes, depth-peeled for meshes). | Technique + system |
| **C3** | **Divergence awareness interface.** In-VR cues showing who is on which branch and how it differs (branch-diff overlays, ghost frusta, divergence indicators), and **peek** — instantly view a collaborator's perspective by reusing their existing stream at zero extra render cost. | Interaction design |
| **C4** | **Open-source toolkit + evaluation.** Web-based, VR-first, self-hostable artifact; benchmark suite with recorded pose/state traces; controlled pairs study. | Artifact + empirical |

---

## 7. Novelty and related work

### 7.1 Comparison matrix

Legend: ● yes · ◐ partial · ○ no · ? not confirmed from public material

| System | Web / no install | Server render for XR | Multi-user | Per-user divergent views | Branch/merge of vis pipeline | Divergence-driven render sharing | VTK formats | Voice |
|---|---|---|---|---|---|---|---|---|
| ParaView XRInterface + collab [R3] | ○ | ○ (local GPU) | ● | ◐ (own camera) | ○ | ○ | ● | ○ |
| Kitware trame / vtk.js WebXR [R4] | ● | ○ (XR only via local vtk.js) | ○ | ○ | ○ | ○ | ● | ○ |
| Hybrid XR RaaS w/ ParaView, SIGGRAPH Asia'25 poster [R5] | ○ (Unity/Unreal) | ● | ● | ? | ○ (authoritative server, role priority) | ○ | ● | ? |
| ASCRIBE-XR (LBNL'25) [R6] | ○ (Godot) | ○ | ● | ◐ | ○ | ○ | ◐ | ● |
| CrossAtlas'26 [R7] | ◐ | ○ | ● | ◐ | ○ (Yjs shared state, no branching) | ○ | ○ | ? |
| VDI remote volume rendering [R8] | ○ | ● | ○ (single viewer) | — | ○ | ○ | ◐ | ○ |
| Coterie / Firefly / multi-viewer caching [R10, R11] | ○ | ● | ● | ● | ○ | ◐ (games, static/ pre-rendered scenes) | ○ | ○ |
| Branch-Explore-Merge / Spacetime / VRGit / CoBranchMR [R12–R15] | ○ | ○ | ● | ● | ◐ (objects/content, not dataflow pipelines) | ○ | ○ | ◐ |
| RaivenTracks'26 [R16] | ● | ○ | ○ | ○ | ◐ (version tree over pipeline specs; desktop, single user) | ○ | ◐ | ○ |
| **CIVA (this work)** | ● | ● | ● | ● | ● | ● | ● | ● |

### 7.2 What is *not* novel (and we will say so)
- CRDT state sync in XR collaboration (CrossAtlas uses Yjs).
- Server-side rendering of ParaView data for XR clients (RaaS poster, trame remote view).
- Depth-layered volume proxies with client reprojection (VDI).
- Branching/merging as an interaction pattern (Branch-Explore-Merge, Spacetime, VRGit).

### 7.3 What *is* novel
1. Branching and merging a **scientific visualization dataflow pipeline** in immersive collaboration, with semantic merge for scivis parameters (C1).
2. Using **collaborator divergence** to decide **when to share server rendering** across users in scivis XR — a regime where prior game-focused work (Coterie) found little to share, but where collaborators gather around the same object (C2).
3. Closing the loop: the same divergence signal drives awareness cues and makes **peek free** (C3).
4. Doing all of it in a **browser** on commodity headsets (Quest 2, Vision Pro) from one URL.

### 7.4 Target venues
Primary: **IEEE VIS (TVCG)** full paper (C1–C4 together). Fallbacks / spin-offs: IEEE VR (C2 systems depth), CHI (C1+C3 study). See memory X-1, X-2.

---

## 8. Scope

### 8.1 Feature list (MoSCoW)

| ID | Feature | Priority | Phase* |
|---|---|---|---|
| **Session & identity** ||||
| F-01 | Create / join session by invite link; display name + avatar colour | Must | P1 |
| F-02 | Roles: owner, editor, viewer | Must | P2 |
| F-03 | Lightweight accounts (local auth); SSO later | Should | P2 |
| **Data** ||||
| F-10 | Upload / register VTI, VTU, VTP (incl. parallel `.pvti/.pvtu/.pvtp`) on server | Must | P1 |
| F-11 | Time-series datasets (multiple timesteps) with timestep control | Should | P3 |
| F-12 | Dataset metadata browser (arrays, ranges, bounds, cell counts) | Must | P1 |
| **Pipeline (curated filters)** ||||
| F-20 | Colour by array, colour map presets, scalar range | Must | P1 |
| F-21 | Transfer-function editor for volume rendering | Must | P1 |
| F-22 | Contour / isosurface, slice, clip (plane + box), threshold | Must | P1 |
| F-23 | Streamlines / stream tracer from a seed widget | Should | P3 |
| F-24 | Glyphs, calculator | Could | P4 |
| **Rendering** ||||
| F-30 | Server-side rendering with client reprojection (T0, T1) | Must | P1 |
| F-31 | Depth-layered proxies (T2) | Must (research) | P4 |
| F-32 | View-cluster scheduler (divergence-aware sharing) | Must (research) | P4 |
| F-33 | Local client rendering of avatars, widgets, pointers, annotations, UI | Must | P1 |
| F-34 | Desktop (non-XR) mode of the same app | Must | P1 |
| **Collaboration** ||||
| F-40 | Real-time shared pipeline state across users | Must | P2 |
| F-41 | Avatars (head + hands/controllers), name tags | Must | P2 |
| F-42 | Shared laser pointer and 3D markers | Must | P2 |
| F-43 | Spatial voice chat | Must | P2 |
| F-44 | Fork / switch / compare / merge branches | Must (research) | P3 |
| F-45 | Branch history timeline (provenance graph) in VR | Must | P3 |
| F-46 | Divergence awareness cues + peek | Must (research) | P4 |
| F-47 | Follow / presenter mode | Should | P3 |
| F-48 | Data-anchored annotations (text/voice notes pinned in data space) | Should | P3 |
| F-49 | Co-located mode: shared origin calibration | Should | P3 |
| F-50 | Per-user undo / redo | Must | P2 |
| **Persistence & research instrumentation** ||||
| F-60 | Save / restore session state (all branches) | Must | P2 |
| F-61 | Per-frame telemetry + pose/state trace recording and replay | Must (research) | P1 |
| F-62 | Export session history (JSON) and ParaView state (`.pvsm`) | Could | P5 |

\* Phases defined in `09_IMPLEMENTATION_PLAN.md` (P0 spike → P1 single-user server-rendered XR → P2 multi-user → P3 branching → P4 divergence-aware streaming → P5 evaluation).

### 8.2 Out of scope (this phase)
AR/passthrough features · HoloLens 2 · HPC/in-situ · LLM/VLM · mobile-phone AR · multi-tenant cloud · arbitrary ParaView plugins · datasets beyond §9 size limits.

---

## 9. Non-functional requirements

| ID | Requirement | Target | Notes |
|---|---|---|---|
| N-01 | Headset frame rate | Native refresh (Quest 2: 72 Hz min, 90 Hz goal; AVP: 90 Hz) | Local reprojection must never block on network. |
| N-02 | Head-motion latency | Bounded by local display pipeline (no network in loop) | Achieved by reprojection. |
| N-03 | Content latency (pose → updated server frame shown) | ≤ 100 ms p95 on LAN Wi-Fi 6; ≤ 200 ms p95 on campus WAN | Measured end to end via F-61. |
| N-04 | State-sync latency (edit → visible to others) | ≤ 150 ms p95 LAN | Excludes server re-render time. |
| N-05 | Voice mouth-to-ear | ≤ 200 ms | |
| N-06 | Bandwidth per user | ≤ 30 Mbps down at T1; scheduler must reduce aggregate when coupled | |
| N-07 | Concurrent users per session | 2–4 functional (MVP); benchmark to 8 | |
| N-08 | Dataset size (single workstation) | VTI ≤ 512³ float scalars; VTU ≤ 5 M cells; VTP ≤ 10 M triangles | Revisit after GPU confirmed (memory Q-002). |
| N-09 | Reconnect | Rejoin to same branch + state ≤ 5 s, no lost edits | CRDT offline merge. |
| N-10 | Comfort | No forced camera motion; teleport/scale only on user action; stable horizon | See UI/UX brief. |
| N-11 | Security | HTTPS/WSS only, invite tokens, role checks server-side; datasets never leave server unless exported | |
| N-12 | Portability | One codebase: Quest Browser, visionOS Safari, desktop Chrome/Safari/Firefox | Feature-detect, never UA-sniff. |
| N-13 | Openness | BSD-3-Clause; open-source dependencies only (permissive preferred) | |
| N-14 | Reproducibility | Every benchmark replayable from recorded traces | |

---

## 10. Target devices

| Device | Role | Why |
|---|---|---|
| **Meta Quest 2** | **Primary** dev + study device | Fullest WebXR (VR, hands, layers), Chromium transports, easy remote debugging. Weakest GPU = hardest case for the server-rendering argument. Keep Quest 3-compatible (Quest 2 updates end ~2027). |
| **Apple Vision Pro** | Secondary, from Phase 2 | Cross-vendor evidence for the web approach; gaze + pinch (`transient-pointer`) input. VR mode only on the web. |
| Desktop browser | Always | Development, observers, asymmetric participants. |
| HoloLens 2 | Not supported | Discontinued; support ends Dec 2027; unreliable WebXR. |

---

## 11. Success metrics

### System (C2)
| Metric | Success threshold |
|---|---|
| Server GPU-ms per user per frame, coupled group (4 users) vs per-user baseline | ≥ 40% reduction |
| Aggregate bandwidth, coupled group vs baseline | ≥ 40% reduction |
| Image quality of shared/reprojected frames vs ground-truth render | FLIP ≤ 0.1 mean (tune after pilot) |
| Content latency | Meets N-03 |
| Graceful degradation when users diverge | Cost never exceeds baseline + 10% |

### State graph (C1)
| Metric | Threshold |
|---|---|
| Fork / checkout time | ≤ 200 ms |
| Merge with semantic conflicts surfaced correctly | 100% on test suite |
| CRDT doc size after a 60-min session | ≤ 5 MB |

### User study (C1 + C3), pairs, within-subjects: forced-shared vs forced-individual vs divergence-aware
| Measure | Expectation |
|---|---|
| Task accuracy / time on diverge–converge tasks | Divergence-aware ≥ both baselines |
| Workspace awareness (questionnaire) | Higher than forced-individual |
| NASA-TLX | Lower than forced-shared |
| SUS (collaborative) | ≥ 68 (vs 32.8 for prior tool [R1]) |
| Coupling transitions logged | Characterised (RQ4) |

### Project
- Public repo + docs + benchmark traces released with the paper.
- One TVCG-track submission (VIS) ready by end of P5.

---

## 12. Risks

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| Quest 2 GPU too weak for T2 reprojection in WebGL2 | C2 tier weakened | Med | Spike in P0; fall back to T1 on Quest 2, T2 on AVP/desktop; report per-device. |
| NVENC encode + Wi-Fi latency exceeds N-03 | Poor UX | Med | Reprojection hides head motion; measure early; tune GOP/low-latency presets; WebTransport datagrams. |
| Little actual sharing in real sessions (users always diverge) | C2 gain small | Low–Med | RQ4 measures it; still a finding. Scheduler falls back to per-user at no extra cost. |
| Prior work appears before submission | Novelty loss | Med | Monitor arXiv/VIS monthly; keep C1+C3 HCI angle as differentiator. |
| Loro CRDT immaturity for our needs | Rework | Low–Med | Thin state-layer interface; Yjs fallback (ADR in Batch 2). |
| Vision Pro WebXR quirks | Delay secondary target | Med | Feature detection; AVP not on P1 critical path. |
| Single workstation GPU memory limits concurrent workers | Fewer users | Med | Cap clusters; share proxies — which is the point of C2. |
| Small team / schedule | Scope slip | High | MoSCoW above; research-critical features first; desktop mode for fast iteration. |

---

## 13. Assumptions
- One NVIDIA GPU workstation with NVENC is available for the server.
- Study participants can be recruited from domain partners (memory Q-003).
- Wi-Fi 6 or better in the lab for co-located tests.
- HTTPS with a certificate trusted by the headsets is available (local CA or public domain).

---

## 14. References

- [R1] Nafis et al., "Are We There Yet? Unravelling Usability Challenges and Opportunities in Collaborative Immersive Analytics for Domain Experts," HCII 2024. https://arxiv.org/abs/2406.13918
- [R2] Nafis, Li, Su, Chen, Han, "Exploring Collaborative Immersive Visualization & Analytics for High-Dimensional Scientific Data through Domain Expert Perspectives," CHI 2026. https://arxiv.org/abs/2602.02743
- [R3] Kitware, "Collaboration between CAVEInteraction and XRInterface plugins." https://www.kitware.com/collaboration-between-caveinteraction-and-xrinterface-plugins/
- [R4] Kitware trame-vtk. https://github.com/Kitware/trame-vtk ; vtk.js WebXR: https://www.kitware.com/vtk-js-transforms-web-based-visualization-with-immersive-virtual-and-augmented-reality/
- [R5] Choi, Kim, Park, Kim, "A Hybrid XR Framework for Collaborative Scientific Visualization: Rendering-as-a-Service with ParaView and Real-Time Engines," SIGGRAPH Asia 2025 Posters. https://doi.org/10.1145/3757374.3771507
- [R6] ASCRIBE-XR, LBNL, 2025. https://arxiv.org/abs/2507.03170
- [R7] CrossAtlas: Evaluating Projection Techniques for Spatial Referencing in Cross-Reality Collaboration, 2026. https://arxiv.org/abs/2607.28583
- [R8] Gupta, Günther, et al., "Efficient Raycasting of Volumetric Depth Images for Remote Visualization of Large Volumes at High Frame Rates," PacificVis 2023. https://arxiv.org/abs/2206.08660
- [R9] Zellmann et al., remote volume rendering with colour+depth warping. https://arxiv.org/abs/2006.14726
- [R10] Meng et al., "Coterie," ASPLOS 2020. https://ranger.uta.edu/~jmeng/pubs/asplos20.pdf ; Liu et al., "Firefly," USENIX ATC 2020. https://www-users.cse.umn.edu/~fengqian/paper/firefly_atc20.pdf
- [R11] Weinrauch et al., "Effect-based Multi-viewer Caching," ACM TOG 2023. https://doi.org/10.1145/3592431
- [R12] McGrath et al., "Branch-Explore-Merge," ACM ITS 2012.
- [R13] Xia et al., "Spacetime," ACM UIST 2018.
- [R14] Zhang et al., "VRGit," ACM CHI 2023.
- [R15] Sayadi et al., "CoBranchMR," CSCW 2026 demo. https://arxiv.org/abs/2609.27235
- [R16] RaivenTracks: Branching Provenance for Conversational Visualization Workflows, 2026. https://arxiv.org/abs/2608.14869
- [R17] Tang et al., "Collaborative Coupling over Tabletop Displays," CHI 2006; Isenberg et al., "Collaborative Visualization: Definition, Challenges, and Research Agenda," Information Visualization 2011; Gutwin & Greenberg, "A Descriptive Framework of Workspace Awareness," CSCW Journal 2002.

*R12–R14 and R17 cited from known publication records; add DOIs during related-work write-up.*
