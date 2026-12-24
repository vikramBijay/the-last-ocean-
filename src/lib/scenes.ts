import * as THREE from "three";

export interface SceneChapter {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  depthRange: string;
  start: number;
  end: number;
}

export const SCENE_CHAPTERS: SceneChapter[] = [
  {
    id: "beginning",
    index: "01",
    title: "THE BEGINNING",
    subtitle: "Where sunlight breaks into silence",
    depthRange: "0 m",
    start: 0,
    end: 0.16,
  },
  {
    id: "deep",
    index: "02",
    title: "INTO THE DEEP",
    subtitle: "Beyond the reach of the surface world",
    depthRange: "180 m",
    start: 0.16,
    end: 0.31,
  },
  {
    id: "giants",
    index: "03",
    title: "THE GIANTS",
    subtitle: "A silhouette larger than memory drifts past",
    depthRange: "620 m",
    start: 0.31,
    end: 0.54,
  },
  {
    id: "civilization",
    index: "04",
    title: "LOST CIVILIZATION",
    subtitle: "Stone arches reclaimed by tide and centuries",
    depthRange: "1,480 m",
    start: 0.54,
    end: 0.74,
  },
  {
    id: "abyss",
    index: "05",
    title: "THE ABYSS",
    subtitle: "Life writes its own light in absolute dark",
    depthRange: "3,420 m",
    start: 0.74,
    end: 0.89,
  },
  {
    id: "reveal",
    index: "06",
    title: "FINAL REVEAL",
    subtitle: "The ocean is still full of secrets.",
    depthRange: "3,850 m",
    start: 0.89,
    end: 1.0,
  },
];

/**
 * Total vertical scroll track height in vh units.
 * Generous distance gives the whale glide & ruins fly-through cinema pacing.
 */
export const SCROLL_TRACK_VH = 760;

/**
 * Depth mapping curve (meters) for normalized progress [0..1]
 */
export function progressToDepth(p: number): number {
  const stops: [number, number][] = [
    [0.0, 0],
    [0.08, 4],
    [0.16, 45],
    [0.31, 380],
    [0.54, 920],
    [0.74, 1940],
    [0.89, 3680],
    [1.0, 3850],
  ];
  if (p <= 0) return 0;
  if (p >= 1) return 3850;
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, d0] = stops[i];
    const [p1, d1] = stops[i + 1];
    if (p >= p0 && p <= p1) {
      const t = (p - p0) / (p1 - p0);
      const eased = t * t * (3 - 2 * t);
      return d0 + (d1 - d0) * eased;
    }
  }
  return 0;
}

/**
 * Continuous 3D camera path across all 6 scenes.
 * Coordinate zones along -Z:
 *   Scene 1 (Surface):     z =   4  →  -8
 *   Scene 2 (Into Deep):   z =  -8  → -28
 *   Scene 3 (The Giants):  z = -28  → -52 (with lateral track following whale)
 *   Scene 4 (Lost Ruins):  z = -52  → -88 (drifting straight through arches)
 *   Scene 5 (The Abyss):   z = -88  → -120 (narrow trench between jellyfish)
 *   Scene 6 (Final Reveal):z = -120 → -148 (wide-angle horizon pull-back)
 */
export const CAMERA_POSITION_CURVE = new THREE.CatmullRomCurve3(
  [
    // Scene 1: just under surface looking slightly up at Snell's window
    new THREE.Vector3(0, 1.35, 6),
    new THREE.Vector3(0, 0.35, -2),
    // Scene 2: plunging downward into open pelagic twilight
    new THREE.Vector3(0.4, -1.6, -15),
    new THREE.Vector3(-0.3, -2.1, -28),
    // Scene 3: tracking the massive humpback whale gliding right -> left
    new THREE.Vector3(3.2, -1.4, -39),
    new THREE.Vector3(0.2, -0.9, -45),
    new THREE.Vector3(-2.8, -1.5, -52),
    // Scene 4: gliding into sunken city ruins corridor
    new THREE.Vector3(-0.4, -2.2, -64),
    new THREE.Vector3(0.3, -1.8, -77),
    new THREE.Vector3(0.0, -2.4, -89),
    // Scene 5: sinking into the narrow pitch-dark abyssal canyon
    new THREE.Vector3(0.5, -3.2, -102),
    new THREE.Vector3(-0.4, -3.4, -116),
    // Scene 6: pulling gently into the serene wide final vista
    new THREE.Vector3(0.0, -2.8, -132),
    new THREE.Vector3(0.0, -2.4, -142),
  ],
  false,
  "catmullrom",
  0.45
);

export const CAMERA_TARGET_CURVE = new THREE.CatmullRomCurve3(
  [
    // Scene 1: tilted up toward the refracting surface
    new THREE.Vector3(0, 3.6, -12),
    new THREE.Vector3(0, 0.4, -20),
    // Scene 2: pitching downward into darkness
    new THREE.Vector3(0, -2.4, -32),
    new THREE.Vector3(0.5, -1.8, -42),
    // Scene 3: locking onto the whale moving right -> center -> left
    new THREE.Vector3(4.5, -1.2, -52),
    new THREE.Vector3(0.0, -1.1, -55),
    new THREE.Vector3(-4.2, -1.5, -58),
    // Scene 4: aiming deep through the ancient stone archways
    new THREE.Vector3(0, -2.0, -82),
    new THREE.Vector3(0.2, -1.6, -94),
    new THREE.Vector3(0, -2.6, -106),
    // Scene 5: drifting past bioluminescent jellyfish
    new THREE.Vector3(-0.3, -3.3, -118),
    new THREE.Vector3(0.2, -3.1, -132),
    // Scene 6: straight wide documentary horizon
    new THREE.Vector3(0, -2.1, -158),
    new THREE.Vector3(0, -1.9, -168),
  ],
  false,
  "catmullrom",
  0.45
);

/**
 * Water palette & fog density stops (strict realistic navy + cyan documentary palette)
 */
export interface DepthAtmosphereStop {
  p: number;
  bg: string;
  fog: string;
  fogDensity: number;
  rayColor: string;
  rayOpacity: number;
}

export const ATMOSPHERE_STOPS: DepthAtmosphereStop[] = [
  { p: 0.0,  bg: "#042032", fog: "#042032", fogDensity: 0.015, rayColor: "#89ebff", rayOpacity: 0.56 },
  { p: 0.16, bg: "#031628", fog: "#031324", fogDensity: 0.022, rayColor: "#38bdf8", rayOpacity: 0.44 },
  { p: 0.31, bg: "#020e1c", fog: "#020c18", fogDensity: 0.013, rayColor: "#38bdf8", rayOpacity: 0.48 },
  { p: 0.44, bg: "#021122", fog: "#020f1e", fogDensity: 0.012, rayColor: "#4ae8ff", rayOpacity: 0.54 },
  { p: 0.56, bg: "#021220", fog: "#02111d", fogDensity: 0.018, rayColor: "#2dd4e6", rayOpacity: 0.44 },
  { p: 0.76, bg: "#010409", fog: "#010308", fogDensity: 0.026, rayColor: "#0e7490", rayOpacity: 0.14 },
  { p: 0.89, bg: "#010711", fog: "#010710", fogDensity: 0.020, rayColor: "#22d3ee", rayOpacity: 0.28 },
  { p: 1.0,  bg: "#031325", fog: "#031222", fogDensity: 0.016, rayColor: "#67e8f9", rayOpacity: 0.46 },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function sampleAtmosphere(
  p: number,
  outBg: THREE.Color,
  outFog: THREE.Color,
  outRay: THREE.Color
): { fogDensity: number; rayOpacity: number } {
  const clamped = Math.max(0, Math.min(1, p));
  for (let i = 0; i < ATMOSPHERE_STOPS.length - 1; i++) {
    const a = ATMOSPHERE_STOPS[i];
    const b = ATMOSPHERE_STOPS[i + 1];
    if (clamped >= a.p && clamped <= b.p) {
      const t = (clamped - a.p) / (b.p - a.p);
      const s = t * t * (3 - 2 * t);
      outBg.copy(_cA.set(a.bg)).lerp(_cB.set(b.bg), s);
      outFog.copy(_cA.set(a.fog)).lerp(_cB.set(b.fog), s);
      outRay.copy(_cA.set(a.rayColor)).lerp(_cB.set(b.rayColor), s);
      return {
        fogDensity: a.fogDensity + (b.fogDensity - a.fogDensity) * s,
        rayOpacity: a.rayOpacity + (b.rayOpacity - a.rayOpacity) * s,
      };
    }
  }
  const last = ATMOSPHERE_STOPS[ATMOSPHERE_STOPS.length - 1];
  outBg.set(last.bg);
  outFog.set(last.fog);
  outRay.set(last.rayColor);
  return { fogDensity: last.fogDensity, rayOpacity: last.rayOpacity };
}
