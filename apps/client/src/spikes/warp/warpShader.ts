// SPDX-License-Identifier: BSD-3-Clause

/**
 * T1 mesh warp. A (n+1)² grid of vertices is lifted to 3D with the recorded depth, as seen from
 * the source camera (SOURCE_POS, looking down -z, no rotation), and projected with the viewer's
 * CURRENT camera. Because the mesh lives in world space, the headset's own movement since the
 * frame was recorded produces the parallax; no pose has to be passed in.
 *
 * Stretched triangles (vertices whose depth differs a lot from a neighbour, i.e. across a depth
 * discontinuity) are discarded rather than smeared between foreground and background.
 */
export const warpVertexShader = /* glsl */ `
uniform sampler2D uDepth;
uniform vec3 uSrcPos;
uniform float uTanHalf;
uniform float uGridStep; // 1 / n, the uv distance between grid vertices
varying vec2 vUv;
varying float vStretch;

void main() {
  vUv = uv;
  float z = texture2D(uDepth, uv).r;
  float zr = texture2D(uDepth, uv + vec2(uGridStep, 0.0)).r;
  float zl = texture2D(uDepth, uv - vec2(uGridStep, 0.0)).r;
  float zu = texture2D(uDepth, uv + vec2(0.0, uGridStep)).r;
  float zd = texture2D(uDepth, uv - vec2(0.0, uGridStep)).r;
  float jump = max(max(abs(zr - z), abs(zl - z)), max(abs(zu - z), abs(zd - z)));
  vStretch = jump / z;

  vec2 n = (uv * 2.0 - 1.0) * uTanHalf;
  vec3 world = uSrcPos + vec3(n * z, -z);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const warpFragmentShader = /* glsl */ `
uniform sampler2D uColour;
uniform float uCullRatio;
varying vec2 vUv;
varying float vStretch;

void main() {
  if (vStretch > uCullRatio) discard;
  gl_FragColor = vec4(texture2D(uColour, vUv).rgb, 1.0);
}
`;
