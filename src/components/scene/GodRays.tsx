"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sampleAtmosphere } from "@/lib/scenes";
import { bandWeight, scrollState } from "@/lib/scrollState";

const RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  float noise1D(float x) {
    float i = floor(x);
    float f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(hash(i), hash(i + 1.0), f);
  }

  void main() {
    // Taper softly from top source downward
    float vFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float hDist = abs(vUv.x - 0.5) * 2.0;
    float hFade = pow(clamp(1.0 - hDist, 0.0, 1.0), 1.9);

    // Drifting light-shaft striations
    float rayX = vUv.x * 9.0 + uSeed * 13.7 + (1.0 - vUv.y) * 0.65;
    float r1 = noise1D(rayX + uTime * 0.09);
    float r2 = noise1D(rayX * 2.1 - uTime * 0.13 + 7.2);
    float shaft = smoothstep(0.28, 0.92, r1 * 0.62 + r2 * 0.48);

    float intensity = vFade * hFade * (0.35 + shaft * 0.95);
    float alpha = intensity * uOpacity;

    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor * (0.9 + shaft * 0.35), alpha);
  }
`;

interface RayConfig {
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number];
  seed: number;
  baseOpacity: number;
  band: [number, number, number, number];
}

const RAY_CONFIGS: RayConfig[] = [
  // Scene 1: soft volumetric sunlight shafts fanned subtly from above the water
  { pos: [-2.4, 5.2, -11], rot: [0.10, 0.10, -0.24], size: [6.8, 22], seed: 1.1, baseOpacity: 0.22, band: [0.0, 0.0, 0.15, 0.28] },
  { pos: [2.6, 5.0, -13],  rot: [0.11, -0.12, 0.20], size: [7.6, 23], seed: 2.3, baseOpacity: 0.21, band: [0.0, 0.0, 0.17, 0.30] },
  { pos: [0.3, 5.6, -15],  rot: [0.08, 0.04, -0.04], size: [9.5, 24], seed: 3.7, baseOpacity: 0.19, band: [0.0, 0.0, 0.20, 0.34] },
  { pos: [-5.6, 4.8, -14], rot: [0.09, 0.14, -0.34], size: [5.4, 21], seed: 1.8, baseOpacity: 0.14, band: [0.0, 0.0, 0.14, 0.26] },
  { pos: [5.8, 4.8, -15],  rot: [0.09, -0.14, 0.30], size: [5.8, 21], seed: 2.9, baseOpacity: 0.14, band: [0.0, 0.0, 0.14, 0.26] },

  // Scene 2: fading pelagic twilight beams
  { pos: [-3.5, 4.0, -28], rot: [0.05, 0.2, -0.15],  size: [10, 26],  seed: 4.5, baseOpacity: 0.22, band: [0.1, 0.2, 0.32, 0.44] },
  { pos: [3.8, 4.5, -34],  rot: [0.05, -0.18, 0.19], size: [12, 26],  seed: 5.9, baseOpacity: 0.2,  band: [0.12, 0.22, 0.34, 0.46] },

  // Scene 3: dramatic cyan backlighting beams behind the giant whale (fades out cleanly before ruins)
  { pos: [0.5, 5.8, -82],  rot: [0.06, 0.0, -0.12],  size: [24, 30],  seed: 6.4, baseOpacity: 0.36, band: [0.24, 0.32, 0.44, 0.50] },
  { pos: [-6.5, 5.2, -84], rot: [0.04, 0.2, -0.22],  size: [16, 28],  seed: 7.2, baseOpacity: 0.26, band: [0.26, 0.34, 0.44, 0.50] },
  { pos: [7.0, 5.2, -83],  rot: [0.04, -0.2, 0.18],  size: [16, 28],  seed: 8.6, baseOpacity: 0.26, band: [0.24, 0.32, 0.44, 0.50] },

  // Scene 4: cathedral shafts cutting down into the sunken ruins (enters after dark gap)
  { pos: [-4.5, 6.0, -104], rot: [0.05, 0.15, -0.26], size: [18, 32], seed: 9.1, baseOpacity: 0.26, band: [0.52, 0.59, 0.72, 0.80] },
  { pos: [4.2, 6.2, -108],  rot: [0.05, -0.12, 0.22], size: [18, 32], seed: 10.4, baseOpacity: 0.28, band: [0.53, 0.60, 0.74, 0.82] },

  // Scene 5: razor-thin abyssal light slit overhead
  { pos: [0.0, 7.5, -133], rot: [0.02, 0.0, -0.04],  size: [7.5, 30], seed: 11.7, baseOpacity: 0.16, band: [0.7, 0.78, 0.88, 0.94] },

  // Scene 6: wide serene horizon curtain for final reveal
  { pos: [-4.5, 6.2, -162], rot: [0.04, 0.08, -0.14], size: [22, 34], seed: 12.9, baseOpacity: 0.26, band: [0.82, 0.91, 1.0, 1.0] },
  { pos: [4.2, 6.2, -164],  rot: [0.04, -0.08, 0.16], size: [24, 34], seed: 14.2, baseOpacity: 0.26, band: [0.82, 0.91, 1.0, 1.0] },
];

const _bg = new THREE.Color();
const _fog = new THREE.Color();
const _ray = new THREE.Color();

export function GodRays() {
  const matRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);

  const rayUniforms = useMemo(
    () =>
      RAY_CONFIGS.map((cfg) => ({
        uTime: { value: 0 },
        uColor: { value: new THREE.Color("#67e8f9") },
        uOpacity: { value: 0 },
        uSeed: { value: cfg.seed },
      })),
    []
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * (scrollState.reducedMotion ? 0.1 : 1);
    const p = scrollState.smoothProgress;
    const { rayOpacity } = sampleAtmosphere(p, _bg, _fog, _ray);

    for (let i = 0; i < RAY_CONFIGS.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      const cfg = RAY_CONFIGS[i];
      mat.uniforms.uTime.value += dt;
      mat.uniforms.uColor.value.copy(_ray);
      const w = bandWeight(p, cfg.band[0], cfg.band[1], cfg.band[2], cfg.band[3]);
      mat.uniforms.uOpacity.value = w * cfg.baseOpacity * (0.45 + rayOpacity * 0.9);
    }
  });

  return (
    <group>
      {RAY_CONFIGS.map((cfg, i) => (
        <mesh key={i} position={cfg.pos} rotation={cfg.rot} renderOrder={2}>
          <planeGeometry args={cfg.size} />
          <shaderMaterial
            ref={(el) => {
              matRefs.current[i] = el;
            }}
            vertexShader={RAY_VERT}
            fragmentShader={RAY_FRAG}
            uniforms={rayUniforms[i]}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
