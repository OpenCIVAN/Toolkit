// SPDX-License-Identifier: BSD-3-Clause
import { helloWebxr } from './hello-webxr.ts';
import { webcodecsSpike } from './webcodecs-spike.ts';
import type { Scenario } from './types.ts';

const ALL: readonly Scenario[] = [helloWebxr, webcodecsSpike];

export const SCENARIOS: ReadonlyMap<string, Scenario> = new Map(ALL.map((s) => [s.name, s]));

export function getScenario(name: string): Scenario {
  const scenario = SCENARIOS.get(name);
  if (!scenario) {
    throw new Error(`Unknown scenario "${name}". Available: ${[...SCENARIOS.keys()].join(', ')}.`);
  }
  return scenario;
}
