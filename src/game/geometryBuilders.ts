import * as THREE from 'three';
import { ARENA_TERRAIN_RADIUS, getFloorHeight } from './arenaLayout';
import { getBridgeSurfaceY, sampleArcRamp } from './collision';
import type { MaterialLibrary } from './materials';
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

/** Sunlit misty forest sky dome with smooth horizon-to-zenith gradient. */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(220, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2a6978) },
      midColor: { value: new THREE.Color(0x6ea89c) },
      horizonColor: { value: new THREE.Color(0xcde2c3) },
      sunDir: { value: new THREE.Vector3(0.35, 0.72, -0.58).normalize() },
      sunColor: { value: new THREE.Color(0xffe6a8) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(vWorldPos.y, -0.1, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.34, h));
        col = mix(col, topColor, smoothstep(0.28, 0.92, h));
        float sunGlow = pow(max(dot(vWorldPos, sunDir), 0.0), 18.0);
        float sunCore = pow(max(dot(vWorldPos, sunDir), 0.0), 180.0);
        col += sunColor * (sunGlow * 0.32 + sunCore * 0.65);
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
  const segs = 92;
  const geo = new THREE.PlaneGeometry(ARENA_TERRAIN_RADIUS * 2, ARENA_TERRAIN_RADIUS * 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color(0x5d9456);
  const cDeepMoss = new THREE.Color(0x3a6a44);
  const cPath = new THREE.Color(0x9a8966);
  const cCliff = new THREE.Color(0x566153);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getFloorHeight(x, z);
    pos.setY(i, y);

    const r = Math.hypot(x, z);
    const n = (Math.sin(x * 0.14) * Math.cos(z * 0.12) + 1) * 0.5;
    cTmp.copy(cDeepMoss).lerp(cMoss, n);

    // Warm sunlit clearing ring beneath the Golden Tree and along spawn path
    const clearingBlend =
      Math.max(0, 1 - Math.abs(r - 7.5) / 5.5) * 0.42 +
      (Math.abs(x) < 4.5 && z > 2 && z < 26 ? (1 - Math.abs(x) / 4.5) * 0.45 : 0);
    cTmp.lerp(cPath, Math.min(0.65, clearingBlend));

    // Blend into mossy earthen cliff hues beyond playable bowl
    if (r > 40) {
      const cliffT = Math.min(1, (r - 40) / 26);
      cTmp.lerp(cCliff, cliffT * 0.85);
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

  const tunicMat = track(new THREE.MeshStandardMaterial({ color: palette?.tunic ?? 0x3f7b65, roughness: 0.78, metalness: 0.02 }));
  const pantsMat = track(new THREE.MeshStandardMaterial({ color: 0x484038, roughness: 0.86, metalness: 0.0 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.68, metalness: 0.0 }));
  const leatherMat = track(new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.64, metalness: 0.08 }));
  const hatMat = track(new THREE.MeshStandardMaterial({ color: palette?.hat ?? 0x9b7245, roughness: 0.76, metalness: 0.0 }));
  const scarfMat = track(new THREE.MeshStandardMaterial({ color: palette?.scarf ?? 0xd9613a, roughness: 0.88, metalness: 0.0 }));
  const packMat = track(new THREE.MeshStandardMaterial({ color: palette?.pack ?? 0xb58143, roughness: 0.8, metalness: 0.0 }));
  const bedrollMat = track(new THREE.MeshStandardMaterial({ color: 0x5c8b72, roughness: 0.9, metalness: 0.0 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xf0c14b, roughness: 0.24, metalness: 0.92 }));
  const eyeMat = track(new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.18, metalness: 0.1 }));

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

/** Grand centerpiece Golden Canopy Tree rising cleanly from the forest floor to above Tier 3. */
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

  // Massive fluted central trunk anchored slightly below Y=0 for seamless grounding
  const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(1.72, 2.75, 31, 14, 6)), mats.goldBark);
  trunk.position.y = 14.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Flared root buttresses sweeping onto the mossy floor
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 1.9, 6.2, Math.sin(a) * 1.9),
      new THREE.Vector3(Math.cos(a) * 3.8, 2.4, Math.sin(a) * 3.8),
      new THREE.Vector3(Math.cos(a) * 6.0, -0.45, Math.sin(a) * 6.0),
    ]);
    const rootMesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 10, 0.65, 7, false)), mats.goldBark);
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  // Glowing golden sap rings wrapping trunk at key sightline elevations
  [10.2, 21.8, 27.6].forEach((ry, idx) => {
    const rr = 2.45 - idx * 0.3;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(rr, 0.14, 8, 28)), mats.goldGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  });

  // Sweeping golden boughs framing the Sunlit Crown above Tier 3
  const foliageGeo = track(new THREE.IcosahedronGeometry(1, 1));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.18;
    const endR = 9.5 + (i % 2) * 2.8;
    const endY = 31.0 + (i % 3) * 1.8;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 1.3, 25.5, Math.sin(a) * 1.3),
      new THREE.Vector3(Math.cos(a) * (endR * 0.52), 29.8, Math.sin(a) * (endR * 0.52)),
      new THREE.Vector3(Math.cos(a) * endR, endY, Math.sin(a) * endR),
    ]);
    const bough = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 10, 0.48, 7, false)), mats.goldBark);
    bough.castShadow = true;
    group.add(bough);

    // Golden leaf cluster atop each bough
    const puff = new THREE.Mesh(foliageGeo, mats.foliageGold);
    puff.position.set(Math.cos(a) * endR, endY + 1.4, Math.sin(a) * endR);
    puff.scale.set(4.8, 2.5, 4.4);
    puff.rotation.y = a;
    puff.castShadow = true;
    group.add(puff);

    // Hanging golden lantern pod for crisp vertical visibility from Tier 1 & 2
    const pod = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.45, 0)), mats.goldGlow);
    pod.position.set(Math.cos(a) * (endR * 0.72), 27.6 - (i % 2) * 1.1, Math.sin(a) * (endR * 0.72));
    group.add(pod);
    lanterns.push(pod);
  }

  // Grand central golden crown dome tufts
  const crownTufts: [number, number, number, number, number][] = [
    [0, 35.8, 0, 7.6, 4.0],
    [4.4, 34.0, 2.6, 5.2, 3.0],
    [-4.6, 33.8, 2.0, 5.0, 2.9],
    [1.2, 34.2, -4.8, 5.4, 3.0],
    [-2.4, 33.6, -4.0, 4.8, 2.7],
  ];
  crownTufts.forEach(([x, y, z, sx, sy]) => {
    const puff = new THREE.Mesh(foliageGeo, mats.foliageGold);
    puff.position.set(x, y, z);
    puff.scale.set(sx, sy, sx * 0.92);
    puff.castShadow = true;
    group.add(puff);
  });

  // Gilded finial crown ring hovering gently above sanctuary
  const halo = new THREE.Mesh(track(new THREE.TorusGeometry(4.2, 0.16, 10, 40)), mats.goldTrim);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 29.0;
  group.add(halo);

  return {
    group,
    lanterns,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

/** Towering ancient support tree holding up the Canopy and outer Crown sightlines. */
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

  const trunk = new THREE.Mesh(
    track(new THREE.CylinderGeometry(radiusTop, radiusBottom, height + 2, 10, 4)),
    mats.bark,
  );
  trunk.position.y = (height - 2) * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Flared roots hugging uneven floor
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.atan2(z, x);
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * radiusBottom * 0.65, 3.8, Math.sin(a) * radiusBottom * 0.65),
      new THREE.Vector3(Math.cos(a) * (radiusBottom + 1.5), 1.0, Math.sin(a) * (radiusBottom + 1.5)),
      new THREE.Vector3(Math.cos(a) * (radiusBottom + 2.6), -0.9, Math.sin(a) * (radiusBottom + 2.6)),
    ]);
    const rMesh = new THREE.Mesh(track(new THREE.TubeGeometry(rootCurve, 7, 0.38, 6, false)), mats.bark);
    rMesh.castShadow = true;
    group.add(rMesh);
  }

  // Lush low-poly tiered canopy crown high above Tier 3 framing the bowl
  const puffMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a4f,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: true,
  });
  const puffGeo = track(new THREE.IcosahedronGeometry(1, 1));
  const offsets: [number, number, number, number, number][] = [
    [0, height + 1.8, 0, 6.2, 3.0],
    [2.8, height + 0.6, 1.5, 4.1, 2.2],
    [-2.5, height + 0.9, -1.8, 3.9, 2.1],
  ];
  offsets.forEach(([ox, oy, oz, sx, sy]) => {
    const puff = new THREE.Mesh(puffGeo, puffMat);
    puff.position.set(ox, oy, oz);
    puff.scale.set(sx, sy, sx * 0.9);
    puff.castShadow = true;
    group.add(puff);
  });

  // Glowing emerald vertical bark beacon band at Tier 2 elevation
  const band = new THREE.Mesh(track(new THREE.TorusGeometry(radiusTop + 0.45, 0.1, 6, 20)), mats.emeraldGlow);
  band.rotation.x = Math.PI / 2;
  band.position.y = 12 - baseY - 0.15;
  group.add(band);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      puffMat.dispose();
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

/** Soft translucent sunlit god-ray shafts cascading from the Sunlit Crown into the mossy bowl. */
export function createGodRays(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(1.4, 5.2, 34, 14, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe8a6,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const shafts: [number, number, number, number, number][] = [
    [-7.5, 17, 4.5, 0.14, 0.1],
    [8.2, 17.5, -3.5, -0.12, -0.08],
    [1.5, 18, 8.8, 0.1, -0.12],
    [-4.2, 17.8, -8.4, -0.08, 0.14],
  ];
  shafts.forEach(([x, y, z, rx, rz]) => {
    const ray = new THREE.Mesh(geo, mat);
    ray.position.set(x, y, z);
    ray.rotation.set(rx, 0, rz);
    group.add(ray);
  });

  return {
    group,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
