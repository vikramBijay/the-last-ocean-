"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CAMERA_POSITION_CURVE,
  CAMERA_TARGET_CURVE,
  sampleAtmosphere,
} from "@/lib/scenes";
import { scrollState } from "@/lib/scrollState";
import { OceanSurface } from "./OceanSurface";
import { GodRays } from "./GodRays";
import { Particles } from "./Particles";
import { Whale } from "./Whale";
import { Shark } from "./Shark";
import { RuinsLayers } from "./RuinsLayers";
import { AbyssCreatures } from "./AbyssCreatures";
import { SceneBackdrops } from "./SceneBackdrops";
import { WaterRipples } from "./WaterRipples";

const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _bg = new THREE.Color("#042032");
const _fog = new THREE.Color("#042032");
const _ray = new THREE.Color("#89ebff");

function CameraRig({ isMobile }: { isMobile: boolean }) {
  const { camera, scene } = useThree();
  const fogRef = useRef<THREE.FogExp2 | null>(null);

  useEffect(() => {
    const f = new THREE.FogExp2("#042032", 0.015);
    scene.fog = f;
    fogRef.current = f;
    scene.background = new THREE.Color("#042032");
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = scrollState.reducedMotion ? 1.0 : Math.min(1, dt * 7.5);
    const rawTarget = Number.isFinite(scrollState.progress)
      ? Math.max(0, Math.min(1, scrollState.progress))
      : 0;
    const prevSmooth = Number.isFinite(scrollState.smoothProgress)
      ? scrollState.smoothProgress
      : rawTarget;
    scrollState.smoothProgress = Math.max(
      0,
      Math.min(1, prevSmooth + (rawTarget - prevSmooth) * damp)
    );

    const p = scrollState.smoothProgress;

    CAMERA_POSITION_CURVE.getPointAt(p, _pos);
    CAMERA_TARGET_CURVE.getPointAt(p, _target);

    if (!scrollState.reducedMotion) {
      const t = clock.elapsedTime;
      _pos.x += Math.sin(t * 0.28) * 0.14 + scrollState.pointerX * 0.45;
      _pos.y += Math.cos(t * 0.22) * 0.1 - scrollState.pointerY * 0.28;
      _target.x += scrollState.pointerX * 0.65;
      _target.y -= scrollState.pointerY * 0.35;
    }

    camera.position.copy(_pos);
    camera.lookAt(_target);

    const pCam = camera as THREE.PerspectiveCamera;
    const desiredFov = isMobile ? 64 : 50;
    if (Math.abs(pCam.fov - desiredFov) > 0.1) {
      pCam.fov = desiredFov;
      pCam.updateProjectionMatrix();
    }

    const { fogDensity } = sampleAtmosphere(p, _bg, _fog, _ray);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_bg);
    }
    if (fogRef.current) {
      fogRef.current.color.copy(_fog);
      fogRef.current.density = fogDensity;
    }
  });

  return null;
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    const raf = requestAnimationFrame(() => onReady());
    return () => cancelAnimationFrame(raf);
  }, [onReady]);
  return null;
}

export function OceanCanvas({
  isMobile,
  lowSpec,
  onReady,
}: {
  isMobile: boolean;
  lowSpec: boolean;
  onReady: () => void;
}) {
  const [contextLost, setContextLost] = useState(false);

  if (contextLost) {
    return (
      <div
        className="fixed inset-0 z-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/assets/scene1-surface.webp')" }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className="fixed inset-0 z-0" aria-hidden="true">
      <Canvas
        dpr={lowSpec ? 1 : [1, 1.5]}
        camera={{ fov: isMobile ? 64 : 50, near: 0.1, far: 260, position: [0, 1.35, 6] }}
        gl={{
          antialias: !lowSpec,
          powerPreference: "default",
          alpha: false,
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
      >
        {/* Natural cool daylight + deep ocean shadow fill so real charcoal/ivory whale colors read true */}
        <hemisphereLight args={["#b8d2dc", "#0d1b26", 0.92]} />
        <directionalLight position={[4, 18, 6]} intensity={1.25} color="#dcecf2" />

        <CameraRig isMobile={isMobile} />

        <Suspense fallback={null}>
          <SceneBackdrops />
          <OceanSurface />
          <GodRays />
          <Particles lowSpec={lowSpec} />
          <Shark />
          <Whale />
          <RuinsLayers lowSpec={lowSpec} />
          <AbyssCreatures />
          <WaterRipples />
          <ReadySignal onReady={onReady} />
        </Suspense>
      </Canvas>
    </div>
  );
}
