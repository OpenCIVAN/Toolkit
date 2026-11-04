# 05 — App Flow

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `01_PRD.md`, `02_ARCHITECTURE.md`, `04_BACKEND_SCHEMA.md` · **Feeds:** `06_UIUX_BRIEF.md`, `07_TESTING.md`

Flows are written VR-first. Desktop differences are noted per flow. Feature IDs (F-xx) refer to the PRD.

---

## 1. Navigation map

```mermaid
flowchart LR
  L[Landing<br/>flat web page] --> J{Invite link?}
  J -- yes --> JN[Join screen<br/>name + colour + mic check]
  J -- no --> H[Home<br/>datasets + sessions]
  H --> NS[New session] --> LB
  H --> RS[Resume session] --> LB
  JN --> LB[Lobby<br/>flat 2D preview + 'Enter VR']
  LB -- Enter VR --> XR[Immersive session]
  LB -- Stay on desktop --> DK[Desktop session]
  XR -- exit XR --> LB
  DK -- Enter VR --> XR
  XR --> END[Session summary]
  DK --> END
```

Principle: **everything before the lobby is flat web; everything after it works in both XR and desktop.** Users never need to type in VR to start.

---

## 2. Flows

### F1 — Create session (owner, desktop or headset browser)
1. Home → **New session** → pick dataset(s) from catalogue (F-12 metadata visible: arrays, ranges, size).
2. Title (auto-suggested from dataset name) → **Create**.
3. Gateway creates `sessions` row, empty Loro doc with branch `main` (pipeline: dataset source + outline + default colour by first array), starts Render Worker.
4. Owner sees lobby with **invite panel**: link + QR code + role selector (editor/viewer).
5. QR code is the primary way to get the link into a headset (no typing).

### F2 — Join session (invitee)
1. Open link (or scan QR in headset browser).
2. Join screen: display name (pre-filled if known), avatar colour (from accessible palette), mic permission + level meter.
3. `POST /sessions/{id}/join` → session token, LiveKit token, media URL.
4. Client opens sync channel → receives doc snapshot → opens media channel → lobby shows live 2D preview of `main`.
5. **Enter VR** button (large, centre) → WebXR `immersive-vr` request (with `hand-tracking` optional feature).

Errors: expired invite → explain + "ask owner for a new link"; mic denied → join muted with banner; XR not supported → desktop session.

### F3 — Enter immersive session
1. XR session starts → user appears at a **spawn ring** around the data (spaced from others; never inside another avatar).
2. 3-second **orientation hint** (controller/hand diagram adapted to detected input).
3. Client starts sending POSE_UP; worker assigns a cluster; first frame typically within 300 ms; until then a low-detail outline is drawn locally (bounds box from dataset metadata) so the scene is never empty.
4. Voice connects; spatial audio from avatar heads.

### F4 — Load / add a dataset in session (owner/editor)
1. Wrist menu → **Data** → list of session datasets (+ catalogue if owner).
2. Select → new `source` node added to current branch → worker loads (progress shown on a local placeholder at the data location).
3. Large data warning (> PRD N-08) → offer `resample` filter first.

### F5 — Edit pipeline (F-20..F-24)
1. Point at data or open **Pipeline panel** → **+ Filter** → choose (contour, slice, clip, threshold, …).
2. Filter node added under the selected node; default params from schema.
3. Parameters via **direct manipulation** where possible (drag slice plane in data; scrub isovalue on a 3D slider with histogram); otherwise panel controls.
4. Each change: local CRDT op → UI updates immediately → server frame updates within budget (TRD §5.4). While waiting, the changed widget shows a subtle "rendering" shimmer.
5. Concurrent edit on a shared branch: CRDT merges automatically; a widget being dragged shows a **soft lock** (owner's colour ring) so others see who is moving it.

Desktop: same panels as 2D overlay; widgets dragged with mouse.

### F6 — Fork (F-44)
1. Branch chip (always visible on wrist) → **Fork**. Default name `<user>/<n>`; rename optional (voice/keyboard later).
2. Client copies current branch subtree, sets `parentBranchId`, `forkedAtFrontiers`, `visibility = private`, new colour.
3. User's presence `branchId` switches. Nothing visible changes yet (same specHash → same cluster).
4. First edit changes the RenderSpec → scheduler moves user to own cluster → others see the user's **branch colour** appear on their avatar and a divergence indicator (F-46).

### F7 — Switch branch / follow
- Branch panel → tap a branch → presence switches → frames switch at next server frame (keyframe requested).
- **Follow user** (F-47): switch to their branch and lock view to their camera (fully coupled, shares their cluster). Any locomotion input exits follow.
- **Presenter mode:** owner taps **Present** → all viewers auto-follow; viewers can leave with one action.

### F8 — Compare branches
1. Branch panel → select two branches → **Compare**.
2. Options:
   - **Side-by-side:** second copy of the data placed beside the first (second stream from worker; local layout).
   - **Peek-overlay:** other branch shown in a window anchored near the hand.
   - **Diff list:** parameter differences from 3-way diff (no rendering).
3. Exit compare returns to single view.

### F9 — Merge (F-44)
```mermaid
sequenceDiagram
  participant U as User (source branch owner)
  participant C as Client
  participant G as Gateway
  participant W as Worker
  U->>C: Merge "alex/high-iso" into "main"
  C->>C: 3-way diff (base, ours, theirs)
  alt no conflicts
    C->>G: preview request
  else conflicts
    C->>U: conflict cards (one per path)
    U->>C: choose ours / theirs / both / custom
    C->>G: preview request with decisions
  end
  G->>W: preview.start (merged RenderSpec)
  W-->>C: preview stream
  U->>C: Confirm
  C->>G: CRDT ops on target + MergeRecord
  G->>W: preview.stop + spec.diff(main)
```
Rules:
- Merging **into a shared branch** needs editor role; owner can require confirmation from branch owner (setting).
- Others on the target branch see a toast "Alex merged high-iso into main" with **Undo merge** for 30 s (reverts via inverse ops).
- Source branch becomes `merged` (kept in history, hidden by default).

### F10 — Peek (F-46)
1. Look/point at a collaborator's avatar → **Peek** (or from branch panel).
2. Client subscribes to their stream (`peek.sub`) → window appears near the hand showing their view; frame border in their branch colour.
3. **Expand** → full view for up to N seconds; **Jump** → teleport to their viewpoint (and optionally switch branch).
4. Presence `peekingAt` is set → the peeked user sees a small eye icon (awareness, privacy).

### F11 — Point, mark, annotate (F-42, F-48)
- **Laser pointer:** hold trigger / pinch-hold → ray visible to all in user colour.
- **Marker:** quick tap on data → 3D pin at hit point (data space).
- **Note:** long press on pin → text (desktop keyboard / headset system keyboard) or voice note (P3).
- **Sketch:** draw tool → strokes in data space.
- Annotations carry `branchId`; filter "show annotations from: this branch / all".

### F12 — Navigate (locomotion)
- **Grab-move / grab-scale data** (two-hand pinch): changes *personal* view by default (presence `personalScale`, local offset). Toggle **Move for everyone** (editor) changes shared `meta.dataTransform`.
- **Teleport** (thumbstick / pinch-point-release on floor) for room-scale users.
- **Snap turn** 30°; smooth turn optional (comfort setting).
- **Reset view** button returns to spawn ring.

### F13 — Co-located calibration (F-49)
1. Owner picks **Co-located setup** → chooses a physical reference (table corner or floor marker).
2. Each co-located user: touch point A with controller tip/fingertip → touch point B → confirm.
3. Client computes `localToSession` transform; users with the same calibration share `colocatedGroup`.
4. Within the group: avatars shown as outline only; voice not spatialised (they hear each other in the room); remote users see them as normal avatars.
5. Re-calibrate anytime; drift indicator if two users' hand positions disagree with the physical touch test.

### F14 — Undo / redo (F-50)
- Per-user undo of own operations (Loro UndoManager scoped to the user's ops on current branch).
- Undo never reverts other users' work; merge undo is separate (F9).

### F15 — Reconnect (F-60, N-09)
```mermaid
stateDiagram-v2
  [*] --> Connected
  Connected --> Degraded: media loss > 500 ms
  Degraded --> Connected: frames resume
  Degraded --> Offline: sync socket closed
  Offline --> Reconnecting: backoff 0.5-8 s
  Reconnecting --> Resyncing: sockets open
  Resyncing --> Connected: missing updates applied, keyframe received
  Reconnecting --> Offline: fail
```
- **Degraded:** keep reprojecting last frame (still comfortable), grey "stale" vignette at edges after 1 s.
- **Offline:** local edits continue on the CRDT replica; badge "offline — changes will sync".
- **Resync:** send version vector → receive missing ops → re-join media → keyframe.

### F16 — End session
- Owner → **End** → confirmation → final snapshot → everyone sees summary: duration, branches (merged/open), annotations count, export button (JSON; `.pvsm` later).
- Non-owners leaving: session continues; their private branches remain viewable.

### F17 — Study mode (researcher)
- Legacy `study_shared | study_individual | study_adaptive` presets represent bundled demonstrations, not isolated causal comparisons. Planned study configuration separates branching enabled, awareness enabled, and rendering policy; log the full configuration. The controlled comparisons are defined in Testing §10.
- Researcher console (desktop): start/stop run (`runs` row), condition, task timer, markers for task phases; all into telemetry.

---

## 3. State machines

### 3.1 Client app

```mermaid
stateDiagram-v2
  [*] --> Landing
  Landing --> Joining: invite link
  Landing --> Home: signed in
  Home --> Lobby: create / resume
  Joining --> Lobby: joined
  Lobby --> Immersive: Enter VR (XR supported)
  Lobby --> Desktop: Stay desktop
  Desktop --> Immersive: Enter VR
  Immersive --> Lobby: XR session ended
  Immersive --> Summary: session ended by owner
  Desktop --> Summary: session ended by owner
  Summary --> [*]
```

### 3.2 Branch lifecycle

```mermaid
stateDiagram-v2
  [*] --> Active: fork / create
  Active --> Active: edits
  Active --> Merged: merged into another branch
  Active --> Archived: owner archives
  Merged --> Active: merge undone (30 s)
  Archived --> Active: restore
```

### 3.3 User ↔ cluster (worker view)

```mermaid
stateDiagram-v2
  [*] --> Unassigned: media connect
  Unassigned --> Shared: first pose, compatible cluster exists
  Unassigned --> Solo: no compatible cluster
  Shared --> Solo: state mismatch OR quality violation OR sustained view divergence
  Solo --> Shared: same specHash AND Dv < θ for 300 ms AND budget ok
  Shared --> Shared: cluster merge (budget)
  Solo --> [*]: disconnect
  Shared --> [*]: disconnect
```

### 3.4 Merge

```mermaid
stateDiagram-v2
  [*] --> Diffing
  Diffing --> Resolving: conflicts
  Diffing --> Previewing: no conflicts
  Resolving --> Previewing: all decided
  Previewing --> Committed: confirm
  Previewing --> Cancelled: cancel
  Committed --> Undone: undo within 30 s
  Committed --> [*]
  Cancelled --> [*]
  Undone --> [*]
```

---

## 4. Desktop parity table

| Action | VR | Desktop |
|---|---|---|
| Navigate | Grab/scale, teleport, snap turn | Orbit/pan/zoom (mouse), WASD fly |
| Select / point | Trigger / pinch / gaze+pinch | Click / hover ray from cursor |
| Panels | World/wrist-anchored 3D panels | Docked 2D side panels (same components via uikit) |
| Annotate text | System keyboard / voice | Keyboard |
| Peek | Window near hand | Picture-in-picture |
| Avatars of others | 3D | 3D in viewport |
| Own representation to others | Head + hands | Head (camera frustum) + cursor ray |

---

## 5. Edge cases

| Case | Behaviour |
|---|---|
| Two users drag same widget | Soft lock to first; second sees ring + haptic; CRDT still merges if both commit |
| Owner deletes a filter someone is editing on a shared branch | Editor sees toast + "restore in my branch" (forks with node restored) |
| Worker crash | Last frame frozen + "re-rendering" badge; local scene interactive; Gateway restarts worker and replays specs |
| Dataset fails to load | Node marked error (red), message in panel, branch otherwise works |
| User on unsupported browser | Desktop mode; banner listing supported headsets |
| Very divergent group exceeds GPU budget | Scheduler merges nearest clusters / raises tier / lowers resolution; never drops a user; users see "reduced quality" chip |
| Peek target leaves | Peek window closes with toast |
| Clock skew between devices | PING/PONG offset; telemetry in server time |
