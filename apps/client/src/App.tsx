// SPDX-License-Identifier: BSD-3-Clause
import { Canvas, useFrame } from '@react-three/fiber';
import { XR, createXRStore } from '@react-three/xr';
import { useRef } from 'react';
import type { Mesh } from 'three';
import type { StatsTracker } from './stats.js';

// No IWER emulator in the hello page: it double-installs over Chromium's own navigator.xr and
// pulls a second three.js. IWER-based tests are set up in M1.6.
// offerSession: false. By default the library asks the browser to offer a session on mount; React
// StrictMode mounts twice, and Quest Browser rejects the second offer ("OfferSession promise was
// cancelled because it was called more than once", seen by the Quest harness). Our own Enter VR
// button starts the session instead.
const store = createXRStore({ emulate: false, offerSession: false });

function SpinningCube({ tracker }: { tracker: StatsTracker }) {
  const mesh = useRef<Mesh>(null);
  // Frame-rate work stays in useFrame + refs: no React state per frame (Dev Rules §4).
  useFrame((state, delta) => {
    const m = mesh.current;
    if (m) {
      m.rotation.x += delta * 0.6;
      m.rotation.y += delta * 0.9;
    }
    tracker.tick(performance.now());
    tracker.setInXr(state.gl.xr.isPresenting);
  });
  return (
    // Placed 1.5 m up and 1 m in front of the standing origin, 0.3 m wide.
    <mesh ref={mesh} position={[0, 1.5, -1]}>
      <boxGeometry args={[0.3, 0.3, 0.3]} />
      <meshStandardMaterial color="#4cc2ff" />
    </mesh>
  );
}

export function App({ tracker }: { tracker: StatsTracker }) {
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
      {/* Desktop camera at standing eye height, level. An explicit rotation stops R3F's default
          lookAt(0, 0, 0), which would tilt it down at the floor and miss the cube. */}
      <Canvas camera={{ position: [0, 1.5, 0.5], rotation: [0, 0, 0], fov: 60 }}>
        <XR store={store}>
          <ambientLight intensity={0.6} />
          <directionalLight position={[1, 2, 1]} intensity={1.2} />
          <SpinningCube tracker={tracker} />
        </XR>
      </Canvas>
    </>
  );
}
