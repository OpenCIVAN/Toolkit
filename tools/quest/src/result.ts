// SPDX-License-Identifier: BSD-3-Clause

export interface Check {
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

export interface ConsoleEntry {
  /** Playwright console type (`error`, `warning`, `log`, ...) or `pageerror` for uncaught exceptions. */
  readonly type: string;
  readonly text: string;
}

/**
 * Warnings we know about and have decided not to fix. Each needs a reason in docs/00_MEMORY.md.
 * - THREE.Clock: R3F 9.8.2 constructs it; three >= r184 deprecates it (D-024).
 * - dom-overlay: @react-three/xr asks for the optional `dom-overlay` feature, which immersive-vr
 *   sessions do not support. Harmless; seen on a Quest 2 (D-027).
 * - Can't change size: R3F resizes the renderer while a session is presenting; three ignores it.
 * - zustand `create`: @react-three/xr calls the deprecated zustand entry point (D-027).
 */
export const KNOWN_CONSOLE: readonly RegExp[] = [
  /THREE\.Clock: This module has been deprecated/,
  /Feature 'dom-overlay' is not supported for mode: immersive-vr/,
  /THREE\.WebGLRenderer: Can't change size while VR device is presenting/,
  /\[DEPRECATED\] Use `createWithEqualityFn` instead of `create`/,
];

export interface ClassifiedConsole {
  /** Errors that fail the check (plus warnings in strict mode). */
  readonly failing: readonly ConsoleEntry[];
  /** Everything else worth showing, such as warnings in normal mode. */
  readonly warnings: readonly ConsoleEntry[];
  /** Matched KNOWN_CONSOLE; listed so they stay visible. */
  readonly known: readonly ConsoleEntry[];
}

export function classifyConsole(
  entries: readonly ConsoleEntry[],
  strict = false,
): ClassifiedConsole {
  const failing: ConsoleEntry[] = [];
  const warnings: ConsoleEntry[] = [];
  const known: ConsoleEntry[] = [];
  for (const entry of entries) {
    if (KNOWN_CONSOLE.some((re) => re.test(entry.text))) {
      known.push(entry);
    } else if (entry.type === 'error' || entry.type === 'pageerror') {
      failing.push(entry);
    } else if (entry.type === 'warning') {
      (strict ? failing : warnings).push(entry);
    }
  }
  return { failing, warnings, known };
}

export interface ScreenshotInfo {
  readonly path: string;
  /** Share of near-black pixels, or null when the image could not be analysed. */
  readonly blackRatio: number | null;
  /** True when the capture is mostly black, so it should not be trusted as evidence. */
  readonly suspectBlack: boolean;
}

export interface CheckReport {
  readonly pass: boolean;
  readonly scenario: string;
  readonly url: string;
  readonly profile: string;
  readonly device: string | null;
  readonly fps: number | null;
  readonly inXr: boolean | null;
  /** Scenario-specific measurements (for example a spike's timings), or null. */
  readonly data: unknown;
  readonly checks: readonly Check[];
  readonly console: ClassifiedConsole;
  readonly screenshot: ScreenshotInfo | null;
  readonly startedAt: string;
  readonly durationMs: number;
}

/** A scenario passes when every check passes and no console entry is failing. */
export function overallPass(checks: readonly Check[], console: ClassifiedConsole): boolean {
  return checks.every((c) => c.pass) && console.failing.length === 0;
}
