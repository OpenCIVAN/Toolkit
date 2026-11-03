// SPDX-License-Identifier: BSD-3-Clause
/**
 * Single source of truth for wire formats: TS types, zod schemas, binary codecs, filter schemas, fixtures. Header codec lands in M1.1.
 *
 * Skeleton from M0.1 (monorepo bootstrap). Real code lands in the module named above.
 */
/**
 * Wire protocol version (Schema §5). Bumped on every protocol change, with new fixtures (Dev Rules §5).
 * 0 = pre-release placeholder until M1.1 defines the header codec.
 */
export const PROTOCOL_VERSION = 0;
