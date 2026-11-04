# 01 — Product Requirements Document (PRD)

**Product (working name):** CIVA Toolkit — Collaborative Immersive Visualization & Analytics
**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** none · **Feeds:** Architecture, TRD, all later docs

---

## 1. One-line thesis

> Investigate whether coordinating analysis branching, collaboration awareness, and quality-constrained render sharing reduces rendering and encoding cost while preserving independent scientific exploration and task performance.

This is a research hypothesis. The project is at P0: the WebXR client and test harness provide an initial foundation; the research mechanisms and evaluation remain planned. Capability requirements below are not implemented results.

## 2. Problem

| Problem | Evidence and scope |
|---|---|
| Scientific collaboration needs better coordination and awareness | The ParaView XR usability study [R1] and interviews with 20 domain experts [R2] motivate the problem; their findings do not establish that all existing systems lack collaboration features. |
| Analysts need to explore alternatives and reconverge | Branch-Explore-Merge [R12], VisTrails [R18, R19], and VRGit [R14] establish relevant workflows. CIVA must demonstrate benefits specific to scientific pipeline dependencies and immersive analysis. |
| Remote rendering introduces resource and latency costs | Multi-user ParaView/XR rendering [R5], VDI reprojection [R8], and rendering reuse [R10, R11] are precedents. The open question is when independent scientific analysis permits useful sharing under fidelity constraints. |

Shared analysis state does not imply a shared viewpoint. Equal render states and sufficiently compatible views may permit reuse; diverging parameters, timesteps, occlusion, or viewpoints may eliminate it. Measure this opportunity in natural collaboration rather than assume it.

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
| **Lead analyst**| Owns the dataset and the question; drives the session | Load data, build pipeline quickly, try alternatives, keep a record of what was tried | Quest 2 / Vision Pro |
| **Remote collaborator**| Joins mid-session, explores own hypothesis | See what lead sees, point at features, fork own view, merge findings, talk | Quest 2 / Vision Pro / desktop |
| **Co-located team**| Same room, separate headsets | Shared physical alignment of the dataset, no avatar-in-body collisions, natural voice | Quest 2 ×N |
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
| RQ2 | Under which workloads does adaptive sharing reduce rendering and encoding costs beyond exact-state camera clustering, at matched fidelity and latency, and what happens to actual network traffic? | C2 + benchmarks |
| RQ3 | Does making divergence visible (branch-diff, ghost frusta, peek) improve collaborative task outcomes, awareness, and workload when awareness is varied with branching and scheduler held fixed? | C3 + study |
| RQ4 | How do real collaborators move between coupled and divergent states during scivis tasks? (Measured coupling transitions feed back into C2's scheduler design.) | Study logs |

---

## 6. Candidate contributions and required evidence

| ID | Candidate contribution | Evidence needed |
|---|---|---|
| **C1** | Visualization-specific validation and review of branch merges | Dependency-conflict corpus and comparison with stable-ID three-way merging; generic version history and scalar merge rules are supporting engineering. |
| **C2** | Quality-constrained allocation of shared rendering as analysts separate and reconverge | Matched-tier comparison against independent streams and exact-state camera clustering, scheduler ablations, and held-out collaboration traces. Strongest technical opportunity; not yet demonstrated. |
| **C3** | Awareness and comparison interactions linked to analysis differences and viewing compatibility | Controlled awareness ablation with branching and rendering held fixed; separate branching comparison. Stream reuse can avoid an additional render only when an appropriate stream already exists. |
| **C4** | Reproducible toolkit and empirical characterization of collaboration/rendering tradeoffs | Released implementation, configurations, traces, failure cases, and reproducible analyses. Openness alone is not novelty. |

## 7. Novelty and related work

### 7.1 System comparison with CIVA

**Legend:** Yes = supported by the cited source; Partial = narrower capability described in the cell; Unverified = not established from the sources reviewed; Planned = CIVA requirement awaiting implementation and evaluation. Unverified does not mean absent. The CIVA row describes the proposed system, not completed capabilities. References and publication types are listed in §14.

| System | Browser / WebXR | Multi-user collaboration | Scientific visualization workflows | Branching / merge scope | Shared rendering or computation |
|---|---|---|---|---|---|
| Hybrid XR RaaS [R5] (SA Posters ’25)| Unity/Unreal clients | Yes | ParaView/VTK | Unverified | Remote rendering established; cross-user reuse policy unverified |
| VDI [R8] (PacificVis ’23)| Unverified | Unverified | Remote volume visualization | Unverified | View-dependent representation reused for viewpoint changes; multi-user allocation unverified |
| Coterie [R10] (ASPLOS ’20)| Unity/Daydream implementation | Yes | Unverified | Unverified | Yes: similar background frames cached/reused |
| Effect-based multi-viewer caching [R11] (TOG ’23)| Unverified | Multiple viewers; collaborative analysis unverified | Unverified | Unverified | Yes: world-space/on-surface effect caches |
| Branch-Explore-Merge [R12] (ITS ’12)| Tabletop/tablet implementation; WebXR unverified | Yes | Partial: multidimensional visual exploration | Branch/explore/merge visual query state | Unverified |
| VisTrails [R18, R19] (VIS ’05; book chapter)| WebXR unverified | Partial: provenance-supported collaborative analysis | Yes: scientific workflows and visualization | Workflow versions and comparison; explicit collaborative merge validation unverified | Unverified for multi-user view sharing |
| VRGit [R14] (CHI ’23)| Unverified | Yes | Unverified | VR content versions, branches, previews and reuse | Unverified |
| CoBranchMR [R15] (arXiv ’26)| Unverified | Yes | Unverified | Spatial object branches, merge and conflict resolution | Unverified |
| CrossAtlas [R7] (software) | Yes: WebXR and desktop | Yes | Spatial referencing; scientific pipeline authoring unverified | Unverified | Unverified |
| RaivenTracks [R16] (arXiv ’26)| Unverified | Unverified | Yes: validated visualization specifications | Branchable checkpoints; collaborative merge unverified | Unverified |
| Radiation-treatment planning system [R21] (TVCG ’26) | Unverified | Yes: networked multi-user VR | Patient-specific dose volumes and anatomical structures; comparative volume/surface visualization | Plan comparison established; branch/merge unverified | Cross-user render reuse unverified |
| VR neuron-tracing tool [R20] (TVCG ’18) | Unverified | Unverified | Terabyte-scale microscopy volumes and neuron tracing | Unverified | Scalable data management established; cross-user reuse unverified |
| **CIVA Toolkit (proposed)** | **WebXR/desktop planned; P0 WebXR client exists** | **Planned** | **Curated ParaView/VTK pipelines planned** | **Fork/compare/merge with dependency validation planned** | **Exact-state, quality-constrained view sharing planned; adaptive benefit unproven** |

Venue labels are abbreviated: SA Posters = SIGGRAPH Asia Posters; VIS = IEEE Visualization; TOG and TVCG are journals. arXiv and software labels do not imply conference publication.

The distinctive research hypothesis is coordination across the CIVA columns. This matrix does not establish that the combination is unprecedented or that CIVA outperforms these systems. Rendering reuse alone does not establish bandwidth savings.

### 7.1.1 Prior overlap and CIVA candidate contributions

The final column identifies what CIVA would need to contribute beyond each precedent. These are proposed directions and evidence requirements, not established contributions or a separate contribution for every row. The consolidated C1–C4 candidates and their validation requirements are defined in §6. A direction becomes a defensible paper contribution only after its mechanism, differentiation, and evaluation are demonstrated.

This table describes supported overlap, not an exhaustive feature-absence matrix. Publication status and source links are recorded in §14.

| Work | Established overlap | CIVA candidate contribution — evidence required |
|---|---|---|
| Branch-Explore-Merge [R12] (ITS ’12)| Parallel private exploration and reintegration into shared visual analysis | Scientific pipeline dependencies and their relationship to resource allocation |
| VisTrails [R18, R19] (VIS ’05; book chapter)| Scientific workflow provenance, version navigation, and comparison | Collaborative merge validation and rendering coordination beyond workflow history |
| VRGit [R14] (CHI ’23)| VR branching, history, previews, and collaboration awareness | Task-specific value for scientific analysis |
| CoBranchMR [R15] (arXiv ’26)| Spatial branch/merge and conflict resolution | Scientific dependency conflicts and measured interaction benefits |
| Hybrid XR RaaS [R5] (SA Posters ’25)| Server-side ParaView/VTK with multi-user XR clients | Adaptive sharing policy beyond the server/client architecture |
| VDI [R8] (PacificVis ’23)| View-dependent volume representations for remote viewpoint changes | Multi-user allocation and scientific fidelity evaluation |
| Coterie [R10] (ASPLOS ’20); effect-based caching [R11] (TOG ’23)| Reusing frames or rendering computations in multi-viewer settings | Workload-specific evidence and policy improvements over a simple sharing baseline |
| CrossAtlas [R7] (software) | Browser-based VR/desktop collaboration and Yjs synchronization | CRDT synchronization and cross-device access are implementation choices |
| RaivenTracks [R16] (arXiv ’26)| Branchable validated visualization specifications | Collaborative reconciliation and resource coordination beyond branchable checkpoints |

### 7.2 Claim boundary

The candidate gap is the **evaluated coordination of scientific branching, awareness, and quality-constrained shared rendering**. The checked sources establish substantial component overlap; they do not justify a first-system claim or prove that the complete combination is absent elsewhere. Browser deployment, CRDTs, depth reprojection, branching, and multi-viewer rendering reuse are not independent novelty claims.

The planned scheduler uses an exact render-state compatibility gate plus viewpoint distance. It does not use graded pipeline divergence to share different scientific states. The awareness UI may show graded parameter differences, but these are not interchangeable signals. Improvements beyond exact-state camera clustering must be isolated experimentally (Testing §9).

### 7.3 Publication readiness

Before making a contribution claim: implement the mechanism, pass scientific correctness checks, compare against the simple baseline, evaluate held-out real traces, isolate interaction effects, and report negative results. A useful integration alone does not establish a new technique. If the scheduler adds no benefit beyond the simple baseline, report the characterization and narrow C2 accordingly; do not automatically promote C1/C3 without their evidence.

### 7.4 Target venue

Project target: **IEEE VIS 2027**. The existing full-scope schedule extends into 2028 and therefore does not establish readiness for that target. Reconcile scope and milestones after the P0 and trace-feasibility gates; no submission deadline or acceptance is assumed.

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
| N-06 | Bandwidth per user | ≤ 30 Mbps down at T1 as an engineering target; measure total wire traffic separately from unique encoded bytes | |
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

## 11. Evaluation targets (not observed results)

Numerical budgets are provisional engineering targets, not publication criteria or measured achievements. Freeze analysis thresholds after pilots and before held-out evaluation.

### System (C2)
| Metric | Success threshold |
|---|---|
| Server GPU-ms per user per frame, coupled group (4 users) vs per-user baseline | Provisional engineering aspiration: ≥ 40% on coupled traces; publication claim depends on B2 versus B1 evidence, not this target |
| Network traffic | Report worker egress and per-client ingress including depth, keyframes, control, retransmissions, and peek; no assumed reduction |
| Image quality of shared/reprojected frames vs ground-truth render | FLIP ≤ 0.1 mean (tune after pilot) |
| Content latency | Meets N-03 |
| Graceful degradation when users diverge | Target overhead ≤ 10%; measure scheduler, switching, and fallback overhead and report violations |

### State graph (C1)
| Metric | Threshold |
|---|---|
| Fork / checkout time | ≤ 200 ms |
| Merge with semantic conflicts surfaced correctly | 100% on test suite |
| CRDT doc size after a 60-min session | ≤ 5 MB |

### User study (C1 + C3), controlled ablations per Testing §10
| Measure | Expectation |
|---|---|
| Task accuracy / time on diverge–converge tasks | Test branching and awareness contrasts separately; report effect sizes and uncertainty |
| Workspace awareness (questionnaire) | Test awareness-on versus awareness-off with other capabilities fixed |
| NASA-TLX | Compare branching-on versus shared-state condition with awareness and rendering fixed |
| SUS (collaborative) | Descriptive usability measure; prior studies are context, not a matched control |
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
| Little actual sharing in real sessions (users always diverge) | C2 gain small | Low–Med | RQ4 measures it; still a finding. Measure fallback overhead and revise the contribution if sharing is rare. |
| Prior work appears before submission | Novelty loss | Med | Refresh verified related work before submission; require independent evidence for C1 and C3. |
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

## 14. References and verification record

Checked 2026-11-04 against the linked primary records, author manuscripts, or author-maintained software. Preprints and software are explicitly distinguished from conference publications. IDs are retained for continuity; gaps in numbering are intentional. No missing DOI or venue is filled by inference.

- [R1] Fahim Arsad Nafis et al. *Are We There Yet? Unravelling Usability Challenges and Opportunities in Collaborative Immersive Analytics for Domain Experts*. HCII 2024; acceptance identified in the author record. [Author record](https://arxiv.org/abs/2406.13918).
- [R2] Fahim Arsad Nafis et al. *Exploring Collaborative Immersive Visualization & Analytics for High-Dimensional Scientific Data through Domain Expert Perspectives*. 2026. [Author record](https://arxiv.org/abs/2602.02743) identifies conditional CHI 2026 acceptance and links [ACM DOI](https://doi.org/10.1145/3772318.3791203); no stronger status inferred from that record.
- [R5] Jin Sung Choi, Yongwan Kim, Suran Park, Ki-Hong Kim. *A Hybrid XR Framework for Collaborative Scientific Visualization: Rendering-as-a-Service with ParaView and Real-Time Engines*. SIGGRAPH Asia 2025 Posters. [DOI](https://doi.org/10.1145/3757374.3771507), [institutional record](https://ksp.etri.re.kr/ksp/article/read?id=72393).
- [R7] *CrossAtlas*, author-maintained software repository; cited here as software, not as a verified conference publication. [Repository](https://github.com/AlexanderHYang/cross-atlas). Supports the WebXR/Yjs implementation statements only.
- [R8] Aryaman Gupta et al. *Efficient Raycasting of Volumetric Depth Images for Remote Visualization of Large Volumes at High Frame Rates*. PacificVis 2023, pp. 61–70. [Author record](https://arxiv.org/abs/2206.08660), [DOI](https://doi.org/10.1109/PacificVis56936.2023.00014).
- [R10] Jiayi Meng, Sibendu Paul, Y. Charlie Hu. *Coterie: Exploiting Frame Similarity to Enable High-Quality Multiplayer VR on Commodity Mobile Devices*. ASPLOS 2020. [Author manuscript](https://ranger.uta.edu/~jmeng/pubs/asplos20.pdf), [DOI](https://doi.org/10.1145/3373376.3378516).
- [R11] Alexander Weinrauch et al. *Effect-based Multi-viewer Caching for Cloud-native Rendering*. ACM Transactions on Graphics 42(4), 2023. [DOI](https://doi.org/10.1145/3592431), [institutional record](https://tugraz.elsevierpure.com/en/publications/effect-based-multi-viewer-caching-for-cloud-native-rendering/).
- [R12] Will McGrath et al. *Branch-Explore-Merge: Facilitating Real-Time Revision Control in Co-Located Collaborative Visual Exploration* (author-manuscript title). ITS 2012. [Author manuscript](https://www.cs.au.dk/~elm/pdf/bem.pdf), [proceedings DOI](https://doi.org/10.1145/2396636.2396673).
- [R14] Lei Zhang, Ashutosh Agrawal, Steve Oney, Anhong Guo. *VRGit: A Version Control System for Collaborative Content Creation in Virtual Reality*. CHI 2023. [Institutional record](https://researchwith.njit.edu/en/publications/vrgit-a-version-control-system-for-collaborative-content-creation/), [DOI](https://doi.org/10.1145/3544548.3581136).
- [R15] Niloofar Sayadi et al. *CoBranchMR: Supporting Parallel Design and Conflict Resolution in Mixed Reality*. 2026, arXiv preprint. [Author record](https://arxiv.org/abs/2609.27235). No conference status is required for the overlap claim here.
- [R16] Ella Hugie et al. *RaivenTracks: Branching Provenance for Conversational Visualization Workflows*. 2026, arXiv preprint. [Author record](https://arxiv.org/abs/2608.14869). No conference acceptance claimed.
- [R18] Juliana Freire et al. *VisTrails*, in *The Architecture of Open Source Applications*, volume 1. [Author-written chapter](https://aosabook.org/en/v1/vistrails.html). A technical book chapter, not a conference paper.

- [R19] Louis Bavoil et al. *VisTrails: Enabling Interactive Multiple-View Visualizations*. IEEE Visualization 2005. [IEEE publication record](https://ieeexplore.ieee.org/document/1532788/), [author manuscript](https://hvo.github.io/papers/vis2005.pdf), [DOI](https://doi.org/10.1109/VISUAL.2005.1532788). Establishes scientific visualization pipelines, multiple views, and caching of overlapping pipeline computations; this is distinct from multi-user image-stream sharing.
- [R20] Will Usher et al. *A Virtual Reality Visualization Tool for Neuron Tracing*. IEEE Transactions on Visualization and Computer Graphics 24(1), 994–1003, 2018 issue; published online in 2017. [Author manuscript](https://pmc.ncbi.nlm.nih.gov/articles/PMC5722662/), [DOI](https://doi.org/10.1109/TVCG.2017.2744079).
- [R21] Kiet Tran et al. *Designing a Collaborative Immersive Visualization System for Radiation Treatment Planning Teams*. IEEE Transactions on Visualization and Computer Graphics 32(7), 6712–6725, 2026. [Institutional publication record](https://experts.umn.edu/en/publications/designing-a-collaborative-immersive-visualization-system-for-radi/), [DOI](https://doi.org/10.1109/TVCG.2026.3686821). Positive feature claims here are supported by the institutional abstract; branch/merge and render-allocation details require full-text comparison. No conference presentation is inferred from the journal venue.

These additional scientific-data sources were checked on 2026-11-04. R21 is a direct collaborative scientific-visualization precedent. It strengthens the need to differentiate CIVA beyond multi-user VR, widgets, and comparison. R19 also establishes computation reuse within scientific visualization, narrowing broad reuse claims.

Unused bundled or incomplete entries from the earlier draft were removed rather than completed from memory. This is not a finding that those works are nonexistent. Future additions require a title/author match, an identifiable primary source, and an explicit publication type. Feature-absence and numerical claims require the relevant full-text passage, not merely a title or abstract.
