"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MAX_RIPPLES, RIPPLE_DURATION, rippleState } from "@/lib/ripples";
import { bandWeight, scrollState } from "@/lib/scrollState";

const SURFACE_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec4 uRipples[${MAX_RIPPLES}];
  uniform float uSeeds[${MAX_RIPPLES}];
  varying vec2 vUv;
  varying float vWave;
  varying float vRippleDisp;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Multi-directional calm ocean swell
    float w1 = sin(pos.x * 0.24 + uTime * 0.55) * cos(pos.y * 0.18 + uTime * 0.42) * 0.34;
    float w2 = sin(pos.x * 0.52 - pos.y * 0.37 + uTime * 0.9) * 0.14;
    float w3 = cos(pos.x * 0.95 + pos.y * 0.85 - uTime * 1.15) * 0.06;
    float wave = w1 + w2 + w3;

    // Project vertex into clip-space screen UV to match exact click/tap origin
    vec4 clipBase = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    vec2 screenUv = (clipBase.xy / max(clipBase.w, 0.0001)) * 0.5 + 0.5;

    float rDisp = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec4 rp = uRipples[i];
      if (rp.w <= 0.001 || rp.z > ${RIPPLE_DURATION.toFixed(1)}) continue;
      float normAge = rp.z / ${RIPPLE_DURATION.toFixed(1)};
      vec2 diff = screenUv - rp.xy;
      float dist = length(diff);
      float ang = atan(diff.y, diff.x);
      float organic = 1.0 + 0.08 * sin(ang * 3.0 + uSeeds[i]);
      float front = pow(normAge, 0.78) * 0.52 * organic;
      float d = dist - front;
      float env = exp(-(d * d) / (0.012 + normAge * 0.024));
      float atten = (1.0 - normAge) * (1.0 - normAge) * exp(-dist * 1.6);
      rDisp += sin(d * 54.0) * env * atten * rp.w * 0.42;
    }

    pos.z += wave + rDisp;
    vWave = wave;
    vRippleDisp = rDisp;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SURFACE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vWave;
  varying float vRippleDisp;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 centered = (vUv - vec2(0.5, 0.44)) * vec2(1.4, 1.9);
    float dist = length(centered);

    float snell = smoothstep(0.95, 0.12, dist);
    float sunCore = smoothstep(0.42, 0.0, length(vUv - vec2(0.52, 0.36)));

    // Warp existing surface caustics organically where ripples physically deform the water
    vec2 warpUv = vUv + vec2(vRippleDisp * 0.06, -vRippleDisp * 0.045);
    float c1 = noise(warpUv * 18.0 + vec2(uTime * 0.18, -uTime * 0.12));
    float c2 = noise(warpUv * 32.0 - vec2(uTime * 0.22, uTime * 0.16));
    float caustic = pow(clamp(c1 * c2 * 1.95, 0.0, 1.0), 2.2);

    vec3 deepWater = vec3(0.008, 0.048, 0.095);
    vec3 tealWater = vec3(0.035, 0.24, 0.36);
    vec3 skyWindow = vec3(0.46, 0.88, 0.98);
    vec3 sunGlint  = vec3(0.84, 0.97, 1.0);

    vec3 col = mix(deepWater, tealWater, snell * 0.78 + (vWave + vRippleDisp * 0.5) * 0.2);
    col += skyWindow * (snell * 0.36 + caustic * (0.18 + snell * 0.45));
    col += sunGlint * (pow(sunCore, 2.8) * 0.42);

    float edgeFade = smoothstep(1.08, 0.25, dist);
    float alpha = clamp(edgeFade * (0.58 + snell * 0.24) * uOpacity, 0.0, 0.85);

    gl_FragColor = vec4(col, alpha);
  }
`;

export function OceanSurface() {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uRipples: { value: rippleState.uniforms },
      uSeeds: { value: rippleState.seeds },
    }),
    []
  );

  useFrame((_, delta) => {
    if (!matRef.current) return;
    const speed = scrollState.reducedMotion ? 0.15 : 1.0;
    matRef.current.uniforms.uTime.value += Math.min(delta, 0.05) * speed;
    const p = scrollState.smoothProgress;
    matRef.current.uniforms.uOpacity.value = bandWeight(p, 0.0, 0.0, 0.12, 0.28);
  });

  return (
    <mesh
      position={[0, 5.1, -9]}
      rotation={[Math.PI * 0.54, 0, 0]}
      renderOrder={1}
    >
      <planeGeometry args={[62, 42, 36, 24]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SURFACE_VERT}
        fragmentShader={SURFACE_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
