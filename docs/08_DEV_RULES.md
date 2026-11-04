# 08 — Development Rules

**Version:** 0.2 (research-gap revision) · **Date:** 2026-11-04
**Applies to:** every contributor, human or AI assistant.

Short rules, strictly kept. If a rule blocks you, propose a change via PR to this file — don't work around it.

---

## 1. Golden rules

1. **VR-first.** Every feature is designed and tested in immersive mode first, then desktop. A feature that works only on desktop is not done.
2. **The display loop never waits.** No network, disk, or decode work on the XR frame critical path.
3. **One source of truth per thing.** State → CRDT (Gateway authoritative). Wire formats → `packages/protocol`. Filters → filter schemas. Decisions → ADRs + `00_MEMORY.md`.
4. **Measure, don't guess.** Every new pipeline stage that adds latency gets a telemetry timestamp (Schema §6).
5. **Small, reviewed, reversible.** Short-lived branches, small PRs, feature flags for unfinished work.
6. **Docs move with code.** A PR that changes behaviour described in `docs/` updates that doc and logs it in `00_MEMORY.md`.

---

## 2. Repository layout

```
civa/
├── apps/
│   ├── client/            # React + R3F + WebXR app (Vite)
│   └── gateway/           # Node/Fastify: REST, sync, presence, RenderSpec compiler
├── services/
│   └── render-worker/     # Python + ParaView EGL + NVENC (pixi project)
├── packages/
│   ├── protocol/          # TS types, zod schemas, binary codecs, filter schemas, fixtures
│   ├── merge/             # 3-way merge engine (pure TS, used by client + gateway)
│   └── ui/                # uikit component library
├── bench/                 # pose-trace bots, traces, analysis notebooks (DuckDB)
├── deploy/                # docker compose files, Caddyfile, env templates
├── docs/                  # baseline docs (moved from Docs/baseline at M0.1) + adr/ + spikes/ + guides
└── .github/workflows/
```

- JS/TS: **pnpm workspaces**. Python: **pixi** in `services/render-worker`.
- Python protocol code is generated from or tested against `packages/protocol` fixtures (Testing §4).

---

## 3. Git workflow

| Rule | Detail |
|---|---|
| Model | Trunk-based on `main`; feature branches live ≤ 5 days |
| Branch names | `feat/<scope>-<short>`, `fix/...`, `spike/...`, `docs/...`, `bench/...` |
| Commits | Conventional Commits: `feat(gateway): compile RenderSpec diffs` |
| PRs | ≤ ~400 changed lines (excluding fixtures/lockfiles); description says *what*, *why*, *how tested*, *docs touched* |
| Review | ≥ 1 approval; protocol, merge engine, scheduler, auth → 2 approvals or PI/lead approval |
| Merge | Squash merge; CI green required |
| Spikes | `spike/*` branches may skip tests but never merge to `main`; results go in a short report under `docs/spikes/` |
| AI assistants | **Never commit, push, branch, tag, open PRs, or create labels/milestones.** Only exception: `gh issue` (create/edit/comment/close). Assistants edit working-tree files; a human reviews and commits (D-020) |
| Tags | `v0.<phase>.<n>` at each phase gate; study runs record the git SHA |

---

## 4. Code conventions

### TypeScript
- `strict: true`, no `any` without a comment explaining why.
- ESLint + Prettier (repo config); no default exports except React components.
- Naming: `camelCase` vars/functions, `PascalCase` types/components, `SCREAMING_SNAKE` constants, files `kebab-case.ts`.
- React: function components + hooks; scene state in Zustand stores; no per-frame React re-renders — use `useFrame` and refs for anything at frame rate.
- three.js: no allocations in per-frame code (reuse vectors/matrices); dispose geometries/textures on unmount.

### Python
- Python 3.12, `ruff` (lint + format), `mypy --strict` on scheduler, protocol, and spec modules.
- `asyncio` for I/O; GPU/render work in a dedicated thread; never block the event loop.
- NumPy for per-pixel/per-pose math; no Python loops over pixels.
- ParaView access only through `render_worker/pipeline/` adapters (keeps ParaView swappable).

### Both
- Comments explain *why*, not *what*. Public functions get a docstring/TSDoc.
- Units in names when ambiguous: `latencyMs`, `distanceM`, `fovRad`.
- Coordinates: always state the frame (`posData`, `posSession`, `posLocal`).
- Errors: typed error codes shared via `packages/protocol` (`E_ROLE_DENIED`, `E_DATASET_LOAD`, ...).

---

## 5. Change rules for critical areas

| Area | Rule |
|---|---|
| **Wire protocol** | Change only in `packages/protocol`; bump `version`; add fixtures; update Schema doc §5; both TS + Python tests pass |
| **Session document schema** | Additive changes only without migration; breaking change needs migration script + ADR |
| **Filter catalogue** | New filter = schema (params, ranges, defaults, merge rule) + worker adapter + image-regression case |
| **Merge rules** | Change needs property tests P-3/P-5 updated and a case table entry |
| **Scheduler** | Any change runs the bench matrix subset (4 users × 3 traces) and attaches results to the PR |
| **Postgres** | Drizzle migrations only; never edit applied migrations |
| **Dependencies** | Permissive licence check; pin in lockfile; note major upgrades in `00_MEMORY.md` |

---

## 6. Architecture Decision Records

- Location: `docs/adr/NNNN-title.md` (Arch §14 holds the initial set ADR-01..12).
- Template: Context · Decision · Alternatives · Consequences · Status.
- Required when: adding a service, changing a transport, changing CRDT library, adding infrastructure (e.g., Redis), adding a copyleft dependency, changing the security model.
- Every ADR gets a one-line entry in `00_MEMORY.md` §3.

---

## 7. Memory file rule (`00_MEMORY.md`)

Update in the same PR when you:
- change any baseline doc (change log line),
- make or reverse a decision (decision log),
- discover or close an open question,
- park a research idea (deferred directions),
- pin or upgrade a key dependency version.

Format: one line per entry, newest on top, date in `YYYY-MM-DD`.

---

## 8. Testing requirements per PR

| Change type | Required |
|---|---|
| Pure logic | Unit tests |
| Protocol | Contract fixtures (TS + Py) |
| Merge / CRDT | Property tests |
| Worker pipeline / rendering | Image-regression case |
| Client XR interaction | IWER-based E2E or recorded manual device check (note device + version in PR) |
| Perf-sensitive (scheduler, encode, reprojection, sync) | Bench subset numbers in PR |
| UI | Screenshot/video from headset or emulator in PR |

Definition of Done:
- [ ] Works in immersive mode on Quest 2 (or IWER, for non-visual logic) and in desktop mode
- [ ] Tests per table above, CI green
- [ ] Telemetry for new latency stages
- [ ] Docs + `00_MEMORY.md` updated if behaviour/decisions changed
- [ ] No new console errors/warnings in client
- [ ] Accessibility: reachable via select+point; text ≥ caption size; not colour-only

---

## 9. Feature flags

- Client + Gateway read flags from session config (`/api/v1/sessions/{id}` → `flags`).
- Unfinished research features (T2, adaptive scheduler, divergence cues) ship behind flags.
- Study conditions are **configurations**, not code branches.

---

## 10. Security and data rules

- No secrets in git. `.env` from `deploy/env.example`; production secrets only on the workstation.
- Never log tokens, passwords, audio, or raw dataset values.
- Tokens never in URLs (TRD S-03).
- Uploaded datasets are untrusted input: validate type/size; worker parses in its own process.
- Study data (traces with poses, audio) stored under `/data/study/` with restricted permissions; follow the IRB protocol; never commit to git.

---

## 11. Performance hygiene

- Client: profile with the Quest Perf HUD / Chrome DevTools on device before merging visual features; stay within TRD §5.3 budgets.
- Avoid new textures/geometries per frame; pool decoded frames.
- Worker: no per-frame Python allocation of large arrays; reuse buffers; keep GPU→encoder path zero-copy when possible.
- Gateway: never parse media; never block on DB in the sync path (batch writes ≤ 250 ms).

---

## 12. Licensing and attribution

- Project licence: **BSD-3-Clause**. SPDX header in every source file: `// SPDX-License-Identifier: BSD-3-Clause`.
- Third-party code copied in: keep original licence header + list in `THIRD_PARTY_NOTICES.md`.
- Datasets used in tests/bench: public or synthetic, licence noted in `bench/datasets/README.md`.
- Papers/figures: cite the toolkit and its dependencies (ParaView, three.js, Loro, LiveKit) per their requests.

---

## 13. Working with AI coding assistants

- Assistants follow this file and read `00_MEMORY.md` before starting a task.
- Assistant-written code meets the same Definition of Done and review rules.
- **Assistants never commit or push.** No `git commit`, `git push`, `git tag`, branch creation, PR creation, label/milestone creation, or other GitHub write (issues excepted: assistants may create, edit, comment on and close issues with `gh issue`), even if asked indirectly ("finalize", "ship it"); only an explicit user request in that message lifts this, per action. The human contributor reviews the diff and commits.
- Human commits that include assistant-written code may carry a `Co-Authored-By` trailer.
- Assistants must not change protocol, merge rules, scheduler policy, or security code without an explicit human-approved task.

---

## 14. Communication

- Per-issue development cycle, Quest test harness and collaboration test levels: `10_BUILD_PLAN.md` §2, §5, §6.

- Issues: one issue per task, linked to a phase milestone (Implementation Plan).
- Weekly 30-min sync: phase progress, blockers, bench numbers, decisions → memory file.
- Research notes (new related work found) go to `00_MEMORY.md` §6 with the URL and date.

## 15. Research evidence and citation rules

- Distinguish planned, implemented, tested, and empirically supported claims. Engineering targets are not results.
- Every publication reference requires a matching primary record or author manuscript with title, authors, year, and a stable URL/DOI. Identify preprints, demos/posters, software, and book chapters accurately; never invent missing bibliographic fields.
- Feature absence and numerical comparisons require full-text evidence. An abstract, repository, or unsuccessful search does not prove a competing system lacks a feature.
- Keep source evidence and claim boundaries in PRD §§7 and 14. No first-system claim follows from a limited literature search.
- Freeze primary comparisons and thresholds before held-out evaluation. Record failures and exclusions; do not replace negative results with target values.
