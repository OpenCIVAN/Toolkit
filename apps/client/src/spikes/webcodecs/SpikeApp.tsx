// SPDX-License-Identifier: BSD-3-Clause
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SRGBColorSpace, VideoFrameTexture } from 'three';
import { exposeCiva } from '../../civa-global.js';
import type { StatsTracker } from '../../stats.js';
import { type ParsedClip, parseAnnexBClip } from './annexb.js';
import { type RunnerResult, type SpikeRunner, createSpikeRunner } from './runner.js';
import { createSyntheticDecoder } from './synthetic.js';

const FPS = 72;
// Same reasons as the hello page: our own Enter VR button starts the session.
const store = createXRStore({ emulate: false, offerSession: false });

const params = new URLSearchParams(window.location.search);
// 'nvenc' is a real NVENC stream from the M0.4 benchmark (1920x1080, 72 fps, High profile), copied
// to public/clips/clip-nvenc.h264 by hand; it is not committed.
const clipParam = params.get('clip');
const CLIP: 'nvenc' | '1080p' | '720p' =
  clipParam === 'nvenc' ? 'nvenc' : clipParam === '1080p' ? '1080p' : '720p';
const SOURCE = params.get('source') === 'synthetic' ? 'synthetic' : 'h264';
// start=xr waits for the VR session, so the numbers are measured while presenting in the headset.
const START = params.get('start') === 'xr' ? 'xr' : 'now';
// The 4 s clip is repeated this many times for more samples (3 loops = 864 frames, 12 s).
const LOOPS = Math.min(20, Math.max(1, Math.floor(Number(params.get('loops') ?? 3)) || 1));
const SIZES = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  nvenc: { width: 1920, height: 1080 },
};

interface SpikeInfo {
  codec: string | null;
  supported: boolean | null;
  frameSize: { width: number; height: number } | null;
  /** A failure before the runner could start (fetch, parse, unsupported codec). */
  fatal: string | null;
}

async function loadClip(): Promise<ParsedClip> {
  const response = await fetch(`${import.meta.env.BASE_URL}clips/clip-${CLIP}.h264`);
  if (!response.ok) throw new Error(`clip-${CLIP}.h264: HTTP ${response.status}`);
  return parseAnnexBClip(new Uint8Array(await response.arrayBuffer()));
}

interface FrameRateSession {
  readonly frameRate?: number;
  readonly supportedFrameRates?: ArrayLike<number>;
}

/** The headset's display rate while a session is running (not recorded in the first run). */
function displayInfo(session: XRSession | null): {
  frameRate: number | null;
  supportedFrameRates: number[];
} {
  const s = session as unknown as FrameRateSession | null;
  return {
    frameRate: s?.frameRate ?? null,
    supportedFrameRates: s?.supportedFrameRates ? Array.from(s.supportedFrameRates) : [],
  };
}

function SpikeScene({
  onStatus,
  tracker,
}: {
  onStatus: (text: string) => void;
  tracker: StatsTracker;
}) {
  const gl = useThree((s) => s.gl);
  const texture = useMemo(() => {
    const t = new VideoFrameTexture();
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  const runner = useRef<SpikeRunner | null>(null);
  const info = useRef<SpikeInfo>({ codec: null, supported: null, frameSize: null, fatal: null });

  useEffect(() => {
    exposeCiva('spike', () => {
      const r: RunnerResult | undefined = runner.current?.result();
      const i = info.current;
      return {
        source: SOURCE,
        clip: CLIP,
        fps: FPS,
        loops: LOOPS,
        start: START,
        inXr: gl.xr.isPresenting,
        codec: i.codec,
        supported: i.supported,
        frameSize: i.frameSize,
        done: i.fatal !== null || (r?.done ?? false),
        errors: [...(i.fatal ? [i.fatal] : []), ...(r?.errors ?? [])],
        counts: r?.counts ?? null,
        stats: r?.stats ?? null,
        slowest: r?.slowest ?? [],
        display: displayInfo(gl.xr.getSession()),
      };
    });

    let cancelled = false;
    const ctx = gl.getContext() as WebGL2RenderingContext;
    (async () => {
      try {
        const clip = await loadClip();
        info.current.codec = clip.codec;
        const accessUnits = Array.from({ length: LOOPS }, (_, loop) =>
          clip.accessUnits.map((u) => ({ ...u, index: loop * clip.accessUnits.length + u.index })),
        ).flat();
        const size = SIZES[CLIP];
        // lib.dom's VideoDecoderConfig has no `avc` member yet; Chromium accepts it.
        const config: VideoDecoderConfig & { avc: { format: 'annexb' } } = {
          codec: clip.codec,
          codedWidth: size.width,
          codedHeight: size.height,
          optimizeForLatency: true,
          hardwareAcceleration: 'prefer-hardware',
          avc: { format: 'annexb' },
        };
        if (SOURCE === 'h264') {
          if (typeof VideoDecoder === 'undefined') {
            throw new Error('VideoDecoder is not available in this browser (WebCodecs missing)');
          }
          const support = await VideoDecoder.isConfigSupported(config);
          info.current.supported = support.supported === true;
          if (!info.current.supported) {
            throw new Error(`VideoDecoder does not support ${clip.codec} (${CLIP})`);
          }
        } else {
          info.current.supported = null; // not applicable: no real decoder involved
        }
        if (cancelled) return;

        runner.current = createSpikeRunner<VideoFrame, WebGLSync>(
          {
            now: () => performance.now(),
            createDecoder(handlers) {
              if (SOURCE === 'synthetic') {
                return createSyntheticDecoder(handlers, size, accessUnits.length);
              }
              const decoder = new VideoDecoder({
                output: handlers.output,
                error: (e) => handlers.error(new Error(`${e.name}: ${e.message}`)),
              });
              decoder.configure(config);
              return {
                decode(unit, timestampUs) {
                  decoder.decode(
                    new EncodedVideoChunk({
                      type: unit.key ? 'key' : 'delta',
                      timestamp: timestampUs,
                      data: unit.data,
                    }),
                  );
                },
                flush: () => decoder.flush(),
                close() {
                  if (decoder.state !== 'closed') decoder.close();
                },
              };
            },
            upload(frame) {
              info.current.frameSize ??= { width: frame.displayWidth, height: frame.displayHeight };
              texture.setFrame(frame);
              gl.initTexture(texture); // forces the upload now, so its cost is measured here
            },
            closeFrame: (frame) => frame.close(),
            createFence() {
              const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
              if (!sync) throw new Error('fenceSync failed');
              ctx.flush();
              return sync;
            },
            isFenceDone(sync) {
              const state = ctx.clientWaitSync(sync, 0, 0);
              return state === ctx.ALREADY_SIGNALED || state === ctx.CONDITION_SATISFIED;
            },
            deleteFence: (sync) => ctx.deleteSync(sync),
          },
          accessUnits,
          FPS,
        );
        const label = `${SOURCE} ${CLIP} ${clip.codec}: ${accessUnits.length} frames`;
        if (START === 'xr' && !gl.xr.isPresenting) {
          onStatus(`${label}, waiting for the VR session…`);
          gl.xr.addEventListener('sessionstart', () => {
            if (cancelled) return;
            runner.current?.start();
            onStatus(`${label}, running in VR`);
          });
        } else {
          runner.current.start();
          onStatus(label);
        }
      } catch (error) {
        info.current.fatal = error instanceof Error ? error.message : String(error);
        onStatus(`FAILED: ${info.current.fatal}`);
      }
    })();

    return () => {
      cancelled = true;
      runner.current?.close();
    };
  }, [gl, texture, onStatus]);

  // The runner is driven by the render loop; no React state changes per frame (Dev Rules §4).
  useFrame((state) => {
    // Feed window.__civa.stats like the hello page does; the harness reads inXr and fps from it.
    tracker.tick(performance.now());
    tracker.setInXr(state.gl.xr.isPresenting);
    runner.current?.tick();
  });

  return (
    // 1.6 m x 0.9 m (16:9), 1.2 m ahead at eye height. The material does not need lighting.
    <mesh position={[0, 1.5, -1.2]}>
      <planeGeometry args={[1.6, 0.9]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

export function SpikeApp({ tracker }: { tracker: StatsTracker }) {
  const [status, setStatus] = useState('loading…');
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
      <Canvas camera={{ position: [0, 1.5, 0.8], rotation: [0, 0, 0], fov: 60 }}>
        <XR store={store}>
          <SpikeScene onStatus={setStatus} tracker={tracker} />
        </XR>
      </Canvas>
    </>
  );
}
