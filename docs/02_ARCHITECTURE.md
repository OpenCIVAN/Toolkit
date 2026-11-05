# 02 — System Architecture

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `01_PRD.md` · **Feeds:** `03_TRD.md`, `04_BACKEND_SCHEMA.md`, `05_APP_FLOW.md`, `09_IMPLEMENTATION_PLAN.md`

---

## 1. Architectural drivers

| Driver | Source | Architectural consequence |
|---|---|---|
| Headsets too weak for large VTK data | PRD P3, N-08 | Heavy rendering on a GPU server; headset renders only light local content. |
| Head motion must never wait on the network | N-01, N-02 | Client **reprojects** the latest server frame to the current head pose every display frame. |
| Users fork, diverge, merge | PRD C1, F-44 | Visualization state is a **CRDT document with explicit branches**; server rendering is driven by per-branch render specs. |
| Server cost should fall when users are coupled | PRD C2, G4 | **View-cluster scheduler** groups users by divergence and renders one proxy per cluster. |
| One URL for Quest, Vision Pro, desktop | G5, N-12 | Web client, WebXR, feature detection, input abstraction. |
| Research instrument | F-61, N-14 | Every frame and state change is timestamped and traceable; benchmarks replay traces. |
| One GPU workstation, small team | D-005 | Few services, Docker Compose, no Redis/queues until a second node exists. |

---

## 2. Three planes

The system separates traffic by latency and reliability needs.

| Plane | Carries | Path | Transport | Rate |
|---|---|---|---|---|
| **Control / state** | Pipeline edits, branches, annotations, roles, session lifecycle | Client ⇄ Gateway | WSS (Loro sync protocol) + HTTPS REST | Event-driven |
| **Presence** | Head/hand poses, pointer rays, selection, current branch, "peeking at" | Client ⇄ Gateway (fan-out) | WSS (ephemeral, not persisted) | 30–60 Hz |
| **Media** | Render pose uplink; colour + depth proxy frames downlink | Client ⇄ Render Worker (direct, via proxy) | WSS binary (MVP) → WebTransport (upgrade) | 30–45 Hz server frames |
| **Voice** | Audio | Client ⇄ LiveKit SFU | WebRTC | Continuous |

Why split: state must be reliable and ordered; presence is lossy and frequent; media is large and latency-critical. Mixing them on one socket causes head-of-line blocking (a large frame delays a pose update).

---

## 3. Context (C4 level 1)

```mermaid
flowchart LR
  subgraph Users
    Q[Quest 2 user<br/>WebXR]
    A[Vision Pro user<br/>WebXR]
    D[Desktop user<br/>browser]
  end
  CIVA[(CIVA server<br/>single GPU workstation)]
  FS[(Dataset files<br/>VTI / VTU / VTP)]
  Q <--> CIVA
  A <--> CIVA
  D <--> CIVA
  CIVA --- FS
```

---

## 4. Containers (C4 level 2)

```mermaid
flowchart TB
  subgraph Client["Browser client (TypeScript, PWA)"]
    UI[App shell + spatial UI<br/>React / R3F / uikit]
    XR[XR session + input abstraction]
    LS[Local scene<br/>avatars, widgets, pointers, annotations]
    RV[Remote view compositor<br/>decode + reproject]
    SC[State client<br/>Loro doc + presence]
    ST[Stream client<br/>pose up / frames down]
    VC[Voice client<br/>spatial audio]
    TL[Telemetry]
  end

  subgraph Server["GPU workstation (Docker Compose)"]
    CAD[Caddy<br/>TLS, static, reverse proxy]
    GW[Gateway — Node/TS<br/>REST, sync hub, presence hub,<br/>RenderSpec compiler, auth]
    RW[Render Worker — Python + ParaView EGL<br/>pipelines, view-cluster scheduler,<br/>proxy renderer, NVENC encoder]
    PG[(PostgreSQL)]
    LK[LiveKit SFU]
    FSV[(/data volume<br/>datasets, snapshots, traces)]
  end

  SC <-- WSS state + presence --> CAD
  UI <-- HTTPS REST --> CAD
  ST <-- WSS/WT media --> CAD
  VC <-- WebRTC --> LK
  CAD --> GW
  CAD --> RW
  GW <-- local control channel --> RW
  GW --> PG
  GW --> FSV
  RW --> FSV
```

### 4.1 Container responsibilities

| Container | Owns | Does not own |
|---|---|---|
| **Client** | Rendering at native frame rate, reprojection, input, local scene, UI, local CRDT replica, audio spatialization | Heavy data, filters, persistence |
| **Caddy** | HTTPS certificates, static client files, path routing (`/api`, `/sync`, `/media/{session}`) | Business logic |
| **Gateway** | Identity and invite tokens, roles, session lifecycle, authoritative CRDT replica + persistence, presence fan-out, compiling **RenderSpecs** from the CRDT, starting/stopping Render Workers, LiveKit tokens | Pixels |
| **Render Worker** (one process per active session) | Loading datasets, per-branch ParaView pipelines, view-cluster scheduling, rendering proxies, encoding, media sockets, frame telemetry | CRDT, auth decisions, persistence of state |
| **PostgreSQL** | Users, sessions, memberships, dataset catalogue, CRDT snapshots/updates, run metadata | Bulk telemetry, dataset bytes |
| **LiveKit** | Voice routing | Anything else |
| **/data volume** | Dataset files, telemetry traces (NDJSON/Parquet), exports | — |

**Why the Render Worker does not hold the CRDT:** keeps Python free of CRDT bindings, keeps one source of truth (Gateway), and gives the worker a simple, deterministic input (RenderSpec JSON). It also lets us swap the renderer (e.g., VTK.wasm, Omniverse) without touching collaboration code.

**Why one worker per session, not per user or per cluster:** a dataset is loaded once into GPU/host memory and shared by all branches and clusters in the session. Per-user processes would duplicate data and GPU contexts.

---

## 5. Client internals (C4 level 3)

```mermaid
flowchart LR
  IN[Input abstraction<br/>controller / hand / transient-pointer / mouse] --> TOOLS[Tool system<br/>grab, scale, slice, probe, pointer, annotate]
  TOOLS --> SC[State client]
  TOOLS --> LS[Local scene]
  SC -- pipeline + branches --> UI[Spatial UI panels]
  SC -- presence --> LS
  ST[Stream client] -- frames + render pose --> DEC[WebCodecs decoder]
  DEC --> RP[Reprojection shader<br/>T0 / T1 / T2]
  RP --> COMP[Depth compositor]
  LS --> COMP
  COMP --> XRL[XR layer / canvas]
  XRP[XR viewer pose] --> RP
  XRP --> ST
```

Rules:
- **Display loop never waits.** Each XR frame: read latest decoded server frame (if any), reproject to the current eye poses, composite local scene with depth test, submit.
- **Input abstraction** maps all devices to the same intents (`select`, `grab`, `point`, `menu`) so features work on controllers (Quest), hands (Quest/AVP), gaze+pinch (`transient-pointer`, AVP) and mouse (desktop).
- **Local scene** (avatars, widgets, pointers, annotations, UI) is always rendered on the client — it needs zero latency and must look the same in every tier.
- **Depth compositing:** T1/T2 frames carry depth, so local objects (a hand, a slice widget) are correctly occluded by, or occlude, server-rendered data.

---

## 6. Render Worker internals

```mermaid
flowchart TB
  CTRL[Control channel from Gateway<br/>RenderSpec diffs, membership, budget] --> PM[Pipeline Manager]
  PM --> RD[(Shared readers<br/>one per dataset/timestep)]
  PM --> BP1[Branch pipeline A]
  PM --> BP2[Branch pipeline B]
  POSE[Pose uplink per user] --> SCH[View-Cluster Scheduler]
  CTRL --> SCH
  SCH --> VR1[Cluster view 1<br/>EGL offscreen]
  SCH --> VR2[Cluster view 2]
  BP1 --> VR1
  BP2 --> VR2
  VR1 --> ENC[Proxy encoder<br/>NVENC colour + compressed depth]
  VR2 --> ENC
  ENC --> OUT[Media sockets<br/>fan-out to cluster members]
```

| Component | Role |
|---|---|
| Pipeline Manager | Keeps one ParaView pipeline per **distinct RenderSpec** (not per branch: two branches that differ only in annotations share a pipeline). Shares readers across branches. Applies RenderSpec diffs incrementally (change an isovalue → update one filter property). |
| View-Cluster Scheduler | Assigns users to clusters (§8), places a cluster camera, chooses tier per cluster, respects GPU budget. |
| Cluster view | Offscreen EGL render window. Renders a single wide-FOV centre view (not two eyes) plus depth / depth layers. |
| Proxy encoder | Colour → H.264 via NVENC (low-latency, no B-frames). Depth → coarse grid, quantized, zstd. Layers (T2) → per-layer colour atlas + depth ranges. |
| Media sockets | One per user. Receives poses; sends the cluster's frames with the cluster camera pose attached. |

---

## 7. Visualization state model (C1)

### 7.1 Single CRDT document per session, explicit branches

```
SessionDoc (Loro)
├── meta            : title, datasetIds, createdBy
├── branches        : Map<branchId, Branch>
│   └── Branch
│       ├── name, owner, parentBranchId, forkedAtVersion, status (active|merged|archived)
│       ├── pipeline : Tree<FilterNode>  (data source → filters → representations)
│       ├── display  : colour maps, transfer functions, scalar ranges, visibility
│       ├── widgets  : clip planes, slice planes, seed points, boxes
│       ├── time     : current timestep
│       └── bookmarks: saved cameras
├── annotations     : Map<id, Annotation>  (anchored in data space, tagged with branchId)
├── merges          : List<MergeRecord>    (who, from, into, decisions per conflict)
└── roles           : Map<userId, role>
```

Full schema in `04_BACKEND_SCHEMA.md`.

**Decision — branches inside one doc (not one doc per branch).**
- Everyone always has every branch locally → instant switch, instant diff, peek and awareness need no extra fetch.
- One persistence unit per session.
- Loro's built-in version history gives time travel / provenance replay across the whole session (the timeline in F-45).
- Fork = copy branch subtree + record `parentBranchId` and `forkedAtVersion` (the base for 3-way merge).

### 7.2 Branch merge and scientific validation (planned)

CRDT merge resolves *concurrent edits on the same branch* automatically (fine for live co-editing). **Branch merge** is a deliberate user action and uses a 3-way diff: `base` (branch at fork) vs `ours` (target) vs `theirs` (source).

| State element | Merge rule | On conflict |
|---|---|---|
| Scalar parameter (isovalue, opacity, line width) | Take the side that changed; if both changed → conflict | Show both values; user picks one, or keeps both as two filter instances |
| Transfer function | Merge per control point (by id) | Overlay both TFs on the histogram; pick per region |
| Clip / slice widget | Atomic (whole plane) | Show both planes in the data; pick one |
| Filter DAG | Structural: added nodes → union; removed vs modified → conflict | Show node diff in pipeline panel |
| Colour map preset, array selection | Atomic | Pick |
| Annotations | Union (they are tagged with origin branch) | None |
| Camera bookmarks | Union | None |

The table specifies conventional stable-ID three-way merge rules. It does not by itself establish semantic novelty. A planned second stage validates the candidate against dataset metadata and filter dependencies before preview and commit (Schema §2.7). Reject cycles, dangling inputs, incompatible array associations/components, and unavailable timesteps; surface transfer-function range changes and annotation-anchor changes for explicit review. Successful execution alone does not establish preservation of analytical meaning.

**Merge preview:** the Gateway compiles the proposed merged state into a temporary RenderSpec; the worker renders it in a temporary cluster so users see the result *before* committing.

### 7.3 RenderSpec

A deterministic, render-relevant projection of one branch (pipeline + display + widgets + timestep; excludes annotations, names, bookmarks). The Gateway recompiles it on every relevant CRDT change and sends a JSON diff to the worker. `specHash = hash(RenderSpec)` is the **state component of divergence**: users whose branches have equal canonical render state may be eligible to share pixels, subject to pose and quality checks. Hashes are lookup keys; confirm canonical equality before reuse.

---

## 8. View-cluster scheduler (C2)

### 8.1 Compatibility gate and viewpoint distance

For users *u, v*:

- **State compatibility** `Ds(u,v)` = 0 for equal canonical RenderSpecs, otherwise infinity. Use `specHash` for lookup and verify canonical equality. Different specs are conservatively incompatible, even if a particular view happens to look similar. Graded branch distance is an awareness signal, not a scheduling distance.
- **View divergence** `Dv(u,v)` = `w_a · angle(view_dir_u, view_dir_v about data centre) + w_p · ‖pos_u − pos_v‖ / R_data`, using **predicted** poses (short-horizon extrapolation).
- Users may share a cluster only if `Ds = 0` and `Dv ≤ θ_tier` (T1 tolerates small differences; T2's depth layers tolerate larger ones).

### 8.2 Algorithm (per scheduling tick, 5–10 Hz)

1. Group users by `specHash` and confirm canonical RenderSpec equality; never reuse frames across different render states.
2. Inside each group, greedy agglomerative clustering on `Dv` with threshold `θ_tier`.
3. **Hysteresis:** a user leaves a cluster only after exceeding `1.25 · θ` for ≥ 300 ms (no thrashing).
4. **Cluster camera:** centroid position; FOV widened to cover all members' frusta plus a reprojection margin.
5. **Budget:** if clusters exceed `K_max`, consider merges only within equal canonical RenderSpecs and only when all members pass quality constraints. Tier promotion must fit measured client and server budgets. If safe sharing is impossible, retain distinct states and reduce refresh rate or resolution within declared limits; expose degradation and log an infeasible budget rather than silently substitute another analysis state.
6. **Quality guard:** evaluate every member against the actual cluster camera, including disocclusion, pose age, and tier limits. Violations trigger immediate split or safe fallback, bypassing hysteresis; state changes also bypass hysteresis. Validate the guard against independent target-pose renders offline. Transitive pairwise proximity alone does not guarantee group validity.

### 8.3 Rendering tiers

| Tier | Server sends | Client does | Tolerates | Role |
|---|---|---|---|---|
| **T0** | Stereo colour rendered at user's predicted pose | Rotational timewarp | Tiny head motion | Baseline (what existing remote rendering does) |
| **T1** | Wide-FOV centre colour + coarse depth grid | Mesh-warp reprojection to each eye | Small translations / rotations | Default MVP tier; enables sharing within tight clusters |
| **T2** | k depth layers (VDI-style supersegments for volumes; depth-peeled layers for meshes) | Layered warp / ray-march of layers | Larger viewpoint spread, fewer disocclusion holes | Research tier; enables sharing in looser clusters |

T1/T2 use a centre representation per cluster. Fewer view submissions do not imply proportional GPU savings: layers, widened FOV, resolution, encoding, and client reconstruction add work. Compare sharing policies within the same tier before attributing savings to the scheduler.

### 8.4 Peek and resource accounting

Peek can reuse an existing compatible stream without an additional server render. It still incurs transmission, decode, compositing, and possibly subscription/keyframe costs. A missing stream, new viewpoint, new tier, or separate preview can require rendering and encoding. Record incremental cost and whether reuse occurred.

For cluster c with bitrate b_c and n_c recipients, unique encoded output is approximately sum(b_c), while independent unicast egress is approximately sum(n_c * b_c), before protocol overhead and retransmissions. WSS fan-out does not provide multicast bandwidth savings. Report actual wire bytes separately from encoded bytes.

### 8.5 Technical differentiation and fallback

The exact-state gate and camera clustering form the required simple baseline. The adaptive candidate adds pose prediction, hysteresis, quality guards, and constrained budget decisions; none is declared novel merely by inclusion. Ablate each component and report its cost/quality effect on held-out traces. Graded pipeline differences remain an awareness signal, not permission to share different scientific images.

Fallback to per-user streams has scheduler and transition costs. Measure these, including encoder restarts, keyframes, queueing, and stale frames. No worst-case superiority claim is made. The implementation and calibration of these mechanisms remain future work.

---

## 9. Key sequences

### 9.1 Edit → everyone sees it

```mermaid
sequenceDiagram
  participant U as User A client
  participant G as Gateway
  participant W as Render Worker
  participant B as User B client
  U->>U: change isovalue (local CRDT op, UI updates instantly)
  U->>G: Loro update (WSS)
  G->>G: role check, apply, persist
  G->>B: Loro update
  G->>G: recompile RenderSpec(branch)
  G->>W: RenderSpec diff
  W->>W: update filter, re-render affected clusters
  W->>U: new frame (+ cluster pose, specHash, version)
  W->>B: new frame (if same cluster or same spec)
```

### 9.2 Per-frame media loop

```mermaid
sequenceDiagram
  participant C as Client (72-90 Hz)
  participant W as Worker (30-45 Hz)
  loop every XR frame
    C->>C: get viewer pose
    C-->>W: pose sample (every 2nd-3rd frame, lossy ok)
    C->>C: reproject latest frame to current pose, composite, submit
  end
  loop every server frame
    W->>W: schedule clusters, render, encode
    W-->>C: frame {clusterPose, tier, t_render, t_encode, specHash}
  end
```

### 9.3 Fork

User presses **Fork** → client creates branch subtree in CRDT (copy of current branch, `parentBranchId`, `forkedAtVersion`) and sets own presence `branchId` → Gateway compiles RenderSpec; same `specHash` as parent, so **the user may stay in the same cluster while pose and quality checks pass** until the first render-state edit → first edit changes `specHash` → scheduler moves user to a new cluster. A render-state change invalidates reuse before displaying a frame for the new state; hash changes do not imply a visible pixel difference. Forking alone preserves sharing only while pose and quality constraints also hold.

---

## 10. Co-located mode

- Each headset has its own WebXR reference space. WebXR has no cross-device shared anchors on the web.
- **Calibration:** users touch two physical points (or one point + facing direction) with a controller/hand; client computes a rigid transform from local space to a shared **session space**. All presence and annotation coordinates are expressed in session space (or data space).
- Avatars of co-located users are hidden by default (they can see each other physically in passthrough on Quest; in VR, a minimal outline prevents collisions).
- Voice for co-located users: muted spatial audio (they hear each other in the room) to avoid echo.

---

## 11. Persistence and recovery

| What | Where | When |
|---|---|---|
| CRDT updates | Postgres `doc_updates` (append-only) | Every accepted update (batched ≤ 250 ms) |
| CRDT snapshot | Postgres `doc_snapshots` | Every N updates / on session end |
| Presence | Memory only | — |
| Telemetry traces | `/data/traces/{run}` NDJSON → Parquet | Streamed during session |
| Datasets | `/data/datasets` | Upload |

Reconnect: client sends its version vector → Gateway returns missing updates → client re-subscribes media socket → worker assigns cluster on first pose. Offline edits merge on reconnect (CRDT property).

Worker crash: Gateway restarts it and replays current RenderSpecs; clients show last frame frozen + "re-rendering" badge; local scene keeps working.

---

## 12. Security model

- HTTPS/WSS only (WebXR requires a secure context; headsets reject untrusted certs).
- Invite link → short-lived signed token → session-scoped role (owner/editor/viewer).
- Gateway imports each client update into a scratch copy first, inspects touched containers, and rejects updates that violate role or branch-ownership rules (e.g., a viewer edits, or a user edits someone else's private branch) **before** applying to the authoritative doc.
- Render Worker and Postgres are not exposed; worker media endpoint is reachable only through Caddy with a token checked against the Gateway.
- Datasets never leave the server unless explicitly exported.

---

## 13. Scale-out path (not built now)

| Trigger | Change |
|---|---|
| Second GPU node | Add **Redis**: session → worker registry, presence fan-out across gateway instances (pub/sub). Gateway places workers by GPU load. |
| Many datasets / large files | MinIO (S3-compatible) instead of local volume. |
| WAN users far away | Regional media relays; WebTransport mandatory. |
| HPC / in-situ | `DataSource` interface on worker: `file` (now) → `catalyst` / `adios2` stream (later). |
| > 8 users per session | Hierarchical clustering + T2 by default. |

Everything above is additive: no component boundary changes.

---

## 14. Architecture Decision Records

| ADR | Decision | Alternatives rejected | Rationale |
|---|---|---|---|
| ADR-01 | Web client with WebXR, VR-first | Native Unity/Unreal; native visionOS + Quest apps | One codebase, no install, matches research claim; native would duplicate work per vendor. |
| ADR-02 | Server rendering + client reprojection | Client-only rendering (vtk.js); pure video streaming | Client-only can't handle large data on Quest 2; pure video puts network latency in the head-motion loop. |
| ADR-03 | Three planes (state / presence / media) + separate voice | Single socket for everything | Avoid head-of-line blocking; different reliability needs. |
| ADR-04 | Loro CRDT, one doc per session, explicit branches | Yjs (fallback); Automerge; authoritative server state with locks | Offline-tolerant co-editing, built-in version history for provenance/time travel, tree container for pipeline DAG. Locks block parallel work. |
| ADR-05 | Gateway compiles RenderSpecs; worker is CRDT-free | Worker as CRDT peer | Single source of truth; simple deterministic renderer input; renderer swappable. |
| ADR-06 | One Render Worker per session; one pipeline per distinct RenderSpec | Per-user worker; per-branch pipeline | Load data once; branches with identical render state share. |
| ADR-07 | Divergence-aware view-cluster scheduler | Fixed per-user streams; single shared stream | Candidate C2; compare with exact-state clustering and measure fallback overhead. |
| ADR-08 | Media direct client⇄worker (through Caddy), not relayed by Gateway | Gateway relays frames | Removes a hop and a copy; Gateway stays light. |
| ADR-09 | Custom binary media protocol over WSS → WebTransport | WebRTC video; CloudXR | Need per-frame pose/metadata, depth/layers, and control over scheduling; CloudXR has no web client on Vision Pro and is closed. |
| ADR-10 | LiveKit for voice only | Build own WebRTC; mediasoup | Open-source, self-hostable SFU with mature JS SDK; voice is not our research. |
| ADR-11 | Single node, Docker Compose, no Redis | Kubernetes; Redis from day one | One GPU workstation; Redis adds nothing until there are multiple gateways/workers (§13). |
| ADR-12 | Avatars, widgets, UI always rendered locally | Render everything on server | Zero-latency interaction; identical across tiers. |
| ADR-13 | Render Worker runs natively on the Windows NVIDIA box (ParaView WGL offscreen + NVENC); other services in Docker Desktop; `Encoder` interface with x264 fallback | Worker in a Linux container on WSL2 (NVIDIA OpenGL in WSL2 containers unreliable); separate Linux box (not available) | Hardware available is a Windows desktop (2026-11-02). Verified/overturned by spike M0.4. |

---

## 15. Open architecture questions

| ID | Question | Resolve in |
|---|---|---|
| AQ-1 | Depth grid resolution and quantization good enough for T1 mesh warp on volumes (soft edges)? | P0 spike |
| AQ-2 | T2 layer count k and client cost on Quest 2 WebGL2 | P0 spike, P4 |
| AQ-3 | NVENC concurrent session limit on the workstation GPU (consumer cards are capped) → caps clusters per node | **Measured 2026-11-05:** at least 12 concurrent H.264 sessions on the RTX 3060 (driver 610.60), limit not reached; throughput with all sessions busy not measured (M0.4 benchmark) |
| AQ-4 | Pose prediction horizon and model (constant velocity vs. learned) | P4 |
| AQ-5 | `θ_tier` thresholds — set from pilot traces | P4 |
