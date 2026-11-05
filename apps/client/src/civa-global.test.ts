// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { exposeCiva, installCivaGlobal } from './civa-global.js';

describe('installCivaGlobal', () => {
  it('publishes live stats on window.__civa', () => {
    const target = {} as Window;
    const tracker = installCivaGlobal(target);
    expect(target.__civa?.stats.inXr).toBe(false);
    tracker.setInXr(true);
    expect(target.__civa?.stats.inXr).toBe(true);
  });

  it('exposes extra state with a live getter', () => {
    const target = {} as Window;
    installCivaGlobal(target);
    let value = 1;
    exposeCiva('spike', () => ({ value }), target);
    expect((target.__civa as unknown as { spike: { value: number } }).spike.value).toBe(1);
    value = 2;
    expect((target.__civa as unknown as { spike: { value: number } }).spike.value).toBe(2);
  });

  it('refuses to expose before installCivaGlobal', () => {
    expect(() => exposeCiva('x', () => 1, {} as Window)).toThrow(/installCivaGlobal/);
  });
});
