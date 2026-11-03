// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

describe('@civa/gateway skeleton', () => {
  it('exports its package name', () => {
    expect(PACKAGE_NAME).toBe('@civa/gateway');
  });
});
