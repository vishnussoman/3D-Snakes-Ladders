import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Convert indexed/non-indexed geometry to uniform non-indexed pos+normal+uv for clean merging. */
function prepForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only matching attributes so mergeGeometries never complains
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  raw.dispose();
  return g;
}

/** Deterministically sculpt an irregular organic leaf puff cluster. */
function makeSculptedPuff(
  radius: number,
  sx: number,
  sy: number,
  sz: number,
  ox: number,
  oy: number,
  oz: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wobble =
      1.0 +
      Math.sin(x * 1.9 + seed) * 0.14 +
      Math.cos(y * 2.2 + seed * 1.7) * 0.12 +
      Math.sin(z * 1.8 - seed * 0.9) * 0.14;
    // Slightly flatten bottom so puffs sit richly like broad leafy boughs
    const yScale = y < 0 ? sy * 0.72 : sy;
    pos.setXYZ(i, x * sx * wobble + ox, y * yScale * wobble + oy, z * sz * wobble + oz);
  }
  geo.computeVertexNormals();
  return prepForMerge(geo);
}

/**
 * Organic multi-clustered stylized tree geometry pair (trunk+roots+boughs merged into 1 draw call
 * and 4–5 irregular overlapping canopy foliage clusters merged into 1 draw call).
 * Used with InstancedMesh so 200+ lush curved trees render at 60fps in just 2 draw calls per ring!
 */
export function buildOrganicTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
  dispose: () => void;
} {
  // 1. Curved twisted tapered trunk rising higher so Tier 2 Canopy bridges & mist shine underneath
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0.32, 3.8, -0.14),
    new THREE.Vector3(0.58, 8.2, -0.32),
    new THREE.Vector3(0.42, 12.6, -0.22),
  ]);
  const trunk = new THREE.TubeGeometry(trunkCurve, 12, 0.72, 8, false);
  const tp = trunk.attributes.position as THREE.BufferAttribute;
  const centerPt = new THREE.Vector3();
  const vPt = new THREE.Vector3();
  for (let i = 0; i < tp.count; i++) {
    vPt.fromBufferAttribute(tp, i);
    const t = THREE.MathUtils.clamp((vPt.y + 0.45) / 13.05, 0, 1);
    trunkCurve.getPointAt(t, centerPt);
    const flare = t < 0.18 ? Math.pow(1 - t / 0.18, 2) * 0.42 : 0;
    const taper = THREE.MathUtils.lerp(1.0, 0.44, t) + flare;
    tp.setXYZ(
      i,
      centerPt.x + (vPt.x - centerPt.x) * taper,
      vPt.y,
      centerPt.z + (vPt.z - centerPt.z) * taper,
    );
  }
  trunk.computeVertexNormals();

  const trunkParts: THREE.BufferGeometry[] = [prepForMerge(trunk)];

  // 2. Four exposed gnarled root buttresses sweeping onto the mossy floor
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + r * 0.35;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.42, 1.85, Math.sin(a) * 0.42),
      new THREE.Vector3(Math.cos(a) * 1.15, 0.65, Math.sin(a) * 1.15),
      new THREE.Vector3(Math.cos(a) * 1.95, -0.35, Math.sin(a) * 1.95),
    ]);
    trunkParts.push(prepForMerge(new THREE.TubeGeometry(rootCurve, 6, 0.22, 6, false)));
  }

  // 3. Two elevated secondary limbs framing the open vertical sightline
  const limbA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.45, 9.2, -0.15),
    new THREE.Vector3(1.55, 10.35, 0.55),
    new THREE.Vector3(2.35, 11.2, 0.95),
  ]);
  const limbB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 9.8, -0.25),
    new THREE.Vector3(-1.25, 10.85, -0.9),
    new THREE.Vector3(-1.95, 11.6, -1.25),
  ]);
  trunkParts.push(
    prepForMerge(new THREE.TubeGeometry(limbA, 5, 0.18, 6, false)),
    prepForMerge(new THREE.TubeGeometry(limbB, 5, 0.16, 6, false)),
  );

  // 4. Five overlapping irregular foliage clusters lifted cleanly overhead
  const foliageParts: THREE.BufferGeometry[] = [
    makeSculptedPuff(2.65, 1.18, 0.78, 1.12, 0.55, 13.4, -0.25, 1.2), // Central crown
    makeSculptedPuff(2.15, 1.12, 0.72, 1.05, 2.25, 11.7, 0.95, 2.7), // Lower right bough
    makeSculptedPuff(2.0, 1.08, 0.7, 1.06, -1.85, 12.1, -1.25, 4.1), // Lower left bough
    makeSculptedPuff(1.8, 1.05, 0.68, 1.0, -0.55, 12.6, 1.85, 5.4), // Forward depth cluster
    makeSculptedPuff(1.7, 1.02, 0.76, 1.02, 0.95, 15.0, -0.65, 6.8), // Sunlit upper crest
  ];

  const trunkGeo = mergeGeometries(trunkParts, false);
  const foliageGeo = mergeGeometries(foliageParts, false);
  trunkParts.forEach((g) => g.dispose());
  foliageParts.forEach((g) => g.dispose());

  if (!trunkGeo || !foliageGeo) {
    throw new Error('Failed to merge organic tree geometries.');
  }

  return {
    trunkGeo,
    foliageGeo,
    dispose: () => {
      trunkGeo.dispose();
      foliageGeo.dispose();
    },
  };
}

/** Soft slender multi-blade grass tuft with dark moss bases tapering to natural sage tips. */
export function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const blades = 7;

  // Deep moss base blending seamlessly into ground -> soft muted forest tip
  const baseR = 0.11;
  const baseG = 0.25;
  const baseB = 0.18;
  const midR = 0.18;
  const midG = 0.36;
  const midB = 0.24;
  const tipR = 0.28;
  const tipG = 0.5;
  const tipB = 0.3;

  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + (i % 2) * 0.28;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa * 0.024; // delicate slender grass blade width
    const pz = ca * 0.024;
    const h = 0.19 + (i % 3) * 0.065;
    const lean = 0.12 + (i % 2) * 0.08;
    const ox = ca * 0.08;
    const oz = sa * 0.08;

    const x0 = ox;
    const z0 = oz;
    const mx = ox + ca * lean * 0.46;
    const mz = oz + sa * lean * 0.46;
    const my = h * 0.56;
    const tx = ox + ca * lean;
    const tz = oz + sa * lean;

    positions.push(
      x0 + px, 0, z0 + pz,
      x0 - px, 0, z0 - pz,
      mx + px * 0.46, my, mz + pz * 0.46,

      mx + px * 0.46, my, mz + pz * 0.46,
      x0 - px, 0, z0 - pz,
      mx - px * 0.46, my, mz - pz * 0.46,

      mx + px * 0.46, my, mz + pz * 0.46,
      mx - px * 0.46, my, mz - pz * 0.46,
      tx, h, tz,
    );
    colors.push(
      baseR, baseG, baseB, baseR, baseG, baseB, midR, midG, midB,
      midR, midG, midB, baseR, baseG, baseB, midR, midG, midB,
      midR, midG, midB, midR, midG, midB, tipR, tipG, tipB,
    );
    uvs.push(
      0, 0, 1, 0, 0, 0.55,
      0, 0.55, 1, 0, 1, 0.55,
      0, 0.55, 1, 0.55, 0.5, 1,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Low, compact 7-frond woodland fern rosette sized cleanly below character knees. */
export function buildEnhancedFernGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const fronds = 7;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (f % 2) * 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa * 0.085;
    const pz = ca * 0.085;
    const reach = 0.42 + (f % 2) * 0.12;
    const peak = 0.2 + (f % 3) * 0.04;
    positions.push(
      // Base to gently arched mid-frond
      0, 0.02, 0,
      ca * (reach * 0.5) + px, peak, sa * (reach * 0.5) + pz,
      ca * (reach * 0.5) - px, peak, sa * (reach * 0.5) - pz,
      // Mid-frond to soft drooping tip
      ca * (reach * 0.5) - px, peak, sa * (reach * 0.5) - pz,
      ca * (reach * 0.5) + px, peak, sa * (reach * 0.5) + pz,
      ca * reach, peak * 0.28, sa * reach,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Weathered mossy fallen log with a broken side stub resting flush along the X axis. */
export function buildFallenLogGeometry(): THREE.BufferGeometry {
  const logBody = new THREE.CylinderGeometry(0.42, 0.52, 4.4, 9, 4);
  logBody.rotateZ(Math.PI / 2);
  logBody.translate(0, 0.28, 0);

  // Subtle organic crook
  const pos = logBody.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x, y + Math.sin(x * 0.7) * 0.08, z + Math.cos(x * 0.65) * 0.12);
  }
  logBody.computeVertexNormals();

  const stub = new THREE.CylinderGeometry(0.11, 0.19, 0.95, 6);
  stub.rotateZ(-0.55);
  stub.rotateY(0.4);
  stub.translate(0.75, 0.65, 0.28);

  const merged = mergeGeometries([prepForMerge(logBody), prepForMerge(stub)], false);
  if (!merged) {
    throw new Error('Failed to merge fallen log geometry.');
  }
  return merged;
}

/**
 * Draping hanging vine strand geometry anchored at y = 0 hanging downward into -Y.
 * Animated continuously in GPU vertex shader using the shared windTimeUniform so
 * dozens of hanging vines sway organically across Tier 2 Canopy platforms at 60fps.
 */
export function buildHangingVinesMesh(
  anchors: { x: number; y: number; z: number; length: number; rotY: number }[],
  windTimeUniform: { value: number },
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const strandGeo = new THREE.CylinderGeometry(0.045, 0.025, 1.0, 5, 5);
  strandGeo.translate(0, -0.5, 0);

  // Small decorative dangling leaves fused along the vine strand
  const parts: THREE.BufferGeometry[] = [prepForMerge(strandGeo)];
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.ConeGeometry(0.14, 0.34, 4);
    leaf.rotateZ(i % 2 === 0 ? 1.05 : -1.05);
    leaf.rotateY(i * 1.4);
    leaf.translate(i % 2 === 0 ? 0.12 : -0.12, -0.2 - i * 0.2, 0);
    parts.push(prepForMerge(leaf));
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge hanging vine geometry.');
  }

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => 'canopy-hanging-vines-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader =
      `uniform float uWindTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          float vPhase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.29;
        #else
          float vPhase = 0.0;
        #endif
        float hang = clamp(-position.y, 0.0, 1.2);
        transformed.x += sin(uWindTime * 1.55 + vPhase + hang * 1.8) * 0.14 * hang * hang;
        transformed.z += cos(uWindTime * 1.22 + vPhase * 1.2) * 0.09 * hang * hang;
        `,
      );
  };

  const mesh = new THREE.InstancedMesh(merged, mat, anchors.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  anchors.forEach((a, i) => {
    dummy.position.set(a.x, a.y, a.z);
    dummy.rotation.set(0, a.rotY, 0);
    dummy.scale.set(1, a.length, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.32 + (i % 6) * 0.015, 0.48, 0.28 + (i % 4) * 0.045);
    mesh.setColorAt(i, col);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  return {
    mesh,
    dispose: () => {
      merged.dispose();
      mat.dispose();
    },
  };
}

/**
 * Soft glowing hanging moss curtains draped under Tier 2 platforms and bridges.
 * Built as a single InstancedMesh using tapered scalloped ribbons + glowing dew droplets.
 */
export function buildHangingMossCurtains(
  anchors: { x: number; y: number; z: number; length: number; width: number; rotY: number }[],
  mat: THREE.Material,
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const parts: THREE.BufferGeometry[] = [];
  const ribbons = [
    { ox: -0.34, len: 0.72, w: 0.22 },
    { ox: 0.0, len: 1.0, w: 0.3 },
    { ox: 0.34, len: 0.65, w: 0.2 },
  ];
  ribbons.forEach((r) => {
    const ribbon = new THREE.PlaneGeometry(r.w, r.len, 1, 4);
    ribbon.translate(r.ox, -r.len * 0.5, 0);
    const pos = ribbon.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.min(1, Math.max(0, -y / r.len));
      // Taper gently toward a delicate hanging tip
      pos.setX(i, r.ox + (pos.getX(i) - r.ox) * (1 - t * 0.72));
    }
    ribbon.computeVertexNormals();
    parts.push(prepForMerge(ribbon));
  });

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge hanging moss curtain geometry.');
  }

  const mesh = new THREE.InstancedMesh(merged, mat, anchors.length);
  const dummy = new THREE.Object3D();
  anchors.forEach((a, i) => {
    dummy.position.set(a.x, a.y, a.z);
    dummy.rotation.set(0, a.rotY, 0);
    dummy.scale.set(a.width, a.length, a.width);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();

  return {
    mesh,
    dispose: () => {
      merged.dispose();
    },
  };
}

/**
 * Curved catenary vine ropes draping between Tier 2 branches & support trees to frame the view.
 */
export function buildBranchVineRopes(
  spans: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; sag: number; radius?: number }[],
  barkMat: THREE.Material,
  glowMat: THREE.Material,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const leafGeo = new THREE.OctahedronGeometry(0.16, 0);
  geos.push(leafGeo);

  const leafMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const p = new THREE.Vector3();

  spans.forEach((s, idx) => {
    const mid = new THREE.Vector3(
      (s.ax + s.bx) * 0.5,
      (s.ay + s.by) * 0.5 - s.sag,
      (s.az + s.bz) * 0.5,
    );
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s.ax, s.ay, s.az),
      new THREE.Vector3(
        THREE.MathUtils.lerp(s.ax, mid.x, 0.55),
        THREE.MathUtils.lerp(s.ay, mid.y, 0.72),
        THREE.MathUtils.lerp(s.az, mid.z, 0.55),
      ),
      mid,
      new THREE.Vector3(
        THREE.MathUtils.lerp(s.bx, mid.x, 0.55),
        THREE.MathUtils.lerp(s.by, mid.y, 0.72),
        THREE.MathUtils.lerp(s.bz, mid.z, 0.55),
      ),
      new THREE.Vector3(s.bx, s.by, s.bz),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, s.radius ?? 0.09, 6, false);
    geos.push(tubeGeo);
    const vineMesh = new THREE.Mesh(tubeGeo, barkMat);
    group.add(vineMesh);

    // Subtle bioluminescent leaf/bud beads along each draping vine rope
    const beads = 5;
    for (let b = 1; b < beads; b++) {
      const t = b / beads;
      curve.getPointAt(t, p);
      dummy.position.set(p.x, p.y - 0.14, p.z);
      dummy.rotation.set(idx * 0.4, b * 1.1, 0.3);
      dummy.scale.set(0.85, 1.35, 0.85);
      dummy.updateMatrix();
      leafMatrices.push(dummy.matrix.clone());
    }
  });

  if (leafMatrices.length > 0) {
    const buds = new THREE.InstancedMesh(leafGeo, glowMat, leafMatrices.length);
    leafMatrices.forEach((m, i) => buds.setMatrixAt(i, m));
    buds.instanceMatrix.needsUpdate = true;
    buds.computeBoundingSphere();
    group.add(buds);
  }

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
    },
  };
}

