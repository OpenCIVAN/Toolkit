// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { HEADER_BYTES, MAGIC, PROTOCOL_VERSION } from './index.js';

describe('@civa/protocol constants', () => {
  it('is protocol version 1 (the first real protocol, M1.1)', () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });

  it('keeps the header size and magic of Schema §5.1', () => {
    expect(HEADER_BYTES).toBe(16);
    expect(MAGIC).toBe(0xc1a0);
  });
});
