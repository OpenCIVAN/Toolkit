// SPDX-License-Identifier: BSD-3-Clause
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DataTexture,
  FloatType,
  LinearFilter,
  NearestFilter,
  RGBAFormat,
  RedFormat,
  ShaderMaterial,
  type Vector3Tuple,
} from 'three';
import { exposeCiva } from '../../civa-global.js';
import type { StatsTracker } from '../../stats.js';
import { summarize } from '../webcodecs/metrics.js';
import { GpuTimer } from './gpuTimer.js';
import { warpFragmentShader, warpVertexShader } from './warpShader.js';
import { renderSourceFrame, SOURCE_POS, TAN_HALF } from './warpMath.js';

const store = createXRStore({ emulate: false, offerSession: false });

const params = new URLSearchParams(window.location.search);
const GRID = params.get('grid') === '256' ? 256 : 128;
// quad = the same colour texture on a plain quad: what the scene costs without the warp.
const MODE: 'warp' | 'quad' = params.get('mode') === 'quad' ? 'quad' : 'warp';
const SECONDS = Math.min(120, Math.max(2, Number(params.get('seconds') ?? 10) || 10));
const WARMUP_MS = 2000;
const START = params.get('start') === 'xr' ? 'xr' : 'now';
// 512² by default: the analytic ray-cast of the source frame runs on the headset's CPU.
const SOURCE_SIZE = params.get('size') === '1024' ? 1024 : 512;
const CULL_RATIO = 0.05;
// The Quest Browser has no GPU timer, and the display's refresh rate caps the frame time, so one warp
// draw per eye hides its cost under the vsync. `copies=N` draws N overlapping warps per eye; the
// frame time rises once N draws no longer fit, and the slope is the cost of one. `sweep=1` steps
// through levels on its own (levels=1,2,4,... to change them) and reports each.
const SWEEP = params.get('sweep') === '1';
const LEVELS = (params.get('levels') ?? '1,2,4,8,16,32')
  .split(',')
  .map((v) => Math.min(256, Math.max(1, Math.floor(Number(v)) || 1)));
// Stop the sweep once a level is this slow (ms, p50): a headset GPU overloaded with 64 full-screen
// warps can stall the browser, and by then the cost of one warp is already known.
const STOP_P50_MS = 25;
const SETTLE_MS = 1500;
const LEVEL_MS = 3000;
const COPIES = Math.min(256, Math.max(1, Math.floor(Number(params.get('copies') ?? 1)) || 1));

// The recorded frame is built once, when this module loads, i.e. before React mounts and long
// before the VR session starts. Building it inside the component froze the headset for seconds
// exactly when the session was starting (the first Quest run never reported inXr).
const buildStart = performance.now();
const SOURCE_FRAME = renderSourceFrame(SOURCE_SIZE);
const BUILD_MS = Math.round(performance.now() - buildStart);
let mounts = 0;

interface FrameRateSession {
  readonly frameRate?: number;
  readonly supportedFrameRates?: ArrayLike<number>;
}

interface Measurement {
  buildMs: number | null;
  startedAt: number | null;
  lastFrameAt: number | null;
  frameMs: number[];
  /** Sweep only: frame times per level. */
  steps: { copies: number; frameMs: number[] }[];
  draws: number;
  frames: number;
  /** True between the end of the warm-up and the end of the measurement window. */
  measuring: boolean;
  /** Sweep only: the sweep ended early because a level was too slow. */
  stoppedEarly: boolean;
  done: boolean;
  fatal: string | null;
}

function WarpScene({
  tracker,
  onStatus,
}: {
  tracker: StatsTracker;
  onStatus: (text: string) => void;
}) {
  const gl = useThree((s) => s.gl);
  const m = useRef<Measurement>({
    buildMs: BUILD_MS,
    startedAt: null,
    lastFrameAt: null,
    frameMs: [],
    steps: LEVELS.map((copies) => ({ copies, frameMs: [] })),
    draws: 0,
    frames: 0,
    measuring: false,
    stoppedEarly: false,
    done: false,
    fatal: null,
  });
  const timer = useMemo(() => new GpuTimer(gl.getContext() as WebGL2RenderingContext), [gl]);
  const armed = useRef(START === 'now');
  const [copies, setCopies] = useState(SWEEP ? (LEVELS[0] ?? 1) : COPIES);
  const level = useRef(0);
  const copiesRef = useRef(copies); // read by the published state without re-running the effect
  copiesRef.current = copies;

  const textures = useMemo(() => {
    const frame = SOURCE_FRAME;
    const depth = new DataTexture(frame.depth, frame.size, frame.size, RedFormat, FloatType);
    depth.minFilter = NearestFilter;
    depth.magFilter = NearestFilter;
    depth.needsUpdate = true;
    const colour = new DataTexture(frame.rgba, frame.size, frame.size, RGBAFormat);
    colour.minFilter = LinearFilter;
    colour.magFilter = LinearFilter;
    colour.needsUpdate = true;
    return { depth, colour };
  }, []);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: warpVertexShader,
        fragmentShader: warpFragmentShader,
        // every fragment of every copy must run, so the cost of the copies adds up
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uDepth: { value: textures.depth },
          uColour: { value: textures.colour },
          uSrcPos: { value: SOURCE_POS as Vector3Tuple },
          uTanHalf: { value: TAN_HALF },
          uGridStep: { value: 1 / GRID },
          uCullRatio: { value: CULL_RATIO },
        },
      }),
    [textures],
  );

  useEffect(() => {
    mounts += 1; // more than 1 means the scene was remounted (StrictMode, XR provider)
    exposeCiva('spike', () => {
      const run = m.current;
      const session = gl.xr.getSession() as unknown as FrameRateSession | null;
      return {
        spike: 'warp',
        grid: GRID,
        mode: MODE,
        sourceSize: SOURCE_SIZE,
        seconds: SECONDS,
        start: START,
        inXr: gl.xr.isPresenting,
        buildMs: run.buildMs,
        mounts,
        done: run.done || run.fatal !== null,
        errors: run.fatal ? [run.fatal] : [],
        frames: run.frames,
        drawsPerFrame: run.frames > 0 ? Math.round((run.draws / run.frames) * 100) / 100 : null,
        frameMs: summarize(run.frameMs),
        copies: copiesRef.current,
        sweep: SWEEP,
        stoppedEarly: run.stoppedEarly,
        steps: SWEEP
          ? run.steps.map((s) => ({ copies: s.copies, frameMs: summarize(s.frameMs) }))
          : [],
        gpuTimerSupported: timer.supported,
        gpuDrawMs: timer.summary(),
        gpuTimerDisjoint: timer.disjointCount,
        display: {
          frameRate: session?.frameRate ?? null,
          supportedFrameRates: session?.supportedFrameRates
            ? Array.from(session.supportedFrameRates)
            : [],
        },
      };
    });
    onStatus(
      `${MODE} grid ${GRID}² (${(GRID + 1) ** 2} vertices), source ${SOURCE_SIZE}², ` +
        `${SECONDS} s${START === 'xr' ? ', waiting for the VR session' : ''}`,
    );
    const onStart = () => {
      armed.current = true;
      onStatus(`${MODE} grid ${GRID}², measuring in VR`);
    };
    gl.xr.addEventListener('sessionstart', onStart);
    return () => gl.xr.removeEventListener('sessionstart', onStart);
  }, [gl, timer, onStatus]);

  useFrame((state) => {
    const now = performance.now();
    tracker.tick(now);
    tracker.setInXr(state.gl.xr.isPresenting);
    timer.poll();
    const run = m.current;
    if (run.done || !armed.current) return;
    run.startedAt ??= now;
    if (now - run.startedAt < WARMUP_MS) {
      run.lastFrameAt = now;
      return;
    }
    const frame = run.lastFrameAt === null ? null : now - run.lastFrameAt;
    run.lastFrameAt = now;
    run.frames += 1;
    run.measuring = true;
    if (SWEEP) {
      const t = now - run.startedAt - WARMUP_MS;
      const index = Math.floor(t / (SETTLE_MS + LEVEL_MS));
      const previous = summarize(run.steps[level.current]?.frameMs ?? []);
      const tooSlow = previous !== null && previous.p50 > STOP_P50_MS;
      if (index >= LEVELS.length || (index !== level.current && tooSlow)) {
        run.stoppedEarly = index < LEVELS.length;
        run.done = true;
        run.measuring = false;
        onStatus(run.stoppedEarly ? 'done (stopped early: too slow)' : 'done');
        return;
      }
      if (index !== level.current) {
        level.current = index;
        setCopies(LEVELS[index] ?? 1); // rare (every few seconds), not per frame
        onStatus(`sweep: ${LEVELS[index]} warps per eye`);
      }
      const inLevel = t - index * (SETTLE_MS + LEVEL_MS);
      if (frame !== null && inLevel >= SETTLE_MS) run.steps[index]?.frameMs.push(frame);
      return;
    }
    if (frame !== null) run.frameMs.push(frame);
    // On a desktop there is no head to move: sway the camera so the warp has parallax to show.
    if (!state.gl.xr.isPresenting) state.camera.position.x = Math.sin(now / 700) * 0.12;
    if (now - run.startedAt >= WARMUP_MS + SECONDS * 1000) {
      run.done = true;
      run.measuring = false;
      onStatus('done');
    }
  });

  const onBeforeRender = () => {
    if (!m.current.measuring) return;
    m.current.draws += 1;
    timer.begin();
  };
  const onAfterRender = () => timer.end();

  const indices = Array.from({ length: copies }, (_, i) => i);
  return (
    <>
      {indices.map((i) =>
        MODE === 'warp' ? (
          <mesh
            key={i}
            frustumCulled={false}
            onBeforeRender={onBeforeRender}
            onAfterRender={onAfterRender}
          >
            <planeGeometry args={[1, 1, GRID, GRID]} />
            <primitive object={material} attach="material" />
          </mesh>
        ) : (
          <mesh
            key={i}
            position={[0, 1.6, -1.5]}
            onBeforeRender={onBeforeRender}
            onAfterRender={onAfterRender}
          >
            <planeGeometry args={[1.7, 1.7]} />
            <meshBasicMaterial
              map={textures.colour}
              toneMapped={false}
              depthTest={false}
              depthWrite={false}
            />
          </mesh>
        ),
      )}
    </>
  );
}

export function WarpApp({ tracker }: { tracker: StatsTracker }) {
  const [status, setStatus] = useState('building the recorded frame…');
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
          <WarpScene onStatus={setStatus} tracker={tracker} />
        </XR>
      </Canvas>
    </>
  );
}
