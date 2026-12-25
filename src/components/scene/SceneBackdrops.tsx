"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { bandWeight, scrollState } from "@/lib/scrollState";

/**
 * Oversized AI-generated documentary plates placed along true 3D Z-depth.
 * Generous sizing guarantees zero vertical edge slivers on desktop, ultrawide, or mobile.
 */
export function SceneBackdrops() {
  const [surfaceTex, deepTex, pelagicTex, finalTex] = useTexture([
    "/assets/scene1-surface.webp",
    "/assets/scene2-deep.webp",
    "/assets/scene3-pelagic.webp",
    "/assets/scene6-final-vista.webp",
  ]);

  const s1Ref = useRef<THREE.MeshBasicMaterial>(null);
  const s2Ref = useRef<THREE.MeshBasicMaterial>(null);
  const s3Ref = useRef<THREE.MeshBasicMaterial>(null);
  const s6Ref = useRef<THREE.MeshBasicMaterial>(null);

  useMemo(() => {
    [surfaceTex, deepTex, pelagicTex, finalTex].forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
    });
  }, [surfaceTex, deepTex, pelagicTex, finalTex]);

  useFrame(() => {
    const p = scrollState.smoothProgress;
    if (s1Ref.current) s1Ref.current.opacity = bandWeight(p, 0, 0, 0.14, 0.27) * 0.96;
    if (s2Ref.current) s2Ref.current.opacity = bandWeight(p, 0.08, 0.18, 0.28, 0.38) * 0.94;
    if (s3Ref.current) s3Ref.current.opacity = bandWeight(p, 0.24, 0.32, 0.47, 0.54) * 0.96;
    if (s6Ref.current) s6Ref.current.opacity = bandWeight(p, 0.83, 0.91, 1.0, 1.0) * 0.98;
  });

  return (
    <group>
      <mesh position={[0, 3.8, -28]} renderOrder={-2}>
        <planeGeometry args={[104, 62]} />
        <meshBasicMaterial ref={s1Ref} map={surfaceTex} color="#c4d9e8" transparent opacity={1} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, -2.0, -54]} renderOrder={-2}>
        <planeGeometry args={[112, 66]} />
        <meshBasicMaterial ref={s2Ref} map={deepTex} transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, -1.2, -96]} renderOrder={-2}>
        <planeGeometry args={[144, 84]} />
        <meshBasicMaterial ref={s3Ref} map={pelagicTex} transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, -2.0, -172]} renderOrder={-2}>
        <planeGeometry args={[96, 56]} />
        <meshBasicMaterial ref={s6Ref} map={finalTex} transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
    </group>
  );
}
