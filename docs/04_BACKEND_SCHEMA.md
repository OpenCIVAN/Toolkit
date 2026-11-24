# 04 — Backend Schema

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `02_ARCHITECTURE.md`, `03_TRD.md` · **Feeds:** `05_APP_FLOW.md`, `07_TESTING.md`, `09_IMPLEMENTATION_PLAN.md`

Five schemas, one per layer:

| § | Schema | Lives in | Owner |
|---|---|---|---|
| 1 | Relational (PostgreSQL) | Postgres | Gateway |
| 2 | Session document (Loro CRDT) | Clients + Gateway (persisted as blobs in §1) | Gateway authoritative |
| 3 | RenderSpec | Gateway → Worker | Gateway compiles |
| 4 | Presence (ephemeral) | Clients + Gateway memory | — |
| 5 | Wire formats (media + control) | Network | `packages/protocol` |
| 6 | Telemetry | `/data/traces` | Worker, Gateway, Client |

**Conventions:** IDs are UUIDv7 (time-ordered) as `uuid`; in CRDT and wire formats they are strings. All times are UTC `timestamptz` in Postgres and server-clock milliseconds (f64) on the wire. Coordinates are metres, right-handed, Y-up; **data space** = dataset coordinates; **session space** = shared room/world frame (see §2.6).

---

## 1. Relational schema (PostgreSQL 17)

### 1.1 ER overview

```mermaid
erDiagram
  users ||--o{ session_members : joins
  users ||--o{ datasets : registers
  sessions ||--o{ session_members : has
  sessions ||--o{ invites : issues
  sessions ||--o{ session_datasets : uses
  datasets ||--o{ session_datasets : used_by
  datasets ||--o{ dataset_timesteps : has
  sessions ||--o{ doc_updates : logs
  sessions ||--o{ doc_snapshots : snapshots
  sessions ||--o{ runs : records
```

### 1.2 DDL

```sql
-- Identity -----------------------------------------------------------------
CREATE TABLE users (
  id            uuid PRIMARY KEY,
  kind          text NOT NULL CHECK (kind IN ('guest','local','sso')),
  display_name  text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 64),
  avatar_color  text NOT NULL,                 -- hex, from accessible palette
  email         text UNIQUE,                   -- null for guests
  password_hash text,                          -- argon2id; local accounts only
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz
);

-- Datasets -----------------------------------------------------------------
CREATE TABLE datasets (
  id            uuid PRIMARY KEY,
  name          text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('vti','vtu','vtp','pvti','pvtu','pvtp','pvd')),
  storage_path  text NOT NULL,                 -- relative to /data/datasets
  size_bytes    bigint NOT NULL,
  bounds        double precision[6] NOT NULL,  -- xmin,xmax,ymin,ymax,zmin,zmax
  cell_count    bigint,
  point_count   bigint,
  dimensions    int[3],                        -- image data only
  arrays        jsonb NOT NULL,                -- [{name, association:'point'|'cell', components, range:[min,max], dtype}]
  status        text NOT NULL CHECK (status IN ('uploading','indexing','ready','error')),
  error         text,
  registered_by uuid REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dataset_timesteps (
  dataset_id    uuid REFERENCES datasets(id) ON DELETE CASCADE,
  idx           int  NOT NULL,
  time_value    double precision NOT NULL,
  storage_path  text NOT NULL,
  PRIMARY KEY (dataset_id, idx)
);

-- Sessions -----------------------------------------------------------------
CREATE TABLE sessions (
  id            uuid PRIMARY KEY,
  title         text NOT NULL,
  owner_id      uuid NOT NULL REFERENCES users(id),
  status        text NOT NULL CHECK (status IN ('active','idle','ended')),
  mode          text NOT NULL DEFAULT 'normal'
                CHECK (mode IN ('normal','study_shared','study_individual','study_adaptive')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  ended_at      timestamptz
);

CREATE TABLE session_datasets (
  session_id    uuid REFERENCES sessions(id) ON DELETE CASCADE,
  dataset_id    uuid REFERENCES datasets(id),
  PRIMARY KEY (session_id, dataset_id)
);

CREATE TABLE session_members (
  session_id    uuid REFERENCES sessions(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES users(id),
  role          text NOT NULL CHECK (role IN ('owner','editor','viewer')),
  joined_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);

CREATE TABLE invites (
  id            uuid PRIMARY KEY,
  session_id    uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role          text NOT NULL CHECK (role IN ('editor','viewer')),
  token_hash    bytea NOT NULL UNIQUE,         -- SHA-256 of the token, never the token
  max_uses      int,
  uses          int NOT NULL DEFAULT 0,
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz,
  created_by    uuid NOT NULL REFERENCES users(id)
);

-- CRDT persistence ---------------------------------------------------------
CREATE TABLE doc_updates (
  session_id    uuid REFERENCES sessions(id) ON DELETE CASCADE,
  seq           bigint NOT NULL,               -- gateway-assigned, monotonic per session
  user_id       uuid REFERENCES users(id),
  branch_ids    text[] NOT NULL,               -- branches touched (for provenance queries)
  payload       bytea NOT NULL,                -- Loro update bytes
  received_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, seq)
);

CREATE TABLE doc_snapshots (
  session_id    uuid REFERENCES sessions(id) ON DELETE CASCADE,
  upto_seq      bigint NOT NULL,
  payload       bytea NOT NULL,                -- Loro snapshot (with history)
  frontiers     jsonb NOT NULL,                -- Loro version frontiers
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, upto_seq)
);

-- Research runs ------------------------------------------------------------
CREATE TABLE runs (
  id            uuid PRIMARY KEY,
  session_id    uuid REFERENCES sessions(id),
  kind          text NOT NULL CHECK (kind IN ('live','benchmark','replay','study')),
  condition     text,                          -- e.g. 'shared','individual','adaptive'
  config        jsonb NOT NULL,                -- scheduler thresholds, tiers, budget, git sha
  trace_path    text NOT NULL,                 -- /data/traces/{run_id}/
  started_at    timestamptz NOT NULL DEFAULT now(),
  ended_at      timestamptz,
  notes         text
);

-- Indexes --------------------------------------------------------------------
CREATE INDEX ON doc_updates (session_id, received_at);
CREATE INDEX ON doc_updates USING gin (branch_ids);
CREATE INDEX ON session_members (user_id);
CREATE INDEX ON invites (session_id) WHERE revoked_at IS NULL;
```

### 1.3 Retention and compaction

| Data | Rule |
|---|---|
| `doc_updates` | Kept forever while session exists (provenance). Snapshot every 500 updates or session end; replay = latest snapshot + later updates. |
| `doc_snapshots` | Keep latest 3 per session + final. |
| `invites` | Delete 30 days after expiry. |
| Guest users | Delete after 90 days inactive if not session owner. |
| Study data | Per IRB protocol (memory Q-006). |

---

## 2. Session document (Loro)

One Loro doc per session. Container types: `Map`, `List`, `MovableList`, `Tree`, `Text`, `Counter`.

### 2.1 Top level

```ts
// Root: LoroDoc
{
  meta:        LoroMap<SessionMeta>,
  branches:    LoroMap<branchId, LoroMap<Branch>>,
  annotations: LoroMap<annotationId, LoroMap<Annotation>>,
  merges:      LoroList<LoroMap<MergeRecord>>,
  roles:       LoroMap<userId, Role>             // mirror of session_members for client UI; Gateway enforces from Postgres
}
```

### 2.2 Branch

```ts
interface Branch {
  id: string;
  name: string;                       // "main", "alex/high-iso", ...
  owner: string;                      // userId
  visibility: 'shared' | 'private';   // private = only owner edits; all can view/peek
  parentBranchId: string | null;      // null for main
  forkedAtFrontiers: Frontiers | null;// Loro version = merge base
  status: 'active' | 'merged' | 'archived';
  color: string;                      // awareness colour (from palette)
  createdAt: number;

  pipeline: LoroTree<PipelineNode>;   // source → filters → representations
  display:  LoroMap<nodeId, LoroMap<Display>>;
  widgets:  LoroMap<widgetId, LoroMap<Widget>>;
  time:     LoroMap<{ timestepIdx: number }>;
  bookmarks:LoroMap<bookmarkId, LoroMap<CameraBookmark>>;
}
```

### 2.3 Pipeline nodes

Tree node data (`LoroTree` node meta map). A filter with one input is a child of its input. Multi-input filters (rare in MVP) reference extra inputs by id.

```ts
interface PipelineNode {
  id: string;                          // stable across forks (copied) → enables 3-way diff
  kind: 'source' | 'filter';
  type: SourceType | FilterType;
  params: LoroMap<string, ParamValue>; // per-parameter entries → per-field merge
  extraInputs?: string[];
  visible: boolean;
  label?: string;
}

type SourceType = 'dataset';           // params: { datasetId }
type FilterType =
  | 'contour'        // { array, isovalues: number[] }
  | 'slice'          // { widgetId }
  | 'clip'           // { widgetId, invert: boolean }
  | 'threshold'      // { array, lower, upper }
  | 'streamTracer'   // { widgetId (seed), vectorArray, maxLength }   (P3)
  | 'glyph'          // { orientArray, scaleArray, scale }            (P4)
  | 'calculator'     // { expression, resultName }                    (P4)
  | 'resample';      // { dims }  (downsample large data)

type ParamValue = number | string | boolean | number[];
```

**Filter catalogue is closed.** Each `FilterType` has a JSON schema in `packages/protocol/filters/` with param types, ranges, defaults, and its **merge rule** (§2.7). Adding a filter = adding a schema + worker mapping.

### 2.4 Display, widgets, bookmarks

```ts
interface Display {
  representation: 'surface' | 'wireframe' | 'points' | 'volume' | 'outline';
  colorBy: { array: string; association: 'point' | 'cell' } | null;
  colormap: string;                    // preset name ("viridis", "cool-warm", ...)
  scalarRange: [number, number] | 'auto';
  opacity: number;
  transferFunction?: LoroMovableList<LoroMap<TFPoint>>; // volume only
}
interface TFPoint { id: string; x: number; r: number; g: number; b: number; a: number; } // x in scalar units

interface Widget {
  type: 'plane' | 'box' | 'point' | 'line';
  origin: [number, number, number];    // data space
  normal?: [number, number, number];
  extent?: [number, number, number];
  lockedBy?: string | null;            // soft lock while being dragged (UX only)
}

interface CameraBookmark { name: string; position: Vec3; orientation: Quat; scale: number; createdBy: string; }
```

### 2.5 Annotations and merges

```ts
interface Annotation {
  id: string;
  author: string;
  branchId: string;                    // where it was created
  anchor: { space: 'data'; position: Vec3; normal?: Vec3; timestepIdx?: number };
  kind: 'marker' | 'text' | 'voice' | 'sketch';
  text?: LoroText;
  mediaRef?: string;                   // voice clip path (P3)
  strokes?: Vec3[][];                  // sketch, data space
  createdAt: number;
  resolved: boolean;
}

interface MergeRecord {
  id: string;
  from: string; into: string;          // branchIds
  by: string;                          // userId
  baseFrontiers: Frontiers;
  decisions: { path: string; choice: 'ours' | 'theirs' | 'both' | 'custom'; value?: unknown }[];
  at: number;
}
```

### 2.6 Coordinate frames

| Frame | Defined by | Used for |
|---|---|---|
| Data space | Dataset coordinates | Widgets, annotations, pipeline params |
| Session space | Shared world frame; data placed by a session-wide `dataTransform` (in `meta`) | Presence, avatars, cluster camera poses |
| Local XR space | Each device's reference space | Client only; `localToSession` from calibration (co-located) or identity (remote) |

`meta.dataTransform` (position, rotation, uniform scale) is shared → when someone scales/moves the data, everyone sees it move. Per-user "personal scale" lives in presence, not in the doc (see UI/UX brief).

### 2.7 Merge rules by path

| Path pattern | Rule |
|---|---|
| `pipeline/*/params/<scalar>` | 3-way: one side changed → take it; both changed differently → conflict |
| `pipeline/*/params/isovalues` | Set-union option offered in conflict UI ("keep both isovalues") |
| `pipeline` structure (add/remove/move node) | Added → union; removed on one side & modified on other → conflict |
| `display/*/transferFunction` | Per `TFPoint.id`; added → union; both moved same point → conflict |
| `display/*/{colormap,colorBy,representation}` | Atomic 3-way |
| `widgets/*` | Atomic per widget (origin+normal+extent together) |
| `time/timestepIdx` | Atomic 3-way |
| `bookmarks/*`, annotations | Union |

Merge algorithm: materialize JSON of `base` (checkout `forkedAtFrontiers` of source), `ours` (target now), `theirs` (source now) → diff by stable node/point ids → auto-resolve or emit conflicts → user decisions → apply as normal CRDT ops on target → append `MergeRecord` → set source `status = 'merged'` (optional).

#### Scientific validation after structural merge (planned requirement)

Run validation after conflict decisions and before preview; re-run it before atomic commit against unchanged source/target versions. A changed version invalidates the preview and requires recomputation. No partial target mutation on failure.

| Case | Required handling |
|---|---|
| Deleted upstream node with a surviving dependent filter | Reject dangling input and identify affected nodes; offer repair or cancellation |
| Joint edits introduce a cycle or incompatible input type | Reject before execution; structural union is only a candidate |
| Changed array, point/cell association, or component count | Check every dependent filter and color mapping against metadata; require explicit remapping |
| Transfer-function edits with changed scalar range or normalization | Validate ordering/domain; display both mappings and require review of altered meaning |
| Changed dataset/timestep invalidates a filter or annotation anchor | Reject unavailable inputs; mark anchors unresolved instead of silently relocating them |
| Executable merge changes analysis interpretation | Show before/after preview and provenance; human approval records a decision, not a proof of semantic equivalence |

Return structured issues with path, dependency, severity, and explanation. Record validation results and reviewed warnings with the merge. These are planned additions to the merge implementation, not existing API guarantees. Compare this stage with generic stable-ID three-way merging using the corpus in Testing §10.1.

### 2.8 Permissions (enforced by Gateway scratch-import, Arch §12)

| Role | May modify |
|---|---|
| viewer | nothing in the doc (presence only) |
| editor | shared branches, own private branches, own annotations, create branches |
| owner | everything, incl. `meta`, `roles`, archive branches |

---

## 3. RenderSpec (Gateway → Worker)

Compiled per branch; deterministic key order; floats rounded to 6 significant digits before hashing.

```json
{
  "specVersion": 1,
  "branchId": "b_01J...",
  "datasets": { "src1": { "datasetId": "d_01J...", "timestepIdx": 0 } },
  "nodes": [
    { "id": "src1", "type": "dataset", "input": null },
    { "id": "n2", "type": "contour", "input": "src1",
      "params": { "array": "Q", "isovalues": [0.35] } },
    { "id": "n3", "type": "clip", "input": "src1",
      "params": { "widget": { "type": "plane", "origin": [0,0,0], "normal": [1,0,0] }, "invert": false } }
  ],
  "displays": {
    "n2": { "representation": "surface", "colorBy": { "array": "velocity_mag", "association": "point" },
            "colormap": "viridis", "scalarRange": [0, 12.5], "opacity": 1.0 },
    "n3": { "representation": "volume", "colorBy": { "array": "density", "association": "point" },
            "transferFunction": [[0.0, 0,0,0,0], [0.4, 0.2,0.4,1,0.1], [1.0, 1,1,0,0.8]] }
  },
  "dataTransform": { "position": [0,1.2,-0.8], "rotation": [0,0,0,1], "scale": 0.5 }
}
```

- `specHash` = xxHash64 of canonical JSON (excluding `branchId`).
- Widgets are inlined by value (not id) so identical geometry on two branches hashes equal.
- Diff to worker: RFC 6902 JSON Patch against last acknowledged spec for that branch.

---

## 4. Presence (Loro EphemeralStore)

Key: `userId`. Expires 10 s after last update.

```ts
interface Presence {
  userId: string;
  name: string;
  color: string;
  role: 'owner' | 'editor' | 'viewer';
  mode: 'vr' | 'desktop';
  device: 'quest' | 'avp' | 'desktop' | 'other';   // from feature detection, not UA
  branchId: string;
  head: Pose;                                       // session space
  hands?: { left?: HandPose; right?: HandPose };    // wrist + 5 fingertips (not 25 joints)
  controllers?: { left?: Pose; right?: Pose };
  ray?: { origin: Vec3; dir: Vec3; hit?: Vec3; active: boolean };
  peekingAt: string | null;
  following: string | null;
  personalScale: number;
  colocatedGroup: string | null;                    // same-room cohort id
  speaking: boolean;
  t: number;                                        // server-clock ms
}
type Pose = { p: Vec3; q: Quat };
```

Encoding: positions as f32, quaternions as smallest-three 16-bit; ~120 bytes/user/update with hands.

---

## 5. Wire formats

### 5.1 Common media header (16 bytes, little-endian)

| Off | Size | Field | Notes |
|---|---|---|---|
| 0 | 2 | magic | `0xC1A0` (bytes `A0 C1` on the wire) |
| 2 | 1 | version | `PROTOCOL_VERSION`, currently `1`; a decoder accepts only its own version |
| 3 | 1 | type | 1 POSE_UP · 2 FRAME · 3 CONTROL · 4 PING · 5 PONG |
| 4 | 4 | seq | u32 per direction |
| 8 | 8 | t_send | f64 sender-clock ms (the receiver applies its clock offset, §5.1a) |

**Decoding order and error codes.** A decoder checks, in this order: at least 16 bytes (`truncated`), magic (`bad_magic`), version (`unsupported_version`), type (`unknown_type`), then the body. Body errors are `truncated` (fewer bytes than the fixed part needs), `length_mismatch` (a fixed-size body with extra bytes, or a FRAME whose length fields do not add up to the bytes present) and `invalid_field` (a value out of range, an enum outside its set, a CONTROL body that fails validation). The same codes are used by the TypeScript and Python codecs and by `fixtures/v1/invalid.json` (§5.7). Nothing partial is ever returned.

Reserved and padding bytes are written as zero and ignored on read; unknown flag bits are ignored on read and written as zero.

### 5.1a PING and PONG (clock offset and round trip)

PING has no body: its header carries the pinger's clock (`t1 = t_send`). PONG has a 16-byte body, so 32 bytes in total:

| Off (after header) | Size | Field | Notes |
|---|---|---|---|
| 0 | 8 | pingTSend | f64: the PING's `t_send`, copied unchanged |
| 8 | 8 | tRecv | f64: when the PING arrived, on the ponger's clock (`t2`) |

The PONG header's `t_send` is its own send time (`t3`); the pinger notes the arrival time `t4`. Then `offset = ((t2 − t1) + (t3 − t4)) / 2` and `roundTrip = (t4 − t1) − (t3 − t2)`, every 2 s (TRD §4.3).

### 5.2 POSE_UP (client → worker), 104 bytes after header

Poses are in session space (§7): metres, right-handed, y up, rotations as unit quaternions (x, y, z, w).

| Off | Field | Type |
|---|---|---|
| 0 | head pos / quat | 3×f32 + 4×f32 |
| 28 | predicted head pos / quat | 3×f32 + 4×f32 |
| 56 | prediction Δt (ms) | f32 |
| 60 | IPD (m) | f32 |
| 64 | FOV L/R/U/D (rad) | 4×f32 |
| 80 | viewport w, h | 2×u16 |
| 84 | specHash | u64 |
| 92 | flags | u32 (bit0 peek active, bit1 request keyframe, bit2 desktop) |
| 96 | peekTarget cluster | u16 |
| 98 | reserved | 6 bytes, zero (brings the body to 104, a multiple of 8) |

### 5.3 FRAME (worker → client)

A fixed part of 172 bytes, then `layerCount` layers of 16 bytes, then `colorChunk`, then `depthChunk`. Offsets are after the header. `proj` is column-major (the order of three.js `Matrix4.elements`). All times are the worker's clock in ms.

| Off | Field | Type |
|---|---|---|
| 0 | clusterId | u16 |
| 2 | tier | u8 (0, 1 or 2) |
| 3 | flags | u8 (bit0 keyframe, bit1 peek stream, bit2 merge preview) |
| 4 | specHash | u64 |
| 12 | docSeq | u64 (Gateway `doc_updates.seq` compiled into this frame) |
| 20 | cam pos / quat | 3×f32 + 4×f32 |
| 48 | proj | 16×f32 |
| 112 | near, far | 2×f32 |
| 120 | t_poseRecv, t_renderStart, t_renderEnd, t_encodeEnd | 4×f64 |
| 152 | colorLen | u32 |
| 156 | depthW, depthH | 2×u16 |
| 160 | depthEnc | u8 (0 none, 1 u16-linear-zstd, 2 u16-log-zstd) + 3 pad |
| 164 | depthLen | u32 |
| 168 | layerCount | u8 (at most 16) + 3 pad |
| 172 | layers | layerCount × {atlasRect 4×u16 (x, y, w, h), zNear f32, zFar f32} (T2), 16 bytes each |
| then | colorChunk | colorLen bytes (H.264 Annex B access unit) |
| then | depthChunk | depthLen bytes |

The total FRAME body must be exactly `172 + 16·layerCount + colorLen + depthLen` bytes, otherwise `length_mismatch`.

### 5.4 CONTROL (both directions), msgpack body

The body is exactly one msgpack map with an `op` key. Unknown ops, unknown keys and missing keys are `invalid_field`. For byte-identical encodings in every language, writers use the smallest integer and length encodings, write keys in the order listed here, and omit optional keys that are not set.

| `op` | Direction | Body (keys in this order) |
|---|---|---|
| `cluster.assign` | W→C | `{ clusterId: u16, tier: 0\|1\|2, members: userId[] }` |
| `tier.set` | W→C | `{ tier: 0\|1\|2, reason: string }` |
| `keyframe.req` | C→W | `{}` |
| `peek.sub` / `peek.unsub` | C→W | `{ targetUserId: string }` |
| `decoder.config` | W→C | `{ codec: 'avc1.64002A', width: u16, height: u16, description?: bin }` |
| `error` | W→C | `{ code: string, message: string }` |

### 5.5 Gateway ⇄ Worker (msgpack over local WS)

```ts
type G2W =
  | { op: 'session.start'; sessionId: string; datasets: DatasetRef[]; specs: Record<branchId, RenderSpec>; budget: GpuBudget; config: SchedulerConfig }
  | { op: 'spec.diff'; branchId: string; specHash: string; docSeq: number; patch: JsonPatch[] }
  | { op: 'members'; members: { userId: string; branchId: string; role: Role; mediaTokenHash: string }[] }
  | { op: 'preview.start'; previewId: string; spec: RenderSpec; viewers: string[] }
  | { op: 'preview.stop'; previewId: string }
  | { op: 'session.stop' };

type W2G =
  | { op: 'status'; clusters: ClusterInfo[]; gpuMs: number; vramMB: number; encoders: number }
  | { op: 'dataset.indexed'; datasetId: string; meta: DatasetMeta }
  | { op: 'error'; code: string; message: string; branchId?: string };

interface SchedulerConfig {
  policy: 'per_user' | 'shared' | 'adaptive';      // rendering policy only; UI study factors are independent
  thetaT1: number; thetaT2: number;                // view-divergence thresholds
  hysteresisFactor: number; hysteresisMs: number;
  maxClusters: number; tickHz: number; predictionMs: number;
}
```

---

### 5.6 Planned experiment configuration

The current policy enum and SQL session-mode presets are insufficient for the revised controlled studies. Before implementing the study runner, add explicit versioned configuration for branching, awareness, simple-clustering versus adaptive scheduling, prediction, hysteresis, and tier adaptation. B1 must be reproducibly selectable without changing safety checks. Persist the full configuration in each run manifest. These are planned schema/protocol extensions; this documentation revision does not claim that the current wire contract implements them.

### 5.7 Fixtures and contract tests

`packages/protocol/fixtures/v1/` holds one `name.json` (the decoded message) and one `name.bin` (its bytes) per message kind, an `invalid.json` (hex plus the expected error code) and a `manifest.json` (protocol version, magic, sizes, the list of fixtures). In the JSON, u64 values are `"0x…"` strings (16 hex digits) and byte strings are hex under a `…Hex` key; numbers are exactly representable as f32.

The TypeScript codec writes the `.bin` files (`UPDATE_FIXTURES=1 pnpm vitest run packages/protocol`; a normal run fails if the committed files differ from what the codec produces). Both the TypeScript tests and the Python tests (`services/render-worker/tests/test_protocol_*.py`) check, for every fixture: decoding the `.bin` gives the `.json` message, and encoding the `.json` message gives the identical `.bin`; and every `invalid.json` case is rejected with the listed code. Any protocol change bumps `PROTOCOL_VERSION`, adds a new `fixtures/vN/` directory and keeps the old tests until they are removed deliberately (Testing §4).

## 6. Telemetry schema

Files: `/data/traces/{runId}/{source}.ndjson` (rotated → Parquet after run). One JSON object per line, all with `t` (server ms), `runId`, `ev`.

| `ev` | Source | Fields |
|---|---|---|
| `frame.server` | worker | clusterId, tier, specHash, docSeq, members[], t_poseRecv, t_renderStart, t_renderEnd, t_encodeEnd, colorBytes, depthBytes, gpuMs |
| `frame.client` | client | userId, seq, clusterId, t_recv, t_decoded, t_displayed, reprojErrorEst, droppedFrames |
| `pose` | client (subsampled 10 Hz) | userId, head, predictedHead |
| `cluster.change` | worker | userId, from, to, reason (`spec`, `view`, `budget`, `quality`) |
| `doc.op` | gateway | userId, seq, branchIds, opKind (`param`, `structure`, `tf`, `widget`, `annotation`, `fork`, `merge`), path |
| `merge` | gateway | mergeId, from, into, conflicts, decisions |
| `peek` | client | userId, target, start/stop |
| `ui` | client | userId, action, panel |
| `perf.client` | client (1 Hz) | userId, fps, frameTimeP95, jsHeapMB |
| `gpu` | worker (1 Hz) | util, vramMB, encUtil |

Derived metrics (DuckDB views): content latency = `t_displayed − pose sample time`; edit-to-pixels = `t_displayed(frame with docSeq ≥ s) − received_at(s)`; GPU-ms/user; Mbps/user; coupling timeline per pair.

### 6.1 Required research instrumentation (planned, additive)

Before P4 measurements, extend telemetry with a versioned run manifest and the following records. Existing events alone cannot support the proposed cost claims.

- Run manifest: commit, hardware/browser, dataset/config hashes, codec/resolution/rate, scheduler settings, tier, branching and awareness flags, trace split, network profile, warm-up, seed, and clock-offset uncertainty.
- Server cost: pipeline update, GPU rendering, encoding, scheduler CPU time, queue wait, and preview cost separately; unique encoded output bytes separately from sent bytes. Do not count a cluster render once for each recipient.
- Per-connection traffic: actual outbound/inbound bytes, color/depth/control/keyframes, retransmissions where measurable, peek subscription, and proxy transport overhead. Report the measurement boundary when counters exclude TLS/IP overhead.
- Sharing opportunities: canonical state equivalence, pose/quality eligibility, cluster membership duration, split reason, churn, fallback duration, and infeasible-budget events.
- Fidelity: target-pose reference identifier, frame age, disocclusion estimate, ROI error, and dataset/task-specific feature errors; offline reference metrics are distinct from runtime estimates.
- Merge validation: issue paths, dependency types, accepted warnings, preview versions, and commit/revalidation outcome.

Normalize GPU cost by wall time and delivered valid frames as separate metrics; include frame rate and drop counts to prevent apparent savings from rendering fewer useful frames. Synchronize timestamps and report residual error before combining client and server latency records.
