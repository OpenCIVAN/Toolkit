// SPDX-License-Identifier: BSD-3-Clause
import { execFile } from 'node:child_process';

export interface ExecResult {
  /** Raw bytes: `adb exec-out screencap -p` returns a PNG here. */
  readonly stdout: Buffer;
  readonly stderr: string;
}

/** Runs one program without a shell. Injectable so adb logic can be tested without a headset. */
export type Exec = (file: string, args: readonly string[]) => Promise<ExecResult>;

export class ExecError extends Error {
  readonly stderr: string;
  constructor(message: string, stderr: string) {
    super(message);
    this.name = 'ExecError';
    this.stderr = stderr;
  }
}

/** Real process runner. A 1920x1832 screencap PNG is a few MB, so the buffer limit is generous. */
export const realExec: Exec = (file, args) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      [...args],
      { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        const err = stderr.toString();
        if (error) {
          const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
          const hint = missing
            ? `"${file}" was not found. Install it and add it to PATH` +
              (file === 'adb' ? ' (or pass --adb <path>).' : '.')
            : `${file} ${args.join(' ')}: ${error.message}`;
          reject(new ExecError(hint, err));
        } else {
          resolve({ stdout, stderr: err });
        }
      },
    );
  });
