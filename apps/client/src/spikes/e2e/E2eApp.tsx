// SPDX-License-Identifier: BSD-3-Clause
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Mesh, Quaternion, SRGBColorSpace, Vector3, VideoFrameTexture } from 'three';
import { exposeCiva } from '../../civa-global.js';
import type { StatsTracker } from '../../stats.js';
import { parseAnnexBClip } from '../webcodecs/annexb.js';
import { LatencyTracker } from './latency.js';
import { parseFrameMessage, poseJson } from './wire.js';

/*
 * M0.7 throwaway loop, headset side: head pose up over a WebSocket, an H.264 frame down,
 * decoded with WebCodecs, drawn on a quad that stays where the frame's pose was (so head movement
 * after the pose was sent reprojects the picture: a pure rotation-correct T0 timewarp for a flat
 * image). Measures the time from sending a pose to that pose's frame being in the texture of a
 * render tick. Only durations on one clock are subtracted (see latency.ts).
 */

const store = createXRStore({ emulate: false, offerSession: false });
const params = new URLSearchParams(window.location.search);
const WS_URL = params.get('ws') ?? 'ws://localhost:8787';
const SECONDS = Math.min(300, Math.max(3, Number(params.get('seconds') ?? 20) || 20));
const WARMUP_MS = 3000;
const START = params.get('start') === 'xr' ? 'xr' : 'now';
// Must match render_worker/pipeline/volume.py VIEW_ANGLE_DEG and the stream's aspect ratio.
const FOV_DEG = 60;
const ASPECT = Number(params.get('aspect') ?? 16 / 9) || 16 / 9;
const DISTANCE = 1.5;
const RING = 4096;

interface Run {
  startedAt: number | null;
  measuring: boolean;
  done: boolean;
  fatal: string | null;
  errors: string[];
  poseId: number;
  received: number;
  decoded: number;
  uploaded: number;
  replaced: number;
  skippedBeforeKey: number;
  bytes: number;
  codec: string | null;
  wsOpen: boolean;
  decodeCalls: number;
  decoderResets: number;
  /** decodeCalls when the first decoder error arrived, to tell "first key frame" from later. */
  firstErrorAtCall: number | null;
  /** The first few chunks handed to the decoder, for diagnosing a failure at the start. */
  firstChunks: { poseId: number; key: boolean; bytes: number }[];
}

interface PendingFrame {
  readonly frame: VideoFrame;
  readonly poseId: number;
}

interface FrameRateSession {
  readonly frameRate?: number;
  readonly supportedFrameRates?: ArrayLike<number>;
}

function E2eScene({
  tracker,
  onStatus,
}: {
  tracker: StatsTracker;
  onStatus: (text: string) => void;
}) {
  const gl = useThree((s) => s.gl);
  const quad = useRef<Mesh>(null);
  const latency = useRef(new LatencyTracker(RING));
  const run = useRef<Run>({
    startedAt: null,
    measuring: false,
    done: false,
    fatal: null,
    errors: [],
    poseId: 0,
    received: 0,
    decoded: 0,
    uploaded: 0,
    replaced: 0,
    skippedBeforeKey: 0,
    bytes: 0,
    codec: null,
    wsOpen: false,
    decodeCalls: 0,
    decoderResets: 0,
    firstErrorAtCall: null,
    firstChunks: [],
  });
  const socket = useRef<WebSocket | null>(null);
  const decoder = useRef<VideoDecoder | null>(null);
  const pending = useRef<PendingFrame | null>(null);
  const sentPoses = useRef(new Float32Array(RING * 7));
  const armed = useRef(START === 'now');
  const tmp = useMemo(() => ({ p: new Vector3(), q: new Quaternion(), f: new Vector3() }), []);
  const texture = useMemo(() => {
    const t = new VideoFrameTexture();
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);

  useEffect(() => {
    const r = run.current;
    exposeCiva('spike', () => {
      const session = gl.xr.getSession() as unknown as FrameRateSession | null;
      return {
        spike: 'e2e',
        ws: WS_URL,
        seconds: SECONDS,
        start: START,
        inXr: gl.xr.isPresenting,
        done: r.done || r.fatal !== null,
        errors: [...(r.fatal ? [r.fatal] : []), ...r.errors.slice(0, 5)],
        wsOpen: r.wsOpen,
        codec: r.codec,
        firstChunks: r.firstChunks,
        counts: {
          posesSent: r.poseId,
          received: r.received,
          decoded: r.decoded,
          uploaded: r.uploaded,
          replacedBeforeUpload: r.replaced,
          skippedBeforeKeyFrame: r.skippedBeforeKey,
          decodeCalls: r.decodeCalls,
          decoderResets: r.decoderResets,
          firstErrorAtCall: r.firstErrorAtCall,
          bytes: r.bytes,
        },
        latency: latency.current.report(),
        display: {
          frameRate: session?.frameRate ?? null,
          supportedFrameRates: session?.supportedFrameRates
            ? Array.from(session.supportedFrameRates)
            : [],
        },
      };
    });

    let closed = false;
    const fail = (message: string) => {
      r.fatal ??= message;
      onStatus(`FAILED: ${message}`);
    };

    const ensureDecoder = async (unit: Uint8Array): Promise<boolean> => {
      if (decoder.current) return true;
      if (typeof VideoDecoder === 'undefined') {
        fail('VideoDecoder is not available (WebCodecs missing)');
        return false;
      }
      const codec = parseAnnexBClip(unit).codec;
      const config: VideoDecoderConfig & { avc: { format: 'annexb' } } = {
        codec,
        optimizeForLatency: true,
        hardwareAcceleration: 'prefer-hardware',
        avc: { format: 'annexb' },
      };
      const support = await VideoDecoder.isConfigSupported(config);
      if (!support.supported) {
        fail(`VideoDecoder does not support ${codec}`);
        return false;
      }
      r.codec = codec;
      const d = new VideoDecoder({
        output: (frame) => {
          const now = performance.now();
          const id = Math.round(frame.timestamp);
          r.decoded += 1;
          latency.current.decoded(id, now);
          if (pending.current) {
            r.replaced += 1; // decoded, but a newer frame arrived before a render tick used it
            pending.current.frame.close();
          }
          pending.current = { frame, poseId: id };
        },
        error: (e) => {
          // A decoder that errors is closed for good. Record where it failed, drop it, and start
          // again at the next key frame, so a one-off glitch does not end the run and a
          // systematic failure shows up as an error on every key frame.
          r.firstErrorAtCall ??= r.decodeCalls;
          r.decoderResets += 1;
          if (r.errors.length < 5) r.errors.push(`${e.name}: ${e.message}`);
          if (decoder.current === d) decoder.current = null;
          pending.current?.frame.close();
          pending.current = null;
        },
      });
      d.configure(config);
      decoder.current = d;
      return true;
    };

    let configuring = false;
    const ws = new WebSocket(WS_URL);
    ws.binaryType = 'arraybuffer';
    socket.current = ws;
    ws.onopen = () => {
      r.wsOpen = true;
      onStatus(`connected to ${WS_URL}${START === 'xr' ? ', waiting for the VR session' : ''}`);
    };
    ws.onerror = () => r.errors.push('WebSocket error');
    ws.onclose = () => {
      r.wsOpen = false;
      if (!closed && !r.done) fail(`WebSocket to ${WS_URL} closed`);
    };
    ws.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const message = parseFrameMessage(event.data);
      if (!message) return;
      const now = performance.now();
      r.received += 1;
      r.bytes += event.data.byteLength;
      latency.current.received(message.header, now);
      void (async () => {
        // a decoder can only start on a key frame; the stream may be joined mid-GOP
        if (!decoder.current) {
          if (!message.header.key || configuring) {
            r.skippedBeforeKey += 1;
            return;
          }
          configuring = true;
          const ok = await ensureDecoder(message.unit);
          configuring = false;
          if (!ok) return;
        }
        const d = decoder.current;
        if (!d || d.state !== 'configured') return;
        r.decodeCalls += 1;
        if (r.firstChunks.length < 6) {
          r.firstChunks.push({
            poseId: message.header.poseId,
            key: message.header.key,
            bytes: message.unit.byteLength,
          });
        }
        d.decode(
          new EncodedVideoChunk({
            type: message.header.key ? 'key' : 'delta',
            timestamp: message.header.poseId,
            data: message.unit,
          }),
        );
      })();
    };

    const onStart = () => {
      armed.current = true;
      onStatus('measuring in VR');
    };
    gl.xr.addEventListener('sessionstart', onStart);
    onStatus(`connecting to ${WS_URL}…`);
    return () => {
      closed = true;
      gl.xr.removeEventListener('sessionstart', onStart);
      ws.close();
      pending.current?.frame.close();
      if (decoder.current && decoder.current.state !== 'closed') decoder.current.close();
    };
  }, [gl, onStatus]);

  useFrame((state, _delta, xrFrame) => {
    const now = performance.now();
    tracker.tick(now);
    tracker.setInXr(state.gl.xr.isPresenting);
    const r = run.current;
    // On a desktop there is no head: move the camera so poses (and pictures) change.
    if (!state.gl.xr.isPresenting) {
      state.camera.position.set(Math.sin(now / 900) * 0.15, 1.6, 0);
      state.camera.rotation.set(0, Math.sin(now / 1300) * 0.35, 0);
      state.camera.updateMatrixWorld();
    }

    // 1. upload the newest decoded frame and place the quad where that frame's pose was
    const frame = pending.current;
    if (frame) {
      pending.current = null;
      texture.setFrame(frame.frame);
      gl.initTexture(texture);
      frame.frame.close();
      r.uploaded += 1;
      const slot = (frame.poseId % RING) * 7;
      const p = sentPoses.current;
      if (quad.current && (p[slot + 6] ?? 0) !== 0) {
        quad.current.quaternion.set(
          p[slot + 3] ?? 0,
          p[slot + 4] ?? 0,
          p[slot + 5] ?? 0,
          p[slot + 6] ?? 1,
        );
        tmp.f.set(0, 0, -DISTANCE).applyQuaternion(quad.current.quaternion);
        quad.current.position.set(
          (p[slot] ?? 0) + tmp.f.x,
          (p[slot + 1] ?? 0) + tmp.f.y,
          (p[slot + 2] ?? 0) + tmp.f.z,
        );
        quad.current.visible = true;
      }
      const predicted =
        (xrFrame as unknown as { predictedDisplayTime?: number } | undefined)
          ?.predictedDisplayTime ?? null;
      if (r.measuring) latency.current.displayed(frame.poseId, now, predicted);
    }

    // 2. send the current head pose
    const ws = socket.current;
    if (ws && ws.readyState === WebSocket.OPEN && armed.current && !r.done) {
      state.camera.getWorldPosition(tmp.p);
      state.camera.getWorldQuaternion(tmp.q);
      r.poseId += 1;
      const slot = (r.poseId % RING) * 7;
      const p = sentPoses.current;
      p[slot] = tmp.p.x;
      p[slot + 1] = tmp.p.y;
      p[slot + 2] = tmp.p.z;
      p[slot + 3] = tmp.q.x;
      p[slot + 4] = tmp.q.y;
      p[slot + 5] = tmp.q.z;
      p[slot + 6] = tmp.q.w;
      latency.current.sent(r.poseId, now);
      ws.send(
        poseJson({
          poseId: r.poseId,
          pos: [tmp.p.x, tmp.p.y, tmp.p.z],
          quat: [tmp.q.x, tmp.q.y, tmp.q.z, tmp.q.w],
        }),
      );
      r.startedAt ??= now;
      if (!r.measuring && now - r.startedAt >= WARMUP_MS) {
        r.measuring = true;
        onStatus('measuring…');
      }
      if (r.measuring && now - r.startedAt >= WARMUP_MS + SECONDS * 1000) {
        r.measuring = false;
        r.done = true;
        onStatus('done');
      }
    }
  });

  const height = 2 * DISTANCE * Math.tan((FOV_DEG * Math.PI) / 360);
  return (
    <mesh ref={quad} visible={false} frustumCulled={false}>
      <planeGeometry args={[height * ASPECT, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

export function E2eApp({ tracker }: { tracker: StatsTracker }) {
  const [status, setStatus] = useState('starting…');
  return (
    <>
      <button
        type="button"
        onClick={() => void store.enterVR()}
        style={{
          position: 'absolute',
          zIndex: 1,
          top: 16,
          left: 16,
          padding: '12px 20px',
          font: '600 18px system-ui, sans-serif',
        }}
      >
        Enter VR
      </button>
      <pre
        style={{
          position: 'absolute',
          zIndex: 1,
          top: 16,
          left: 160,
          margin: 0,
          color: '#fff',
          font: '14px ui-monospace, monospace',
        }}
      >
        {status}
      </pre>
      {/* rotation set so the camera looks down -z, not at the origin (R3F default lookAt) */}
      <Canvas camera={{ position: [0, 1.6, 0], rotation: [0, 0, 0], fov: 60 }}>
        <XR store={store}>
          <E2eScene onStatus={setStatus} tracker={tracker} />
        </XR>
      </Canvas>
    </>
  );
}
