# 03 — Technical Requirements Document (TRD)

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `01_PRD.md`, `02_ARCHITECTURE.md` · **Feeds:** `04_BACKEND_SCHEMA.md`, `07_TESTING.md`, `08_DEV_RULES.md`, `09_IMPLEMENTATION_PLAN.md`

---

## 1. Version policy

- Versions below are **minimums verified as of Oct 2026**. Exact versions are pinned in lockfiles (`pnpm-lock.yaml`, `pixi.lock`) at P0 bootstrap and recorded in `00_MEMORY.md`.
- Upgrades go through a PR that re-runs the image-regression and latency benchmarks.
- Open-source only; permissive licences preferred (MIT, BSD, Apache-2.0). Any copyleft dependency needs an ADR.

---

## 2. Stack

### 2.1 Client

| Concern | Choice | Min version | Licence | Why | Rejected |
|---|---|---|---|---|---|
| Language | TypeScript | 5.x | Apache-2.0 | Shared types with Gateway; safety for protocol code | JS |
| Build | Vite | 6.x | MIT | Fast HMR, HTTPS dev server, WASM support | Webpack |
| UI framework | React | 19.x | MIT | Required by R3F; large ecosystem | Vue, Svelte |
| 3D engine | three.js (WebGLRenderer, WebGL2) | r184+ | MIT | Mature WebXR on Quest + Vision Pro; custom shaders for reprojection | Babylon.js (good, but smaller React/XR-UI ecosystem); vtk.js (weak for UI/avatars, heavy rendering is on server anyway); A-Frame (less shader control) |
| React renderer | @react-three/fiber | 9.x | MIT | Declarative scene graph, component reuse | Vanilla three only (more glue code) |
| WebXR binding | @react-three/xr | 6.x | MIT | Unified input incl. `transient-pointer` (AVP), hands, controllers; XR layers | Meta IWSDK (Meta-first, AVP risk); hand-rolled WebXR |
| Spatial UI | @react-three/uikit | 1.x | MIT | Flexbox layout in 3D, works in XR and desktop | HTML overlays (not visible in immersive mode) |
| CRDT | loro-crdt | 1.9+ | MIT | Version history / time travel, movable tree, undo manager, ephemeral store | Yjs (fallback, ADR-04); Automerge |
| Video decode | WebCodecs `VideoDecoder` (H.264) | browser | — | HW decode on Quest + Safari; frame-accurate timestamps | `<video>` element (no per-frame metadata, extra latency) |
| Depth decode | fzstd (pure-JS zstd decompress) | latest | MIT | Small, no WASM build step | zstd-wasm (bigger) |
| Voice | livekit-client | 2.x | Apache-2.0 | Official SDK for LiveKit SFU | Raw WebRTC |
| State mgmt (UI-local) | Zustand | 5.x | MIT | Tiny, works with R3F | Redux |
| Schema/validation | zod | 3.x+ | MIT | Shared runtime validation with Gateway | io-ts |

**Graphics API note:** WebGPU inside WebXR sessions is not available by default on Quest Browser or visionOS Safari (Oct 2026). The client uses WebGL2. All rendering goes through a `Renderer` interface so a WebGPU backend can be added when the WebXR–WebGPU binding ships.

### 2.2 Gateway

| Concern | Choice | Min version | Why | Rejected |
|---|---|---|---|---|
| Runtime | Node.js LTS | 24.x | Same language as client; good WS performance | Deno, Bun (less mature for our libs) |
| HTTP framework | Fastify | 5.x | Fast, schema-first, plugin model | Express (slower, older) |
| WebSocket | `ws` | 8.x | Battle-tested, works with Fastify | Socket.IO (extra protocol, not needed) |
| CRDT | loro-crdt (same as client) | 1.9+ | Authoritative replica; RenderSpec compile | — |
| Sync protocol | Loro WebSocket protocol (`loro-websocket` / adaptors) if it fits; else thin custom framing | latest | Official multiplexed sync | y-websocket (Yjs only) |
| DB access | Drizzle ORM + `pg` | latest | SQL-first, typed, migrations | Prisma (heavier, own engine) |
| Auth tokens | `jose` (JWT, EdDSA) | 5.x | Standard, small | Passport (overkill) |
| LiveKit tokens | livekit-server-sdk | 2.x | Official | — |
| Process control | Docker Engine API (dockerode) or child processes | — | Start/stop Render Worker per session | Kubernetes |
| Logging | pino | 9.x | Structured JSON, fast | winston |

### 2.3 Render Worker

| Concern | Choice | Min version | Why | Rejected |
|---|---|---|---|---|
| Environment | pixi (conda-forge), `win-64` on the dev/server box; `linux-64` for CI | latest | Reproducible env with ParaView + pip packages side by side | System pvpython (hard to add packages) |
| Language | Python | 3.12 | ParaView/VTK API | C++ (slower to iterate; revisit hot paths later) |
| Vis engine | ParaView (`paraview.simple`, offscreen) | 6.0.x | VTI/VTU/VTP + parallel readers, curated filters, `.pvsm` export, runtime EGL selection; aligns with Kitware ecosystem | Raw VTK wheels (fewer high-level filters); trame (own client/state model, no stereo/depth/pose protocol) |
| Offscreen rendering | Windows: hidden WGL window (`--force-offscreen-rendering`) on the NVIDIA GPU (ADR-13). Linux: `vtkEGLRenderWindow` (EGL). CI: OSMesa (CPU, correctness only) | ParaView 6 | GPU rendering without a visible window | OSMesa for production (too slow) |
| GPU readback | VTK framebuffer → CUDA/CPU buffer | — | Feed encoder | — |
| Video encode | PyNvVideoCodec (NVENC) behind an `Encoder` interface; PyAV libx264 software encoder for CI / no-GPU dev | 2.x | Official NVIDIA Python bindings, low-latency H.264, MIT; software path keeps CI GPU-free | FFmpeg subprocess (extra copies, latency); GStreamer (complex) |
| Depth compression | python-zstandard | latest | Fast, good ratio on quantized depth | LZ4 (worse ratio) |
| Async I/O + WS | asyncio + `websockets` | 13.x+ | Simple, fast | aiohttp |
| WebTransport (upgrade) | aioquic (HTTP/3) | latest | Pure-Python QUIC/WebTransport | — |
| Serialization (control) | msgpack | latest | Compact, fast | JSON (bigger) |
| Numerics | NumPy | 2.x | Depth processing, clustering | — |

### 2.4 Infrastructure

| Concern | Choice | Min version | Why |
|---|---|---|---|
| Orchestration | Docker Desktop + Compose (Gateway, Postgres, LiveKit, Caddy); Render Worker runs natively on Windows (ADR-13) | Compose v2 | Single node; avoids GPU OpenGL inside containers |
| Reverse proxy / TLS | Caddy | 2.8+ | Automatic HTTPS (incl. DNS-01), WS proxying, static files |
| Database | PostgreSQL | 17+ | Reliable, JSONB, bytea for CRDT blobs |
| Voice SFU | LiveKit server | 1.13+ | OSS (Apache-2.0), self-hosted |
| Metrics (optional profile) | Prometheus + Grafana | latest | Live latency/GPU dashboards during experiments |
| Trace analysis | DuckDB + Parquet | latest | Fast offline analysis of telemetry |
| OS | Windows 11 + NVIDIA driver (dev/server box); Ubuntu 24.04 remains the Linux alternative if spike M0.4 fails | — | Hardware available (2026-11-02) |

**Not used (and why):** Redis (single node, ADR-11) · Kafka/RabbitMQ (no async job volume) · Kubernetes (one machine) · GraphQL (REST + CRDT sync is enough) · Firebase/Liveblocks (not open source / not self-hosted).

---

## 3. Device and browser feature matrix

Feature-detect at runtime; never branch on user-agent.

| Capability | Quest 2 (Quest Browser) | Vision Pro (Safari, visionOS 26) | Desktop Chrome / Safari / Firefox | Our use |
|---|---|---|---|---|
| WebXR `immersive-vr` | ✓ | ✓ (default on since visionOS 2) | Emulator only | Required |
| WebXR `immersive-ar` | ✓ (greyscale passthrough) | ✗ | ✗ | Not required (optional passthrough for co-located on Quest) |
| Controllers | ✓ | ✗ | — | Input path A |
| Hand tracking | ✓ | ✓ (permission prompt) | — | Input path B |
| `transient-pointer` (gaze + pinch) | — | ✓ | — | Input path C (AVP primary) |
| WebGL2 | ✓ | ✓ | ✓ | Required |
| WebGPU in XR | ✗ (flags only) | ✗ | — | Not used (future) |
| WebSocket (WSS) | ✓ | ✓ | ✓ | Required |
| WebTransport | ✓ (Chromium) | ✓ (Safari 26.4+) | Chrome/Firefox ✓, Safari 26.4+ | Optional upgrade |
| WebCodecs H.264 decode | ✓ | ✓ | ✓ | Required |
| WebRTC audio | ✓ | ✓ | ✓ | Voice |
| Device support horizon | Updates expected to end ~2027 | Current | — | Keep Quest 3-compatible |

**HTTPS requirement:** headsets reject self-signed certs and block `ws://` from HTTPS pages. Use a real (sub)domain pointing at the workstation's LAN IP with a Let's Encrypt certificate via Caddy DNS-01 challenge. mkcert is acceptable for desktop development only.

---

## 4. Interfaces

### 4.1 REST API (Gateway, `/api/v1`, JSON)

| Method | Path | Purpose | Role |
|---|---|---|---|
| POST | `/auth/guest` | Create guest identity (display name, colour) → token | any |
| POST | `/auth/login` | Local account login (P2) | any |
| GET | `/datasets` | List datasets | authenticated |
| POST | `/datasets` | Register/upload dataset (multipart or server path) | owner/admin |
| GET | `/datasets/{id}` | Metadata: type, arrays, ranges, bounds, timesteps | authenticated |
| POST | `/sessions` | Create session for dataset(s) → sessionId, invite link | authenticated |
| GET | `/sessions/{id}` | Session info, members, roles, status | member |
| POST | `/sessions/{id}/invites` | Create invite token (role, expiry) | owner |
| POST | `/sessions/{id}/join` | Exchange invite for session token (+ LiveKit token, media URL) | invitee |
| PATCH | `/sessions/{id}/members/{userId}` | Change role | owner |
| POST | `/sessions/{id}/end` | End session, snapshot | owner |
| GET | `/sessions/{id}/export` | Export history JSON (P5: `.pvsm`) | member |
| GET | `/runs/{id}` | Telemetry run metadata / download | researcher |
| GET | `/healthz` | Liveness | — |

Errors: RFC 9457 problem+json. All request/response bodies validated with zod schemas from `packages/protocol`.

### 4.2 Sync channel (`wss://host/sync/{sessionId}`)

- Auth: session token in first message (not query string).
- Payloads: Loro binary updates (state) and Loro ephemeral updates (presence) multiplexed with a 1-byte channel tag.
- Server → client on join: snapshot or missing updates for the client's version vector.

**Presence record** (ephemeral, per user, ~30 Hz):

| Field | Type | Notes |
|---|---|---|
| `userId` | string | |
| `branchId` | string | current branch |
| `head` | pose (pos vec3 + quat) | session space |
| `hands` / `controllers` | pose[] + joint subset | for avatars |
| `ray` | origin + dir + hit point | shared pointer |
| `peekingAt` | userId \| null | awareness |
| `mode` | `vr` \| `desktop` | |
| `t` | ms timestamp | clock-synced |

### 4.3 Media channel (`wss://host/media/{sessionId}` → later WebTransport)

Binary messages. Little-endian. Every message starts with a common header:

| Offset | Field | Type | Notes |
|---|---|---|---|
| 0 | `magic` | u16 | constant `0xC1A0` |
| 2 | `version` | u8 | protocol version |
| 3 | `type` | u8 | 1 = POSE_UP, 2 = FRAME, 3 = CONTROL, 4 = PING, 5 = PONG |
| 4 | `seq` | u32 | per-direction sequence |
| 8 | `t_send` | f64 | sender clock (ms) |

**POSE_UP** (client → worker, every 2nd–3rd XR frame): head pose, predicted pose (+Δt), eye offsets, FOV, viewport size, current `specHash`.

**FRAME** (worker → client):

| Field | Type | Notes |
|---|---|---|
| `clusterId` | u16 | |
| `tier` | u8 | 0 / 1 / 2 |
| `specHash` | u64 | which render state this shows |
| `docSeq` | u64 | Gateway `doc_updates.seq` compiled into this frame (for "edit → pixels" latency); this replaces the earlier `docVersion` frontier bytes, see Schema §5.3 |
| `camPose` | pos + quat | cluster camera pose (session space) |
| `proj` | 4×4 f32 | projection used |
| `t_poseRecv`, `t_renderStart`, `t_renderEnd`, `t_encodeEnd` | f64 | telemetry |
| `colorChunk` | bytes | H.264 access unit (Annex B) |
| `depthChunk` | bytes | T1: zstd-compressed u16 depth grid (W×H in header) |
| `layers[]` | bytes | T2: per-layer colour atlas ref + depth ranges |

**CONTROL**: tier changes, cluster reassignments, keyframe requests, peek subscribe/unsubscribe.
**PING/PONG**: clock offset + RTT estimation (NTP-style) every 2 s.

Full binary layouts are frozen in `04_BACKEND_SCHEMA.md`.

### 4.4 Gateway ⇄ Worker control channel (local WS, msgpack)

| Message | Direction | Content |
|---|---|---|
| `session.start` | G→W | datasets, initial RenderSpecs, GPU budget |
| `spec.diff` | G→W | branchId, specHash, JSON patch |
| `members` | G→W | userId → branchId, role, media token hash |
| `preview.start/stop` | G→W | temporary merge-preview RenderSpec |
| `status` | W→G | clusters, GPU ms, encoder sessions, errors |
| `session.stop` | G→W | — |

---

## 5. Performance budgets

### 5.1 Content latency (pose → updated server pixels on display), LAN Wi-Fi 6, target ≤ 100 ms p95

| Stage | Budget (ms) |
|---|---|
| Pose uplink (client → worker) | 5 |
| Scheduler + queue wait | 5 |
| Render (centre view + depth) | 20–30 |
| Readback + NVENC encode | 6–8 |
| Depth quantize + zstd | 2–3 |
| Downlink | 10–20 |
| WebCodecs decode | 5–10 |
| Texture upload + wait for next XR frame | 8–14 |
| **Total** | **~61–95** |

Head-motion latency is excluded: reprojection runs every display frame using the newest pose.

### 5.1.1 Research measurement boundary

Performance budgets below are engineering targets, not measured results. Compare scheduler policies with matched tier, resolution, codec, refresh rate, network, and fidelity constraints. Measure rendering, encoding, scheduler overhead, and end-to-end latency separately. Equal RenderSpecs and camera proximity are necessary compatibility tests, not evidence of scientific fidelity. Budget pressure must never merge incompatible states (Architecture §8).

Unique encoded output differs from actual per-connection traffic. Unicast reuse can reduce render/encode work while leaving aggregate egress proportional to recipient count. No aggregate bandwidth reduction is required without a separate measured mechanism. Peek and fallback overhead remain part of the total.

### 5.2 Bandwidth per stream (T1, target ≤ 30 Mbps)

| Component | Setting | Estimate |
|---|---|---|
| Colour | ~2048×2048 wide-FOV centre view, H.264 low-latency, 30–45 fps | 12–20 Mbps |
| Depth | 256×256 u16 grid, zstd, same fps | 4–8 Mbps |
| Metadata | — | < 0.1 Mbps |

Depth grid resolution is set by the warp mesh resolution (~128²–256²), not by colour resolution. Validate in P0 spike (AQ-1).

### 5.3 Client (Quest 2)

| Item | Budget |
|---|---|
| Frame time at 72 Hz | ≤ 13.8 ms total |
| Reprojection pass (T1) | ≤ 3 ms GPU |
| Local scene (avatars ×4, UI, widgets) | ≤ 4 ms GPU, ≤ 150 k triangles |
| Decode + upload | async, off the XR frame critical path |
| JS heap | ≤ 300 MB |

### 5.4 Server (per session; reference GPU: NVIDIA GeForce RTX 3060, 12 GB, driver 610.60; NVENC: at least 12 concurrent sessions, AQ-3)

| Item | Target |
|---|---|
| Server frame rate per cluster | 30–45 fps |
| Concurrent clusters | ≥ 4 at T1 |
| NVENC sessions | ≤ driver limit (consumer GPUs are capped — AQ-3); measured on the RTX 3060: at least 12 concurrent |
| Dataset load (512³ float VTI) | ≤ 10 s |
| RenderSpec diff → new frame | ≤ 50 ms for parameter changes |

### 5.5 State sync

| Item | Target |
|---|---|
| Edit → visible on other clients (state only) | ≤ 150 ms p95 LAN |
| Fork / checkout | ≤ 200 ms |
| CRDT doc after 60-min session | ≤ 5 MB |

---

## 6. Data handling

| Format | Reader | Notes |
|---|---|---|
| `.vti` / `.pvti` | XMLImageDataReader / XMLPImageDataReader | Volume rendering, slice, contour |
| `.vtu` / `.pvtu` | XMLUnstructuredGridReader / XMLPUnstructuredGridReader | Clip, threshold, contour, streamlines; volume rendering of unstructured grids (cost-limited) |
| `.vtp` / `.pvtp` | XMLPolyDataReader / XMLPPolyDataReader | Surface rendering, glyphs |
| Time series | `.pvd` collections or numbered files | Timestep index in RenderSpec |

- Datasets are registered once; metadata (arrays, ranges, bounds, cell counts, timesteps) is extracted by the worker and cached in Postgres.
- Raw data never leaves the server by default. Exports are explicit.
- Size limits per PRD N-08; larger data → downsampling filter suggested at load (later: out-of-core / HPC source).

---

## 7. Security requirements

| ID | Requirement |
|---|---|
| S-01 | TLS everywhere; HSTS on the public hostname. |
| S-02 | Tokens: EdDSA JWT, ≤ 12 h session tokens, ≤ 7 d invite tokens, revocable via DB. |
| S-03 | Tokens are sent in the first WS message or `Authorization` header — never in URLs. |
| S-04 | Role + branch-ownership checks on every CRDT update at the Gateway (scratch-import validation). |
| S-05 | Upload validation: extension + magic/XML header check, size cap, stored outside web root. |
| S-06 | Worker, Postgres, LiveKit admin ports bound to the internal Docker network only. |
| S-07 | Rate limits on REST and sync channels per user. |
| S-08 | Telemetry contains poses and actions, not audio; study data handled per IRB protocol (memory Q-006). |
| S-09 | Dependency scanning (npm audit, pip-audit) in CI. |

---

## 8. Observability

| Signal | Source | Use |
|---|---|---|
| Per-frame timestamps (all stages in §5.1) | Worker + client | Latency breakdown, paper figures |
| Cluster assignments over time | Worker | C2 analysis, coupling transitions (RQ4) |
| CRDT ops with user/branch/time | Gateway | Provenance, study analysis |
| GPU utilisation, encoder load | Worker (NVML) | Budgeting, benchmarks |
| Client frame time, dropped frames | Client | Comfort, device comparison |
| Logs | pino / Python logging (JSON) | Debugging |

Clock sync: PING/PONG offset estimation; all telemetry stored in server time.

---

## 9. Development environment

| Item | Choice |
|---|---|
| Repo | Monorepo: `apps/client`, `apps/gateway`, `services/render-worker`, `packages/protocol` (shared TS types + binary codecs), `bench/`, `docs/` |
| JS tooling | pnpm workspaces, ESLint, Prettier, Vitest, Playwright |
| Python tooling | pixi, ruff, mypy, pytest |
| XR without a headset | IWER (Immersive Web Emulation Runtime) in browser and in Playwright |
| Headset debugging | Quest: `chrome://inspect` over USB/Wi-Fi ADB; AVP: Safari Web Inspector from a Mac |
| CI | GitHub Actions per `10_BUILD_PLAN.md` §4: hosted Linux runners (lint, unit, contract, E2E with OSMesa + x264); GPU tests on a self-hosted Windows runner on the workstation |

Details in `08_DEV_RULES.md`.

---

## 10. Technical risks

| ID | Risk | Spike / mitigation |
|---|---|---|
| TR-1 | ParaView offscreen (WGL on Windows) + PyNvVideoCodec in one pixi env | P0 spike M0.4 (`10_BUILD_PLAN.md`): render + encode headless; fallback WSL2/Ubuntu |
| TR-2 | T1 reprojection cost on Quest 2 | P0 spike: mesh warp 128² grid at 72 Hz |
| TR-3 | WebCodecs → WebGL texture path latency on Quest/AVP | P0 spike: measure decode-to-texture |
| TR-4 | Loro WebSocket protocol maturity | Thin adapter; custom framing fallback |
| TR-5 | NVENC session cap on consumer GPU | Know GPU (Q-002); cluster cap; multiplex clusters into one encoder via tiled atlas if needed |
| TR-6 | Python worker CPU overhead at high frame rates | Profile in P1; move hot loops to NumPy/C++ |

---

## Sources (versions/features, checked Oct 2026)
- ParaView 6.0.0 release notes (runtime EGL selection): https://www.kitware.com/paraview-6-0-0-release-notes/
- Loro changelog / protocol: https://www.loro.dev/blog
- PyNvVideoCodec: https://docs.nvidia.com/video-technologies/pynvvideocodec/index.html
- LiveKit server releases: https://pkg.go.dev/github.com/livekit/livekit-server@v1.13.3
- WebKit Safari 26.4 (WebTransport): https://webkit.org/blog/17862/webkit-features-for-safari-26-4/
- WebXR on visionOS: https://webkit.org/blog/15443/news-from-wwdc24-webkit-in-safari-18-beta/
- three.js XRManager (WebGPU XR limits): https://threejs.org/docs/pages/XRManager.html
