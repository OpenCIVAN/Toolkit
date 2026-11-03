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
