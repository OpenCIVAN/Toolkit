# Graph Report - Toolkit  (2026-11-03)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 310 nodes · 312 edges · 25 communities (21 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bca3330a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 22
- Community 24

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `vitest` - 13 edges
3. `issues` - 11 edges
4. `scripts` - 9 edges
5. `py` - 5 edges
6. `with` - 5 edges
7. `with` - 5 edges
8. `steps` - 5 edges
9. `with` - 5 edges
10. `../../tsconfig.base.json` - 5 edges

## Surprising Connections (you probably didn't know these)
- `vitest@5.1.0` --declares--> `vitest`  [EXTRACTED]
  package.json → package.json  _Bridges community 0 → community 3_

## Import Cycles
- None detected.

## Communities (25 total, 4 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.09
Nodes (29): description, devDependencies, eslint@10.14.0, @eslint/js@10.0.1, globals@17.14.0, markdownlint-cli2@0.24.0, prettier@3.9.10, @types/node@24.19.2 (+21 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (28): concurrency, cancel-in-progress, group, run, jobs, py, ts, name (+20 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (25): run, jobs, npm, python, name, runs-on, steps, on (+17 more)

### Community 3 - "Community 3"
Cohesion: 0.11
Nodes (6): PACKAGE_NAME, PACKAGE_NAME, PACKAGE_NAME, PROTOCOL_VERSION, PACKAGE_NAME, vitest

### Community 4 - "Community 4"
Cohesion: 0.11
Nodes (18): jobs, markdown, runs-on, steps, name, on, pull_request, permissions (+10 more)

### Community 5 - "Community 5"
Cohesion: 0.12
Nodes (16): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+8 more)

### Community 6 - "Community 6"
Cohesion: 0.12
Nodes (11): extends, include, ../../tsconfig.base.json, extends, include, extends, include, extends (+3 more)

### Community 7 - "Community 7"
Cohesion: 0.13
Nodes (14): issues, acceptance, depends_on, device, docs, goal, id, labels (+6 more)

### Community 8 - "Community 8"
Cohesion: 0.14
Nodes (13): description, label, options, body, attributes, id, type, validations (+5 more)

### Community 9 - "Community 9"
Cohesion: 0.18
Nodes (10): description, exports, license, name, private, scripts, test, typecheck (+2 more)

### Community 10 - "Community 10"
Cohesion: 0.18
Nodes (10): description, exports, license, name, private, scripts, test, typecheck (+2 more)

### Community 11 - "Community 11"
Cohesion: 0.18
Nodes (10): jobs, smoke, name, on, workflow_dispatch, permissions, contents, runs-on (+2 more)

### Community 12 - "Community 12"
Cohesion: 0.18
Nodes (10): runs-on, steps, jobs, integration, name, on, workflow_dispatch, permissions (+2 more)

### Community 13 - "Community 13"
Cohesion: 0.18
Nodes (10): jobs, nightly, name, runs-on, steps, on, workflow_dispatch, permissions (+2 more)

### Community 14 - "Community 14"
Cohesion: 0.18
Nodes (10): description, exports, license, name, private, scripts, test, typecheck (+2 more)

### Community 15 - "Community 15"
Cohesion: 0.18
Nodes (10): description, exports, license, name, private, scripts, test, typecheck (+2 more)

### Community 16 - "Community 16"
Cohesion: 0.18
Nodes (10): description, exports, license, name, private, scripts, test, typecheck (+2 more)

### Community 17 - "Community 17"
Cohesion: 0.22
Nodes (9): scripts, format, format:check, licenses, lint, lint:md, test, test:watch (+1 more)

### Community 18 - "Community 18"
Cohesion: 0.29
Nodes (5): ALLOWED, byLicense, raw, REVIEWED_EXCEPTIONS, violations

### Community 19 - "Community 19"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

### Community 20 - "Community 20"
Cohesion: 0.83
Nodes (3): label(), milestone(), bootstrap.sh script

## Knowledge Gaps
- **1 isolated node(s):** `civa-render-worker`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 181 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Community 3` to `Community 0`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **What connects `civa-render-worker` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.08817204301075268 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `Community 17` to `Community 0`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.07635467980295567 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08615384615384615 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.11255411255411256 - nodes in this community are weakly interconnected._