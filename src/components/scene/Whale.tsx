"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bandWeight, clamp01, scrollState } from "@/lib/scrollState";

/**
 * Realistic Megaptera novaeangliae (humpback whale) 512x512 procedural textures:
 * - Natural deep charcoal-slate dorsal back (#1a2229 -> #2c3842)
 * - Mottled cool steel-gray flanks with authentic pale scars & subtle barnacles
 * - Pale weathered ivory-gray ventral belly (#b6c2ca)
 * - Crisp deep-shadowed parallel longitudinal ventral throat pleats
 * - Curved mouth crease and dark recessed eye with soft orbital fold
 * Strictly REAL documentary whale colors — NO neon cyan wash!
 */
function createWhaleTextures() {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Base dorsal-to-ventral gradient (v=0/1 dorsal top, v=0.5 ventral belly)
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const distFromBelly = Math.min(1, Math.abs(v - 0.5) * 2.05);
    const s = distFromBelly * distFromBelly * (3 - 2 * distFromBelly);

    // Charcoal-slate back (#222c34) -> weathered ivory-gray belly (#b8c3ca)
    const r = Math.round(184 * (1 - s) + 34 * s);
    const g = Math.round(195 * (1 - s) + 44 * s);
    const b = Math.round(202 * (1 - s) + 52 * s);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 1);
  }

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Organic dark charcoal & weathered gray mottling across flanks & belly
  for (let i = 0; i < 380; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 6 + rand() * 28;
    const ry = 4 + rand() * 16;
    const bellyDist = Math.abs(y / size - 0.5) * 2;
    if (bellyDist < 0.52 && rand() > 0.35) {
      ctx.fillStyle = `rgba(218, 224, 228, ${0.12 + rand() * 0.22})`;
    } else if (rand() > 0.25) {
      ctx.fillStyle = `rgba(20, 26, 32, ${0.16 + rand() * 0.24})`;
    } else {
      ctx.fillStyle = `rgba(96, 108, 118, ${0.12 + rand() * 0.18})`;
    }
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle linear whale rake marks / weathered scars on flanks
  ctx.strokeStyle = "rgba(195, 204, 210, 0.18)";
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 28; i++) {
    const sx = (0.28 + rand() * 0.58) * size;
    const sy = (0.1 + rand() * 0.8) * size;
    const len = 10 + rand() * 26;
    const ang = (rand() - 0.5) * 0.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Crisp parallel longitudinal ventral throat pleats (chin tip -> pectoral bases)
  const grooveCount = 26;
  for (let i = 0; i < grooveCount; i++) {
    const vNorm = 0.29 + (i / (grooveCount - 1)) * 0.42;
    const yCenter = vNorm * size;
    const arch = Math.sin((i / (grooveCount - 1)) * Math.PI);
    const xStart = (0.03 + (1 - arch) * 0.025) * size;
    const xEnd = (0.43 + arch * 0.11) * size;

    ctx.strokeStyle = "rgba(10, 14, 18, 0.86)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(xStart, yCenter);
    ctx.quadraticCurveTo((xStart + xEnd) * 0.5, yCenter + (vNorm - 0.5) * 14, xEnd, yCenter);
    ctx.stroke();

    ctx.strokeStyle = "rgba(218, 224, 228, 0.36)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(xStart, yCenter + 1.8);
    ctx.quadraticCurveTo((xStart + xEnd) * 0.5, yCenter + 1.8 + (vNorm - 0.5) * 14, xEnd, yCenter + 1.8);
    ctx.stroke();

    bCtx.strokeStyle = "#1f1f1f";
    bCtx.lineWidth = 3.0;
    bCtx.beginPath();
    bCtx.moveTo(xStart, yCenter);
    bCtx.quadraticCurveTo((xStart + xEnd) * 0.5, yCenter + (vNorm - 0.5) * 14, xEnd, yCenter);
    bCtx.stroke();
  }

  // Curved mouth crease + low orbital eye fold (left & right symmetrical)
  for (const side of [-1, 1]) {
    const vMouth = side < 0 ? 0.265 : 0.735;
    ctx.strokeStyle = "rgba(8, 12, 16, 0.94)";
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(0.015 * size, vMouth * size);
    ctx.quadraticCurveTo(
      0.13 * size,
      (vMouth + side * 0.024) * size,
      0.245 * size,
      (vMouth - side * 0.008) * size
    );
    ctx.stroke();

    const ex = 0.232 * size;
    const ey = (vMouth - side * 0.024) * size;
    ctx.fillStyle = "rgba(6, 10, 14, 0.96)";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 5.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(210, 222, 228, 0.55)";
    ctx.beginPath();
    ctx.arc(ex - 1.3, ey - 0.8, 1.2, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = "#3a3a3a";
    bCtx.beginPath();
    bCtx.ellipse(ex, ey, 6.5, 4.2, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Realistic ivory-gray barnacle / tubercle clusters on chin, rostrum & jaw
  for (let i = 0; i < 240; i++) {
    const isHeadCluster = rand() < 0.52;
    const x = (isHeadCluster ? rand() * 0.22 : rand()) * size;
    const y = rand() * size;
    const r = isHeadCluster ? 1.1 + rand() * 2.1 : 0.65 + rand() * 1.4;
    ctx.fillStyle = `rgba(212, 218, 222, ${0.26 + rand() * 0.44})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = `rgba(242, 242, 242, ${0.42 + rand() * 0.45})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 2;

  return { map, bumpMap };
}

/**
 * Realistic humpback pectoral flipper texture (dark charcoal-black with mottled ivory-white leading edge & underside)
 */
function createFlipperTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, "#d4dce0"); // bright pale scalloped leading edge
  grad.addColorStop(0.24, "#5d6b75"); // mottled gray transition
  grad.addColorStop(0.62, "#242e36"); // real dark charcoal body
  grad.addColorStop(1.0, "#b8c4cb"); // mottled white-gray trailing tip
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let s = 9182;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle =
      rand() > 0.42 ? "rgba(218, 224, 228, 0.28)" : "rgba(16, 22, 28, 0.36)";
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 8 + rand() * 20, 4 + rand() * 10, rand(), 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle pale barnacle dots on leading edge bumps
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = "rgba(232, 236, 238, 0.55)";
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * 34, 1.5 + rand() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Lightweight anatomical humpback loft (56x28 = ~3.1k tris) with
 * outward-facing CCW winding, smooth continuous dorsal spine (no step artifact!),
 * snout tubercles, and rounded-triangular falcate dorsal hump.
 */
function buildWhaleBodyGeometry(): THREE.BufferGeometry {
  const lengthSegs = 56;
  const radialSegs = 28;
  const length = 15.0;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const u = i / lengthSegs;
    const x = -length * 0.46 + u * length;

    let ry: number;
    let rz: number;
    let yOffset = 0;

    if (u < 0.23) {
      const t = u / 0.23;
      const e = Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
      ry = 0.22 + e * 1.38;
      rz = 0.24 + e * 1.56;
      yOffset = (1 - t) * 0.34 + Math.sin(t * Math.PI) * 0.1;
    } else if (u < 0.46) {
      const t = (u - 0.23) / 0.23;
      const s = Math.sin(t * Math.PI);
      ry = 1.6 + s * 0.42;
      rz = 1.8 + s * 0.22;
      yOffset = -s * 0.2;
    } else {
      const t = (u - 0.46) / 0.54;
      const taper = Math.pow(1 - t, 1.48);
      ry = 0.22 + taper * 1.38;
      rz = 0.15 + taper * 1.65;
      yOffset = Math.pow(t, 1.6) * 0.72;
    }

    // Smooth falcate dorsal hump (~2/3 back) with seamless feathered ridge
    const dorsalBump = Math.exp(-Math.pow((u - 0.655) / 0.042, 2)) * 0.42;
    const dorsalRidge =
      u > 0.48 && u < 0.96
        ? Math.sin(((u - 0.48) / 0.48) * Math.PI) * 0.12
        : 0;

    const rostrumKnob =
      u > 0.015 && u < 0.19
        ? Math.max(0, Math.sin(u * 150)) * 0.06 * Math.sin(((u - 0.015) / 0.175) * Math.PI)
        : 0;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const angle = v * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      let y = cosA * ry + yOffset;
      let z = sinA * rz;

      if (u < 0.21 && cosA > 0.22) {
        y = y * 0.9 + rostrumKnob * 1.25;
      }
      if (u < 0.14 && cosA < -0.35) {
        y -= rostrumKnob * 0.9;
      }
      if (cosA > 0.82) {
        const peak = Math.pow((cosA - 0.82) / 0.18, 2);
        y += peak * (dorsalBump + dorsalRidge);
      }
      if (u > 0.72 && Math.abs(cosA) < 0.35) {
        z *= 0.82;
      }

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const ring = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + (j + 1);
      const d = i * ring + (j + 1);
      // Outward-facing CCW winding: (+Z) x (+X) = +Y normal on dorsal top
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cleanly oriented humpback pectoral flipper — NO double-flip bug!
 *   side =  1 (left / near camera +Z): rotates tip from +X outward to +Z, swept back slightly to +X
 *   side = -1 (right / far side  -Z): rotates tip from +X outward to -Z, swept back slightly to +X
 * Both preserve determinant +1 (strictly outward-facing normals, NEVER piercing the back!).
 */
function buildPectoralFlipper(side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.36);
  shape.bezierCurveTo(0.95, 0.56, 2.0, 0.44, 2.95, 0.24);
  shape.bezierCurveTo(3.75, 0.13, 4.45, 0.06, 4.95, -0.02);
  shape.bezierCurveTo(5.05, -0.1, 4.9, -0.25, 4.48, -0.3);
  shape.bezierCurveTo(3.35, -0.46, 1.95, -0.5, 0.92, -0.44);
  shape.bezierCurveTo(0.4, -0.42, 0.1, -0.2, 0, 0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.07);

  // Scalloped knobby leading edge + tapered tip thickness
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp01(x / 5.0);
    const scallop = y > 0.05 ? Math.sin(t * 26) * 0.075 * (1 - t * 0.25) : 0;
    const thick = 1 - t * 0.68;
    pos.setY(i, y + scallop);
    pos.setZ(i, z * thick);
  }
  geo.computeVertexNormals();

  // Lay flat in XZ plane: shape +Y (leading edge) -> -Z (toward snout -X after Y rot!)
  geo.rotateX(Math.PI * 0.5);
  // Rotate +X tip outward to +Z (side=+1) or -Z (side=-1), swept gently back toward +X
  geo.rotateY(side === 1 ? -Math.PI * 0.42 : Math.PI * 0.42);

  // Normalize flipper UVs cleanly across blade width so leading edge is bright white-mottled
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = Math.abs(pos.getZ(i));
    uv.setXY(i, clamp01(pz / 5.0), clamp01((px + 0.6) / 2.2));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Broad butterfly-like horizontal flukes with central median notch & scalloped trailing edge
 */
function buildTailFlukes(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0);
  shape.bezierCurveTo(0.28, 0.95, 0.72, 2.25, 1.48, 3.35);
  shape.bezierCurveTo(1.66, 3.55, 1.84, 3.45, 1.72, 3.1);
  shape.bezierCurveTo(1.38, 2.35, 1.24, 1.75, 1.12, 1.2);
  shape.bezierCurveTo(1.06, 0.75, 0.98, 0.35, 0.92, 0.18);
  shape.bezierCurveTo(0.84, 0.05, 0.72, 0.02, 0.66, 0.0);
  shape.bezierCurveTo(0.72, -0.02, 0.84, -0.05, 0.92, -0.18);
  shape.bezierCurveTo(0.98, -0.35, 1.06, -0.75, 1.12, -1.2);
  shape.bezierCurveTo(1.24, -1.75, 1.38, -2.35, 1.72, -3.1);
  shape.bezierCurveTo(1.84, -3.45, 1.66, -3.55, 1.48, -3.35);
  shape.bezierCurveTo(0.72, -2.25, 0.28, -0.95, 0, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.035);
  geo.rotateX(Math.PI * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const zAbs = Math.abs(pos.getZ(i));
    const t = clamp01(zAbs / 3.4);
    pos.setY(i, pos.getY(i) * (1 - t * 0.6) + Math.pow(t, 1.7) * 0.42);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Natural underwater documentary shader — preserves REAL dark charcoal/ivory whale colors!
 * Subtle cool sunlit top caustics & delicate edge rim only (NO neon cyan flooding!).
 */
function injectSwimShader(
  mat: THREE.MeshStandardMaterial,
  sharedUniforms: {
    uSwimPhase: { value: number };
    uTime: { value: number };
  },
  isFlipper = false
) {
  mat.customProgramCacheKey = () => (isFlipper ? "whale-flipper-v3" : "whale-body-v3");
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = sharedUniforms.uSwimPhase;
    shader.uniforms.uTime = sharedUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uSwimPhase;
        varying vec3 vObjPos;
        `
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        float spineT = clamp((transformed.x + 7.0) / 15.2, 0.0, 1.0);
        ${
          isFlipper
            ? `
            float flex = sin(uSwimPhase - 1.1) * 0.12 * clamp(length(transformed.xz) / 4.8, 0.0, 1.0);
            transformed.y += flex;
          `
            : `
            float amp = pow(spineT, 1.9) * 1.0;
            float wave = sin(uSwimPhase - spineT * 3.0) * amp;
            float headBalance = -sin(uSwimPhase) * 0.08 * (1.0 - spineT);
            transformed.y += wave + headBalance;
          `
        }
        vObjPos = transformed;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec3 vObjPos;
        `
      )
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewPosition);
        // Very subtle dappled water-surface sunlight (neutral pale blue-white, NOT neon cyan)
        float caustic = sin(vObjPos.x * 1.6 + uTime * 0.85) * cos(vObjPos.z * 2.1 - uTime * 0.65);
        float topMask = smoothstep(0.05, 0.9, n.y);
        float fresnel = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 3.1);

        vec3 sunDapple = vec3(0.08, 0.13, 0.16);
        vec3 oceanRim  = vec3(0.18, 0.34, 0.42);
        vec3 bellyLift = vec3(0.04, 0.06, 0.08);

        gl_FragColor.rgb += sunDapple * topMask * (0.45 + max(caustic, 0.0) * 0.35);
        gl_FragColor.rgb += bellyLift * (1.0 - topMask) * 0.4;
        gl_FragColor.rgb += oceanRim * fresnel * (0.35 + 0.45 * topMask);
        #include <dithering_fragment>
        `
      );
  };
}

export function Whale() {
  const whaleGroupRef = useRef<THREE.Group>(null);
  const tailGroupRef = useRef<THREE.Group>(null);
  const leftFlipperRef = useRef<THREE.Mesh>(null);
  const rightFlipperRef = useRef<THREE.Mesh>(null);
  const trailRef = useRef<THREE.Points>(null);

  const sharedUniforms = useMemo(
    () => ({
      uSwimPhase: { value: 0 },
      uTime: { value: 0 },
    }),
    []
  );

  const resources = useMemo(() => {
    const textures = createWhaleTextures();
    const flipperTex = createFlipperTexture();
    const bGeo = buildWhaleBodyGeometry();
    const lGeo = buildPectoralFlipper(1);
    const rGeo = buildPectoralFlipper(-1);
    const fGeo = buildTailFlukes();

    const bMat = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: 0.06,
      roughness: 0.68,
      metalness: 0.04,
      color: new THREE.Color("#e8eef2"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSwimShader(bMat, sharedUniforms, false);

    const fMat = new THREE.MeshStandardMaterial({
      map: flipperTex,
      roughness: 0.66,
      metalness: 0.04,
      color: new THREE.Color("#e2eaee"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSwimShader(fMat, sharedUniforms, true);

    const flukeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#2a353e"),
      roughness: 0.68,
      metalness: 0.04,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSwimShader(flukeMat, sharedUniforms, false);

    const bubbleCanvas = document.createElement("canvas");
    bubbleCanvas.width = 48;
    bubbleCanvas.height = 48;
    const bCtx = bubbleCanvas.getContext("2d")!;
    const grad = bCtx.createRadialGradient(24, 24, 1, 24, 24, 22);
    grad.addColorStop(0.0, "rgba(210, 240, 250, 0.88)");
    grad.addColorStop(0.45, "rgba(120, 195, 220, 0.42)");
    grad.addColorStop(1.0, "rgba(56, 150, 185, 0)");
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 48, 48);
    const bubbleSprite = new THREE.CanvasTexture(bubbleCanvas);

    const count = 48;
    const tPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      tPos[i * 3] = 5 + Math.random() * 10;
      tPos[i * 3 + 1] = (Math.random() - 0.5) * 2.2;
      tPos[i * 3 + 2] = (Math.random() - 0.5) * 3.4;
    }
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute("position", new THREE.BufferAttribute(tPos, 3));

    const tMat = new THREE.PointsMaterial({
      map: bubbleSprite,
      color: new THREE.Color("#b4dce8"),
      size: 0.24,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      textures,
      flipperTex,
      bubbleSprite,
      bodyGeo: bGeo,
      leftFlipperGeo: lGeo,
      rightFlipperGeo: rGeo,
      flukeGeo: fGeo,
      bodyMat: bMat,
      flipperMat: fMat,
      flukeMat,
      trailGeo: tGeo,
      trailMat: tMat,
    };
  }, [sharedUniforms]);

  // Dispose GPU assets cleanly on unmount / HMR reload so no ghost meshes ever remain
  useEffect(() => {
    return () => {
      resources.textures.map.dispose();
      resources.textures.bumpMap.dispose();
      resources.flipperTex.dispose();
      resources.bubbleSprite.dispose();
      resources.bodyGeo.dispose();
      resources.leftFlipperGeo.dispose();
      resources.rightFlipperGeo.dispose();
      resources.flukeGeo.dispose();
      resources.trailGeo.dispose();
      resources.bodyMat.dispose();
      resources.flipperMat.dispose();
      resources.flukeMat.dispose();
      resources.trailMat.dispose();
    };
  }, [resources]);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = scrollState.smoothProgress;
    const t = clock.elapsedTime;

    const swimT = clamp01((p - 0.25) / 0.24);
    const ease = swimT * swimT * (3 - 2 * swimT);
    const active = bandWeight(p, 0.24, 0.28, 0.45, 0.495);

    sharedUniforms.uTime.value = scrollState.reducedMotion ? 0 : t;
    sharedUniforms.uSwimPhase.value = scrollState.reducedMotion
      ? swimT * Math.PI * 2.0
      : t * 1.35 + swimT * Math.PI * 4.4;

    if (whaleGroupRef.current) {
      whaleGroupRef.current.visible = p >= 0.24 && p <= 0.495;
      if (!whaleGroupRef.current.visible) return;

      const s = scrollState.isMobile ? 0.5 : 0.88;
      whaleGroupRef.current.scale.setScalar(s);

      const xSpan = scrollState.isMobile ? 16.0 : 24.0;
      const x = THREE.MathUtils.lerp(xSpan, -xSpan, ease);
      const y =
        camera.position.y +
        0.35 +
        Math.sin(swimT * Math.PI) * 0.75 +
        (scrollState.reducedMotion ? 0 : Math.sin(t * 0.5) * 0.16);
      const z = camera.position.z - (scrollState.isMobile ? 22.5 : 21.0);
      whaleGroupRef.current.position.set(x, y, z);

      // True side profile orientation so the far-side flipper is naturally occluded behind the solid body
      whaleGroupRef.current.rotation.y = THREE.MathUtils.lerp(-0.12, 0.12, ease);
      whaleGroupRef.current.rotation.z = THREE.MathUtils.lerp(0.04, -0.06, ease);
      whaleGroupRef.current.rotation.x = 0.02;
    }

    const phase = sharedUniforms.uSwimPhase.value;
    if (tailGroupRef.current) {
      tailGroupRef.current.position.y = 0.72 + Math.sin(phase - 3.0) * 1.0;
      tailGroupRef.current.rotation.z = -Math.cos(phase - 3.0) * 0.24;
    }
    if (leftFlipperRef.current && rightFlipperRef.current) {
      // +0.42 bends +Z (near flipper) downward; -0.42 bends -Z (far flipper) downward on the far side!
      leftFlipperRef.current.rotation.x = 0.42 + Math.sin(phase - 0.8) * 0.06;
      rightFlipperRef.current.rotation.x = -0.42 - Math.sin(phase - 0.8) * 0.06;
    }

    resources.trailMat.opacity = active * 0.42;

    if (trailRef.current && !scrollState.reducedMotion) {
      const attr = trailRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ny = attr.getY(i) + dt * 0.35;
        if (ny > 2.2) ny = -1.5;
        attr.setY(i, ny);
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <group ref={whaleGroupRef} visible={false}>
      <mesh geometry={resources.bodyGeo} material={resources.bodyMat} />
      {/* Near-side (+Z) pectoral flipper */}
      <mesh
        ref={leftFlipperRef}
        geometry={resources.leftFlipperGeo}
        material={resources.flipperMat}
        position={[-1.95, -0.78, 1.52]}
        rotation={[0.42, 0.0, 0.0]}
      />
      {/* Far-side (-Z) pectoral flipper — properly mirrored outward, naturally hidden behind solid body */}
      <mesh
        ref={rightFlipperRef}
        geometry={resources.rightFlipperGeo}
        material={resources.flipperMat}
        position={[-1.95, -0.78, -1.52]}
        rotation={[-0.42, 0.0, 0.0]}
      />
      <group ref={tailGroupRef} position={[8.0, 0.72, 0]}>
        <mesh geometry={resources.flukeGeo} material={resources.flukeMat} />
      </group>
      <points ref={trailRef} geometry={resources.trailGeo} material={resources.trailMat} />
    </group>
  );
}
