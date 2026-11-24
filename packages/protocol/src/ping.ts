// SPDX-License-Identifier: BSD-3-Clause
import { ByteReader, ByteWriter } from './binary.js';

/**
 * PING has no body: its header carries the sender's clock. PONG echoes that send time and adds the
 * moment the PING arrived, so the pinger can compute clock offset and round trip, NTP style:
 *   t1 = PING header tSendMs (pinger clock)      t2 = `tRecvMs` (ponger clock)
 *   t3 = PONG header tSendMs (ponger clock)      t4 = PONG arrival (pinger clock)
 *   offset = ((t2 - t1) + (t3 - t4)) / 2         round trip = (t4 - t1) - (t3 - t2)
 */
export interface Pong {
  /** The `tSendMs` of the PING being answered, copied unchanged. */
  pingTSendMs: number;
  /** When the PING arrived, on the ponger's clock. */
  tRecvMs: number;
}

export function writePong(w: ByteWriter, p: Pong): void {
  w.f64(p.pingTSendMs, 'pingTSendMs');
  w.f64(p.tRecvMs, 'tRecvMs');
}

export function readPong(r: ByteReader): Pong {
  return { pingTSendMs: r.f64(), tRecvMs: r.f64() };
}

/** Clock offset and round trip from the four NTP timestamps (all milliseconds). */
export function ntpEstimate(
  t1: number,
  t2: number,
  t3: number,
  t4: number,
): { offsetMs: number; roundTripMs: number } {
  return { offsetMs: (t2 - t1 + (t3 - t4)) / 2, roundTripMs: t4 - t1 - (t3 - t2) };
}
