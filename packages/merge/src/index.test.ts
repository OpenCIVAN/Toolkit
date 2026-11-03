// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

describe('@civa/merge skeleton', () => {
  it('exports its package name', () => {
    expect(PACKAGE_NAME).toBe('@civa/merge');
  });
});
