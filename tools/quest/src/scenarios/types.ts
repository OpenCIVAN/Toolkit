// SPDX-License-Identifier: BSD-3-Clause
import type { Page } from 'playwright-core';
import type { Check } from '../result.ts';

export type ProfileName = 'quest' | 'desktop';

/** Thresholds that differ between a headset and a desktop stand-in. */
export interface Profile {
  readonly name: ProfileName;
  /** Enter an immersive session and require it to become active. */
  readonly requireXr: boolean;
  /** Minimum average fps; compared after rounding. 72 is the Quest 2 refresh rate. */
  readonly minFps: number;
}

export const PROFILES: Readonly<Record<ProfileName, Profile>> = {
  quest: { name: 'quest', requireXr: true, minFps: 72 },
  desktop: { name: 'desktop', requireXr: false, minFps: 30 },
};

export interface ScenarioContext {
  readonly page: Page;
  readonly url: string;
  readonly profile: Profile;
  /** How long to let frames accumulate before reading fps. */
  readonly sampleSeconds: number;
}

export interface ScenarioOutcome {
  readonly checks: readonly Check[];
  readonly fps: number | null;
  readonly inXr: boolean | null;
  /** Scenario-specific measurements, copied into the report as `data`. */
  readonly data?: unknown;
}

export interface Scenario {
  readonly name: string;
  readonly description: string;
  run(context: ScenarioContext): Promise<ScenarioOutcome>;
}
