"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bandWeight, scrollState } from "@/lib/scrollState";

const PARTICLE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMode; // 0 = marine snow, 1 = bubbles, 2 = biolum spores
  uniform float uSpeedScale;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vPhase = aPhase;
    vec3 pos = position;

    float t = uTime * uSpeedScale;
    // Shared subtle laminar underwater current so drifting debris feels suspended in moving water
    float currentX = sin(t * 0.24 + pos.y * 0.12) * 0.55;
    if (uMode < 0.5) {
      // Gentle drifting marine snow with slow settling & current sway
      pos.x += sin(t * 0.32 + aPhase * 6.2831) * 0.65 + currentX;
      pos.y += mod(pos.y - t * 0.12 + 14.0, 28.0) - 14.0 - pos.y;
      vAlpha = 0.22 + 0.38 * (0.5 + 0.5 * sin(t * 0.7 + aPhase * 12.0));
    } else if (uMode < 1.5) {
      // Buoyant rising bubbles with terminal-velocity helical wobble & mild current carry
      float cycle = mod(pos.y + t * (0.62 + aPhase * 0.48) + 12.0, 24.0) - 12.0;
      pos.y = cycle;
      pos.x += sin(t * 1.15 + aPhase * 18.0) * 0.28 + currentX * 0.45;
      pos.z += cos(t * 0.9 + aPhase * 14.0) * 0.2;
      vAlpha = 0.35 + 0.45 * smoothstep(-12.0, 6.0, pos.y);
    } else {
      // Slow pulsing abyssal bioluminescent plankton riding gentle deep currents
      pos.x += sin(t * 0.26 + aPhase * 9.0) * 0.95 + currentX * 0.35;
      pos.y += cos(t * 0.2 + aPhase * 7.0) * 0.65;
      vAlpha = 0.15 + 0.85 * pow(0.5 + 0.5 * sin(t * 0.95 + aPhase * 15.0), 2.4);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.5);
    gl_PointSize = aSize * uPixelRatio * (135.0 / dist);
    gl_PointSize = clamp(gl_PointSize, 1.0, 32.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uMode;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float alpha;
    vec3 col = uColor;

    if (uMode > 0.5 && uMode < 1.5) {
      // Hollow specular bubble ring
      float ring = smoothstep(0.5, 0.36, d) - smoothstep(0.35, 0.16, d) * 0.72;
      float glint = smoothstep(0.18, 0.02, length(uv - vec2(-0.15, -0.15)));
      alpha = (ring * 0.75 + glint * 0.85) * vAlpha * uOpacity;
      col = mix(uColor, vec3(0.92, 0.99, 1.0), glint * 0.85);
    } else {
      // Soft glowing circular bokeh mote
      float glow = smoothstep(0.5, 0.0, d);
      alpha = pow(glow, 1.85) * vAlpha * uOpacity;
      col = uColor * (0.9 + glow * 0.5);
    }

    gl_FragColor = vec4(col, alpha);
  }
`;

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildField(
  count: number,
  xSpread: number,
  ySpread: number,
  zMin: number,
  zMax: number,
  sizeMin: number,
  sizeMax: number,
  seed: number
) {
  const rand = seededRand(seed);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * xSpread;
    positions[i * 3 + 1] = (rand() - 0.5) * ySpread - 1.5;
    positions[i * 3 + 2] = zMin + rand() * (zMax - zMin);
    sizes[i] = sizeMin + rand() * (sizeMax - sizeMin);
    phases[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  return geo;
}

export function Particles({ lowSpec }: { lowSpec: boolean }) {
  const snowMatRef = useRef<THREE.ShaderMaterial>(null);
  const bubbleMatRef = useRef<THREE.ShaderMaterial>(null);
  const sporeMatRef = useRef<THREE.ShaderMaterial>(null);

  const { snowGeo, bubbleGeo, sporeGeo } = useMemo(() => {
    const scale = lowSpec ? 0.45 : 1.0;
    return {
      snowGeo: buildField(Math.round(360 * scale), 42, 26, -168, 12, 0.45, 1.5, 101),
      bubbleGeo: buildField(Math.round(110 * scale), 28, 22, -110, 10, 0.85, 2.5, 202),
      sporeGeo: buildField(Math.round(160 * scale), 30, 20, -165, -72, 0.7, 2.2, 303),
    };
  }, [lowSpec]);

  const snowUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uMode: { value: 0 },
      uSpeedScale: { value: 1 },
      uColor: { value: new THREE.Color("#9adcf0") },
      uOpacity: { value: 0.72 },
    }),
    []
  );

  const bubbleUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uMode: { value: 1 },
      uSpeedScale: { value: 1 },
      uColor: { value: new THREE.Color("#8ee8ff") },
      uOpacity: { value: 0.65 },
    }),
    []
  );

  const sporeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uMode: { value: 2 },
      uSpeedScale: { value: 1 },
      uColor: { value: new THREE.Color("#22d3ee") },
      uOpacity: { value: 0.9 },
    }),
    []
  );

  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, 0.05);
    const pr = Math.min(gl.getPixelRatio(), 2);
    // Keep particle time strictly monotonic & decoupled from scroll velocity
    // (multiplying elapsed uTime by scroll velocity caused huge instant position jumps!)
    const timeStep = dt * (scrollState.reducedMotion ? 0.12 : 1.0);
    const p = scrollState.smoothProgress;

    if (snowMatRef.current) {
      snowMatRef.current.uniforms.uTime.value += timeStep;
      snowMatRef.current.uniforms.uPixelRatio.value = pr;
      snowMatRef.current.uniforms.uSpeedScale.value = 1.0;
      snowMatRef.current.uniforms.uOpacity.value = 0.68 - 0.15 * bandWeight(p, 0.72, 0.8, 0.88, 0.95);
    }

    if (bubbleMatRef.current) {
      bubbleMatRef.current.uniforms.uTime.value += timeStep;
      bubbleMatRef.current.uniforms.uPixelRatio.value = pr;
      bubbleMatRef.current.uniforms.uSpeedScale.value = 1.0;
      // Strongest near surface, into deep, and around the whale
      bubbleMatRef.current.uniforms.uOpacity.value =
        0.78 * (1 - bandWeight(p, 0.64, 0.78, 0.92, 1.0) * 0.75);
    }

    if (sporeMatRef.current) {
      sporeMatRef.current.uniforms.uTime.value += timeStep;
      sporeMatRef.current.uniforms.uPixelRatio.value = pr;
      sporeMatRef.current.uniforms.uSpeedScale.value = 1.0;
      // Bioluminescent spores bloom in ruins, peak in abyss, linger in final reveal
      sporeMatRef.current.uniforms.uOpacity.value =
        0.25 + 0.85 * bandWeight(p, 0.56, 0.72, 1.0, 1.0);
    }
  });

  return (
    <group>
      <points geometry={snowGeo} renderOrder={4}>
        <shaderMaterial
          ref={snowMatRef}
          vertexShader={PARTICLE_VERT}
          fragmentShader={PARTICLE_FRAG}
          uniforms={snowUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <points geometry={bubbleGeo} renderOrder={5}>
        <shaderMaterial
          ref={bubbleMatRef}
          vertexShader={PARTICLE_VERT}
          fragmentShader={PARTICLE_FRAG}
          uniforms={bubbleUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <points geometry={sporeGeo} renderOrder={6}>
        <shaderMaterial
          ref={sporeMatRef}
          vertexShader={PARTICLE_VERT}
          fragmentShader={PARTICLE_FRAG}
          uniforms={sporeUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
