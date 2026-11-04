# 06 — UI/UX Design Brief (Immersive-first)

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Depends on:** `01_PRD.md`, `05_APP_FLOW.md` · **Feeds:** `07_TESTING.md`, `09_IMPLEMENTATION_PLAN.md`

---

## 1. Design goals

| # | Goal | Measured by |
|---|---|---|
| UX-1 | **Data is the hero.** UI recedes; the dataset fills the space. | Panels hidden ≥ 60% of task time in pilot |
| UX-2 | **Always know where others are, what they see, and which branch they're on.** | Workspace-awareness questionnaire (PRD §11) |
| UX-3 | **Diverge and converge in one or two actions.** Fork, peek, compare, merge never more than 2 selections away. | Action counts in telemetry |
| UX-4 | **Comfortable for 45-minute sessions** on Quest 2. | No forced motion; SSQ in pilot |
| UX-5 | **Same mental model on every device.** Controllers, hands, gaze+pinch, mouse map to the same intents. | Cross-device task parity in pilot |
| UX-6 | Fix the failures found in the prior tool: no voice, invisible collaborators, false affordances, no undo, no persistence, no roles. | Collaborative SUS ≥ 68 |

---

## 2. Principles

1. **Direct manipulation first, panels second.** Move a slice plane by grabbing it; scrub an isovalue on a slider beside the surface. Panels are for discovery and precision.
2. **Spatial honesty.** Everything that belongs to the data (widgets, annotations, pins) lives in data space and scales with it. Everything that belongs to *you* (menus, tools) lives on your body.
3. **Colour = branch.** Each branch has one colour, used everywhere: avatar ring, pointer ray, branch chip, peek-window border, annotation pins, timeline node. Nothing else uses those hues.
4. **Never block the eyes.** No modal dialogs locked to the head. Confirmations appear world-anchored near the hand, dismissable by looking away.
5. **Latency is shown, not hidden.** When the server is re-rendering after an edit, the affected widget shimmers. When frames are stale, edges vignette. Users trust what they can see.
6. **Feature-detect, adapt, don't degrade.** On AVP, the gaze-pinch path is a first-class design, not a fallback.

---

## 3. Spatial layout

```
            far field (3–10 m): environment, floor grid, horizon
         ┌──────────────────────────────────────────────┐
         │   shared data zone (0.8–3 m): dataset +       │
         │   widgets + annotations + others' avatars     │
         │        ┌───────────────────────────┐          │
         │        │ personal zone (0.4–0.8 m):│          │
         │        │ panels, peek window,      │          │
         │        │ merge cards               │          │
         │        │     ┌────────────┐        │          │
         │        │     │ body: wrist│        │          │
         │        │     │ menu, chip │        │          │
         │        │     └────────────┘        │          │
         │        └───────────────────────────┘          │
         └──────────────────────────────────────────────┘
```

| Zone | Distance | Contents | Anchoring |
|---|---|---|---|
| Body | on hand/wrist | Wrist menu, branch chip, tool selector, mic toggle | Hand/controller |
| Personal | 0.4–0.8 m | Pipeline, properties, branch timeline, peek window, merge cards | Lazy-follow (re-centres when > 35° off gaze), pinnable to world |
| Shared data | 0.8–3 m | Dataset, widgets, annotations, avatars | Session space |
| Environment | > 3 m | Neutral dark environment, subtle floor grid, horizon line | World |

- Panels sit **15–20° below eye level**, tilted toward the user (reduces neck strain).
- Default data placement: centre at chest height, ~1.2 m in front, scaled to fit a 1 m cube.
- Spawn ring: users placed on a circle around the data, ≥ 1 m apart.

---

## 4. Input model

### 4.1 Intents → devices

| Intent | Quest controllers | Hands (Quest / AVP) | Gaze + pinch (AVP `transient-pointer`) | Desktop |
|---|---|---|---|---|
| **Point / hover** | Ray from controller | Ray from hand | Gaze target (only revealed on pinch, per platform privacy) | Mouse cursor |
| **Select** | Trigger | Index–thumb pinch | Pinch | Left click |
| **Grab** | Grip | Full-hand grab / pinch-hold on handle | Pinch-hold + hand move | Left drag |
| **Scale / rotate data** | Both grips + move | Two-hand pinch + move | Two-hand pinch | Scroll / right drag |
| **Menu** | Menu button | Palm-up gesture → wrist menu | Look at floating dock + pinch | Toolbar |
| **Laser pointer (shared)** | Hold trigger on empty space | Hold pinch on empty space | Hold pinch | Hold `Space` + move mouse |
| **Teleport** | Thumbstick forward + release | Point at floor + pinch-release | Look at floor + pinch | Double-click floor |
| **Snap turn** | Thumbstick left/right | — (turn body) | — | Q / E |
| **Undo / redo** | Wrist menu / B button | Wrist menu | Dock | Ctrl/Cmd-Z / Shift-Z |

### 4.2 Rules
- Every action reachable by **select + point** alone (works on all devices).
- Hit targets ≥ **2.5 cm** at 0.6 m (~2.4°); spacing ≥ 1 cm.
- Haptic tick on hover-enter and select (controllers); visual press-depth for hands.
- AVP gaze is not exposed until pinch → hover highlights only appear for controller/hand/mouse rays. Design states must make sense without hover.

---

## 5. Tools

Selected from the wrist tool selector; one active tool per hand.

| Tool | Gesture | Result |
|---|---|---|
| **Navigate** (default) | Grab space / data | Move, rotate, scale personal view |
| **Slice** | Grab plane handle | Moves slice/clip widget (data space) |
| **Probe** | Point at data | Floating readout of array values at hit point |
| **Pointer** | Hold select | Shared laser in branch colour |
| **Marker / Note** | Tap / long-press | Pin / annotation at hit point |
| **Sketch** | Hold + draw | 3D strokes in data space |
| **Seed** (P3) | Place point/line | Streamline seed widget |

---

## 6. Panels

Built with @react-three/uikit; same components render as 3D panels in XR and docked 2D panels on desktop.

| Panel | Purpose | Key elements |
|---|---|---|
| **Wrist menu** | Hub | Tools, Data, Pipeline, Branches, People, Settings, mic, undo/redo |
| **Branch chip** | Always-on state | Branch colour + name, members-on-branch count, **Fork** button |
| **Pipeline** | Structure | Node tree (source → filters), visibility eyes, + Filter, delete |
| **Properties** | Parameters of selected node | Sliders with inline histograms, colour-map picker, TF editor |
| **Transfer-function editor** | Volume appearance | Histogram backdrop, draggable control points, opacity curve; large handles |
| **Branches & timeline** | Provenance (F-45) | Branch graph (nodes in branch colours, fork/merge edges), time scrubber, avatars on their current branch |
| **People** | Awareness + control | Members, role, device, branch, speaking, actions: Follow, Peek, Jump-to |
| **Compare / Merge** | Converge | Diff list, conflict cards (Ours / Theirs / Both / Custom), Preview, Confirm |
| **Settings** | Comfort + a11y | Turn mode, vignette, seated mode, text size, handedness, colour-vision mode |

### 6.1 Typography and sizing (to validate on Quest 2 in P1)

Sizes in **dmm** (distance-independent millimetres: 1 dmm = 1 mm at 1 m).

| Style | Size | Use |
|---|---|---|
| Heading | 28 dmm | Panel titles |
| Body | 20 dmm | Labels, values |
| Caption (min) | 16 dmm | Units, hints — nothing smaller |

- Font: Inter (OFL), medium weight; avoid thin weights on Quest 2's display.
- Panel background: ~85% opaque dark surface; text contrast ≥ 7:1.
- Max panel width ~ 0.5 m at 0.6 m distance (stays within ~45° FOV).

---

## 7. Avatars and presence

| Element | Design | Why |
|---|---|---|
| Body | Abstract head (rounded shape with visor) + hands/controllers; **no full body** | Avoid uncanny valley and IK cost on Quest 2; clear enough for pointing |
| Identity | Name tag above head (billboarded, fades with distance), user colour | Recognition |
| Branch | Coloured **ring** around head in branch colour | Instant branch awareness (UX-2) |
| Speaking | Ring pulses with voice level | Who's talking |
| Desktop user | Floating camera-frustum glyph + cursor ray | Honest about their capabilities |
| Peeking | Small eye icon over the peeking user; peeked user sees it too | Privacy + awareness |
| Co-located | Outline-only avatar for same-room users | They are physically visible / collision safety |

---

## 8. Divergence awareness (C3)

The candidate research UI. Each cue maps to a workspace-awareness element (who / what / where). Graded branch differences explain analysis changes; render compatibility uses exact canonical state plus pose/quality checks. Do not portray these as one scalar signal or encourage users to abandon independent analysis merely to save rendering. Peek may reuse a stream, but incurs network and client work. Awareness benefits require the controlled ablation in Testing §10.

| Cue | Shows | Default |
|---|---|---|
| **Branch rings** | Which branch each person is on | On |
| **Divergence meter** (on branch chip) | Per collaborator: same branch / same state / view distance (3-step: together · near · apart) | On |
| **Ghost frusta** | Translucent view cone of each collaborator, in branch colour | Toggle (auto-on when apart) |
| **Gaze/attention markers** | Small dot where each collaborator's view centre hits the data | On |
| **Off-screen indicators** | Edge arrows toward collaborators outside FOV | On |
| **Branch-diff overlay** | Other branch's widgets as dashed ghosts in your data (e.g., their clip plane); changed params highlighted in Properties | On compare / on request |
| **Peek window** | Collaborator's live view, framed in their branch colour | On demand |
| **Timeline presence** | Avatars sitting on their branch node in the timeline | On |

Design constraints:
- Cues fade when users are **together** (same branch, near views) → less clutter when coupled, more help when apart. This mirrors the scheduler: the system's coupling estimate drives both.
- Never more than 3 cue types visible at once by default; the rest on demand.

---

## 9. Merge and compare UX

- **Conflict cards** appear in the personal zone, one per conflicting path, each with a tiny visual (e.g., two isovalue surfaces thumbnails, two TF curves, two clip planes drawn in the data).
- Choices: **Ours · Theirs · Both** (where meaningful, e.g., two isovalues) · **Custom** (opens control).
- **Preview** renders the result live in place; the merged view replaces yours until Confirm/Cancel.
- After merge: toast to all on the target branch with author, summary, and **Undo** (30 s).

---

## 10. Visual language

| Token | Value / rule |
|---|---|
| Environment | Dark neutral (#121418-ish), subtle floor grid, no skybox imagery → data contrast |
| UI surfaces | Dark translucent, 12 dmm corner radius, 1 px light border for edge legibility |
| Branch palette | 8 colour-vision-deficiency-safe hues (Okabe–Ito based); `main` = neutral white |
| Data colour maps | Perceptually uniform defaults (viridis, cividis, cool-warm); rainbow/jet available but not default |
| Status colours | Separate from branch palette: info (blue-grey), warning (amber outline + icon), error (red outline + icon) — never colour alone |
| Motion | UI transitions ≤ 200 ms, ease-out; no motion on the data unless user-initiated |
| Audio cues | Soft click on select; distinct chime on fork, merge, someone joins/leaves; spatialised from source |
| Icons | Lucide (ISC) |

---

## 11. Comfort and safety

- No camera motion the user didn't cause. Follow mode moves the user only after explicit opt-in, with fade transition.
- Teleport with short fade; smooth locomotion optional with comfort vignette.
- Snap turn default 30°.
- **Seated mode:** raises floor, scales data to reach, all panels within seated reach.
- Height and arm-length calibration on first entry.
- Guardian/boundary respected (platform-level); spawn ring kept inside play area.
- Stale-frame vignette after 1 s without server frames; reprojection keeps world stable.
- Session timer reminder at 30 min (study protocol).

---

## 12. Accessibility

| Need | Support |
|---|---|
| Colour-vision deficiency | CVD-safe branch palette; branch also shown by **pattern** on ring (solid/dashed/dotted) and name |
| Limited mobility / one hand | Every action reachable by single-hand select+point; seated mode |
| Low vision | Text size setting (×1.25, ×1.5); high-contrast panel mode |
| Hearing | Speaking indicators; text notes as alternative to voice notes; live captions (later, memory X-6) |
| Motion sensitivity | Snap turn, teleport-only, vignette, reduced-motion setting |
| Non-XR users | Full desktop parity (App Flow §4) |

---

## 13. States

| State | Treatment |
|---|---|
| Loading dataset | Local bounding box outline + progress ring at data centre |
| First frame pending | Outline + "connecting renderer"; never an empty void |
| Re-rendering after edit | Shimmer on edited widget/surface |
| Stale frames | Edge vignette + "reconnecting" chip on wrist |
| Offline | Badge "offline — changes will sync"; editing still allowed |
| Reduced quality (budget) | Small chip "quality reduced (many views)" |
| Empty pipeline | Hint card: "Add a filter: Contour · Slice · Clip" |
| Error on node | Red outline on node in Pipeline + message in Properties |

---

## 14. Onboarding

1. First entry: 60-second interactive tutorial (grab data, slice, point, fork, peek), skippable.
2. Contextual hints the first time each tool is selected.
3. Input diagram adapts to detected input (controllers / hands / gaze-pinch).
4. Study mode: researcher can force tutorial completion.

---

## 15. Deliverables from design (P1–P3)

| Item | Phase |
|---|---|
| Component library in uikit (buttons, sliders w/ histogram, list, card, chip, toast, panel shell) | P1 |
| TF editor + histogram slider | P1 |
| Avatar set + branch rings | P2 |
| Branch timeline, compare, merge cards | P3 |
| Divergence cues set | P4 |
| Usability pilot (5 users) after P2 and P3; iterate | P2, P3 |
