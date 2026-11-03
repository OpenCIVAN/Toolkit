// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from './index.js';

describe('@civa/protocol skeleton', () => {
  it('starts at protocol version 0 until M1.1', () => {
    expect(PROTOCOL_VERSION).toBe(0);
  });
});
