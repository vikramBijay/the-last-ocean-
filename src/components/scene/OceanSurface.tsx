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
  varying vec2 vSlope;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldTangent;
  varying vec3 vWorldBitangent;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Active open-ocean rolling swells (trochoidal crests, broader troughs, varied directions & speeds)
    float p1 = dot(pos.xy, vec2(0.22, 0.13)) + uTime * 1.15;
    float p2 = dot(pos.xy, vec2(-0.17, 0.28)) + uTime * 0.92 + 1.3;
    float p3 = dot(pos.xy, vec2(0.42, -0.31)) + uTime * 1.55 + 2.7;
    float p4 = dot(pos.xy, vec2(0.68, 0.52)) - uTime * 1.95 + 0.9;
    float p5 = dot(pos.xy, vec2(-0.54, -0.46)) + uTime * 1.72 + 4.1;

    float s1 = sin(p1); float c1 = cos(p1);
    float s2 = sin(p2); float c2 = cos(p2);
    float s3 = sin(p3); float c3 = cos(p3);
    float s4 = sin(p4); float c4 = cos(p4);
    float s5 = sin(p5); float c5 = cos(p5);

    // Sharper crests & wider troughs for true ocean-wave profile
    float k1 = 0.5 + 0.5 * s1;
    float k2 = 0.5 + 0.5 * s2;
    float wave =
        (k1 * k1 * 2.0 - 1.0) * 0.54
      + (k2 * k2 * 2.0 - 1.0) * 0.34
      + s3 * 0.20
      + s4 * 0.11
      + s5 * 0.085;

    // Exact analytic wave slope d(wave)/d(pos.xy) for live crest/trough lighting
    vec2 slope =
        vec2(0.22, 0.13) * ((1.0 + s1) * c1 * 0.54)
      + vec2(-0.17, 0.28) * ((1.0 + s2) * c2 * 0.34)
      + vec2(0.42, -0.31) * (c3 * 0.20)
      + vec2(0.68, 0.52) * (c4 * 0.11)
      + vec2(-0.54, -0.46) * (c5 * 0.085);

    // Active Gerstner-like horizontal orbital roll
    pos.x += c1 * 0.36 - c2 * 0.22 + c3 * 0.11 - c5 * 0.06;
    pos.y += c1 * 0.20 + c2 * 0.28 - c3 * 0.08 + c4 * 0.05;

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

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
    vWorldTangent = normalize((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    vWorldBitangent = normalize((modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vWave = wave;
    vRippleDisp = rDisp;
    vSlope = slope;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SURFACE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vWave;
  varying float vRippleDisp;
  varying vec2 vSlope;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldTangent;
  varying vec3 vWorldBitangent;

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
    vec2 centered = (vUv - vec2(0.5, 0.42)) * vec2(1.38, 1.88);
    float dist = length(centered);

    // Overhead Snell's window & broad natural skylight patch (aligned above surface)
    float snell = 1.0 - smoothstep(0.10, 0.98, dist);
    float sunWindow = 1.0 - smoothstep(0.0, 0.52, length((vUv - vec2(0.52, 0.34)) * vec2(1.2, 1.45)));

    // Active multi-directional surface chop & capillary ripples
    vec2 wp = vWorldPos.xz;
    vec2 microSlope =
        vec2(0.88, 0.54) * cos(dot(wp, vec2(0.88, 0.54)) + uTime * 2.05) * 0.095
      + vec2(-0.68, 0.98) * cos(dot(wp, vec2(-0.68, 0.98)) - uTime * 1.78 + 1.7) * 0.078
      + vec2(1.48, -1.24) * cos(dot(wp, vec2(1.48, -1.24)) + uTime * 2.45 + 3.1) * 0.052
      + vec2(-1.85, -0.96) * cos(dot(wp, vec2(-1.85, -0.96)) - uTime * 2.18 + 4.4) * 0.036;

    // Sky-facing wave normal (negated plane normal points up toward sunlight)
    vec2 totalSlope = vSlope * 2.6 + microSlope;
    vec3 upN = normalize(
      -vWorldNormal
      + vWorldTangent * totalSlope.x
      + vWorldBitangent * totalSlope.y
    );

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    // Overhead sun slightly angled forward-right to match Scene 1 sun shafts
    vec3 sunDir = normalize(vec3(0.08, 0.92, -0.36));

    // Wave-slope lighting & subtle scattered overhead sunlight reflections
    float sunFace = clamp(dot(upN, sunDir), 0.0, 1.0);
    float crestHeight = smoothstep(-0.65, 0.72, vWave + vRippleDisp * 0.5);
    float troughShadow = 1.0 - smoothstep(-0.78, 0.52, vWave);

    vec3 scatterDir = normalize(sunDir + vec3(-viewDir.x * 0.32, 0.2, -viewDir.z * 0.28));
    float softScatter = pow(max(dot(upN, scatterDir), 0.0), 11.0);
    float fineGlint = pow(max(dot(upN, normalize(sunDir + vec3(0.06, 0.24, 0.42))), 0.0), 34.0);

    // Faster drifting brightness variation where sunlight plays across active swells
    float dappled = 0.86 + 0.22 * noise(wp * 0.095 + vec2(uTime * 0.16, -uTime * 0.12));

    // Moving surface caustics warped organically by swells & click ripples
    vec2 warpUv = vUv + vec2(vRippleDisp * 0.06 + totalSlope.x * 0.02, -vRippleDisp * 0.045 + totalSlope.y * 0.02);
    float c1 = noise(warpUv * 19.0 + vec2(uTime * 0.34, -uTime * 0.24));
    float c2 = noise(warpUv * 34.0 - vec2(uTime * 0.42, uTime * 0.30));
    float caustic = pow(clamp(c1 * c2 * 2.1, 0.0, 1.0), 2.35);

    // Deepened navy & ocean-blue palette with natural illuminated blue crests
    vec3 abyssNavy   = vec3(0.004, 0.020, 0.056);
    vec3 deepOcean   = vec3(0.010, 0.064, 0.148);
    vec3 midBlue     = vec3(0.026, 0.168, 0.288);
    vec3 sunlitCrest = vec3(0.15, 0.44, 0.62);
    vec3 skyWindow   = vec3(0.36, 0.66, 0.82);
    vec3 sunGlint    = vec3(0.86, 0.94, 0.99);

    float lightMask = clamp((snell * 0.58 + crestHeight * 0.48) * dappled, 0.0, 1.0);
    vec3 col = mix(abyssNavy, deepOcean, lightMask * 0.7 + sunFace * 0.3);
    col = mix(col, midBlue, smoothstep(0.24, 0.92, snell * 0.64 + crestHeight * 0.52) * (0.42 + sunFace * 0.58));
    col *= mix(1.0, 0.68, troughShadow * (1.0 - snell * 0.4));

    // Illuminated moving crests & softly scattered caustics
    col += sunlitCrest * (crestHeight * (0.18 + sunFace * 0.26) * dappled);
    col += skyWindow * (snell * 0.16 + caustic * (0.17 + snell * 0.36) * dappled);

    // Soft natural sunlight sheen & subtle crest-top highlights across active wave facets
    float sunReach = 0.28 + 0.72 * max(snell, sunWindow);
    float crestFoam = smoothstep(0.52, 1.05, vWave) * (0.45 + 0.55 * caustic);
    col += sunGlint * (softScatter * 0.17 + fineGlint * 0.25 + crestFoam * 0.20 + pow(sunWindow, 2.4) * 0.16) * sunReach * dappled;

    // Luminous rolling ridge along the visible ocean horizon wave band
    float farEdge = vUv.y + vWave * 0.058;
    float ridgeGlow = smoothstep(0.02, 0.11, farEdge) * (1.0 - smoothstep(0.09, 0.27, farEdge));
    col += sunlitCrest * ridgeGlow * (0.20 + sunWindow * 0.24) * (0.5 + crestHeight * 0.5);

    // Soft organic wave-driven edge fade eliminates clipped plane border
    float farFade = smoothstep(0.0, 0.11, farEdge);
    float sideFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
    float edgeFade = (1.0 - smoothstep(0.24, 1.08, dist)) * farFade * sideFade;
    float alpha = clamp(edgeFade * (0.52 + snell * 0.22 + crestHeight * 0.12) * uOpacity, 0.0, 0.84);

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
      <planeGeometry args={[62, 42, 64, 42]} />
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
