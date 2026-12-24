"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { bandWeight, scrollState } from "@/lib/scrollState";

interface JellySpec {
  pos: [number, number, number];
  size: number;
  phase: number;
  color: string;
  baseOpacity: number;
  speed: number;
  rotZ: number;
}

const JELLIES: JellySpec[] = [
  { pos: [2.1, -3.1, -125.5], size: 7.4, phase: 0.2, color: "#d8f6ff", baseOpacity: 0.96, speed: 0.55, rotZ: -0.06 },
  { pos: [-4.4, -1.6, -130.5], size: 5.0, phase: 2.1, color: "#7dd3fc", baseOpacity: 0.68, speed: 0.42, rotZ: 0.1 },
  { pos: [-0.2, -4.6, -133.5], size: 3.6, phase: 3.7, color: "#38bdf8", baseOpacity: 0.48, speed: 0.36, rotZ: -0.08 },
  { pos: [5.4, -5.2, -121.5], size: 4.2, phase: 5.0, color: "#67e8f9", baseOpacity: 0.55, speed: 0.5, rotZ: 0.12 },
];

/**
 * Scene 5 — The Abyss:
 * Oversized basalt canyon trench + multi-depth photorealistic ice-cyan jellyfish.
 * ZERO dynamic pointLights for fast 4GB integrated GPU performance.
 */
export function AbyssCreatures() {
  const [trenchTex, jellyTex] = useTexture([
    "/assets/scene5-abyss-trench.webp",
    "/assets/scene5-jellyfish.webp",
  ]);

  const groupRef = useRef<THREE.Group>(null);
  const trenchMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const jellyRefs = useRef<(THREE.Mesh | null)[]>([]);
  const jellyMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  useMemo(() => {
    trenchTex.colorSpace = THREE.SRGBColorSpace;
    jellyTex.colorSpace = THREE.SRGBColorSpace;
  }, [trenchTex, jellyTex]);

  useFrame(({ clock }) => {
    const p = scrollState.smoothProgress;
    const w = bandWeight(p, 0.72, 0.79, 0.87, 0.93);
    if (groupRef.current) groupRef.current.visible = w > 0.01;
    if (w <= 0.01) return;

    const t = clock.elapsedTime * (scrollState.reducedMotion ? 0.1 : 1);
    if (trenchMatRef.current) {
      trenchMatRef.current.opacity = w * 0.98;
    }

    for (let i = 0; i < JELLIES.length; i++) {
      const spec = JELLIES[i];
      const mesh = jellyRefs.current[i];
      const mat = jellyMatRefs.current[i];
      if (!mesh || !mat) continue;

      const pulse = Math.sin(t * 1.4 + spec.phase);
      mat.opacity = w * spec.baseOpacity * (0.86 + pulse * 0.14);

      mesh.position.y = spec.pos[1] + Math.sin(t * spec.speed + spec.phase) * 0.42;
      mesh.position.x = spec.pos[0] + Math.cos(t * spec.speed * 0.6 + spec.phase) * 0.22;
      mesh.rotation.z = spec.rotZ + Math.sin(t * 0.35 + spec.phase) * 0.04;
      mesh.scale.set(1.0 + pulse * 0.03, 1.0 - pulse * 0.024, 1);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh position={[0, -3.2, -135]} renderOrder={1}>
        <planeGeometry args={[86, 48]} />
        <meshBasicMaterial
          ref={trenchMatRef}
          map={trenchTex}
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      {JELLIES.map((spec, i) => (
        <mesh
          key={i}
          ref={(el) => {
            jellyRefs.current[i] = el;
          }}
          position={spec.pos}
          renderOrder={4 + i}
        >
          <planeGeometry args={[spec.size, spec.size]} />
          <meshBasicMaterial
            ref={(el) => {
              jellyMatRefs.current[i] = el;
            }}
            map={jellyTex}
            color={spec.color}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}
