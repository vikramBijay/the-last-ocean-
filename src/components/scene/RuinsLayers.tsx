"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { bandWeight, scrollState } from "@/lib/scrollState";

/**
 * Builds a lightweight closed 3D fusiform fish BufferGeometry oriented nose (+X)
 * to forked tail (-X), dorsal (+Y), thickness (±Z) so fish hold real volume
 * from every angle instead of reading as flat 2D cutouts.
 */
function buildFishGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const bodyT: number[] = [];
  const dorsal: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ta: number,
    tb: number,
    tc: number,
    da: number,
    db: number,
    dc: number
  ) => {
    positions.push(...a, ...b, ...c);
    bodyT.push(ta, tb, tc);
    dorsal.push(da, db, dc);
  };

  // Elliptical stations: [x, halfHeightY, halfWidthZ]
  const stations: [number, number, number][] = [
    [0.56, 0.015, 0.012],  // snout
    [0.42, 0.115, 0.068],  // head
    [0.22, 0.185, 0.098],  // shoulder / widest flank
    [0.0,  0.178, 0.088],  // mid-body
    [-0.18, 0.125, 0.058], // taper
    [-0.34, 0.062, 0.028], // caudal peduncle
  ];
  const radial = 8;

  const ringPoint = (sIdx: number, rIdx: number): [number, number, number] => {
    const [x, hy, hz] = stations[sIdx];
    const ang = (rIdx / radial) * Math.PI * 2;
    return [x, Math.sin(ang) * hy, Math.cos(ang) * hz];
  };
  const stationT = (x: number) => THREE.MathUtils.clamp((0.56 - x) / 1.24, 0, 1);

  for (let s = 0; s < stations.length - 1; s++) {
    const t0 = stationT(stations[s][0]);
    const t1 = stationT(stations[s + 1][0]);
    for (let r = 0; r < radial; r++) {
      const rNext = (r + 1) % radial;
      const a = ringPoint(s, r);
      const b = ringPoint(s, rNext);
      const c = ringPoint(s + 1, rNext);
      const d = ringPoint(s + 1, r);

      const dA = Math.sin((r / radial) * Math.PI * 2) * 0.5 + 0.5;
      const dB = Math.sin((rNext / radial) * Math.PI * 2) * 0.5 + 0.5;
      pushTri(a, c, b, t0, t1, t0, dA, dB, dB);
      pushTri(a, d, c, t0, t1, t1, dA, dA, dB);
    }
  }

  // Close snout cap
  const nose: [number, number, number] = [0.60, 0.0, 0.0];
  for (let r = 0; r < radial; r++) {
    const rNext = (r + 1) % radial;
    const a = ringPoint(0, r);
    const b = ringPoint(0, rNext);
    const dA = Math.sin((r / radial) * Math.PI * 2) * 0.5 + 0.5;
    const dB = Math.sin((rNext / radial) * Math.PI * 2) * 0.5 + 0.5;
    pushTri(nose, b, a, 0, 0.03, 0.03, 0.5, dB, dA);
  }

  // Forked tail fin (-X)
  const tailRootTop: [number, number, number] = [-0.33, 0.055, 0.0];
  const tailRootMid: [number, number, number] = [-0.34, 0.0, 0.0];
  const tailRootBot: [number, number, number] = [-0.33, -0.055, 0.0];
  const tailTipTop: [number, number, number] = [-0.68, 0.22, 0.0];
  const tailNotch: [number, number, number] = [-0.52, 0.0, 0.0];
  const tailTipBot: [number, number, number] = [-0.68, -0.22, 0.0];
  pushTri(tailRootTop, tailNotch, tailTipTop, 0.72, 0.87, 1.0, 0.78, 0.5, 0.92);
  pushTri(tailRootTop, tailRootMid, tailNotch, 0.72, 0.73, 0.87, 0.78, 0.5, 0.5);
  pushTri(tailRootMid, tailTipBot, tailNotch, 0.73, 1.0, 0.87, 0.5, 0.08, 0.5);
  pushTri(tailRootMid, tailRootBot, tailTipBot, 0.73, 0.72, 1.0, 0.5, 0.22, 0.08);

  // Dorsal fin (+Y)
  pushTri(
    [0.14, 0.16, 0.0],
    [-0.18, 0.11, 0.0],
    [-0.08, 0.30, 0.0],
    0.34,
    0.60,
    0.52,
    0.92,
    0.85,
    1.0
  );

  // Subtle paired pectoral fins (±Z)
  pushTri(
    [0.19, -0.03, 0.082],
    [0.02, -0.07, 0.072],
    [-0.02, -0.10, 0.175],
    0.30,
    0.44,
    0.47,
    0.42,
    0.34,
    0.26
  );
  pushTri(
    [0.19, -0.03, -0.082],
    [-0.02, -0.10, -0.175],
    [0.02, -0.07, -0.072],
    0.30,
    0.47,
    0.44,
    0.42,
    0.26,
    0.34
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aBodyT", new THREE.Float32BufferAttribute(bodyT, 1));
  geo.setAttribute("aDorsal", new THREE.Float32BufferAttribute(dorsal, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solid, realistic 3D instanced school of silver pelagic fish with:
 * - Closed 3D fusiform body, dorsal/pectoral fins & forked tail
 * - Full opacity (1.0) during Scene 4 with depthWrite enabled so nothing bleeds through
 * - Natural countershading (slate-navy dorsal, cool silver flanks, pale belly)
 * - Overhead directional underwater lighting & distance fog depth integration
 * - Existing velocity-aligned swimming animation & GPU tail undulation preserved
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
        baseZ: -96.5 - layer * 4.4 + (Math.random() - 0.5) * 3.2,
        dir,
        speed: 0.65 + Math.random() * 0.65,
        turnFreq: 0.55 + Math.random() * 0.55,
        surgeAmp: 0.45 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        scale: 0.22 + Math.random() * 0.19,
      });
    }
    return arr;
  }, [count]);

  const fishGeo = useMemo(() => buildFishGeometry(), []);

  const fishMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform,
        uOpacity: opacityUniform,
      },
      vertexShader: /* glsl */ `
        attribute float aBodyT;
        attribute float aDorsal;
        uniform float uTime;
        varying float vBodyT;
        varying float vDorsal;
        varying float vShade;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vec3 pos = position;
          vec3 nrm = normal;
          float tailT = aBodyT;
          float phase = float(gl_InstanceID) * 1.73;

          // Smooth S-curve lateral tail-swim flex (rigid snout -> sweeping forked tail)
          float flex = pow(tailT, 1.55) * 0.16;
          float waveArg = uTime * 7.5 - tailT * 4.2 + phase;
          pos.z += sin(waveArg) * flex;

          // Tilt normal gently with swim curvature so overhead light rolls across the scales
          float bendSlope = cos(waveArg) * (-4.2) * flex * 0.22;
          nrm = normalize(vec3(nrm.x - nrm.z * bendSlope, nrm.y, nrm.z));

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vec3 wNrm = (modelMatrix * instanceMatrix * vec4(nrm, 0.0)).xyz;

          vBodyT = tailT;
          vDorsal = aDorsal;
          vShade = 0.88 + 0.24 * fract(sin(float(gl_InstanceID) * 43.17) * 43758.5453);
          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(wNrm);

          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vBodyT;
        varying float vDorsal;
        varying float vShade;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Cool overhead underwater sunlight filtering down into the ruins corridor
          vec3 sunDir = normalize(vec3(0.14, 0.90, 0.40));
          float diffTop = clamp(dot(N, sunDir) * 0.5 + 0.5, 0.0, 1.0);
          float directSun = max(dot(N, sunDir), 0.0);

          // Subtle wet-scale specular sheen (restrained — never plastic or glowing)
          vec3 halfV = normalize(sunDir + V);
          float spec = pow(max(dot(N, halfV), 0.0), 22.0);

          // Soft rim silhouette so dark dorsal backs still separate cleanly from ruins
          float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 2.8);

          // Natural pelagic countershading: dark blue-slate back -> silver flank -> pale belly
          vec3 dorsalCol = vec3(0.065, 0.145, 0.215);
          vec3 flankCol  = vec3(0.32, 0.48, 0.58);
          vec3 bellyCol  = vec3(0.50, 0.62, 0.68);

          vec3 baseCol = mix(bellyCol, flankCol, smoothstep(0.18, 0.62, vDorsal));
          baseCol = mix(baseCol, dorsalCol, smoothstep(0.58, 0.94, vDorsal));
          baseCol = mix(baseCol, dorsalCol * 0.78, smoothstep(0.65, 1.0, vBodyT));
          baseCol *= vShade;

          vec3 lit = baseCol * (0.48 + diffTop * 0.54 + directSun * 0.22);
          lit += vec3(0.66, 0.80, 0.88) * spec * 0.24;
          lit += vec3(0.28, 0.50, 0.62) * fresnel * 0.18;

          // Subtle distance haze grounds deeper fish strata inside the sunken city
          float depthFog = (1.0 - smoothstep(-112.0, -94.0, vWorldPos.z)) * 0.52;
          vec3 waterFog = vec3(0.015, 0.088, 0.135);
          vec3 col = mix(lit, waterFog, depthFog);

          gl_FragColor = vec4(col, clamp(uOpacity, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: true,
      depthTest: true,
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
    // Fully solid (1.0) during Scene 4; smooth fade only at scene entry/exit
    opacityUniform.value = Math.min(1, active * 1.12);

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
      dummy.scale.setScalar(f.scale * (0.78 + active * 0.22));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={meshRef} args={[fishGeo, fishMat, count]} renderOrder={3} />;
}

/**
 * Lightweight procedural weathered 3D stone pillars framing the outer flanks
 * of the sunken corridor for genuine parallax & structural depth (zero extra textures).
 */
function CorridorPillars() {
  const groupRef = useRef<THREE.Group>(null);

  const pillars = useMemo(
    () => [
      { pos: [-11.8, -5.0, -93.0] as [number, number, number], h: 10.2, r: 0.78, rotY: 0.35, tiltZ: 0.04 },
      { pos: [-14.8, -5.6, -98.5] as [number, number, number], h: 8.6,  r: 0.72, rotY: 1.15, tiltZ: -0.06 },
      { pos: [-12.4, -6.2, -104.5] as [number, number, number], h: 7.4, r: 0.68, rotY: 2.1,  tiltZ: 0.03 },
      { pos: [12.0, -5.1, -93.5] as [number, number, number],  h: 9.8,  r: 0.76, rotY: 0.85, tiltZ: -0.04 },
      { pos: [15.2, -5.8, -99.0] as [number, number, number],  h: 8.2,  r: 0.70, rotY: 1.75, tiltZ: 0.05 },
      { pos: [12.8, -6.3, -105.0] as [number, number, number], h: 7.0,  r: 0.66, rotY: 2.65, tiltZ: -0.03 },
    ],
    []
  );

  const { shaftGeo, plinthGeo, shaftMat, plinthMat } = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.84, 1.0, 1.0, 12, 8);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      // Subtle weathered fluting + chipped ancient stone irregularity
      const flute = 1.0 + Math.cos(ang * 8.0) * 0.045;
      const chip = 1.0 + Math.sin(y * 11.0 + ang * 3.0) * 0.035;
      const breakTop = y > 0.44 ? Math.sin(ang * 2.0 + 0.8) * 0.06 : 0;
      pos.setXYZ(i, x * flute * chip, y + breakTop, z * flute * chip);
    }
    g.computeVertexNormals();

    const pGeo = new THREE.BoxGeometry(2.35, 0.7, 2.35);
    const sMat = new THREE.MeshStandardMaterial({
      color: "#3f5561",
      roughness: 0.94,
      metalness: 0.04,
      transparent: true,
      opacity: 0,
      depthWrite: true,
      fog: true,
    });
    const pMat = new THREE.MeshStandardMaterial({
      color: "#2f434e",
      roughness: 0.96,
      metalness: 0.02,
      transparent: true,
      opacity: 0,
      depthWrite: true,
      fog: true,
    });

    return { shaftGeo: g, plinthGeo: pGeo, shaftMat: sMat, plinthMat: pMat };
  }, []);

  useEffect(() => {
    return () => {
      shaftGeo.dispose();
      plinthGeo.dispose();
      shaftMat.dispose();
      plinthMat.dispose();
    };
  }, [shaftGeo, plinthGeo, shaftMat, plinthMat]);

  useFrame(() => {
    if (!groupRef.current) return;
    const w = bandWeight(scrollState.smoothProgress, 0.53, 0.60, 0.70, 0.77);
    groupRef.current.visible = w > 0.01;
    const op = Math.min(1, w * 1.04);
    shaftMat.opacity = op;
    plinthMat.opacity = op;
  });

  return (
    <group ref={groupRef} visible={false}>
      {pillars.map((p, idx) => (
        <group key={idx} position={p.pos} rotation={[0, p.rotY, p.tiltZ]}>
          <mesh
            geometry={shaftGeo}
            material={shaftMat}
            scale={[p.r, p.h, p.r]}
            renderOrder={2}
          />
          <mesh
            geometry={plinthGeo}
            material={plinthMat}
            position={[0, -p.h * 0.5, 0]}
            scale={[p.r, 1, p.r]}
            renderOrder={2}
          />
        </group>
      ))}
    </group>
  );
}

/**
 * Subtle multi-plane drifting deep-water mist separating foreground arches,
 * midground pillars & fish strata from the distant sunken citadel.
 */
function RuinsMistLayers() {
  const matRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);

  const layers = useMemo(
    () => [
      { z: -110.5, y: -3.0, size: [74, 34] as [number, number], speed: 0.035, opacity: 0.14, seed: 1.4, order: 1 },
      { z: -102.5, y: -3.8, size: [64, 28] as [number, number], speed: -0.028, opacity: 0.12, seed: 3.7, order: 2 },
      { z: -95.8,  y: -6.2, size: [54, 18] as [number, number], speed: 0.042, opacity: 0.11, seed: 6.2, order: 3 },
    ],
    []
  );

  const uniforms = useMemo(
    () =>
      layers.map((l) => ({
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uSeed: { value: l.seed },
        uSpeed: { value: l.speed },
      })),
    [layers]
  );

  const vert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const frag = /* glsl */ `
    uniform float uTime;
    uniform float uOpacity;
    uniform float uSeed;
    uniform float uSpeed;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      vec2 uv = vUv;
      float n1 = noise(uv * vec2(3.6, 2.2) + vec2(uTime * uSpeed + uSeed, uTime * 0.012));
      float n2 = noise(uv * vec2(7.2, 4.4) - vec2(uTime * uSpeed * 0.7 - uSeed, uTime * 0.018));
      float mist = smoothstep(0.24, 0.88, n1 * 0.65 + n2 * 0.35);

      float vFade = smoothstep(0.0, 0.34, uv.y) * (1.0 - smoothstep(0.58, 1.0, uv.y));
      float hFade = smoothstep(0.0, 0.18, uv.x) * (1.0 - smoothstep(0.82, 1.0, uv.x));

      vec3 col = mix(vec3(0.015, 0.085, 0.135), vec3(0.06, 0.22, 0.30), mist * uv.y);
      float alpha = mist * vFade * hFade * uOpacity;
      if (alpha < 0.002) discard;
      gl_FragColor = vec4(col, alpha);
    }
  `;

  useFrame(({ clock }) => {
    const active = bandWeight(scrollState.smoothProgress, 0.52, 0.59, 0.72, 0.80);
    const t = clock.elapsedTime * (scrollState.reducedMotion ? 0.1 : 1);
    for (let i = 0; i < layers.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      mat.uniforms.uTime.value = t;
      mat.uniforms.uOpacity.value = active * layers[i].opacity;
    }
  });

  return (
    <group>
      {layers.map((l, i) => (
        <mesh key={i} position={[0, l.y, l.z]} renderOrder={l.order}>
          <planeGeometry args={l.size} />
          <shaderMaterial
            ref={(el) => {
              matRefs.current[i] = el;
            }}
            vertexShader={vert}
            fragmentShader={frag}
            uniforms={uniforms[i]}
            transparent
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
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
    const g = new THREE.PlaneGeometry(0.38, 4.8, 1, 8);
    // Anchor root at y = 0 so fronds sway strictly from their rooted base
    g.translate(0, 2.4, 0);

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
          float h = clamp(pos.y / 4.8, 0.0, 1.0);
          vH = h;
          float phase = float(gl_InstanceID) * 1.17;
          // Natural ribbon taper toward frond tip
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
          // Grounded dark navy-olive aquatic flora with soft upper light catch
          vec3 rootCol = vec3(0.015, 0.068, 0.095);
          vec3 tipCol  = vec3(0.065, 0.215, 0.255);
          vec3 col = mix(rootCol, tipCol, vH);
          float alpha = uOpacity * (0.94 - vH * 0.24);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

    const list: THREE.Matrix4[] = [];
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      // Anchored outward along lower rocky flanks so blades frame rather than streak across foreground arches
      const x = side * (8.4 + Math.random() * 8.2);
      const y = -9.2 + (Math.random() - 0.5) * 1.0;
      const z = -96.5 - Math.random() * 13.5;
      d.position.set(x, y, z);
      d.rotation.set(0, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.12);
      const s = 0.72 + Math.random() * 0.6;
      d.scale.set(s, s * (0.8 + Math.random() * 0.5), s);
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
    opacityUniform.value = Math.min(1, active * 0.96);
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

      <RuinsMistLayers />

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

      <CorridorPillars />
      <KelpForest count={lowSpec ? 16 : 30} />
      <FishSchool count={lowSpec ? 24 : 46} />
    </group>
  );
}
