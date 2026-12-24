"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { bandWeight, scrollState } from "@/lib/scrollState";

/**
 * Shared lightweight instanced school of silver fish with:
 * - Corrected forward orientation (nose at +X, forked tail at -X)
 * - Velocity-aligned yaw & pitch so EVERY fish faces its exact travel direction
 * - Two natural counter-drifting strata with smooth surge, turning & buoyancy
 * - GPU vertex tail-swim undulation (single draw call)
 */
function FishSchool({ count = 42 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const opacityUniform = useMemo(() => ({ value: 0 }), []);

  const fishData = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      const dir = i % 5 === 0 ? -1 : 1; // mostly rightward school with natural counter-drifters
      arr.push({
        baseX: (Math.random() - 0.5) * 26,
        baseY: -4.2 + Math.random() * 6.6,
        baseZ: -97.5 - layer * 4.2 + (Math.random() - 0.5) * 3.5,
        dir,
        speed: 0.65 + Math.random() * 0.65,
        turnFreq: 0.55 + Math.random() * 0.55,
        surgeAmp: 0.45 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        scale: 0.17 + Math.random() * 0.17,
      });
    }
    return arr;
  }, [count]);

  // Fish silhouette oriented nose -> +X, forked tail -> -X
  const fishGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0.55, 0); // nose (+X)
    shape.quadraticCurveTo(0.12, 0.24, -0.35, 0.08);
    shape.lineTo(-0.65, 0.24); // upper tail fork (-X)
    shape.lineTo(-0.52, 0); // tail notch (-X)
    shape.lineTo(-0.65, -0.24); // lower tail fork (-X)
    shape.lineTo(-0.35, -0.08);
    shape.quadraticCurveTo(0.12, -0.24, 0.55, 0);
    return new THREE.ShapeGeometry(shape, 5);
  }, []);

  const fishMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uOpacity: opacityUniform,
        uColor: { value: new THREE.Color("#56bfd8") },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vBodyT;
        void main() {
          vec3 pos = position;
          // Nose sits at +0.55 (rigid), tail at -0.65 (smooth S-curve swim flex)
          float tailT = clamp((0.55 - pos.x) / 1.2, 0.0, 1.0);
          vBodyT = tailT;
          float phase = float(gl_InstanceID) * 1.73;
          pos.z += sin(uTime * 7.5 - tailT * 4.2 + phase) * pow(tailT, 1.6) * 0.16;
          vec4 worldPos = instanceMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vBodyT;
        void main() {
          // Subtle silver-cyan body shading darker toward the trailing edge
          vec3 col = mix(uColor * 1.15, uColor * 0.62, vBodyT);
          gl_FragColor = vec4(col, uOpacity * (0.9 - vBodyT * 0.25));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }, [timeUniform, opacityUniform]);

  useEffect(() => {
    return () => {
      fishGeo.dispose();
      fishMat.dispose();
    };
  }, [fishGeo, fishMat]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const active = bandWeight(scrollState.smoothProgress, 0.53, 0.60, 0.72, 0.79);
    meshRef.current.visible = active > 0.02;
    if (!meshRef.current.visible) return;

    const t = clock.elapsedTime * (scrollState.reducedMotion ? 0.12 : 1);
    timeUniform.value = t;
    opacityUniform.value = active * 0.58;

    const span = 28;
    const half = span * 0.5;
    // Shared subtle underwater current impulse reacting to camera descent
    const currentShift = Math.sin(t * 0.28) * 0.55;

    for (let i = 0; i < fishData.length; i++) {
      const f = fishData[i];
      // Smooth continuous travel with gentle surge acceleration & laminar current drift
      const rawX =
        f.baseX +
        t * f.speed * f.dir +
        Math.sin(t * 0.5 + f.phase) * f.surgeAmp +
        currentShift * 0.4;
      const x = ((((rawX + half) % span) + span) % span) - half;

      // Analytic horizontal velocity (exact tangent for facing orientation!)
      const vx =
        f.speed * f.dir +
        Math.cos(t * 0.5 + f.phase) * f.surgeAmp * 0.5 +
        Math.cos(t * 0.28) * 0.55 * 0.28 * 0.4;

      // Organic vertical buoyancy glide & gentle schooling arc
      const y =
        f.baseY +
        Math.sin(t * f.turnFreq + f.phase) * 0.52 +
        Math.cos(t * 0.34 + f.phase * 1.4) * 0.2;
      const vy =
        Math.cos(t * f.turnFreq + f.phase) * 0.52 * f.turnFreq -
        Math.sin(t * 0.34 + f.phase * 1.4) * 0.2 * 0.34;

      // Slight depth weave
      const z = f.baseZ + Math.sin(t * 0.42 + f.phase) * 0.55;

      dummy.position.set(x, y, z);

      // Face exact travel direction (+X vs -X) with smooth pitch into climbs/dives
      const facingRight = vx >= 0;
      const baseYaw = facingRight ? 0 : Math.PI;
      const tailYawWobble = Math.sin(t * (5.2 + f.speed * 2.4) + f.phase) * 0.14;
      const pitch = THREE.MathUtils.clamp(
        Math.atan2(vy, Math.max(Math.abs(vx), 0.2)),
        -0.42,
        0.42
      );

      dummy.rotation.set(
        Math.sin(t * f.turnFreq + f.phase) * 0.08,
        baseYaw + tailYawWobble,
        facingRight ? pitch : -pitch
      );
      dummy.scale.setScalar(f.scale * (0.72 + active * 0.28));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={meshRef} args={[fishGeo, fishMat, count]} renderOrder={3} />;
}

/**
 * Lightweight instanced underwater kelp / seagrass swaying along the lower
 * rocky edges of the sunken corridor (single draw call, realistic dark navy-teal palette).
 */
function KelpForest({ count = 26 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const opacityUniform = useMemo(() => ({ value: 0 }), []);
  const currentUniform = useMemo(() => ({ value: 0 }), []);

  const { geo, mat, matrices } = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.32, 5.2, 1, 8);
    // Anchor root at y = 0 so fronds sway strictly from their rooted base
    g.translate(0, 2.6, 0);

    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uOpacity: opacityUniform,
        uCurrent: currentUniform,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uCurrent;
        varying float vH;
        void main() {
          vec3 pos = position;
          float h = clamp(pos.y / 5.2, 0.0, 1.0);
          vH = h;
          float phase = float(gl_InstanceID) * 1.17;
          // Taper width slightly toward tip
          pos.x *= (1.0 - h * 0.72);
          // Smooth quadratic current sway + subtle ripple of trailing tips
          float bend = h * h;
          float sway =
            sin(uTime * 0.9 + phase + h * 1.8) * 0.52 +
            cos(uTime * 0.42 + phase * 0.7) * 0.34 +
            uCurrent * 0.55;
          pos.x += sway * bend;
          pos.z += sin(uTime * 0.65 + phase * 1.3 + h * 1.4) * 0.25 * bend;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vH;
        void main() {
          // Strict realistic dark navy-teal aquatic flora palette
          vec3 rootCol = vec3(0.02, 0.09, 0.13);
          vec3 tipCol  = vec3(0.08, 0.26, 0.32);
          vec3 col = mix(rootCol, tipCol, vH);
          float alpha = uOpacity * (0.78 - vH * 0.28);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const list: THREE.Matrix4[] = [];
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (6.2 + Math.random() * 8.5);
      const y = -8.6 + (Math.random() - 0.5) * 1.1;
      const z = -95.5 - Math.random() * 14.0;
      d.position.set(x, y, z);
      d.rotation.set(0, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.12);
      const s = 0.7 + Math.random() * 0.65;
      d.scale.set(s, s * (0.85 + Math.random() * 0.55), s);
      d.updateMatrix();
      list.push(d.matrix.clone());
    }

    return { geo: g, mat: m, matrices: list };
  }, [count, timeUniform, opacityUniform, currentUniform]);

  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < matrices.length; i++) {
      meshRef.current.setMatrixAt(i, matrices[i]);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat, matrices]);

  const smoothCurrentRef = useRef(0);

  useFrame(({ clock }, delta) => {
    if (!meshRef.current) return;
    const active = bandWeight(scrollState.smoothProgress, 0.52, 0.59, 0.72, 0.79);
    meshRef.current.visible = active > 0.02;
    if (!meshRef.current.visible) return;

    const dt = Math.min(delta, 0.05);
    const targetCurrent = scrollState.reducedMotion
      ? 0
      : THREE.MathUtils.clamp(scrollState.velocity * 0.45, -0.75, 0.75);
    smoothCurrentRef.current += (targetCurrent - smoothCurrentRef.current) * Math.min(1, dt * 3.0);

    timeUniform.value = clock.elapsedTime * (scrollState.reducedMotion ? 0.15 : 1);
    currentUniform.value = smoothCurrentRef.current;
    opacityUniform.value = active * 0.88;
  });

  return <instancedMesh ref={meshRef} args={[geo, mat, count]} renderOrder={2} />;
}

/**
 * Multi-layer parallax ruins — strictly starts at p = 0.52 (after whale exits at 0.49).
 */
export function RuinsLayers({ lowSpec }: { lowSpec: boolean }) {
  const [bgTex, archesTex] = useTexture([
    "/assets/scene4-ruins-bg.webp",
    "/assets/scene4-ruins-mid.webp",
  ]);

  const bgMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const archMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const groupRef = useRef<THREE.Group>(null);

  useMemo(() => {
    bgTex.colorSpace = THREE.SRGBColorSpace;
    archesTex.colorSpace = THREE.SRGBColorSpace;
  }, [bgTex, archesTex]);

  useFrame(() => {
    const p = scrollState.smoothProgress;
    const w = bandWeight(p, 0.52, 0.59, 0.72, 0.80);

    if (groupRef.current) {
      groupRef.current.visible = w > 0.01;
    }
    if (bgMatRef.current) {
      bgMatRef.current.opacity = w * 0.96;
    }
    if (archMatRef.current) {
      archMatRef.current.opacity = bandWeight(p, 0.54, 0.61, 0.69, 0.76) * 0.94;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh position={[0, -2.0, -114]} renderOrder={0}>
        <planeGeometry args={[92, 54]} />
        <meshBasicMaterial
          ref={bgMatRef}
          map={bgTex}
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      <mesh position={[0, -2.1, -99]} renderOrder={2}>
        <planeGeometry args={[60, 34]} />
        <meshBasicMaterial
          ref={archMatRef}
          map={archesTex}
          transparent
          opacity={0}
          depthWrite={false}
          fog={true}
        />
      </mesh>

      <KelpForest count={lowSpec ? 16 : 30} />
      <FishSchool count={lowSpec ? 24 : 46} />
    </group>
  );
}
