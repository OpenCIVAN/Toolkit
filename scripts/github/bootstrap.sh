#!/usr/bin/env bash
# SPDX-License-Identifier: BSD-3-Clause
# Creates labels and milestones for the CIVA repo (docs/10_BUILD_PLAN.md §4).
# The USER runs this once (labels/milestones are user-only, D-020). Safe to re-run: labels are upserted,
# existing milestones are skipped.
#
#   scripts/github/bootstrap.sh [owner/repo]
set -euo pipefail

REPO="${1:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
cd "$(dirname "$0")/../.."
echo "Bootstrapping labels + milestones on $REPO"

label() { gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force >/dev/null && echo "  label $1"; }

for p in 0 1 2 3 4 5; do label "phase:P$p" "5319e7" "Phase P$p (docs/09_IMPLEMENTATION_PLAN.md)"; done
for a in client gateway worker protocol infra bench docs; do label "area:$a" "0e8a16" "Area: $a"; done
label "type:feature" "1d76db" "New module or capability"
label "type:spike"   "fbca04" "Time-boxed risk spike; report in docs/spikes/"
label "type:test"    "c5def5" "Test harness or test-only work"
label "type:bug"     "d73a4a" "Something is broken"
label "device:quest" "b60205" "Needs an on-device Quest check (tools/quest)"
label "gpu"          "000000" "Runs on the self-hosted Windows GPU runner"

# One module:<id> label per backlog entry.
node --input-type=module -e "
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
const b = parse(readFileSync('planning/backlog.yml', 'utf8'));
for (const i of b.issues) console.log(i.id);
" | while read -r id; do label "module:$id" "bfdadc" "Module $id (docs/10_BUILD_PLAN.md §3)"; done

milestone() {
  if gh api "repos/$REPO/milestones?state=all&per_page=100" -q '.[].title' | grep -qxF "$1"; then
    echo "  milestone exists: $1"
  else
    gh api "repos/$REPO/milestones" -f title="$1" -f description="$2" >/dev/null && echo "  milestone $1"
  fi
}
milestone "P0 Foundation + risk spikes"           "Risk spikes TR-1..TR-3, repo bootstrap, Quest harness. Gate: spike reports with numbers."
milestone "P1 Single-user server-rendered XR"     "Gate: I-1, I-2, I-9, image regression, Quest checklist, latency ≤ 150 ms p95 LAN."
milestone "P2 Multi-user"                         "State, presence, avatars, voice, roles."
milestone "P3 Branching"                          "Fork, compare, merge, annotations."
milestone "P4 Divergence-aware streaming"         "Scheduler, cluster camera, T2, peek, divergence cues."
milestone "P5 Evaluation, artefact, paper"        "Study, artefact package, paper."

echo "Done."
