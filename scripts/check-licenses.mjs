// SPDX-License-Identifier: BSD-3-Clause
// Licence gate for npm dependencies (TRD §1, Dev Rules §5): permissive licences only.
// A copyleft dependency needs an ADR; once it has one, add it to REVIEWED_EXCEPTIONS with the ADR id.
import { execFileSync } from 'node:child_process';

const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'Python-2.0',
  'PSF-2.0',
  'Unlicense',
]);

/** Packages allowed despite a non-permissive licence, with the reason. */
const REVIEWED_EXCEPTIONS = new Map([
  // MPL-2.0 (file-level copyleft). Build-time CSS tool pulled in by Vite; never shipped or modified.
  ['lightningcss', 'build-time only via Vite'],
  ['lightningcss-linux-x64-gnu', 'build-time only via Vite'],
  ['lightningcss-linux-x64-musl', 'build-time only via Vite'],
  ['lightningcss-win32-x64-msvc', 'build-time only via Vite'],
]);

const raw = execFileSync('pnpm', ['licenses', 'list', '--json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
const byLicense = JSON.parse(raw);

const violations = [];
for (const [license, pkgs] of Object.entries(byLicense)) {
  // SPDX expressions like "(MIT OR Apache-2.0)": accept if any alternative is allowed.
  const options = license.replace(/[()]/g, '').split(/\s+OR\s+/);
  if (options.some((l) => ALLOWED.has(l.trim()))) continue;
  for (const pkg of pkgs) {
    if (!REVIEWED_EXCEPTIONS.has(pkg.name))
      violations.push(`${pkg.name}@${pkg.versions.join(',')}: ${license}`);
  }
}

if (violations.length > 0) {
  console.error('Dependencies with licences that need review (ADR required, TRD §1):');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log(`Licence check passed (${Object.keys(byLicense).length} licence types).`);
