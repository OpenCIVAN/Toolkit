// SPDX-License-Identifier: BSD-3-Clause
import { type Summary, summarize } from '../webcodecs/metrics.js';
import type { FrameHeader } from './wire.js';

/** Everything one answered pose went through, on the headset's clock (ms, performance.now()). */
interface Trip {
  readonly sentMs: number;
  receivedMs: number | null;
  decodedMs: number | null;
  header: FrameHeader | null;
}

export interface LatencyReport {
  readonly frames: number;
  /** Pose sent → the frame answering it is in the texture of a render tick. */
  readonly toTextureMs: Summary | null;
  /** Same, to the predicted display time of that tick (when the browser reports it). */
  readonly toDisplayMs: Summary | null;
  /** Renderer: pose arrival → encoded unit (a duration measured on the server). */
  readonly serverMs: Summary | null;
  readonly poseWaitMs: Summary | null;
  readonly renderMs: Summary | null;
  readonly encodeMs: Summary | null;
  /** Round trip minus the server time: network, bridge and WebSocket both ways. */
  readonly networkMs: Summary | null;
  /** Unit received → decoder output. */
  readonly decodeMs: Summary | null;
  /** Decoder output → the render tick that uploaded it. */
  readonly queueMs: Summary | null;
}

/**
 * Pairs each pose sent with the frame that answers it. Only durations measured on one clock are
 * subtracted: the server reports durations, never timestamps, so the two machines' clocks never
 * need to agree.
 */
export class LatencyTracker {
  private readonly trips = new Map<number, Trip>();
  private readonly toTexture: number[] = [];
  private readonly toDisplay: number[] = [];
  private readonly server: number[] = [];
  private readonly wait: number[] = [];
  private readonly render: number[] = [];
  private readonly encode: number[] = [];
  private readonly network: number[] = [];
  private readonly decode: number[] = [];
  private readonly queue: number[] = [];

  constructor(private readonly keep = 2048) {}

  sent(poseId: number, nowMs: number): void {
    this.trips.set(poseId, { sentMs: nowMs, receivedMs: null, decodedMs: null, header: null });
    // Poses older than `keep` can no longer be answered usefully; bound the memory.
    const oldest = poseId - this.keep;
    if (this.trips.has(oldest)) this.trips.delete(oldest);
  }

  received(header: FrameHeader, nowMs: number): void {
    const trip = this.trips.get(header.poseId);
    if (trip) {
      trip.receivedMs = nowMs;
      trip.header = header;
    }
  }

  decoded(poseId: number, nowMs: number): void {
    const trip = this.trips.get(poseId);
    if (trip) trip.decodedMs = nowMs;
  }

  /** The frame for `poseId` was uploaded in the render tick at `tickMs`. */
  displayed(poseId: number, tickMs: number, predictedDisplayMs: number | null): void {
    const trip = this.trips.get(poseId);
    if (!trip || trip.receivedMs === null || trip.decodedMs === null || !trip.header) return;
    this.toTexture.push(tickMs - trip.sentMs);
    if (predictedDisplayMs !== null) this.toDisplay.push(predictedDisplayMs - trip.sentMs);
    const h = trip.header;
    this.server.push(h.serverMs);
    this.wait.push(h.poseWaitMs);
    this.render.push(h.renderMs);
    this.encode.push(h.encodeMs);
    this.network.push(trip.receivedMs - trip.sentMs - h.serverMs);
    this.decode.push(trip.decodedMs - trip.receivedMs);
    this.queue.push(tickMs - trip.decodedMs);
    this.trips.delete(poseId);
  }

  report(): LatencyReport {
    return {
      frames: this.toTexture.length,
      toTextureMs: summarize(this.toTexture),
      toDisplayMs: summarize(this.toDisplay),
      serverMs: summarize(this.server),
      poseWaitMs: summarize(this.wait),
      renderMs: summarize(this.render),
      encodeMs: summarize(this.encode),
      networkMs: summarize(this.network),
      decodeMs: summarize(this.decode),
      queueMs: summarize(this.queue),
    };
  }
}
