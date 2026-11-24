// SPDX-License-Identifier: BSD-3-Clause

/**
 * Why a message could not be decoded or encoded. The same codes exist in the Python codec and in
 * `fixtures/v1/invalid.json`, so both languages reject the same bytes for the same reason.
 */
export type ProtocolErrorCode =
  | 'truncated' // fewer bytes than the header or the fixed part of the body need
  | 'bad_magic'
  | 'unsupported_version'
  | 'unknown_type'
  | 'length_mismatch' // the byte count does not match what the message says it holds
  | 'invalid_field'; // a value is out of range, not an allowed enum value, or fails validation

export class ProtocolError extends Error {
  readonly code: ProtocolErrorCode;

  constructor(code: ProtocolErrorCode, message: string) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
  }
}
