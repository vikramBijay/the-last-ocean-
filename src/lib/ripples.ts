import * as THREE from "three";

export const MAX_RIPPLES = 6;
export const RIPPLE_DURATION = 3.2; // realistic calm-water dissipation time (seconds)

export interface RippleSlot {
  /** Normalized screen UV origin (x: 0 left -> 1 right, y: 0 bottom -> 1 top) */
  x: number;
  y: number;
  /** Elapsed ripple age in seconds */
  age: number;
  /** Initial impulse strength [0..1] */
  strength: number;
  /** Subtle seed for organic non-uniform crest wobble */
  seed: number;
  /** Active flag */
  active: boolean;
}

/**
 * Shared fixed ring buffer so clicks/taps deform BOTH the live 3D OceanSurface
 * shader AND the physical screen-space water refraction pass across all 6 scenes.
 * Zero React re-renders, zero GC churn.
 */
export const rippleState = {
  slots: Array.from({ length: MAX_RIPPLES }, (): RippleSlot => ({
    x: 0.5,
    y: 0.5,
    age: 0,
    strength: 0,
    seed: 0,
    active: false,
  })),
  nextIndex: 0,
  anyActive: false,
  /** Pre-allocated vec4 array ready to upload to GLSL uniforms: (x, y, age, strength) */
  uniforms: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0.5, 0.5, 999, 0)),
  seeds: new Float32Array(MAX_RIPPLES),
};

type RippleListener = () => void;
const listeners = new Set<RippleListener>();

export function subscribeRippleStart(cb: RippleListener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function spawnRipple(uvX: number, uvY: number, strength = 1.0) {
  const idx = rippleState.nextIndex;
  const s = rippleState.slots[idx];
  s.x = uvX;
  s.y = uvY;
  s.age = 0;
  s.strength = strength;
  s.seed = Math.random() * 6.28318;
  s.active = true;
  rippleState.nextIndex = (idx + 1) % MAX_RIPPLES;
  rippleState.anyActive = true;
  listeners.forEach((cb) => cb());
}

export function stepRipples(dt: number): boolean {
  let active = false;
  for (let i = 0; i < MAX_RIPPLES; i++) {
    const s = rippleState.slots[i];
    if (!s.active) {
      rippleState.uniforms[i].set(s.x, s.y, 999, 0);
      continue;
    }
    s.age += dt;
    if (s.age >= RIPPLE_DURATION) {
      s.active = false;
      s.strength = 0;
      rippleState.uniforms[i].set(s.x, s.y, 999, 0);
    } else {
      rippleState.uniforms[i].set(s.x, s.y, s.age, s.strength);
      rippleState.seeds[i] = s.seed;
      active = true;
    }
  }
  rippleState.anyActive = active;
  return active;
}
