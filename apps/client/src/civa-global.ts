// SPDX-License-Identifier: BSD-3-Clause
import { type FrameStats, type StatsTracker, createStatsTracker } from './stats.js';

/** Test hook read by tools/quest (`quest:metrics`). Only the stats getter is exposed. */
export interface CivaGlobal {
  readonly stats: FrameStats;
}

declare global {
  interface Window {
    __civa?: CivaGlobal;
  }
}

/** Creates the tracker and publishes it as `window.__civa`. Call once at startup. */
export function installCivaGlobal(target: Window = window): StatsTracker {
  const tracker = createStatsTracker();
  Object.defineProperty(target, '__civa', {
    configurable: true,
    value: {
      get stats() {
        return tracker.snapshot();
      },
    } satisfies CivaGlobal,
  });
  return tracker;
}

/**
 * Publishes extra read-only test state on `window.__civa` (for example a spike's results), so the
 * Quest harness can read it. `installCivaGlobal()` must have run first.
 */
export function exposeCiva(name: string, getter: () => unknown, target: Window = window): void {
  const civa = target.__civa;
  if (!civa) throw new Error('installCivaGlobal() must run before exposeCiva()');
  Object.defineProperty(civa, name, { configurable: true, enumerable: true, get: getter });
}
