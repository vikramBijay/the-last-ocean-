"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  MAX_RIPPLES,
  RIPPLE_DURATION,
  rippleState,
  spawnRipple,
  stepRipples,
} from "@/lib/ripples";
import { scrollState } from "@/lib/scrollState";

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Physically grounded liquid-water disturbance shader operating directly on
 * the final tone-mapped screen framebuffer via FramebufferTexture copy:
 * - ZERO global brightness/exposure/color-space shift (no double tone-mapping or gamma!)
 * - ZERO bubble/particle size shift (exact 1:1 physical drawing-buffer resolution!)
 * - Exact same physical wave heightfield, refraction, and directional specular highlights
 */
const POST_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec4 uRipples[${MAX_RIPPLES}]; // xy = uv, z = age (sec), w = strength
  uniform float uSeeds[${MAX_RIPPLES}];
  uniform float uAspect;
  uniform float uDuration;
  varying vec2 vUv;

  float rippleHeight(vec2 uv) {
    float h = 0.0;

    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec4 rp = uRipples[i];
      if (rp.w <= 0.001 || rp.z < 0.0 || rp.z > uDuration) continue;

      float normAge = rp.z / uDuration;
      vec2 diff = uv - rp.xy;
      diff.x *= uAspect;
      float dist = length(diff);
      float ang = atan(diff.y, diff.x);

      // Subtle organic angular wobble breaks geometric "radar circle" perfection
      float seed = uSeeds[i];
      float wobble =
        1.0
        + 0.045 * sin(ang * 3.0 + seed)
        + 0.025 * cos(ang * 5.0 - seed * 1.4);
      float r = dist / wobble;

      // Gravity-like decelerating primary wave front + slower inner capillary swells
      float frontPrimary = pow(normAge, 0.72) * 0.44;
      float d1 = r - frontPrimary;
      float width1 = 0.055 + normAge * 0.095;
      float env1 = exp(-(d1 * d1) / (width1 * width1));
      float wave1 = cos(d1 * 56.0) * env1;

      // Trailing softer secondary wave group (dispersion — like a stone in a calm pool)
      float frontSecondary = pow(normAge, 0.86) * 0.27;
      float d2 = r - frontSecondary;
      float width2 = 0.042 + normAge * 0.068;
      float env2 = exp(-(d2 * d2) / (width2 * width2));
      float wave2 = sin(d2 * 78.0 + 0.8) * env2 * 0.58;

      // Soft central rebound dip & swell right after drop impact
      float dropFade = exp(-normAge * 6.5);
      float dropCore = cos(r * 92.0 - normAge * 14.0) * exp(-(r * r) / 0.0028) * dropFade * 0.9;

      // Seamless attenuation in both time and space — zero visible outer boundary
      float fadeIn = smoothstep(0.0, 0.045, normAge);
      float fadeOut = pow(1.0 - normAge, 1.85);
      float spatialDecay = exp(-r * 2.55);

      h += (wave1 + wave2 + dropCore) * fadeIn * fadeOut * spatialDecay * rp.w;
    }

    return h;
  }

  void main() {
    float eps = 0.0028;
    float hC = rippleHeight(vUv);
    float hX = rippleHeight(vUv + vec2(eps / uAspect, 0.0));
    float hY = rippleHeight(vUv + vec2(0.0, eps));

    float dx = (hX - hC) / eps;
    float dy = (hY - hC) / eps;
    float slopeMag = length(vec2(dx, dy));

    // Undisturbed pixels pass straight through BIT-IDENTICAL to the normal render!
    if (slopeMag < 0.015) {
      gl_FragColor = texture2D(tScene, vUv);
      return;
    }

    vec3 normal = normalize(vec3(-dx * 0.013, -dy * 0.013, 1.0));

    // Physical refraction bends live scene pixels inside the traveling wave
    vec2 refractOffset = normal.xy * 0.055;
    vec2 sampleUv = clamp(vUv + refractOffset, vec2(0.001), vec2(0.999));

    // Subtle chromatic dispersion along steepest crests
    vec2 caShift = normal.xy * 0.0038;
    vec3 refracted;
    refracted.r = texture2D(tScene, clamp(sampleUv + caShift, vec2(0.001), vec2(0.999))).r;
    refracted.g = texture2D(tScene, sampleUv).g;
    refracted.b = texture2D(tScene, clamp(sampleUv - caShift, vec2(0.001), vec2(0.999))).b;

    // Directional overhead highlights & opposite-side trough darkening
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 lightDir = normalize(vec3(-0.22, 0.78, 0.58));
    vec3 halfVec = normalize(lightDir + viewDir);
    float specMain = pow(max(dot(normal, halfVec), 0.0), 46.0);

    vec3 fillDir = normalize(vec3(0.45, -0.32, 0.84));
    vec3 fillHalf = normalize(fillDir + viewDir);
    float specSoft = pow(max(dot(normal, fillHalf), 0.0), 18.0);

    float litSlope = dot(normal.xy, normalize(vec2(-0.22, 0.78)));
    float shadowMask = clamp(-litSlope * 2.2, 0.0, 1.0);
    float distStrength = clamp(slopeMag * 0.045, 0.0, 1.0);

    vec3 col = refracted;
    col *= mix(1.0, 0.76, shadowMask * distStrength);

    // Subtle sRGB-range cool highlights ONLY on lit wave slopes
    col += vec3(0.62, 0.82, 0.90) * specMain * 0.42 * distStrength;
    col += vec3(0.22, 0.42, 0.52) * specSoft * 0.16 * distStrength;

    // Raw pass-through (framebuffer is ALREADY tone-mapped & sRGB-encoded — NO double encoding!)
    gl_FragColor = vec4(col, 1.0);
  }
`;

const _drawSize = new THREE.Vector2();
const _fbOrigin = new THREE.Vector2(0, 0);

/**
 * Localized physical water refraction pass using THREE.FramebufferTexture:
 * - Renders the live scene straight to screen with zero changes to lighting,
 *   exposure, fog, particles, or bubble sizes.
 * - Copies the exact 1:1 physical framebuffer ONLY while a ripple is active.
 * - Zero new dependencies, zero React re-renders, zero idle overhead.
 */
export function WaterRipples() {
  const { gl, scene, camera, size } = useThree();
  const fbTexRef = useRef<THREE.FramebufferTexture | null>(null);
  const fbWidthRef = useRef(0);
  const fbHeightRef = useRef(0);

  const { quadScene, quadCam, quadGeo, quadMat, uniforms } = useMemo(() => {
    const qScene = new THREE.Scene();
    const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const qGeo = new THREE.PlaneGeometry(2, 2);

    const u = {
      tScene: { value: null as THREE.Texture | null },
      uRipples: { value: rippleState.uniforms },
      uSeeds: { value: rippleState.seeds },
      uAspect: { value: 16 / 9 },
      uDuration: { value: RIPPLE_DURATION },
    };

    const qMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    const mesh = new THREE.Mesh(qGeo, qMat);
    mesh.frustumCulled = false;
    qScene.add(mesh);

    return {
      quadScene: qScene,
      quadCam: qCam,
      quadGeo: qGeo,
      quadMat: qMat,
      uniforms: u,
    };
  }, []);

  useEffect(() => {
    uniforms.uAspect.value = size.width / Math.max(size.height, 1);
  }, [size.width, size.height, uniforms]);

  // Clean up GPU resources on unmount
  useEffect(() => {
    return () => {
      fbTexRef.current?.dispose();
      fbTexRef.current = null;
      quadGeo.dispose();
      quadMat.dispose();
    };
  }, [quadGeo, quadMat]);

  // Single passive pointerdown listener handles both desktop clicks and mobile taps
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, [role='button']")) {
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const uvX = e.clientX / w;
      const uvY = 1.0 - e.clientY / h;
      const strength = scrollState.reducedMotion ? 0.35 : 0.85 + Math.random() * 0.2;
      spawnRipple(uvX, uvY, strength);
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const hasActive = stepRipples(dt);

    // Step 1: ALWAYS render the exact normal scene directly to the screen buffer
    // (100% identical lighting, exposure, color space, fog, and bubble gl_PointSize!)
    gl.setRenderTarget(null);
    gl.render(scene, camera);

    if (!hasActive) {
      return;
    }

    // Step 2: Copy exact 1:1 physical drawing buffer (only while a ripple is alive)
    gl.getDrawingBufferSize(_drawSize);
    if (
      !fbTexRef.current ||
      fbWidthRef.current !== _drawSize.x ||
      fbHeightRef.current !== _drawSize.y
    ) {
      fbTexRef.current?.dispose();
      const tex = new THREE.FramebufferTexture(_drawSize.x, _drawSize.y);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.colorSpace = THREE.NoColorSpace;
      fbTexRef.current = tex;
      fbWidthRef.current = _drawSize.x;
      fbHeightRef.current = _drawSize.y;
      uniforms.tScene.value = tex;
    }

    gl.copyFramebufferToTexture(fbTexRef.current, _fbOrigin);

    // Step 3: Composite localized wave refraction back onto the screen (undisturbed pixels unchanged!)
    gl.render(quadScene, quadCam);
  }, 1);

  return null;
}
