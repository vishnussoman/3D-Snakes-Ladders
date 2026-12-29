import * as THREE from 'three';
import { ARENA_TERRAIN_RADIUS, getFloorHeight } from './arenaLayout';
import { getBridgeSurfaceY, sampleArcRamp } from './collision';
import { attachFresnelRim, type MaterialLibrary } from './materials';
import type { ArcRamp, BounceMushroom, DiskPlatform, RibbonBridge } from './types';

export interface ExplorerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfTail: THREE.Mesh;
  dispose: () => void;
}

/** Rich sunlit-to-deep-teal sky dome with soft drifting clouds, solar halo, and emerging night stars. */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(235, 36, 22);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0f2429) },
      midColor: { value: new THREE.Color(0x1f5c4d) },
      horizonColor: { value: new THREE.Color(0xffe0a3) },
      sunDir: { value: new THREE.Vector3(0.42, 0.72, 0.3).normalize() },
      sunColor: { value: new THREE.Color(0xffe0a3) },
      nightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float nightFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.32, h));
        col = mix(col, topColor, smoothstep(0.24, 0.9, h));

        // Warm horizon atmospheric glow band
        float haze = exp(-abs(h - 0.02) * 7.5);
        col = mix(col, horizonColor, haze * 0.25);

        // Soft drifting wispy clouds above horizon
        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.28) * 1.35 + vec2(uTime * 0.008, uTime * 0.003);
          float c = noise(cloudUv) * 0.6 + noise(cloudUv * 2.3 - uTime * 0.012) * 0.4;
          float cloudMask = smoothstep(0.56, 0.86, c) * smoothstep(0.02, 0.22, dir.y);
          vec3 cloudCol = mix(sunColor, vec3(0.95, 0.97, 1.0), 0.35) * (1.0 - nightFactor * 0.65);
          col = mix(col, cloudCol, cloudMask * 0.26);
        }

        // Solar / Lunar disc and soft scattering halo
        float cosTheta = max(dot(dir, normalize(sunDir)), 0.0);
        float glow = pow(cosTheta, 14.0);
        float core = pow(cosTheta, 190.0);
        col += sunColor * (glow * 0.36 + core * 0.88);

        // Twinkling stars fading in during Twilight & Moonlit phases
        if (nightFactor > 0.02 && dir.y > 0.08) {
          vec2 starGrid = floor(dir.xz / (dir.y + 0.15) * 48.0);
          float s = hash21(starGrid);
          if (s > 0.986) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + s * 90.0);
            float starFade = smoothstep(0.08, 0.35, dir.y) * nightFactor;
            col += vec3(0.85, 0.96, 1.0) * twinkle * starFade * 0.85;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.uniforms = mat.uniforms;
  return mesh;
}

/** Vertex-colored mossy forest bowl terrain extending smoothly into perimeter cliffs. */
export function createTerrainMesh(mats: MaterialLibrary): THREE.Mesh {
  const segs = 104;
  const geo = new THREE.PlaneGeometry(ARENA_TERRAIN_RADIUS * 2, ARENA_TERRAIN_RADIUS * 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cShadow = new THREE.Color(0x0f2429);   // deep forest shadows in hollows & cliff bases
  const cMidTeal = new THREE.Color(0x1f5c4d);  // rich teal-emerald mid moss
  const cMidGreen = new THREE.Color(0x388e5a); // vibrant forest moss
  const cSunTip = new THREE.Color(0x88c963);   // sunlit grassy hill crests
  const cPath = new THREE.Color(0x8c7a56);     // warm earthen sunlit glade
  const cCliff = new THREE.Color(0x173236);    // misty perimeter rock walls
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getFloorHeight(x, z);
    pos.setY(i, y);

    const r = Math.hypot(x, z);
    const waveA = (Math.sin(x * 0.12) * Math.cos(z * 0.11) + 1) * 0.5;
    const waveB = (Math.sin((x - z) * 0.08 + 1.3) + 1) * 0.5;
    cTmp.copy(cMidTeal).lerp(cMidGreen, waveA);

    // Sunken hollows deepen toward #0f2429; raised mounds & crests catch warm sunlit #88c963
    if (y < 0.0) {
      cTmp.lerp(cShadow, Math.min(0.62, Math.abs(y) * 0.42));
    } else if (r < 36) {
      cTmp.lerp(cSunTip, Math.min(0.46, y * 0.24 + waveB * 0.14));
    }

    // Warm sunlit clearing ring beneath the Golden Tree and along spawn path
    const clearingBlend =
      Math.max(0, 1 - Math.abs(r - 7.8) / 5.2) * 0.36 +
      (Math.abs(x) < 4.5 && z > 2 && z < 26 ? (1 - Math.abs(x) / 4.5) * 0.38 : 0);
    cTmp.lerp(cPath, Math.min(0.55, clearingBlend));

    // Blend smoothly into dark misty perimeter cliffs beyond playable bowl
    if (r > 38) {
      const cliffT = Math.min(1, (r - 38) / 28);
      cTmp.lerp(cCliff, cliffT * 0.82);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mats.terrain);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Build a tapered, organically curved tube geometry along any CatmullRomCurve3.
 * Used for hero trunks, gnarled roots, and sprawling Tier 2 branches with zero straight cylinders.
 */
function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 9,
  flareBase = 0,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const flare = flareBase > 0 ? Math.pow(Math.max(0, 1 - t * 3.8), 2) * flareBase : 0;
    const baseR = THREE.MathUtils.lerp(radiusStart, radiusEnd, t) + flare;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const flute = flareBase > 0 ? 1 + Math.sin(v * 5 + t * 4.5) * 0.1 * Math.max(0, 1 - t * 1.6) : 1;
      const r = baseR * flute;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      n.x = cos * N.x + sin * B.x;
      n.y = cos * N.y + sin * B.y;
      n.z = cos * N.z + sin * B.z;
      n.normalize();
      positions.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
      uvs.push(j / radialSegments, t * 3.2);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Displaced DodecahedronGeometry foliage blob with vertical warm-to-cool green vertex coloring. */
function createLeafBlobGeometry(
  seed: number,
  colorLowHex: number,
  colorHighHex: number,
): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(colorLowHex);
  const cHigh = new THREE.Color(colorHighHex);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wobble =
      1.0 +
      Math.sin(x * 2.2 + seed) * 0.14 +
      Math.cos(y * 2.6 + seed * 1.4) * 0.11 +
      Math.sin(z * 2.1 - seed * 0.8) * 0.14;
    const yFlatten = y < 0 ? 0.68 : 1.0;
    pos.setXYZ(i, x * wobble, y * wobble * yFlatten, z * wobble);

    const hT = THREE.MathUtils.clamp((y + 0.9) / 1.8, 0, 1);
    cTmp.copy(cLow).lerp(cHigh, hT * hT * 0.92 + 0.08);
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export interface ExplorerPalette {
  tunic: number;
  scarf: number;
  hat?: number;
  pack?: number;
}

/**
 * Charming stylized 3D Explorer character (16-part composite THREE.Group).
 * Bottom-center pivot at y = 0 so boot soles rest strictly flush on every surface.
 */
export function createExplorerCharacter(palette?: ExplorerPalette): ExplorerRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const tunicMat = track(new THREE.MeshStandardMaterial({ color: palette?.tunic ?? 0x3f7b65, roughness: 0.72, metalness: 0.04 }));
  const pantsMat = track(new THREE.MeshStandardMaterial({ color: 0x3d362f, roughness: 0.86, metalness: 0.0 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.68, metalness: 0.0 }));
  const leatherMat = track(new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.64, metalness: 0.08 }));
  const hatMat = track(new THREE.MeshStandardMaterial({ color: palette?.hat ?? 0x9b7245, roughness: 0.72, metalness: 0.04 }));
  const scarfMat = track(new THREE.MeshStandardMaterial({ color: palette?.scarf ?? 0xd9613a, roughness: 0.82, metalness: 0.0 }));
  const packMat = track(new THREE.MeshStandardMaterial({ color: palette?.pack ?? 0xb58143, roughness: 0.76, metalness: 0.02 }));
  const bedrollMat = track(new THREE.MeshStandardMaterial({ color: 0x5c8b72, roughness: 0.88, metalness: 0.0 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xf0c14b, roughness: 0.24, metalness: 0.92 }));
  const eyeMat = track(new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.18, metalness: 0.1 }));

  // Subtle Fresnel rim-light glow so player & rival explorers pop against deep teal shadows on small screens
  const rimCol = palette ? 0x00f5d4 : 0xffbe76;
  attachFresnelRim(tunicMat, rimCol, palette ? 0.52 : 0.72, 2.3);
  attachFresnelRim(hatMat, rimCol, palette ? 0.44 : 0.65, 2.4);
  attachFresnelRim(scarfMat, rimCol, palette ? 0.48 : 0.68, 2.2);
  attachFresnelRim(packMat, rimCol, 0.36, 2.5);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs pivoted at hip height (y = 0.66) so boots rest exactly at y = 0
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, 0.66, 0);
    const legGeo = track(new THREE.CapsuleGeometry(0.1, 0.32, 6, 10));
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.y = -0.26;
    legMesh.castShadow = true;
    hip.add(legMesh);

    const bootGeo = track(new THREE.BoxGeometry(0.2, 0.16, 0.3));
    const boot = new THREE.Mesh(bootGeo, leatherMat);
    boot.position.set(0, -0.58, -0.04); // toes face -Z forward
    boot.castShadow = true;
    hip.add(boot);
    return hip;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Capsule torso
  const torsoGeo = track(new THREE.CapsuleGeometry(0.28, 0.42, 8, 14));
  const torso = new THREE.Mesh(torsoGeo, tunicMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Leather belt & brass buckle
  const beltGeo = track(new THREE.CylinderGeometry(0.285, 0.29, 0.09, 14));
  const belt = new THREE.Mesh(beltGeo, leatherMat);
  belt.position.y = 0.84;
  bodyPivot.add(belt);

  const buckleGeo = track(new THREE.BoxGeometry(0.1, 0.08, 0.06));
  const buckle = new THREE.Mesh(buckleGeo, brassMat);
  buckle.position.set(0, 0.84, -0.28);
  bodyPivot.add(buckle);

  // Terracotta scarf collar + fluttering tail behind
  const collarGeo = track(new THREE.TorusGeometry(0.23, 0.065, 8, 16));
  const collar = new THREE.Mesh(collarGeo, scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.38;
  collar.castShadow = true;
  bodyPivot.add(collar);

  const scarfTailGeo = track(new THREE.BoxGeometry(0.13, 0.36, 0.04));
  scarfTailGeo.translate(0, -0.18, 0);
  const scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
  scarfTail.position.set(0.1, 1.37, 0.23);
  scarfTail.rotation.x = 0.35;
  bodyPivot.add(scarfTail);

  // Expedition Backpack on +Z back
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.06, 0.32);
  const packBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.48, 0.24)), packMat);
  packBody.castShadow = true;
  packGroup.add(packBody);

  const packFlap = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.16, 0.26)), leatherMat);
  packFlap.position.set(0, 0.19, 0.01);
  packGroup.add(packFlap);

  const packBuckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.08, 0.04)), brassMat);
  packBuckle.position.set(0, 0.12, 0.14);
  packGroup.add(packBuckle);

  const bedroll = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 10)), bedrollMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.32, 0);
  bedroll.castShadow = true;
  packGroup.add(bedroll);

  bodyPivot.add(packGroup);

  // Articulated arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 1.24, 0);
    const armGeo = track(new THREE.CapsuleGeometry(0.08, 0.34, 6, 10));
    const arm = new THREE.Mesh(armGeo, tunicMat);
    arm.position.y = -0.22;
    arm.castShadow = true;
    shoulder.add(arm);

    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 10, 8)), skinMat);
    hand.position.y = -0.45;
    shoulder.add(hand);
    return shoulder;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Head + Explorer Hat
  const head = new THREE.Group();
  head.position.y = 1.66;
  const skull = new THREE.Mesh(track(new THREE.SphereGeometry(0.25, 14, 12)), skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Expressive eyes facing -Z forward
  const eyeGeo = track(new THREE.SphereGeometry(0.032, 8, 8));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.085, 0.02, -0.225);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.085, 0.02, -0.225);
  head.add(eyeL, eyeR);

  // Wide-brimmed explorer hat
  const hatBrim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.48, 0.055, 18)), hatMat);
  hatBrim.position.y = 0.14;
  hatBrim.rotation.x = -0.05;
  hatBrim.castShadow = true;
  head.add(hatBrim);

  const hatCrown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.25, 0.22, 14)), hatMat);
  hatCrown.position.y = 0.26;
  hatCrown.castShadow = true;
  head.add(hatCrown);

  const hatBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.252, 0.256, 0.05, 14)), leatherMat);
  hatBand.position.y = 0.185;
  head.add(hatBand);

  const hatBadge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10)), brassMat);
  hatBadge.rotation.x = Math.PI / 2;
  hatBadge.position.set(0, 0.21, -0.255);
  head.add(hatBadge);

  bodyPivot.add(head);

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfTail,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Grand centerpiece Golden Canopy Tree built with a twisted tapered curved trunk and golden crown blobs. */
export function createGoldenCrownTree(mats: MaterialLibrary): {
  group: THREE.Group;
  lanterns: THREE.Mesh[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const lanterns: THREE.Mesh[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  // Sculpted twisted tapering trunk rising cleanly from inside the central mound up to the sunlit crown
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.2, 0),
    new THREE.Vector3(0.32, 6.5, -0.25),
    new THREE.Vector3(-0.38, 14.5, 0.3),
    new THREE.Vector3(0.24, 22.8, -0.18),
    new THREE.Vector3(0, 30.2, 0),
  ]);
  const trunk = new THREE.Mesh(
    track(createTaperedTubeGeometry(trunkCurve, 26, 2.75, 1.55, 12, 0.95)),
    mats.goldBark,
  );
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Flared tapering root buttresses sweeping organically over the raised central mound
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.14;
    const swirl = a + 0.22 * (i % 2 === 0 ? 1 : -1);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 1.4, 7.2, Math.sin(a) * 1.4),
      new THREE.Vector3(Math.cos(swirl) * 3.9, 3.0, Math.sin(swirl) * 3.9),
      new THREE.Vector3(Math.cos(a) * 6.8, 0.35, Math.sin(a) * 6.8),
      new THREE.Vector3(Math.cos(a) * 8.4, -0.8, Math.sin(a) * 8.4),
    ]);
    const rootMesh = new THREE.Mesh(
      track(createTaperedTubeGeometry(curve, 12, 0.95, 0.22, 8)),
      mats.goldBark,
    );
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  // Sprawling Tier 2 mid-height framing branches wrapping outward toward the Canopy ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const midBranch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 1.5, 11.4, Math.sin(a) * 1.5),
      new THREE.Vector3(Math.cos(a) * 4.8, 10.6, Math.sin(a) * 4.8),
      new THREE.Vector3(Math.cos(a + 0.16) * 8.4, 12.2, Math.sin(a + 0.16) * 8.4),
    ]);
    const mb = new THREE.Mesh(
      track(createTaperedTubeGeometry(midBranch, 10, 0.56, 0.16, 7)),
      mats.goldBark,
    );
    mb.castShadow = true;
    group.add(mb);
  }

  // Glowing golden sap rings wrapping trunk at key sightline elevations
  [10.2, 21.8, 27.6].forEach((ry, idx) => {
    const rr = 2.48 - idx * 0.32;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(rr, 0.13, 8, 30)), mats.goldGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  });

  // Sweeping golden boughs with tapering curves & displaced Dodecahedron foliage blobs
  const goldBlobGeo = track(createLeafBlobGeometry(1.7, 0xd88c00, 0xffe0a3));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.18;
    const endR = 9.8 + (i % 2) * 3.1;
    const endY = 31.2 + (i % 3) * 1.9;
    const bendA = a + (i % 2 === 0 ? 0.18 : -0.18);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 1.25, 25.0, Math.sin(a) * 1.25),
      new THREE.Vector3(Math.cos(bendA) * (endR * 0.52), 29.6, Math.sin(bendA) * (endR * 0.52)),
      new THREE.Vector3(Math.cos(a) * endR, endY, Math.sin(a) * endR),
    ]);
    const bough = new THREE.Mesh(
      track(createTaperedTubeGeometry(curve, 12, 0.68, 0.18, 7)),
      mats.goldBark,
    );
    bough.castShadow = true;
    group.add(bough);

    // Multi-blob golden crown cluster atop each bough
    const puffMain = new THREE.Mesh(goldBlobGeo, mats.foliageGold);
    puffMain.position.set(Math.cos(a) * endR, endY + 1.2, Math.sin(a) * endR);
    puffMain.scale.set(4.9, 2.7, 4.5);
    puffMain.rotation.set(0.08 * (i % 3), a, -0.06);
    puffMain.castShadow = true;
    group.add(puffMain);

    const puffSub = new THREE.Mesh(goldBlobGeo, mats.foliageGold);
    puffSub.position.set(Math.cos(bendA) * (endR * 0.72), endY + 2.5, Math.sin(bendA) * (endR * 0.72));
    puffSub.scale.set(3.2, 1.9, 3.0);
    puffSub.rotation.y = a + 1.1;
    group.add(puffSub);

    // Hanging golden lantern pod for crisp vertical visibility from Tier 1 & 2
    const pod = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.45, 0)), mats.goldGlow);
    pod.position.set(Math.cos(a) * (endR * 0.72), 27.6 - (i % 2) * 1.1, Math.sin(a) * (endR * 0.72));
    group.add(pod);
    lanterns.push(pod);
  }

  // Grand central golden crown dome tufts
  const crownTufts: [number, number, number, number, number][] = [
    [0, 36.2, 0, 8.2, 4.3],
    [4.6, 34.4, 2.8, 5.4, 3.2],
    [-4.8, 34.1, 2.2, 5.2, 3.1],
    [1.4, 34.6, -5.0, 5.6, 3.2],
    [-2.6, 33.9, -4.2, 4.9, 2.8],
  ];
  crownTufts.forEach(([x, y, z, sx, sy], idx) => {
    const puff = new THREE.Mesh(goldBlobGeo, mats.foliageGold);
    puff.position.set(x, y, z);
    puff.scale.set(sx, sy, sx * 0.92);
    puff.rotation.y = idx * 1.3;
    puff.castShadow = true;
    group.add(puff);
  });

  // Gilded finial crown ring hovering gently above sanctuary
  const halo = new THREE.Mesh(track(new THREE.TorusGeometry(4.3, 0.16, 10, 42)), mats.goldTrim);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 29.1;
  group.add(halo);

  return {
    group,
    lanterns,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

/** Towering ancient support tree with twisted tapered curved trunk, sprawling Tier 2 branches, and lush blobs. */
export function createSupportTree(
  x: number,
  z: number,
  radiusBottom: number,
  radiusTop: number,
  height: number,
  mats: MaterialLibrary,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const baseY = getFloorHeight(x, z);
  group.position.set(x, baseY, z);

  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const inwardAngle = Math.atan2(-z, -x);
  const perpX = -Math.sin(inwardAngle);
  const perpZ = Math.cos(inwardAngle);
  const inX = Math.cos(inwardAngle);
  const inZ = Math.sin(inwardAngle);

  // Curved organic trunk leaning gently inward to cradle the Canopy bowl
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.8, 0),
    new THREE.Vector3(inX * 0.4 + perpX * 0.45, height * 0.28, inZ * 0.4 + perpZ * 0.45),
    new THREE.Vector3(inX * 0.9 - perpX * 0.35, height * 0.62, inZ * 0.9 - perpZ * 0.35),
    new THREE.Vector3(inX * 0.55, height + 1.2, inZ * 0.55),
  ]);
  const trunk = new THREE.Mesh(
    track(createTaperedTubeGeometry(trunkCurve, 20, radiusBottom * 1.06, radiusTop * 0.88, 10, 0.72)),
    mats.bark,
  );
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Flared tapering roots hugging the raised root mound
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.atan2(z, x);
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * radiusBottom * 0.55, 4.6, Math.sin(a) * radiusBottom * 0.55),
      new THREE.Vector3(Math.cos(a) * (radiusBottom + 1.4), 1.6, Math.sin(a) * (radiusBottom + 1.4)),
      new THREE.Vector3(Math.cos(a) * (radiusBottom + 3.2), -0.45, Math.sin(a) * (radiusBottom + 3.2)),
      new THREE.Vector3(Math.cos(a) * (radiusBottom + 4.4), -1.6, Math.sin(a) * (radiusBottom + 4.4)),
    ]);
    const rMesh = new THREE.Mesh(
      track(createTaperedTubeGeometry(rootCurve, 9, 0.68, 0.16, 7)),
      mats.bark,
    );
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    group.add(rMesh);
  }

  // Two sweeping Tier 2 cradle limbs arching sideways & inward for dramatic silhouette framing
  [-1, 1].forEach((side) => {
    const sAng = inwardAngle + side * 0.68;
    const tier2Y = 12 - baseY;
    const limb = new THREE.CatmullRomCurve3([
      new THREE.Vector3(inX * 0.35, tier2Y - 1.2, inZ * 0.35),
      new THREE.Vector3(Math.cos(sAng) * 4.2, tier2Y + 0.6, Math.sin(sAng) * 4.2),
      new THREE.Vector3(Math.cos(sAng + side * 0.15) * 7.6, tier2Y + 2.4, Math.sin(sAng + side * 0.15) * 7.6),
    ]);
    const lMesh = new THREE.Mesh(
      track(createTaperedTubeGeometry(limb, 9, 0.52, 0.14, 6)),
      mats.bark,
    );
    lMesh.castShadow = true;
    group.add(lMesh);
  });

  // High crown boughs + displaced DodecahedronGeometry foliage blobs in warm-to-cool greens
  const blobCool = track(createLeafBlobGeometry(x * 0.17 + z * 0.13, 0x0f2429, 0x388e5a));
  const blobWarm = track(createLeafBlobGeometry(x * 0.23 - z * 0.19, 0x1f5c4d, 0x88c963));

  const clusters: [number, number, number, number, number, boolean][] = [
    [inX * 0.6, height + 2.2, inZ * 0.6, 6.8, 3.3, false],
    [inX * 3.4 + perpX * 2.2, height + 0.9, inZ * 3.4 + perpZ * 2.2, 4.7, 2.5, true],
    [inX * 2.1 - perpX * 2.8, height + 1.3, inZ * 2.1 - perpZ * 2.8, 4.4, 2.4, true],
    [-inX * 2.2 + perpX * 1.4, height + 0.2, -inZ * 2.2 + perpZ * 1.4, 4.1, 2.2, false],
    [inX * 1.2, height + 4.4, inZ * 1.2, 4.0, 2.3, true],
  ];
  clusters.forEach(([ox, oy, oz, sx, sy, warm], idx) => {
    const puff = new THREE.Mesh(warm ? blobWarm : blobCool, mats.foliageHero);
    puff.position.set(ox, oy, oz);
    puff.scale.set(sx, sy, sx * 0.9);
    puff.rotation.set(0.06 * (idx % 2), idx * 1.15, -0.05);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  });

  // Glowing cyan vertical bark beacon band at Tier 2 elevation
  const band = new THREE.Mesh(track(new THREE.TorusGeometry(radiusTop + 0.52, 0.1, 8, 22)), mats.emeraldGlow);
  band.rotation.x = Math.PI / 2;
  band.position.set(inX * 0.65, 12 - baseY - 0.15, inZ * 0.65);
  group.add(band);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
    },
  };
}

/** Composite circular or ring platform with glowing rim light for unmistakable vertical readability. */
export function createPlatformMesh(disk: DiskPlatform, mats: MaterialLibrary): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.position.set(disk.cx, disk.topY, disk.cz);
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const isCrown = disk.style === 'crown' || disk.style === 'sanctuary';
  const rimMat = isCrown ? mats.goldGlow : mats.emeraldGlow;
  const topMat = isCrown ? (disk.style === 'sanctuary' ? mats.plank : mats.crownStone) : mats.leafPad;
  const sideMat = isCrown ? mats.goldBark : mats.leafRim;

  if (disk.innerHoleRadius && disk.innerHoleRadius > 0) {
    // Annular sanctuary / atrium ring via ExtrudeGeometry
    const shape = new THREE.Shape();
    shape.absarc(0, 0, disk.radius, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, disk.innerHoleRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const ext = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: disk.thickness,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 2,
        curveSegments: 32,
      }),
    );
    ext.rotateX(Math.PI / 2); // extrudes downward from y = 0!
    const deck = new THREE.Mesh(ext, [topMat, sideMat]);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    // Subtle gilded/emerald edge trim ring flush at top and glowing underside ring
    const trim = new THREE.Mesh(
      track(new THREE.TorusGeometry(disk.radius + 0.08, 0.12, 8, 40)),
      isCrown ? mats.goldTrim : rimMat,
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = -disk.thickness * 0.45;
    group.add(trim);
  } else {
    // Solid circular platform with tapered leafy/carved underside
    const topCyl = new THREE.Mesh(
      track(new THREE.CylinderGeometry(disk.radius, disk.radius * 0.94, disk.thickness, 22)),
      topMat,
    );
    topCyl.position.y = -disk.thickness * 0.5;
    topCyl.receiveShadow = true;
    topCyl.castShadow = true;
    group.add(topCyl);

    // Tapered sculptural underside bowl so platforms feel thick & organic from below
    const under = new THREE.Mesh(
      track(new THREE.CylinderGeometry(disk.radius * 0.9, disk.radius * 0.38, disk.thickness * 1.15, 16)),
      sideMat,
    );
    under.position.y = -disk.thickness * 1.45;
    under.castShadow = true;
    group.add(under);

    // Glowing edge rim ring visible from both below and above
    const glowRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(disk.radius + 0.05, disk.style === 'landing' ? 0.09 : 0.13, 8, 30)),
      rimMat,
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -disk.thickness * 0.25;
    group.add(glowRing);
  }

  // Thick supporting wooden strut reaching from Canopy platform outward into its support trunk
  if (disk.supportAngle !== undefined && disk.style === 'canopy') {
    const ux = Math.cos(disk.supportAngle);
    const uz = Math.sin(disk.supportAngle);
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ux * (disk.radius * 0.4), -disk.thickness * 1.5, uz * (disk.radius * 0.4)),
      new THREE.Vector3(ux * 6.8, -1.8, uz * 6.8),
    ]);
    const strut = new THREE.Mesh(track(new THREE.TubeGeometry(strutCurve, 6, 0.52, 7, false)), mats.bark);
    strut.castShadow = true;
    group.add(strut);
  }

  // Delicate golden compass rim petals on the Crown sanctuary ring
  if (disk.style === 'sanctuary') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 0.95, 8)), mats.goldTrim);
      post.position.set(Math.cos(a) * (disk.radius - 0.3), 0.47, Math.sin(a) * (disk.radius - 0.3));
      group.add(post);
      const orb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.18, 0)), mats.goldGlow);
      orb.position.set(post.position.x, 1.08, post.position.z);
      group.add(orb);
    }
  }

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

/** Wooden catenary suspension bridge or sky-bridge built directly from `getBridgeSurfaceY`. */
export function createSuspensionBridgeMesh(bridge: RibbonBridge, mats: MaterialLibrary): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const dx = bridge.bx - bridge.ax;
  const dz = bridge.bz - bridge.az;
  const horizLen = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const steps = Math.max(8, Math.round(horizLen / 0.82));
  const deckGeo = track(new THREE.BoxGeometry(bridge.width, 0.18, (horizLen / steps) * 0.92));

  const isGold = bridge.style === 'gold';
  const deckMat = isGold ? mats.plank : mats.plank;
  const trimMat = isGold ? mats.goldGlow : mats.emeraldGlow;
  const postGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.08, 6));
  const postStep = Math.max(2, Math.floor(steps / 4));

  const leftRopePts: THREE.Vector3[] = [];
  const rightRopePts: THREE.Vector3[] = [];
  const underPts: THREE.Vector3[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = bridge.ax + dx * t;
    const z = bridge.az + dz * t;
    const y = getBridgeSurfaceY(bridge, t);

    // Slight slope pitch along catenary
    const dt = 0.02;
    const yNext = getBridgeSurfaceY(bridge, Math.min(1, t + dt));
    const yPrev = getBridgeSurfaceY(bridge, Math.max(0, t - dt));
    const slope = Math.atan2(yNext - yPrev, Math.max(0.001, (Math.min(1, t + dt) - Math.max(0, t - dt)) * horizLen));

    if (i < steps) {
      const tm = (i + 0.5) / steps;
      const mx = bridge.ax + dx * tm;
      const mz = bridge.az + dz * tm;
      const my = getBridgeSurfaceY(bridge, tm);
      const plankMesh = new THREE.Mesh(deckGeo, deckMat);
      plankMesh.position.set(mx, my - 0.09, mz);
      plankMesh.rotation.order = 'YXZ';
      plankMesh.rotation.y = yaw;
      plankMesh.rotation.x = -slope;
      plankMesh.receiveShadow = true;
      plankMesh.castShadow = true;
      group.add(plankMesh);
    }

    const perpX = Math.cos(yaw) * (bridge.width * 0.5 - 0.12);
    const perpZ = -Math.sin(yaw) * (bridge.width * 0.5 - 0.12);

    leftRopePts.push(new THREE.Vector3(x - perpX, y + 0.96, z - perpZ));
    rightRopePts.push(new THREE.Vector3(x + perpX, y + 0.96, z + perpZ));
    underPts.push(new THREE.Vector3(x, y - 0.22, z));

    if (bridge.hasRails && (i === 0 || i === steps || i % postStep === 0)) {
      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(postGeo, isGold ? mats.goldTrim : mats.bark);
        post.position.set(x + side * perpX, y + 0.48, z + side * perpZ);
        post.castShadow = true;
        group.add(post);

        if (i === 0 || i === steps) {
          const cap = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.14, 0)), trimMat);
          cap.position.set(post.position.x, y + 1.12, post.position.z);
          group.add(cap);
        }
      });
    }
  }

  if (bridge.hasRails && leftRopePts.length >= 2) {
    const ropeL = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftRopePts), 16, 0.055, 6, false)),
      isGold ? mats.goldTrim : mats.rope,
    );
    const ropeR = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightRopePts), 16, 0.055, 6, false)),
      isGold ? mats.goldTrim : mats.rope,
    );
    group.add(ropeL, ropeR);
  }

  // Glowing underside sightline cable connecting the bridge clearly in silhouette
  const beam = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(underPts), 12, 0.065, 6, false)),
    trimMat,
  );
  group.add(beam);

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

/** Graceful curved spiral ramp connecting Floor->Canopy or Canopy->Crown (exact match to collision). */
export function createArcRampMesh(ramp: ArcRamp, mats: MaterialLibrary): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const isGold = ramp.style === 'gold';
  const glowMat = isGold ? mats.goldGlow : mats.emeraldGlow;
  const arcLen = Math.abs(ramp.endAngle - ramp.startAngle) * ramp.radius;
  const segLen = arcLen / ramp.segments;
  const slopeAngle = Math.atan2(ramp.endY - ramp.startY, arcLen);
  const plankGeo = track(new THREE.BoxGeometry(ramp.width, 0.22, segLen * 1.06));
  const postGeo = track(new THREE.CylinderGeometry(0.075, 0.095, 1.0, 6));

  const outerRailPts: THREE.Vector3[] = [];
  const innerRailPts: THREE.Vector3[] = [];
  const outerGlowPts: THREE.Vector3[] = [];
  const innerGlowPts: THREE.Vector3[] = [];

  for (let i = 0; i <= ramp.segments; i++) {
    const t = i / ramp.segments;
    const p = sampleArcRamp(ramp, t);
    const tangentSign = ramp.endAngle >= ramp.startAngle ? 1 : -1;
    const radX = Math.cos(p.angle);
    const radZ = Math.sin(p.angle);

    if (i < ramp.segments) {
      const tm = (i + 0.5) / ramp.segments;
      const pm = sampleArcRamp(ramp, tm);
      const tmx = -Math.sin(pm.angle) * tangentSign;
      const tmz = Math.cos(pm.angle) * tangentSign;
      const mesh = new THREE.Mesh(plankGeo, mats.plank);
      mesh.position.set(pm.x, pm.y - 0.11, pm.z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = Math.atan2(tmx, tmz);
      mesh.rotation.x = -slopeAngle;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
    }

    const halfW = ramp.width * 0.5 - 0.08;
    outerRailPts.push(new THREE.Vector3(p.x + radX * halfW, p.y + 0.92, p.z + radZ * halfW));
    innerRailPts.push(new THREE.Vector3(p.x - radX * halfW, p.y + 0.92, p.z - radZ * halfW));
    outerGlowPts.push(new THREE.Vector3(p.x + radX * (halfW + 0.06), p.y - 0.08, p.z + radZ * (halfW + 0.06)));
    innerGlowPts.push(new THREE.Vector3(p.x - radX * (halfW + 0.06), p.y - 0.08, p.z - radZ * (halfW + 0.06)));

    if (i % 4 === 0 || i === ramp.segments) {
      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(postGeo, isGold ? mats.goldTrim : mats.bark);
        post.position.set(p.x + radX * side * halfW, p.y + 0.45, p.z + radZ * side * halfW);
        post.castShadow = true;
        group.add(post);

        if (i === 0 || i === ramp.segments) {
          const lantern = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.18, 0)), glowMat);
          lantern.position.set(post.position.x, p.y + 1.08, post.position.z);
          group.add(lantern);
        }
      });

      // Vertical timber strut underneath every 4th node grounding the ramp cleanly
      if (i > 0 && i < ramp.segments) {
        const floorY = ramp.fromTier === 'floor' ? getFloorHeight(p.x, p.z) : ramp.startY - 0.4;
        const strutH = Math.max(0.5, p.y - floorY);
        const strut = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.14, 0.2, strutH, 6)),
          isGold ? mats.goldBark : mats.bark,
        );
        strut.position.set(p.x, floorY + strutH * 0.5, p.z);
        group.add(strut);
      }
    }
  }

  group.add(
    new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerRailPts), 24, 0.055, 6, false)),
      isGold ? mats.goldTrim : mats.rope,
    ),
    new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerRailPts), 24, 0.055, 6, false)),
      isGold ? mats.goldTrim : mats.rope,
    ),
    new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerGlowPts), 24, 0.07, 6, false)),
      glowMat,
    ),
    new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerGlowPts), 24, 0.07, 6, false)),
      glowMat,
    ),
  );

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

/** Oversized bouncy spring-mushroom prop with glowing cap and pulsing animation handle. */
export function createBounceMushroomMesh(m: BounceMushroom, mats: MaterialLibrary): {
  group: THREE.Group;
  cap: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.position.set(m.x, m.y, m.z);
  const geos: THREE.BufferGeometry[] = [];
  const capMat = new THREE.MeshStandardMaterial({
    color: m.colorHex,
    emissive: m.colorHex,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    metalness: 0.05,
  });

  const stemGeo = new THREE.CylinderGeometry(m.capRadius * 0.24, m.capRadius * 0.34, 0.78, 10);
  geos.push(stemGeo);
  const stem = new THREE.Mesh(stemGeo, mats.mushroomStem);
  stem.position.y = 0.38;
  stem.castShadow = true;
  group.add(stem);

  const cap = new THREE.Group();
  cap.position.y = 0.74;
  const domeGeo = new THREE.SphereGeometry(m.capRadius, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  geos.push(domeGeo);
  const dome = new THREE.Mesh(domeGeo, capMat);
  dome.scale.y = 0.45;
  dome.castShadow = true;
  cap.add(dome);

  const rimGeo = new THREE.TorusGeometry(m.capRadius * 0.96, 0.08, 8, 22);
  geos.push(rimGeo);
  const rim = new THREE.Mesh(rimGeo, capMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.02;
  cap.add(rim);

  // Subtle concentric ring clue on top signaling "jump pad"
  const ringGeo = new THREE.RingGeometry(m.capRadius * 0.35, m.capRadius * 0.55, 18);
  geos.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, mats.goldGlow);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = m.capRadius * 0.45 + 0.04;
  cap.add(ring);

  group.add(cap);

  return {
    group,
    cap,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      capMat.dispose();
    },
  };
}

/**
 * 8 tall semi-transparent volumetric "god ray" light shafts slanting through the canopy.
 * Custom additive shader fades both ends vertically AND edges smoothly by view-normal Fresnel
 * so shafts read like true sunlit mist beams with zero hard cone edges.
 */
export function createGodRays(): {
  group: THREE.Group;
  uniforms: {
    uColor: { value: THREE.Color };
    uOpacity: { value: number };
    uTime: { value: number };
  };
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(1.15, 5.4, 42, 16, 1, true);
  const uniforms = {
    uColor: { value: new THREE.Color(0xffe89e) },
    uOpacity: { value: 0.14 },
    uTime: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(abs(dot(vNormalView, vViewDir)), 2.2);
        float verticalFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.66, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(uTime * 0.6 + vUv.x * 12.566);
        float alpha = fresnel * verticalFade * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const shafts: [number, number, number, number, number, number][] = [
    [-9.5, 18.5, 6.2, 0.18, 0.16, 1.08],
    [10.2, 19.0, -4.5, 0.16, 0.21, 0.96],
    [2.8, 19.5, 10.6, 0.19, 0.14, 1.15],
    [-5.8, 18.8, -10.8, 0.15, 0.2, 1.02],
    [14.8, 18.0, 8.8, 0.17, 0.18, 0.88],
    [-15.2, 18.2, -3.2, 0.2, 0.15, 0.92],
    [5.6, 20.0, -14.2, 0.16, 0.19, 1.06],
    [-3.4, 20.5, 1.8, 0.14, 0.17, 1.2],
  ];
  shafts.forEach(([x, y, z, rx, rz, scale], idx) => {
    const ray = new THREE.Mesh(geo, mat);
    ray.position.set(x, y, z);
    ray.rotation.set(rx, idx * 0.45, rz);
    ray.scale.set(scale, 1, scale);
    ray.renderOrder = 2;
    group.add(ray);
  });

  return {
    group,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
