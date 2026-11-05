// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { classifyConsole, overallPass } from '../src/result.ts';

const clock = {
  type: 'warning',
  text: 'THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.',
};

describe('classifyConsole', () => {
  it('fails on errors and uncaught exceptions', () => {
    const c = classifyConsole([
      { type: 'error', text: 'boom' },
      { type: 'pageerror', text: 'ReferenceError: vis is not defined' },
    ]);
    expect(c.failing).toHaveLength(2);
  });

  it('keeps the known THREE.Clock warning visible but not failing, even in strict mode', () => {
    const c = classifyConsole([clock], true);
    expect(c.failing).toHaveLength(0);
    expect(c.known).toEqual([clock]);
  });

  it('treats the warnings captured on a Quest 2 as known, even in strict mode', () => {
    const quest = [
      "Feature 'dom-overlay' is not supported for mode: immersive-vr",
      "THREE.WebGLRenderer: Can't change size while VR device is presenting.",
      "[DEPRECATED] Use `createWithEqualityFn` instead of `create` or use `useStoreWithEqualityFn` instead of `useStore`. They can be imported from 'zustand/traditional'.",
    ].map((text) => ({ type: 'warning', text }));
    const c = classifyConsole(quest, true);
    expect(c.failing).toHaveLength(0);
    expect(c.warnings).toHaveLength(0);
    expect(c.known).toHaveLength(3);
  });

  it('only fails on other warnings in strict mode', () => {
    const warning = { type: 'warning', text: 'GPU stall due to ReadPixels' };
    expect(classifyConsole([warning]).failing).toHaveLength(0);
    expect(classifyConsole([warning]).warnings).toEqual([warning]);
    expect(classifyConsole([warning], true).failing).toEqual([warning]);
  });

  it('ignores ordinary logs', () => {
    const c = classifyConsole([{ type: 'log', text: 'hello' }]);
    expect(c).toEqual({ failing: [], warnings: [], known: [] });
  });
});

describe('overallPass', () => {
  const clean = classifyConsole([]);
  it('needs every check to pass and no failing console entry', () => {
    const ok = { name: 'a', pass: true, detail: '' };
    const bad = { name: 'b', pass: false, detail: '' };
    expect(overallPass([ok], clean)).toBe(true);
    expect(overallPass([ok, bad], clean)).toBe(false);
    expect(overallPass([ok], classifyConsole([{ type: 'error', text: 'x' }]))).toBe(false);
  });
});
