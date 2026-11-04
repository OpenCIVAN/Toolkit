// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { installCivaGlobal } from './civa-global.js';

describe('installCivaGlobal', () => {
  it('publishes live stats on window.__civa', () => {
    const target = {} as Window;
    const tracker = installCivaGlobal(target);
    expect(target.__civa?.stats.inXr).toBe(false);
    tracker.setInXr(true);
    expect(target.__civa?.stats.inXr).toBe(true);
  });
});
