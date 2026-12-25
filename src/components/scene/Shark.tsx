"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clamp01, scrollState } from "@/lib/scrollState";

/**
 * Lightweight shared wake state read by Particles.tsx inside Scene 1 ONLY
 * so existing suspended marine snow and ambient bubbles react smoothly to the
 * shark's passing body and turning tail — zero new bubble streams, zero GC.
 */
export const sharkWakeState = {
  active: 0,
  pos: new THREE.Vector3(0, -100, -100),
  tailPos: new THREE.Vector3(0, -100, -100),
  dir: new THREE.Vector3(-1, 0, 0),
  speed: 0,
  turnStrength: 0,
  proximity: 0,
};

/**
 * Realistic Great White Shark (Carcharodon carcharias) 512x512 procedural textures:
 * - Deep steel-slate blue-gray dorsal back (#2b3844 -> #485866)
 * - Sharp natural countershading line down the lower flanks
 * - Pale off-white / cool gray ventral belly & throat (#c8d2d9 -> #dce2e6)
 * - Fine dermal denticle skin grain, subtle battle scars & flank mottling
 * - 5 deeply shadowed curved gill slits per side (color + bump)
 * - Orbital eye socket crease, nostril recesses & curved mouth crease
 */
function createSharkTextures() {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  for (let x = 0; x < size; x++) {
    const u = x / size;
    // Organic Great White jagged countershading line (crisper breakup matching photoreal reference)
    const boundary =
      0.56 +
      Math.sin(u * 14.0) * 0.025 +
      Math.sin(u * 52.0) * 0.014 +
      Math.cos(u * 117.0) * 0.008 +
      (u < 0.22 ? 0.08 * (1 - u / 0.22) : 0) -
      (u > 0.72 ? 0.06 * ((u - 0.72) / 0.28) : 0);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const distFromBelly = Math.min(1, Math.abs(v - 0.5) * 2.0);
      const t = THREE.MathUtils.smoothstep(
        distFromBelly,
        boundary - 0.045,
        boundary + 0.035
      );

      const dorsalBlend = Math.pow(t, 0.85);
      const r = Math.round(212 * (1 - dorsalBlend) + 43 * dorsalBlend);
      const g = Math.round(220 * (1 - dorsalBlend) + 56 * dorsalBlend);
      const b = Math.round(225 * (1 - dorsalBlend) + 68 * dorsalBlend);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 5 + rand() * 24;
    const ry = 3 + rand() * 12;
    const distFromBelly = Math.abs(y / size - 0.5) * 2;
    if (distFromBelly > 0.54) {
      ctx.fillStyle =
        rand() > 0.45
          ? `rgba(22, 30, 38, ${0.12 + rand() * 0.16})`
          : `rgba(88, 104, 118, ${0.10 + rand() * 0.14})`;
    } else {
      ctx.fillStyle = `rgba(228, 234, 238, ${0.08 + rand() * 0.12})`;
    }
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(198, 210, 218, 0.22)";
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 24; i++) {
    const sx = (0.24 + rand() * 0.55) * size;
    const sy = (0.12 + rand() * 0.76) * size;
    const len = 8 + rand() * 22;
    const ang = (rand() - 0.5) * 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();

    bCtx.strokeStyle = "rgba(96, 96, 96, 0.6)";
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    bCtx.stroke();
  }

  // 5 tall curved vertical gill slits on both flanks
  for (const side of [-1, 1]) {
    const vCenter = side > 0 ? 0.275 : 0.725;
    for (let g = 0; g < 5; g++) {
      const gx = (0.268 + g * 0.018) * size;
      const slitLen = (0.135 - g * 0.008) * size;
      const yTop = vCenter * size - slitLen * 0.52;
      const yBot = vCenter * size + slitLen * 0.48;
      const curveX = gx + side * 6;

      ctx.strokeStyle = "rgba(24, 34, 42, 0.42)";
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(gx, yTop);
      ctx.quadraticCurveTo(curveX, (yTop + yBot) * 0.5, gx + 2, yBot);
      ctx.stroke();

      ctx.strokeStyle = "rgba(8, 12, 16, 0.94)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, yTop);
      ctx.quadraticCurveTo(curveX, (yTop + yBot) * 0.5, gx + 2, yBot);
      ctx.stroke();

      ctx.strokeStyle = "rgba(175, 190, 200, 0.32)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(gx - 2.2, yTop);
      ctx.quadraticCurveTo(curveX - 2.2, (yTop + yBot) * 0.5, gx - 0.2, yBot);
      ctx.stroke();

      bCtx.strokeStyle = "#161616";
      bCtx.lineWidth = 4.2;
      bCtx.beginPath();
      bCtx.moveTo(gx, yTop);
      ctx.quadraticCurveTo(curveX, (yTop + yBot) * 0.5, gx + 2, yBot);
      bCtx.stroke();
    }

    const axX = 0.355 * size;
    const axY = (side > 0 ? 0.33 : 0.67) * size;
    ctx.fillStyle = "rgba(22, 30, 38, 0.34)";
    ctx.beginPath();
    ctx.ellipse(axX, axY, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft dusky lip-fold shadow tucked right at the jaw corner (no stray cheek line)
    const vMouth = side > 0 ? 0.37 : 0.63;
    ctx.strokeStyle = "rgba(86, 58, 62, 0.36)";
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(0.088 * size, 0.5 * size);
    ctx.quadraticCurveTo(
      0.138 * size,
      vMouth * size,
      0.184 * size,
      (vMouth - side * 0.025) * size
    );
    ctx.stroke();

    ctx.strokeStyle = "rgba(10, 12, 16, 0.85)";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0.088 * size, 0.5 * size);
    ctx.quadraticCurveTo(
      0.138 * size,
      vMouth * size,
      0.184 * size,
      (vMouth - side * 0.025) * size
    );
    ctx.stroke();

    bCtx.strokeStyle = "#181818";
    bCtx.lineWidth = 4.6;
    bCtx.beginPath();
    bCtx.moveTo(0.088 * size, 0.5 * size);
    bCtx.quadraticCurveTo(
      0.138 * size,
      vMouth * size,
      0.184 * size,
      (vMouth - side * 0.025) * size
    );
    bCtx.stroke();

    // Subtle orbital socket halo aligned directly under the physical 3D black eyeball (v = 0.193 / 0.807)
    const ex = 0.13 * size;
    const ey = (side > 0 ? 0.807 : 0.193) * size;
    ctx.fillStyle = "rgba(12, 18, 24, 0.42)";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 6.2, 5.2, side * 0.1, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = "#323232";
    bCtx.beginPath();
    bCtx.ellipse(ex, ey, 7.2, 6.0, side * 0.1, 0, Math.PI * 2);
    bCtx.fill();

    // Detailed nostril opening with raised pale nasal lip ahead of eye
    const nx = 0.068 * size;
    const ny = (side > 0 ? 0.365 : 0.635) * size;
    ctx.strokeStyle = "rgba(215, 224, 230, 0.36)";
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(nx - 5, ny - side * 3.2);
    ctx.quadraticCurveTo(nx + 1, ny + side * 1.4, nx + 6.5, ny + side * 2.2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(8, 12, 16, 0.94)";
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(nx - 4.5, ny - side * 3.0);
    ctx.quadraticCurveTo(nx + 0.5, ny + side * 0.8, nx + 5.5, ny + side * 1.8);
    ctx.stroke();

    bCtx.strokeStyle = "#0f0f0f";
    bCtx.lineWidth = 3.8;
    bCtx.beginPath();
    bCtx.moveTo(nx - 4.5, ny - side * 3.0);
    bCtx.quadraticCurveTo(nx + 0.5, ny + side * 0.8, nx + 5.5, ny + side * 1.8);
    bCtx.stroke();
  }

  // Ampullae of Lorenzini sensory pores speckled realistically across the snout tip
  for (let i = 0; i < 110; i++) {
    const px = (0.012 + rand() * 0.085) * size;
    const py = (0.28 + rand() * 0.44) * size;
    const pr = 0.55 + rand() * 0.9;
    ctx.fillStyle = `rgba(14, 20, 26, ${0.42 + rand() * 0.38})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = "rgba(48, 48, 48, 0.7)";
    bCtx.beginPath();
    bCtx.arc(px, py, pr * 1.1, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (const side of [-1, 1]) {
    const vy = (side > 0 ? 0.245 : 0.755) * size;
    ctx.strokeStyle = "rgba(24, 34, 42, 0.25)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0.35 * size, vy);
    ctx.quadraticCurveTo(0.62 * size, vy + side * 6, 0.94 * size, vy + side * 2);
    ctx.stroke();

    bCtx.strokeStyle = "#a8a8a8";
    bCtx.lineWidth = 2.0;
    ctx.beginPath();
    bCtx.moveTo(0.35 * size, vy);
    ctx.quadraticCurveTo(0.62 * size, vy + side * 6, 0.94 * size, vy + side * 2);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 2;

  return { map, bumpMap };
}

function createSharkFinTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, "#3b4c59");
  grad.addColorStop(0.62, "#2f3e4a");
  grad.addColorStop(0.9, "#1c262e");
  grad.addColorStop(1.0, "#151d24");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let s = 3812;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle =
      rand() > 0.5 ? "rgba(18, 25, 32, 0.25)" : "rgba(122, 138, 150, 0.14)";
    ctx.beginPath();
    ctx.ellipse(
      rand() * size,
      rand() * size,
      6 + rand() * 18,
      3 + rand() * 9,
      rand(),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const edgeGrad = ctx.createLinearGradient(0, 0, 0, size);
  edgeGrad.addColorStop(0.0, "rgba(255,255,255,0.06)");
  edgeGrad.addColorStop(0.75, "rgba(0,0,0,0)");
  edgeGrad.addColorStop(1.0, "rgba(14,20,26,0.28)");
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Anatomical Great White Shark torso loft oriented nose (-X) -> caudal peduncle (+X).
 */
function buildSharkBodyGeometry(): THREE.BufferGeometry {
  const lengthSegs = 60;
  const radialSegs = 30;
  const length = 7.2; // x: -4.20 (snout) -> +3.00 (caudal peduncle)

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const u = i / lengthSegs;
    const x = -4.2 + u * length;

    let ry: number;
    let rz: number;
    let yOffset = 0;

    if (u < 0.24) {
      const t = u / 0.24;
      const e = Math.pow(t, 0.62);
      ry = 0.08 + e * 0.88;
      rz = 0.1 + e * 0.78;
      yOffset = (1 - t) * 0.12 - Math.sin(t * Math.PI) * 0.04;
    } else if (u < 0.48) {
      const t = (u - 0.24) / 0.24;
      const bulge = Math.sin(t * Math.PI);
      ry = 0.96 + bulge * 0.22;
      rz = 0.88 + bulge * 0.16;
      yOffset = -bulge * 0.04;
    } else {
      const t = (u - 0.48) / 0.52;
      const taper = Math.pow(1 - t, 1.32);
      ry = 0.17 + taper * 0.79;
      rz = 0.16 + taper * 0.72;
      yOffset = Math.pow(t, 1.7) * 0.08;
    }

    const keelFactor = Math.exp(-Math.pow((u - 0.89) / 0.095, 2));

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const angle = v * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      let y = cosA * ry + yOffset;
      let z = sinA * rz;

      if (cosA > 0.72 && u > 0.2 && u < 0.86) {
        const crest = Math.pow((cosA - 0.72) / 0.28, 2);
        y += crest * 0.06 * Math.sin(((u - 0.2) / 0.66) * Math.PI);
      }

      if (cosA < -0.45 && u > 0.18 && u < 0.62) {
        y *= 0.94;
      }

      // Gentle realistic jaw indentation (preserves solid muscular chin below mouth!)
      if (u > 0.07 && u < 0.205 && cosA < -0.20) {
        const mouthU = Math.sin(((u - 0.07) / 0.135) * Math.PI);
        const mouthV = Math.pow(Math.abs(cosA + 0.20) / 0.80, 0.9);
        const sideMask = Math.max(0, 1 - Math.abs(sinA) * 0.68);
        const recess = mouthU * mouthV * sideMask * 0.20;
        y += recess * 0.82;
        z *= 1 - recess * 0.18;
      }

      if (Math.abs(cosA) < 0.34 && keelFactor > 0.02) {
        const ridge = 1 - Math.abs(cosA) / 0.34;
        z += Math.sign(sinA) * ridge * keelFactor * 0.19;
      }

      if (u > 0.09 && u < 0.16 && cosA > 0.18 && cosA < 0.62) {
        const brow = Math.sin(((u - 0.09) / 0.07) * Math.PI);
        z += Math.sign(sinA) * brow * 0.045;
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
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Close the snout tip solidly (eliminates pinhole at front of nose)
  const noseIdx = positions.length / 3;
  positions.push(-4.23, 0.12, 0);
  uvs.push(0, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(noseIdx, j + 1, j);
  }

  // Close the rear peduncle tip solidly inside the tail fin
  const tailIdx = positions.length / 3;
  const lastRingStart = lengthSegs * ring;
  positions.push(3.04, 0.08, 0);
  uvs.push(1, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(tailIdx, lastRingStart + j, lastRingStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function taperFin(
  geo: THREE.BufferGeometry,
  maxLen: number,
  axis: "x" | "y",
  tipThin = 0.68
) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  let minOther = Infinity;
  let maxOther = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const o = axis === "x" ? pos.getY(i) : pos.getX(i);
    if (o < minOther) minOther = o;
    if (o > maxOther) maxOther = o;
  }
  const spanOther = Math.max(maxOther - minOther, 0.001);

  for (let i = 0; i < pos.count; i++) {
    const main = axis === "x" ? pos.getX(i) : pos.getY(i);
    const other = axis === "x" ? pos.getY(i) : pos.getX(i);
    const t = clamp01(main / maxLen);
    pos.setZ(i, pos.getZ(i) * (1 - t * tipThin));
    uv.setXY(i, t, clamp01((other - minOther) / spanOther));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Midline fins are pre-translated directly into shark-body-local space AFTER
 * tapering UVs so their vertex positions share the exact same spine coordinates
 * as the body hull — making separation or seam gaps mathematically impossible!
 */
function buildFirstDorsalFin(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.84, -0.26); // deep embedded root skirt inside dorsal ridge
  s.bezierCurveTo(-0.44, 0.36, -0.10, 0.98, 0.16, 1.50);
  s.bezierCurveTo(0.24, 1.58, 0.34, 1.50, 0.36, 1.34);
  s.lineTo(0.42, 0.96);
  s.lineTo(0.36, 0.90);
  s.lineTo(0.48, 0.72);
  s.bezierCurveTo(0.58, 0.34, 0.72, 0.06, 0.94, -0.24);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.036,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.11);
  taperFin(geo, 1.58, "y", 0.78);
  geo.rotateZ(-0.05);
  geo.translate(-0.78, 0.86, 0);
  return geo;
}

function buildSecondDorsalFin(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.30, -0.18); // embedded inside upper tail ridge
  s.bezierCurveTo(-0.12, 0.14, 0.04, 0.32, 0.16, 0.36);
  s.bezierCurveTo(0.22, 0.36, 0.24, 0.26, 0.22, 0.16);
  s.lineTo(0.36, -0.16);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.095,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.0475);
  taperFin(geo, 0.38, "y", 0.68);
  geo.rotateZ(-0.08);
  geo.translate(1.45, 0.38, 0);
  return geo;
}

function buildAnalFin(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.26, 0.18); // embedded inside ventral ridge
  s.bezierCurveTo(-0.08, -0.16, 0.06, -0.34, 0.18, -0.38);
  s.bezierCurveTo(0.24, -0.38, 0.24, -0.24, 0.20, -0.14);
  s.lineTo(0.36, 0.16);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.0425);
  taperFin(geo, 0.4, "y", 0.65);
  geo.rotateZ(0.08);
  geo.translate(1.62, -0.28, 0);
  return geo;
}

/**
 * Crescent heterocercal caudal fin baked directly onto the peduncle tip so it
 * bends seamlessly with the exact same GPU spine wave & turn curvature!
 */
function buildCaudalFin(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.34, 0.18); // deeply seated inside keeled peduncle
  s.bezierCurveTo(0.34, 0.88, 1.05, 1.66, 1.88, 2.22);
  s.bezierCurveTo(1.98, 2.28, 1.94, 2.12, 1.80, 1.92);
  s.lineTo(1.68, 1.72);
  s.lineTo(1.80, 1.66);
  s.bezierCurveTo(1.50, 1.18, 1.12, 0.62, 0.78, 0.08);
  s.bezierCurveTo(1.00, -0.40, 1.24, -0.88, 1.38, -1.26);
  s.bezierCurveTo(1.40, -1.36, 1.26, -1.40, 1.08, -1.28);
  s.bezierCurveTo(0.62, -0.96, 0.16, -0.52, -0.34, -0.18);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.028,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.075);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dist = Math.hypot(x, y);
    const t = clamp01(dist / 2.9);
    pos.setZ(i, pos.getZ(i) * (1 - t * 0.76));
    uv.setXY(i, t, clamp01((y + 1.4) / 3.7));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  geo.translate(2.86, 0.075, 0);
  return geo;
}

/**
 * Paired ventral pelvic fin with extended inward root flange so base seats
 * solidly inside the curved lower belly (zero floating gap!).
 */
function buildPelvicFin(side: 1 | -1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.34, 0.34); // deeply embedded inward inside belly wall
  s.bezierCurveTo(0.18, 0.24, 0.44, 0.06, 0.68, -0.10);
  s.bezierCurveTo(0.72, -0.16, 0.64, -0.22, 0.48, -0.20);
  s.bezierCurveTo(0.22, -0.16, -0.10, -0.24, -0.34, -0.20);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.045);
  taperFin(geo, 0.72, "x", 0.68);

  if (side === 1) {
    geo.rotateX(Math.PI * 0.5);
    geo.rotateY(-Math.PI * 0.34);
  } else {
    geo.rotateX(-Math.PI * 0.5);
    geo.rotateY(Math.PI * 0.34);
  }
  return geo;
}

/**
 * Sweeping Great White pectoral wing with extended inward root flange seated
 * solidly inside the muscular chest wall (determinant +1 mirror).
 */
function buildPectoralFin(side: 1 | -1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.38, 0.54); // deep embedded root flange inside torso flank
  s.bezierCurveTo(0.56, 0.46, 1.32, 0.24, 2.02, -0.02);
  s.bezierCurveTo(2.30, -0.12, 2.46, -0.22, 2.38, -0.30);
  s.lineTo(2.05, -0.36);
  s.lineTo(1.98, -0.31);
  s.lineTo(1.56, -0.38);
  s.lineTo(1.48, -0.32);
  s.lineTo(0.96, -0.40);
  s.lineTo(0.84, -0.33);
  s.bezierCurveTo(0.46, -0.42, -0.05, -0.50, -0.38, -0.44);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.032,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.08);
  taperFin(geo, 2.46, "x", 0.74);

  if (side === 1) {
    geo.rotateX(Math.PI * 0.5);
    geo.rotateY(-Math.PI * 0.38);
  } else {
    geo.rotateX(-Math.PI * 0.5);
    geo.rotateY(Math.PI * 0.38);
  }
  return geo;
}

/**
 * Shared parametric crescent jaw curve (`t` in [-1..+1]) so the dark inner throat,
 * muted dusky-rose gum arches, outer blade teeth, and inner reserve tooth rows
 * align tightly inside the sculpted snout overhang with zero gaps or clipping.
 */
function jawArcPoint(t: number, isUpper: boolean): [number, number, number] {
  const x = -3.46 + t * t * 0.56;
  const z = t * (isUpper ? 0.44 : 0.40);
  const y = isUpper ? -0.22 - t * t * 0.17 : -0.46 + t * t * 0.085;
  return [x, y, z];
}

/**
 * Solid pale-belly sculpted lower jaw / chin wedge seated directly beneath the
 * lower gum arch and merging smoothly back into the throat so there is ZERO
 * hollow space or floating lower teeth from any angle.
 */
function buildLowerJawGeometry(): THREE.BufferGeometry {
  const segs = 16;
  const rings = 5;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings; // 0 = lower gum rim, 1 = rounded chin underside back into chest
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const t = -1 + u * 2;
      const lip = jawArcPoint(t, false);

      // Taper smoothly from outer lower-jaw lip down & backward into solid throat/chest
      const dropY = Math.sin(v * Math.PI * 0.65) * 0.28 * (1 - t * t * 0.28);
      const backX = v * v * 0.72 + (1 - t * t) * v * 0.16;
      const bulgeZ = 1.0 + Math.sin(v * Math.PI) * 0.16;

      positions.push(
        lip[0] + backX - 0.02 * (1 - v),
        lip[1] - dropY,
        lip[2] * bulgeZ
      );
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < segs; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Recessed dark inner mouth & throat dome lofted straight back behind the jaw arches.
 */
function buildMouthInteriorGeometry(): THREE.BufferGeometry {
  const segs = 16;
  const positions: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => positions.push(...a, ...b, ...c);

  const throatBack: [number, number, number] = [-2.70, -0.34, 0];

  for (let i = 0; i < segs; i++) {
    const t0 = -1 + (i / segs) * 2;
    const t1 = -1 + ((i + 1) / segs) * 2;
    const u0 = jawArcPoint(t0, true);
    const u1 = jawArcPoint(t1, true);
    const l0 = jawArcPoint(t0, false);
    const l1 = jawArcPoint(t1, false);

    const ui0: [number, number, number] = [u0[0] + 0.06, u0[1] - 0.015, u0[2] * 0.94];
    const ui1: [number, number, number] = [u1[0] + 0.06, u1[1] - 0.015, u1[2] * 0.94];
    const li0: [number, number, number] = [l0[0] + 0.06, l0[1] + 0.015, l0[2] * 0.94];
    const li1: [number, number, number] = [l1[0] + 0.06, l1[1] + 0.015, l1[2] * 0.94];

    pushTri(ui0, ui1, throatBack);
    pushTri(li1, li0, throatBack);
    if (i === 0) pushTri(ui0, throatBack, li0);
    if (i === segs - 1) pushTri(ui1, li1, throatBack);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved muted dusky-rose upper & lower gum arches holding both rows of teeth.
 */
function buildGumArchesGeometry(): THREE.BufferGeometry {
  const segs = 16;
  const positions: number[] = [];
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number]
  ) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  };

  for (const isUpper of [true, false]) {
    const thickY = isUpper ? 0.048 : -0.044;
    for (let i = 0; i < segs; i++) {
      const t0 = -1 + (i / segs) * 2;
      const t1 = -1 + ((i + 1) / segs) * 2;
      const p0 = jawArcPoint(t0, isUpper);
      const p1 = jawArcPoint(t1, isUpper);

      const front0: [number, number, number] = [p0[0] - 0.01, p0[1], p0[2] * 1.01];
      const front1: [number, number, number] = [p1[0] - 0.01, p1[1], p1[2] * 1.01];
      const lip0: [number, number, number] = [p0[0] + 0.015, p0[1] + thickY, p0[2] * 0.99];
      const lip1: [number, number, number] = [p1[0] + 0.015, p1[1] + thickY, p1[2] * 0.99];
      const back0: [number, number, number] = [p0[0] + 0.085, p0[1] + thickY * 0.15, p0[2] * 0.9];
      const back1: [number, number, number] = [p1[0] + 0.085, p1[1] + thickY * 0.15, p1[2] * 0.9];

      if (isUpper) {
        pushQuad(front0, front1, lip1, lip0);
        pushQuad(back0, back1, front1, front0);
      } else {
        pushQuad(lip0, lip1, front1, front0);
        pushQuad(front0, front1, back1, back0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-row Great White teeth anchored strictly on `jawArcPoint`:
 * - Outer sharp triangular blade teeth (15 upper, 13 lower, larger near center)
 * - Offset inner reserve rows curving slightly inward toward the throat
 */
function buildJawTeethGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => positions.push(...a, ...b, ...c);

  const addTooth = (
    base: [number, number, number],
    tangentX: number,
    tangentZ: number,
    dirY: number,
    h: number,
    w: number,
    rakeBack: number
  ) => {
    const tLen = Math.hypot(tangentX, tangentZ) || 1;
    const tx = tangentX / tLen;
    const tz = tangentZ / tLen;
    const inX = 0.72 * rakeBack;
    const tip: [number, number, number] = [
      base[0] + inX * h,
      base[1] + dirY * h,
      base[2] * (1 - 0.06 * rakeBack),
    ];
    const l: [number, number, number] = [base[0] - tx * w, base[1], base[2] - tz * w];
    const r: [number, number, number] = [base[0] + tx * w, base[1], base[2] + tz * w];
    const b: [number, number, number] = [base[0] + w * 0.9, base[1], base[2] * 0.94];
    pushTri(tip, r, l);
    pushTri(tip, b, r);
    pushTri(tip, l, b);
  };

  const populateRow = (count: number, isUpper: boolean, isInner: boolean) => {
    const dirY = isUpper ? -1 : 1;
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const t = (frac - 0.5) * (isInner ? 1.62 : 1.84);
      const arc = Math.abs(t);
      const p = jawArcPoint(t, isUpper);
      const pNext = jawArcPoint(Math.min(1, t + 0.05), isUpper);
      const tx = pNext[0] - p[0];
      const tz = pNext[2] - p[2];

      const rowScale = isInner ? 0.76 : 1.0;
      const centerWeight = Math.max(0.28, 1 - arc * 0.62);
      const base: [number, number, number] = [
        p[0] + (isInner ? 0.055 : 0.005),
        p[1] + (isInner ? -dirY * 0.01 : 0),
        p[2] * (isInner ? 0.92 : 1.0),
      ];
      const h = (isUpper ? 0.125 : 0.105) * centerWeight * rowScale;
      const w = (isUpper ? 0.036 : 0.028) * centerWeight * rowScale;
      addTooth(base, tx, tz, dirY, h, w, isInner ? 0.36 : 0.18);
    }
  };

  populateRow(15, true, false);
  populateRow(13, false, false);
  populateRow(11, true, true);
  populateRow(9, false, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

interface SharkShaderUniforms {
  uSwimPhase: { value: number };
  uTime: { value: number };
  uTurnBody: { value: number };
  uTurnTail: { value: number };
  uTurnPower: { value: number };
}

function evalSharkSpineOffset(
  bx: number,
  swimPhase: number,
  turnBody: number,
  turnTail: number,
  turnPower: number
): number {
  const spineT = clamp01((bx + 4.2) / 7.6);
  const amp = Math.pow(spineT, 1.72) * (0.48 + turnPower * 0.22);
  const swimWave = Math.sin(swimPhase - spineT * 4.15) * amp;
  const headSteady = -Math.sin(swimPhase) * 0.045 * (1 - spineT);
  const headLead = Math.pow(Math.max(0.28 - spineT, 0) / 0.28, 1.6) * turnBody * 0.34;
  const rearFollow =
    Math.pow(Math.max(spineT - 0.24, 0) / 0.76, 1.45) *
    (turnBody * 0.42 + turnTail * 0.78);
  const sFlex =
    Math.sin((spineT - 0.24) * 5.2) *
    (turnBody - turnTail) *
    0.32 *
    THREE.MathUtils.smoothstep(spineT, 0.08, 0.38);
  return swimWave + headSteady + headLead + rearFollow + sFlex;
}

/**
 * Shared biological shark spine deformation injected into ALL body & fin materials:
 * - Coordinated S-shaped turning curvature (head leads, mid-body pivots, rear & tail bend smoothly)
 * - Continuous traveling carangiform propulsion wave amplified slightly during turns
 * - Fixed midline fins & head parts evaluate at their exact shark-body `transformed.x`
 * - Articulated paired fins (`attachX != null`) move horizontally via exact JS spine offset
 *   on their mesh position so dihedral `rotation.x` never pushes roots downward out of the belly!
 */
function injectSharkSwimShader(
  mat: THREE.MeshStandardMaterial,
  shared: SharkShaderUniforms,
  cacheKey: string,
  attachX: number | null = null,
  applyCaustics = true
) {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = shared.uSwimPhase;
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uTurnBody = shared.uTurnBody;
    shader.uniforms.uTurnTail = shared.uTurnTail;
    shader.uniforms.uTurnPower = shared.uTurnPower;
    shader.uniforms.uAttachX = { value: attachX ?? 0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uSwimPhase;
        uniform float uTurnBody;
        uniform float uTurnTail;
        uniform float uTurnPower;
        uniform float uAttachX;
        varying vec3 vObjPos;

        float sharkSpineOffset(float bx) {
          float spineT = clamp((bx + 4.2) / 7.6, 0.0, 1.0);

          // Traveling carangiform propulsion wave (head steadied -> progressive rear flex -> tail sweep)
          float amp = pow(spineT, 1.72) * (0.48 + uTurnPower * 0.22);
          float swimWave = sin(uSwimPhase - spineT * 4.15) * amp;
          float headSteady = -sin(uSwimPhase) * 0.045 * (1.0 - spineT);

          // Coordinated biological turning curvature:
          // Head leads slightly inward -> pectoral shoulder pivots smoothly -> rear & tail wrap along turn arc
          float headLead = pow(max(0.28 - spineT, 0.0) / 0.28, 1.6) * uTurnBody * 0.34;
          float rearFollow = pow(max(spineT - 0.24, 0.0) / 0.76, 1.45) * (uTurnBody * 0.42 + uTurnTail * 0.78);
          // Subtle living S-countercurve across the flank while transitioning in/out of turns
          float sFlex = sin((spineT - 0.24) * 5.2) * (uTurnBody - uTurnTail) * 0.32 * smoothstep(0.08, 0.38, spineT);

          return swimWave + headSteady + headLead + rearFollow + sFlex;
        }
        `
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `
        #include <beginnormal_vertex>
        ${
          attachX === null
            ? `
            float eps = 0.08;
            float slopeZ = (sharkSpineOffset(position.x + eps) - sharkSpineOffset(position.x - eps)) / (eps * 2.0);
            objectNormal = normalize(vec3(objectNormal.x - objectNormal.z * slopeZ * 0.75, objectNormal.y, objectNormal.z));
          `
            : ""
        }
        `
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        ${
          attachX === null
            ? `
            float spineZ = sharkSpineOffset(transformed.x);
            transformed.z += spineZ;
            vObjPos = transformed;
          `
            : `
            vObjPos = vec3(uAttachX + transformed.x, transformed.y, transformed.z);
          `
        }
        `
      );

    if (applyCaustics) {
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
          float c1 = sin(vObjPos.x * 2.2 + uTime * 1.25) * cos(vObjPos.z * 2.8 - uTime * 0.95);
          float c2 = sin(vObjPos.x * 4.1 - uTime * 1.55 + vObjPos.z * 3.2);
          float caustic = max(0.0, c1 * 0.65 + c2 * 0.35);
          float topMask = smoothstep(0.05, 0.88, n.y);
          float fresnel = pow(max(1.0 - abs(dot(n, v)), 0.0), 3.0);

          vec3 sunDapple = vec3(0.10, 0.17, 0.22);
          vec3 oceanRim  = vec3(0.18, 0.34, 0.44);
          vec3 bellyLift = vec3(0.05, 0.08, 0.10);

          gl_FragColor.rgb += sunDapple * topMask * (0.42 + caustic * 0.55);
          gl_FragColor.rgb += bellyLift * (1.0 - topMask) * 0.45;
          gl_FragColor.rgb += oceanRim * fresnel * (0.32 + 0.48 * topMask);
          #include <dithering_fragment>
          `
        );
    }
  };
}

/**
 * Scene 1 authoritative scroll boundaries:
 * - Autonomous roaming runs freely while p <= SHARK_EXIT_START (even when scroll pauses)
 * - Smooth coordinated exit guides shark away & deep across SHARK_EXIT_START..SHARK_EXIT_END
 * - Hard cutoff at SHARK_HARD_HIDE_P leaves a clean gap before Whale enters at p = 0.24
 */
const SHARK_EXIT_START = 0.10;
const SHARK_EXIT_END = 0.215;
const SHARK_HARD_HIDE_P = 0.225;

// Reusable scratch vectors (zero per-frame allocations)
const _toTarget = new THREE.Vector3();
const _desiredDir = new THREE.Vector3();
const _exitTarget = new THREE.Vector3();
const _exitDir = new THREE.Vector3();
const _scrollExitOffset = new THREE.Vector3();

type SharkBehaviorMode = "roam" | "approach" | "turnAcross" | "retreat";

interface SharkNavState {
  initialized: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  dir: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
  targetSpeed: number;
  swimPhase: number;
  waypointTimer: number;
  mode: SharkBehaviorMode;
  modeTimer: number;
  approachCooldown: number;
  passSide: 1 | -1;
  exitSide: 1 | -1;
  wasExiting: boolean;
  smoothYaw: number;
  smoothPitch: number;
  smoothBank: number;
  turnBody: number;
  turnTail: number;
  turnPower: number;
  seed: number;
}

function nextRand(nav: SharkNavState): number {
  nav.seed = (nav.seed * 16807) % 2147483647;
  return (nav.seed - 1) / 2147483646;
}

function pickScene1Waypoint(nav: SharkNavState, isMobile: boolean) {
  const xLimit = isMobile ? 4.8 : 7.8;
  const yMin = isMobile ? -2.2 : -2.4;
  const yMax = isMobile ? 0.65 : 0.95;
  const zNear = isMobile ? -7.6 : -6.2;
  const zFar = isMobile ? -15.8 : -16.2;

  const nextSign = nav.pos.x >= 0 ? -1 : 1;
  const spreadX = (0.35 + nextRand(nav) * 0.65) * xLimit * nextSign;
  const nextY = yMin + nextRand(nav) * (yMax - yMin);
  const approachRoll = nextRand(nav);
  const nextZ =
    approachRoll > 0.62
      ? zNear - nextRand(nav) * 2.4
      : zFar + nextRand(nav) * (zNear - zFar) * 0.72;

  nav.target.set(spreadX, nextY, nextZ);
  // Calm, powerful Great White cruising pace (slower & weightier)
  nav.targetSpeed = 0.95 + nextRand(nav) * 0.6;
  nav.waypointTimer = 5.5 + nextRand(nav) * 5.0;
}

/**
 * Hero 3D Great White Shark strictly bounded to Scene 1 (Ocean Surface).
 * Uses continuous GPU spine deformation for biologically believable S-curve
 * turning (head leads -> mid-body bends -> rear & tail sweep progressively),
 * fully welded fins, slower apex-predator pacing, and subtle fluid wake coupling.
 */
export function Shark() {
  const sharkGroupRef = useRef<THREE.Group>(null);
  const leftPecRef = useRef<THREE.Mesh>(null);
  const rightPecRef = useRef<THREE.Mesh>(null);
  const leftPelvicRef = useRef<THREE.Mesh>(null);
  const rightPelvicRef = useRef<THREE.Mesh>(null);

  const navRef = useRef<SharkNavState>({
    initialized: false,
    pos: new THREE.Vector3(3.15, -0.82, -9.2),
    vel: new THREE.Vector3(-1.15, 0.0, 0.4),
    dir: new THREE.Vector3(-0.945, 0.0, 0.327),
    target: new THREE.Vector3(-6.2, -0.4, -10.8),
    speed: 1.2,
    targetSpeed: 1.25,
    swimPhase: 0,
    waypointTimer: 6.0,
    mode: "roam",
    modeTimer: 0,
    approachCooldown: 7.5,
    passSide: -1,
    exitSide: -1,
    wasExiting: false,
    smoothYaw: 0.33,
    smoothPitch: 0,
    smoothBank: 0,
    turnBody: 0,
    turnTail: 0,
    turnPower: 0,
    seed: 1337,
  });

  const sharedUniforms = useMemo<SharkShaderUniforms>(
    () => ({
      uSwimPhase: { value: 0 },
      uTime: { value: 0 },
      uTurnBody: { value: 0 },
      uTurnTail: { value: 0 },
      uTurnPower: { value: 0 },
    }),
    []
  );

  const resources = useMemo(() => {
    const textures = createSharkTextures();
    const finTex = createSharkFinTexture();

    const bodyGeo = buildSharkBodyGeometry();
    const dorsal1Geo = buildFirstDorsalFin();
    const dorsal2Geo = buildSecondDorsalFin();
    const analGeo = buildAnalFin();
    const caudalGeo = buildCaudalFin();
    const leftPecGeo = buildPectoralFin(1);
    const rightPecGeo = buildPectoralFin(-1);
    const leftPelvicGeo = buildPelvicFin(1);
    const rightPelvicGeo = buildPelvicFin(-1);
    const teethGeo = buildJawTeethGeometry();
    const gumGeo = buildGumArchesGeometry();
    const lowerJawGeo = buildLowerJawGeometry();
    const mouthCavityGeo = buildMouthInteriorGeometry();

    // Bake head details in shark-body-local coords so they bend seamlessly with the snout!
    const eyeLeftGeo = new THREE.SphereGeometry(0.105, 10, 8);
    eyeLeftGeo.translate(-3.26, 0.24, 0.59);
    const eyeRightGeo = new THREE.SphereGeometry(0.105, 10, 8);
    eyeRightGeo.translate(-3.26, 0.24, -0.59);

    const bodyMat = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: 0.055,
      roughness: 0.56,
      metalness: 0.05,
      color: new THREE.Color("#e4ecf0"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSharkSwimShader(bodyMat, sharedUniforms, "shark-body-v2", null, true);

    const finMat = new THREE.MeshStandardMaterial({
      map: finTex,
      roughness: 0.58,
      metalness: 0.04,
      color: new THREE.Color("#dbe5ea"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSharkSwimShader(finMat, sharedUniforms, "shark-midline-fin-v2", null, true);

    // Pectorals welded strictly to torso spine at x = -1.42
    const pecMat = new THREE.MeshStandardMaterial({
      map: finTex,
      roughness: 0.56,
      metalness: 0.04,
      color: new THREE.Color("#dbe5ea"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSharkSwimShader(pecMat, sharedUniforms, "shark-pec-fin-v2", -1.42, true);

    // Pelvics welded strictly to belly spine at x = +0.88
    const pelvicMat = new THREE.MeshStandardMaterial({
      map: finTex,
      roughness: 0.58,
      metalness: 0.04,
      color: new THREE.Color("#dbe5ea"),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    injectSharkSwimShader(pelvicMat, sharedUniforms, "shark-pelvic-fin-v2", 0.88, true);

    const teethMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#e8ecea"),
      roughness: 0.30,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    injectSharkSwimShader(teethMat, sharedUniforms, "shark-teeth-v3", null, false);

    const gumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#7f555b"),
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    injectSharkSwimShader(gumMat, sharedUniforms, "shark-gum-v3", null, false);

    const jawMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#c8d2d8"),
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    injectSharkSwimShader(jawMat, sharedUniforms, "shark-lower-jaw-v1", null, true);

    const eyeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#070b0f"),
      roughness: 0.14,
      metalness: 0.18,
    });
    injectSharkSwimShader(eyeMat, sharedUniforms, "shark-eye-v2", null, false);

    const mouthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#140a0d"),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    injectSharkSwimShader(mouthMat, sharedUniforms, "shark-mouth-v3", null, false);

    return {
      textures,
      finTex,
      bodyGeo,
      dorsal1Geo,
      dorsal2Geo,
      analGeo,
      caudalGeo,
      leftPecGeo,
      rightPecGeo,
      leftPelvicGeo,
      rightPelvicGeo,
      teethGeo,
      gumGeo,
      lowerJawGeo,
      eyeLeftGeo,
      eyeRightGeo,
      mouthCavityGeo,
      bodyMat,
      finMat,
      pecMat,
      pelvicMat,
      teethMat,
      gumMat,
      jawMat,
      eyeMat,
      mouthMat,
    };
  }, [sharedUniforms]);

  useEffect(() => {
    return () => {
      sharkWakeState.active = 0;
      resources.textures.map.dispose();
      resources.textures.bumpMap.dispose();
      resources.finTex.dispose();
      resources.bodyGeo.dispose();
      resources.dorsal1Geo.dispose();
      resources.dorsal2Geo.dispose();
      resources.analGeo.dispose();
      resources.caudalGeo.dispose();
      resources.leftPecGeo.dispose();
      resources.rightPecGeo.dispose();
      resources.leftPelvicGeo.dispose();
      resources.rightPelvicGeo.dispose();
      resources.teethGeo.dispose();
      resources.gumGeo.dispose();
      resources.lowerJawGeo.dispose();
      resources.eyeLeftGeo.dispose();
      resources.eyeRightGeo.dispose();
      resources.mouthCavityGeo.dispose();
      resources.bodyMat.dispose();
      resources.finMat.dispose();
      resources.pecMat.dispose();
      resources.pelvicMat.dispose();
      resources.teethMat.dispose();
      resources.gumMat.dispose();
      resources.jawMat.dispose();
      resources.eyeMat.dispose();
      resources.mouthMat.dispose();
    };
  }, [resources]);

  useFrame(({ clock, camera }, delta) => {
    const group = sharkGroupRef.current;
    if (!group) return;

    const p = scrollState.smoothProgress;
    const nav = navRef.current;
    const isMobile = scrollState.isMobile;
    const dt = Math.min(delta, 0.05);

    // Authoritative Scene 1 boundary: never roam or remain visible into Whale scene (p >= 0.24)
    if (p >= SHARK_HARD_HIDE_P) {
      group.visible = false;
      nav.wasExiting = true;
      sharkWakeState.active = 0;
      sharkWakeState.proximity = 0;
      return;
    }
    group.visible = true;

    if (!nav.initialized) {
      nav.initialized = true;
      nav.pos.set(
        isMobile ? 2.1 : 3.15,
        isMobile ? -1.0 : -0.82,
        isMobile ? -10.6 : -9.2
      );
      nav.dir.set(-0.945, 0.0, 0.327).normalize();
      nav.vel.copy(nav.dir).multiplyScalar(1.2);
      nav.smoothYaw = Math.atan2(nav.dir.z, -nav.dir.x);
      nav.smoothPitch = 0;
      nav.smoothBank = 0;
      nav.mode = "roam";
      nav.approachCooldown = 7.0 + nextRand(nav) * 3.0;
      pickScene1Waypoint(nav, isMobile);
    }

    const exitT = clamp01((p - SHARK_EXIT_START) / (SHARK_EXIT_END - SHARK_EXIT_START));
    const exitEase = exitT * exitT * (3 - 2 * exitT);
    const isExiting = exitT > 0.001;

    if (isExiting && !nav.wasExiting) {
      nav.exitSide = nav.dir.x >= 0 ? 1 : -1;
      nav.wasExiting = true;
    } else if (!isExiting && nav.wasExiting) {
      nav.wasExiting = false;
      nav.mode = "roam";
      nav.approachCooldown = 6.5 + nextRand(nav) * 4.5;
      pickScene1Waypoint(nav, isMobile);
    }

    const motion = scrollState.reducedMotion ? 0 : 1;
    // Constant true 3D scale — proximity illusion comes strictly from real 3D perspective & depth!
    const scale = isMobile ? 0.44 : 0.64;

    if (motion === 0) {
      const heroX = isMobile ? 2.1 : 3.15;
      const heroY = isMobile ? -1.0 : -0.82;
      const heroZ = isMobile ? -10.6 : -9.2;
      group.position.set(
        heroX + nav.exitSide * exitEase * 14.0,
        heroY - exitEase * 4.8,
        heroZ - exitEase * 18.0
      );
      group.scale.setScalar(scale);
      group.rotation.order = "YZX";
      group.rotation.set(0.03, 0.33, exitEase * 0.24);
      sharedUniforms.uTime.value = 0;
      sharedUniforms.uSwimPhase.value = 0;
      sharedUniforms.uTurnBody.value = 0;
      sharedUniforms.uTurnTail.value = 0;
      sharedUniforms.uTurnPower.value = 0;
      sharkWakeState.active = 0;
      sharkWakeState.proximity = 0;
      return;
    }

    const xBound = isMobile ? 5.2 : 8.8;
    const yMin = isMobile ? -2.25 : -2.5;
    const yMax = isMobile ? 0.75 : 1.1;
    const zFar = isMobile ? -16.2 : -16.6;
    // During close-screen approach/turnAcross, allow real 3D movement right up to the invisible glass barrier
    const zRoamNear = isMobile ? -7.2 : -5.8;
    const zGlassLimit = camera.position.z - (isMobile ? 4.5 : 4.25);

    if (!isExiting) {
      nav.modeTimer += dt;

      if (nav.mode === "roam") {
        nav.approachCooldown -= dt;
        nav.waypointTimer -= dt;

        // Occasionally leave distant roaming to swim straight toward the viewer / invisible glass
        if (nav.approachCooldown <= 0 && p < 0.065) {
          nav.mode = "approach";
          nav.modeTimer = 0;
          nav.passSide = nav.pos.x >= camera.position.x ? -1 : 1;
          const offX = (nextRand(nav) - 0.5) * (isMobile ? 1.4 : 2.3);
          const offY = -0.35 + (nextRand(nav) - 0.5) * 0.55;
          nav.target.set(
            camera.position.x + offX,
            THREE.MathUtils.clamp(camera.position.y + offY, yMin + 0.5, yMax + 0.35),
            camera.position.z - (isMobile ? 4.9 : 4.8)
          );
          nav.targetSpeed = isMobile ? 1.25 : 1.48;
        } else if (nav.waypointTimer <= 0 || nav.pos.distanceTo(nav.target) < 1.8) {
          pickScene1Waypoint(nav, isMobile);
        }
      } else if (nav.mode === "approach") {
        // Track slight camera parallax so the shark genuinely approaches the viewer
        const noseZ = nav.pos.z + nav.dir.z * (4.23 * scale);
        const noseDist = camera.position.z - noseZ;
        // Initiate smooth biological S-curve turn across the screen before reaching glass clipping range
        if (noseDist <= (isMobile ? 2.85 : 2.65) || nav.modeTimer > 8.5) {
          nav.mode = "turnAcross";
          nav.modeTimer = 0;
          nav.target.set(
            camera.position.x + nav.passSide * (isMobile ? 6.4 : 9.8),
            THREE.MathUtils.clamp(
              camera.position.y - 0.55 + (nextRand(nav) - 0.5) * 0.5,
              yMin + 0.3,
              yMax
            ),
            camera.position.z - (isMobile ? 7.0 : 6.6)
          );
          nav.targetSpeed = isMobile ? 1.4 : 1.72;
        }
      } else if (nav.mode === "turnAcross") {
        const crossedSide = (nav.pos.x - camera.position.x) * nav.passSide;
        if (crossedSide > (isMobile ? 4.2 : 6.4) || nav.modeTimer > 7.5) {
          nav.mode = "retreat";
          nav.modeTimer = 0;
          nav.target.set(
            nav.passSide * (isMobile ? 3.2 : 5.4) * (nextRand(nav) > 0.35 ? 1 : -1),
            yMin + 0.7 + nextRand(nav) * 1.4,
            zFar + 1.8 + nextRand(nav) * 3.0
          );
          nav.targetSpeed = 1.2 + nextRand(nav) * 0.35;
        }
      } else if (nav.mode === "retreat") {
        if (nav.pos.z < -10.5 || nav.modeTimer > 7.5) {
          nav.mode = "roam";
          nav.modeTimer = 0;
          nav.approachCooldown = 11.0 + nextRand(nav) * 7.0;
          pickScene1Waypoint(nav, isMobile);
        }
      }

      _toTarget.subVectors(nav.target, nav.pos);
      if (_toTarget.lengthSq() > 0.0001) {
        _desiredDir.copy(_toTarget).normalize();
      } else {
        _desiredDir.copy(nav.dir);
      }

      // Soft volume margins (relaxed in X/Z during close-screen approach & cross-turn)
      const isClosePhase = nav.mode === "approach" || nav.mode === "turnAcross";
      const margin = 1.8;
      if (!isClosePhase) {
        if (nav.pos.x > xBound - margin) _desiredDir.x -= (nav.pos.x - (xBound - margin)) * 0.75;
        if (nav.pos.x < -xBound + margin) _desiredDir.x += (-xBound + margin - nav.pos.x) * 0.75;
        if (nav.pos.z > zRoamNear - 1.1) _desiredDir.z -= (nav.pos.z - (zRoamNear - 1.1)) * 0.85;
      }
      if (nav.pos.y > yMax + 0.3) _desiredDir.y -= (nav.pos.y - (yMax + 0.3)) * 1.0;
      if (nav.pos.y < yMin + 0.4) _desiredDir.y += (yMin + 0.4 - nav.pos.y) * 1.0;
      if (nav.pos.z < zFar + 1.4) _desiredDir.z += (zFar + 1.4 - nav.pos.z) * 0.85;

      // Invisible glass anti-clipping steering: curve smoothly parallel if snout gets too close
      const predictedNoseZ = nav.pos.z + _desiredDir.z * (4.23 * scale);
      if (camera.position.z - predictedNoseZ < (isMobile ? 2.2 : 1.95)) {
        _desiredDir.z = Math.min(_desiredDir.z, -0.18);
        _desiredDir.x += nav.passSide * 0.85;
      }

      if (_desiredDir.lengthSq() > 0.0001) {
        _desiredDir.normalize();
      }
    } else {
      _exitTarget.set(nav.exitSide * xBound, yMin + 0.15, zFar + 0.6);
      _exitDir.subVectors(_exitTarget, nav.pos);
      if (_exitDir.lengthSq() > 0.0001) {
        _exitDir.normalize();
      } else {
        _exitDir.set(nav.exitSide * 0.65, -0.22, -0.73).normalize();
      }

      _toTarget.subVectors(nav.target, nav.pos);
      if (_toTarget.lengthSq() > 0.0001) {
        _toTarget.normalize();
      } else {
        _toTarget.copy(nav.dir);
      }
      _desiredDir
        .copy(_toTarget)
        .multiplyScalar(1.0 - exitEase)
        .addScaledVector(_exitDir, exitEase);
      if (_desiredDir.lengthSq() > 0.0001) {
        _desiredDir.normalize();
      }
    }

    // Gentler inertia normally; slightly more responsive flexible curve during close glass turn
    const turnResponsiveness = isExiting
      ? 1.35 + exitEase * 1.0
      : nav.mode === "turnAcross"
        ? 1.25
        : nav.mode === "approach"
          ? 0.88
          : 0.72;
    const turnBlend = 1 - Math.exp(-dt * turnResponsiveness);
    nav.dir.lerp(_desiredDir, turnBlend).normalize();

    const desiredSpeed = isExiting
      ? THREE.MathUtils.lerp(nav.targetSpeed, 2.15, exitEase)
      : nav.targetSpeed;
    nav.speed += (desiredSpeed - nav.speed) * (1 - Math.exp(-dt * 1.2));

    nav.vel.copy(nav.dir).multiplyScalar(nav.speed);
    nav.pos.addScaledVector(nav.vel, dt);

    // Hard glass-barrier safety clamp prevents any snout clipping into camera lens
    const activeZNear =
      nav.mode === "approach" || nav.mode === "turnAcross" ? zGlassLimit : zRoamNear;
    const activeXBound = nav.mode === "turnAcross" ? xBound + 3.2 : xBound;
    nav.pos.x = THREE.MathUtils.clamp(nav.pos.x, -activeXBound, activeXBound);
    nav.pos.y = THREE.MathUtils.clamp(nav.pos.y, yMin, yMax + 0.45);
    nav.pos.z = THREE.MathUtils.clamp(nav.pos.z, zFar, activeZNear);

    const retreatCurve = Math.pow(exitEase, 1.35);
    _scrollExitOffset.set(
      nav.exitSide * retreatCurve * (isMobile ? 11.0 : 16.0),
      -retreatCurve * 4.4,
      -retreatCurve * 19.0
    );

    const bob = Math.sin(clock.elapsedTime * 0.52) * 0.12 * (1.0 - exitEase);
    group.position.set(
      nav.pos.x + _scrollExitOffset.x,
      nav.pos.y + bob + _scrollExitOffset.y,
      nav.pos.z + _scrollExitOffset.z
    );
    group.scale.setScalar(scale);

    // Compute target heading for local -X forward ("YZX": yaw -> pitch -> bank)
    const effVx = nav.vel.x + nav.exitSide * exitEase * 1.1;
    const effVy = nav.vel.y - exitEase * 0.65;
    const effVz = nav.vel.z - exitEase * 1.65;
    const horiz = Math.max(Math.hypot(effVx, effVz), 0.001);
    const targetYaw = Math.atan2(effVz, -effVx);
    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(effVy, horiz), -0.4, 0.48);

    let yawDiff = targetYaw - nav.smoothYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

    // Biological turning cascade:
    //   1) Flexible body curvature absorbs the turn first (`turnBody`)
    //   2) Rear & tail follow progressively with natural delay (`turnTail`)
    //   3) Overall heading yaw follows smoothly behind the flexing spine (no rigid jet pivot!)
    const turnSignal = THREE.MathUtils.clamp(yawDiff * 1.15, -1.0, 1.0);
    nav.turnBody += (turnSignal - nav.turnBody) * (1 - Math.exp(-dt * 3.8));
    nav.turnTail += (nav.turnBody - nav.turnTail) * (1 - Math.exp(-dt * 2.1));
    const turnPower = Math.min(1, Math.abs(nav.turnBody) * 0.7 + Math.abs(nav.turnTail) * 0.5);
    nav.turnPower += (turnPower - nav.turnPower) * (1 - Math.exp(-dt * 2.6));

    const rotDamp = 1 - Math.exp(-dt * 2.45);
    nav.smoothYaw += yawDiff * rotDamp;
    nav.smoothPitch += (targetPitch - nav.smoothPitch) * rotDamp;

    // Coordinated gentle banking roll linked to flexible turn curvature
    const targetBank = THREE.MathUtils.clamp(nav.turnBody * 0.16, -0.18, 0.18);
    nav.smoothBank += (targetBank - nav.smoothBank) * (1 - Math.exp(-dt * 2.3));

    // Weightier, organic tail-beat cadence with subtle non-mechanical variation
    const organicCadence = 1.0 + Math.sin(clock.elapsedTime * 0.43) * 0.08;
    const swimFreq = (1.05 + nav.speed * 0.55 + nav.turnPower * 0.42 + exitEase * 0.35) * organicCadence;
    nav.swimPhase += dt * swimFreq;

    sharedUniforms.uTime.value = clock.elapsedTime;
    sharedUniforms.uSwimPhase.value = nav.swimPhase;
    sharedUniforms.uTurnBody.value = nav.turnBody;
    sharedUniforms.uTurnTail.value = nav.turnTail;
    sharedUniforms.uTurnPower.value = nav.turnPower;

    const headCounter = Math.sin(nav.swimPhase) * 0.022;
    group.rotation.order = "YZX";
    group.rotation.set(nav.smoothBank, nav.smoothYaw + headCounter, nav.smoothPitch);

    // Keep paired pectoral wings horizontally locked to torso spine + subtle turn trim
    const pecZ = evalSharkSpineOffset(-1.42, nav.swimPhase, nav.turnBody, nav.turnTail, nav.turnPower);
    if (leftPecRef.current && rightPecRef.current) {
      const glideTrim = Math.sin(nav.swimPhase * 0.5) * 0.022;
      const turnTrim = nav.turnBody * 0.085;
      leftPecRef.current.position.z = 0.64 + pecZ;
      rightPecRef.current.position.z = -0.64 + pecZ;
      leftPecRef.current.rotation.x = 0.46 + glideTrim - turnTrim;
      rightPecRef.current.rotation.x = -0.46 - glideTrim - turnTrim;
    }

    // Keep paired pelvic fins horizontally locked & tangent-aligned inside curved belly (zero gap!)
    const pelvicZ = evalSharkSpineOffset(0.88, nav.swimPhase, nav.turnBody, nav.turnTail, nav.turnPower);
    const pelvicSlope =
      (evalSharkSpineOffset(0.96, nav.swimPhase, nav.turnBody, nav.turnTail, nav.turnPower) -
        evalSharkSpineOffset(0.80, nav.swimPhase, nav.turnBody, nav.turnTail, nav.turnPower)) /
      0.16;
    const pelvicYaw = THREE.MathUtils.clamp(-Math.atan2(pelvicSlope, 1), -0.35, 0.35);
    if (leftPelvicRef.current && rightPelvicRef.current) {
      const pelvicTrim = nav.turnTail * 0.055;
      leftPelvicRef.current.position.z = 0.19 + pelvicZ;
      rightPelvicRef.current.position.z = -0.19 + pelvicZ;
      leftPelvicRef.current.rotation.order = "YZX";
      rightPelvicRef.current.rotation.order = "YZX";
      leftPelvicRef.current.rotation.set(0.52 - pelvicTrim, pelvicYaw, 0);
      rightPelvicRef.current.rotation.set(-0.52 - pelvicTrim, pelvicYaw, 0);
    }

    // Publish lightweight world-space wake state to Particles.tsx (strictly Scene 1)
    const camDist = camera.position.distanceTo(group.position);
    const proximity = clamp01(1 - (camDist - 4.2) / 9.0);
    sharkWakeState.active = 1.0 - exitEase * 0.85;
    sharkWakeState.pos.copy(group.position);
    sharkWakeState.dir.copy(nav.dir);
    sharkWakeState.speed = nav.speed;
    sharkWakeState.turnStrength = nav.turnPower;
    sharkWakeState.proximity = proximity;
    // Tail wake center trails cleanly behind shark along -dir
    sharkWakeState.tailPos
      .copy(group.position)
      .addScaledVector(nav.dir, -3.5 * scale);
  });

  return (
    <group ref={sharkGroupRef} visible>
      {/* Main muscular sculpted body */}
      <mesh geometry={resources.bodyGeo} material={resources.bodyMat} />

      {/* Midline fins pre-baked directly into shark-body space — zero seam drift possible */}
      <mesh geometry={resources.dorsal1Geo} material={resources.finMat} />
      <mesh geometry={resources.dorsal2Geo} material={resources.finMat} />
      <mesh geometry={resources.analGeo} material={resources.finMat} />
      <mesh geometry={resources.caudalGeo} material={resources.finMat} />

      {/* Sweeping left (+Z) pectoral wing welded at x = -1.42 */}
      <mesh
        ref={leftPecRef}
        geometry={resources.leftPecGeo}
        material={resources.pecMat}
        position={[-1.42, -0.52, 0.64]}
        rotation={[0.46, 0, 0]}
      />

      {/* Sweeping right (-Z) pectoral wing welded at x = -1.42 */}
      <mesh
        ref={rightPecRef}
        geometry={resources.rightPecGeo}
        material={resources.pecMat}
        position={[-1.42, -0.52, -0.64]}
        rotation={[-0.46, 0, 0]}
      />

      {/* Paired ventral pelvic fins welded deeply into belly at x = +0.88 */}
      <mesh
        ref={leftPelvicRef}
        geometry={resources.leftPelvicGeo}
        material={resources.pelvicMat}
        position={[0.88, -0.34, 0.19]}
        rotation={[0.52, 0, 0]}
      />
      <mesh
        ref={rightPelvicRef}
        geometry={resources.rightPelvicGeo}
        material={resources.pelvicMat}
        position={[0.88, -0.34, -0.19]}
        rotation={[-0.52, 0, 0]}
      />

      {/* Head details baked into shark-body space so they flex seamlessly with snout */}
      <mesh geometry={resources.lowerJawGeo} material={resources.jawMat} />
      <mesh geometry={resources.mouthCavityGeo} material={resources.mouthMat} />
      <mesh geometry={resources.gumGeo} material={resources.gumMat} />
      <mesh geometry={resources.teethGeo} material={resources.teethMat} />
      <mesh geometry={resources.eyeLeftGeo} material={resources.eyeMat} />
      <mesh geometry={resources.eyeRightGeo} material={resources.eyeMat} />
    </group>
  );
}
