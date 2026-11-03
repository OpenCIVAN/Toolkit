// SPDX-License-Identifier: BSD-3-Clause
// Creates GitHub issues from planning/backlog.yml (docs/10_BUILD_PLAN.md §4).
//
//   pnpm issues                 dry run: validate the backlog and print what would be created
//   pnpm issues -- --apply      create issues that don't exist yet (matched by "[<id>]" title prefix)
//   pnpm issues -- --only M0.2  limit to one id (repeatable)
//
// Needs `gh` logged in, and labels + milestones from scripts/github/bootstrap.sh.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const DOD = [
  'Works in immersive mode on Quest 2 (or IWER for non-visual logic) and in desktop mode',
  'Tests per Dev Rules §8 table, CI green',
  'Telemetry for new latency stages',
  'Docs + `docs/00_MEMORY.md` updated if behaviour/decisions changed',
  'No new console errors/warnings in client',
  'Accessibility: reachable via select+point; text ≥ caption size; not colour-only',
];

const REQUIRED = ['id', 'title', 'milestone', 'labels', 'goal', 'acceptance', 'device'];

/** Load and validate the backlog; throws with every problem found. */
export function loadBacklog(path) {
  const backlog = parse(readFileSync(path, 'utf8'));
  const problems = [];
  const ids = new Set();
  for (const issue of backlog.issues ?? []) {
    for (const key of REQUIRED) {
      if (issue[key] === undefined) problems.push(`${issue.id ?? '?'}: missing "${key}"`);
    }
    if (ids.has(issue.id)) problems.push(`${issue.id}: duplicate id`);
    ids.add(issue.id);
    if (!backlog.milestones?.[issue.milestone]) {
      problems.push(`${issue.id}: unknown milestone "${issue.milestone}"`);
    }
  }
  for (const issue of backlog.issues ?? []) {
    for (const dep of [...(issue.depends_on ?? []), ...(issue.parent ? [issue.parent] : [])]) {
      if (!ids.has(dep)) problems.push(`${issue.id}: unknown dependency "${dep}"`);
    }
  }
  if (problems.length > 0) throw new Error(`Invalid backlog:\n  ${problems.join('\n  ')}`);
  return backlog;
}

/** Issue title as it appears on GitHub; the "[id]" prefix is how existing issues are matched. */
export function issueTitle(issue) {
  return `[${issue.id}] ${issue.title}`;
}

/** Markdown body following .github/ISSUE_TEMPLATE/module.yml. */
export function issueBody(issue) {
  const list = (items) => [].concat(items).map((x) => `- ${x}`);
  const lines = [
    `### Module`,
    '',
    `${issue.id} ${issue.title}`,
    '',
    `### Goal`,
    '',
    issue.goal.trim(),
    '',
    `### Acceptance tests`,
    '',
    ...list(issue.acceptance),
    '',
    `### Device check`,
    '',
    issue.device,
    '',
  ];
  if (issue.docs) lines.push(`### Docs touched`, '', ...list(issue.docs), '');
  const deps = [...(issue.parent ? [`part of ${issue.parent}`] : []), ...(issue.depends_on ?? [])];
  if (deps.length > 0) lines.push(`### Depends on`, '', ...list(deps), '');
  lines.push(`### Definition of Done (Dev Rules §8)`, '', ...DOD.map((d) => `- [ ] ${d}`), '');
  lines.push(`_Generated from \`planning/backlog.yml\` (docs/10_BUILD_PLAN.md §3)._`);
  return lines.join('\n');
}

function phaseOf(issue) {
  return `phase:${issue.milestone}`;
}

function moduleLabel(issue) {
  return `module:${issue.id}`;
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function main(argv) {
  const apply = argv.includes('--apply');
  const only = argv.flatMap((a, i) => (a === '--only' ? [argv[i + 1]] : []));
  const path = fileURLToPath(new URL('../../planning/backlog.yml', import.meta.url));
  const backlog = loadBacklog(path);
  const issues = backlog.issues.filter((i) => only.length === 0 || only.includes(i.id));

  const existing = new Set();
  if (apply) {
    const out = gh(['issue', 'list', '--state', 'all', '--limit', '500', '--json', 'title']);
    for (const { title } of JSON.parse(out)) {
      const m = /^\[([^\]]+)\]/.exec(title);
      if (m) existing.add(m[1]);
    }
  }

  let created = 0;
  for (const issue of issues) {
    const title = issueTitle(issue);
    const labels = [phaseOf(issue), moduleLabel(issue), ...issue.labels];
    const milestone = backlog.milestones[issue.milestone];
    if (!apply) {
      console.log(`would create: ${title}  {${milestone}} [${labels.join(', ')}]`);
      continue;
    }
    if (existing.has(issue.id)) {
      console.log(`exists:  ${title}`);
      continue;
    }
    const args = ['issue', 'create', '--title', title, '--body', issueBody(issue)];
    args.push('--milestone', milestone);
    for (const l of labels) args.push('--label', l);
    console.log(`created: ${gh(args).trim()}  ${title}`);
    created += 1;
  }
  console.log(
    apply ? `${created} issue(s) created.` : `${issues.length} issue(s) in backlog (dry run).`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2));
}
