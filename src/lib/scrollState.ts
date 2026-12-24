/**
 * Shared mutable scroll state read inside R3F's useFrame at 60fps
 * WITHOUT triggering React re-renders on scroll.
 */
export interface ScrollState {
  /** Normalized raw scroll progress [0..1] */
  progress: number;
  /** Smoothly damped progress used by the 3D scene [0..1] */
  smoothProgress: number;
  /** Scroll velocity (signed) for subtle particle & camera lag */
  velocity: number;
  /** Computed water depth in meters [0..3850] */
  depthMeters: number;
  /** Active scene index [0..5] */
  activeScene: number;
  /** Pointer normalized coordinates [-1..1] for gentle parallax look */
  pointerX: number;
  pointerY: number;
  /** Whether prefers-reduced-motion is enabled */
  reducedMotion: boolean;
  /** Mobile viewport flag for particle density & FOV adjustments */
  isMobile: boolean;
}

export const scrollState: ScrollState = {
  progress: 0,
  smoothProgress: 0,
  velocity: 0,
  depthMeters: 0,
  activeScene: 0,
  pointerX: 0,
  pointerY: 0,
  reducedMotion: false,
  isMobile: false,
};

/**
 * Clamp helper
 */
export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Smoothstep interpolation
 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth bell weight for a scene spanning [inStart..inEnd] full -> [outStart..outEnd]
 */
export function bandWeight(
  p: number,
  inStart: number,
  inEnd: number,
  outStart: number,
  outEnd: number
): number {
  const fadeIn = inStart === inEnd ? 1 : smoothstep(inStart, inEnd, p);
  const fadeOut = outStart === outEnd ? 1 : 1 - smoothstep(outStart, outEnd, p);
  return clamp01(fadeIn * fadeOut);
}
