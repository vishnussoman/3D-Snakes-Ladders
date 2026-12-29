import * as THREE from 'three';
import { attachFresnelRim } from './materials';
import type { GiftKind } from './types';

export interface GiftMeshRig {
  root: THREE.Group;
  body: THREE.Group;
  orbitRing: THREE.Mesh;
  groundRing: THREE.Mesh;
  shimmerBeam: THREE.Mesh;
  dispose: () => void;
}

export const GIFT_LABELS: Record<GiftKind, string> = {
  acorn: 'Amber Acorn',
  prism: 'Faceted Prism',
  lantern: 'Hanging Lantern',
  totem: 'Coiled Totem',
};

/**
 * Composite multi-part procedural 3D meshes for each of the four Mystery Gifts.
 * Bottom-center pivot sits cleanly at y = 0.
 */
export function createGiftMesh(kind: GiftKind): GiftMeshRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  let accentColor = 0xffb84d;

  if (kind === 'acorn') {
    accentColor = 0xffb703;
    const nutMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe68a24,
        emissive: 0x6b3200,
        emissiveIntensity: 0.48,
        roughness: 0.3,
        metalness: 0.12,
        clearcoat: 0.65,
      }),
    );
    attachFresnelRim(nutMat, 0xffbe76, 0.7, 2.2);
    const capMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x5c3820,
        roughness: 0.88,
        metalness: 0.04,
        flatShading: true,
      }),
    );
    const glowMat = track(
      new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.65 }),
    );

    // Lathe profile for plump stylized acorn nut
    const pts = [
      new THREE.Vector2(0.01, -0.52),
      new THREE.Vector2(0.18, -0.44),
      new THREE.Vector2(0.42, -0.18),
      new THREE.Vector2(0.46, 0.14),
      new THREE.Vector2(0.38, 0.34),
      new THREE.Vector2(0.01, 0.38),
    ];
    const nut = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 14)), nutMat);
    nut.position.y = 0.85;
    nut.castShadow = true;
    body.add(nut);

    // Scalloped dark cap
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)), capMat);
    cap.position.y = 1.02;
    cap.scale.y = 0.68;
    cap.castShadow = true;
    body.add(cap);

    // Curved woody stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.32, 0),
      new THREE.Vector3(0.06, 1.52, 0),
      new THREE.Vector3(0.18, 1.62, 0.04),
    ]);
    const stem = new THREE.Mesh(track(new THREE.TubeGeometry(stemCurve, 6, 0.055, 6, false)), capMat);
    body.add(stem);

    // Warm belt glow
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.48, 0.035, 8, 20)), glowMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.04;
    body.add(band);
  } else if (kind === 'prism') {
    accentColor = 0x00f5d4;
    const crystalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x00f5d4,
        emissive: 0x00a896,
        emissiveIntensity: 0.82,
        roughness: 0.14,
        metalness: 0.28,
        clearcoat: 0.9,
        flatShading: true,
      }),
    );
    attachFresnelRim(crystalMat, 0x9efcf0, 0.72, 2.1);
    const coreMat = track(new THREE.MeshBasicMaterial({ color: 0xa8f5ed }));
    const brassMat = track(
      new THREE.MeshStandardMaterial({ color: 0xebd18c, roughness: 0.25, metalness: 0.9 }),
    );

    const shard = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.54, 0)), crystalMat);
    shard.position.y = 0.96;
    shard.scale.set(0.84, 1.32, 0.84);
    shard.castShadow = true;
    body.add(shard);

    const innerCore = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.2, 0)), coreMat);
    innerCore.position.y = 0.96;
    body.add(innerCore);

    // Tilted ornate brass ring framing the crystal
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.72, 0.035, 8, 28)), brassMat);
    ring.position.y = 0.96;
    ring.rotation.set(0.65, 0.2, 0.35);
    body.add(ring);

    // Small satellite crystals
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const mini = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.13, 0)), crystalMat);
      mini.position.set(Math.cos(a) * 0.74, 0.96 + Math.sin(a * 2) * 0.16, Math.sin(a) * 0.74);
      body.add(mini);
    }
  } else if (kind === 'lantern') {
    accentColor = 0xffcf4d;
    const ironMat = track(
      new THREE.MeshStandardMaterial({ color: 0x3b352d, roughness: 0.45, metalness: 0.78 }),
    );
    const goldMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.25, metalness: 0.9 }),
    );
    attachFresnelRim(goldMat, 0xffbe76, 0.95, 2.2);
    const flameMat = track(new THREE.MeshBasicMaterial({ color: 0xfff0a8 }));

    // Static arched shepherd-hook stand anchored flush at y = 0
    const postCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 0, 0),
      new THREE.Vector3(-0.62, 1.65, 0),
      new THREE.Vector3(-0.42, 2.15, 0),
      new THREE.Vector3(0.0, 2.22, 0),
      new THREE.Vector3(0.0, 1.98, 0),
    ]);
    const stand = new THREE.Mesh(track(new THREE.TubeGeometry(postCurve, 16, 0.06, 6, false)), ironMat);
    stand.castShadow = true;
    root.add(stand);

    const basePlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 0.1, 10)), ironMat);
    basePlate.position.set(-0.62, 0.05, 0);
    root.add(basePlate);

    // Swinging golden cage hangs from (0, 1.98, 0)
    body.position.set(0, 1.98, 0);

    const topCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.36, 0.28, 6)), goldMat);
    topCap.position.y = -0.34;
    body.add(topCap);

    const botCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.22, 0.16, 6)), goldMat);
    botCap.position.y = -1.04;
    body.add(botCap);

    // 4 cage bars
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 6)), goldMat);
      bar.position.set(Math.cos(a) * 0.29, -0.71, Math.sin(a) * 0.29);
      body.add(bar);
    }

    // Glowing lantern candle core
    const candle = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), flameMat);
    candle.position.y = -0.72;
    body.add(candle);
  } else {
    // Coiled Totem: dark obsidian monolith with vivid mystic violet rune coils + amber sparks
    accentColor = 0xb5179e;
    const obsidianMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x1a1524,
        roughness: 0.22,
        metalness: 0.48,
        clearcoat: 0.85,
        flatShading: true,
      }),
    );
    attachFresnelRim(obsidianMat, 0xb5179e, 0.78, 2.1);
    const purpleGlowMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xdc44c7,
        emissive: 0xb5179e,
        emissiveIntensity: 0.95,
        roughness: 0.22,
      }),
    );
    const goldMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffd564,
        emissive: 0x945c00,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.9,
      }),
    );

    const plinth = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.72, 0.24, 6)), obsidianMat);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    root.add(plinth);

    // Coiled ascending obsidian spiral wrapped around central rune pillar
    const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.34, 1.58, 6)), obsidianMat);
    pillar.position.y = 1.02;
    pillar.castShadow = true;
    body.add(pillar);

    const coilPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const a = t * Math.PI * 5.2;
      const r = 0.42 - t * 0.12;
      coilPts.push(new THREE.Vector3(Math.cos(a) * r, 0.34 + t * 1.48, Math.sin(a) * r));
    }
    const coil = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 32, 0.085, 6, false)),
      purpleGlowMat,
    );
    body.add(coil);

    // Crown finial floating over monolith
    const finial = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.24, 0)), goldMat);
    finial.position.y = 2.08;
    body.add(finial);

    // Floating gold sparks orbiting totem
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const spark = new THREE.Mesh(track(new THREE.TetrahedronGeometry(0.11, 0)), goldMat);
      spark.position.set(Math.cos(a) * 0.72, 1.25 + (i % 2) * 0.35, Math.sin(a) * 0.72);
      body.add(spark);
    }
  }

  // Shared spinning sparkle ring, subtle vertical shimmer beam, and ground proximity ring
  const orbitRingMat = track(
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    }),
  );
  const orbitRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.95, 0.03, 6, 28)), orbitRingMat);
  orbitRing.rotation.x = Math.PI / 2;
  orbitRing.position.y = 0.92;
  root.add(orbitRing);

  // Subtle slender vertical shimmer accent so gifts read clearly without blinding bloom cones
  const beamHeight = 4.2;
  const beamGeo = track(new THREE.CylinderGeometry(0.03, 0.14, beamHeight, 10, 1, true));
  const bPos = beamGeo.attributes.position as THREE.BufferAttribute;
  const bColors = new Float32Array(bPos.count * 3);
  const beamCol = new THREE.Color(kind === 'totem' ? 0xffb703 : accentColor);
  for (let i = 0; i < bPos.count; i++) {
    const yNorm = THREE.MathUtils.clamp((bPos.getY(i) + beamHeight * 0.5) / beamHeight, 0, 1);
    const fade = Math.pow(1 - yNorm, 2.1);
    bColors[i * 3] = beamCol.r * fade;
    bColors[i * 3 + 1] = beamCol.g * fade;
    bColors[i * 3 + 2] = beamCol.b * fade;
  }
  beamGeo.setAttribute('color', new THREE.BufferAttribute(bColors, 3));
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const shimmerBeam = new THREE.Mesh(beamGeo, beamMat);
  shimmerBeam.position.y = beamHeight * 0.5 + 0.18;
  root.add(shimmerBeam);

  const groundRingMat = track(
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const groundRing = new THREE.Mesh(track(new THREE.RingGeometry(0.85, 1.15, 28)), groundRingMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.05;
  root.add(groundRing);

  return {
    root,
    body,
    orbitRing,
    groundRing,
    shimmerBeam,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Towering swirling emerald Spirit Vine pillar used for physical 3D Ladder lifts. */
export function createSpiritVineLadder(height: number): {
  group: THREE.Group;
  vines: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const vines = new THREE.Group();
  group.add(vines);
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const vineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x00f5d4,
      emissive: 0x00f5d4,
      emissiveIntensity: 1.48,
      roughness: 0.28,
    }),
  );
  attachFresnelRim(vineMat, 0xbafff5, 1.1, 2.0);
  const coreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  // Translucent upward energy column
  const core = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 1.15, height, 14, 1, true)), coreMat);
  core.position.y = height * 0.5;
  group.add(core);

  // Double-helix swirling emerald vines
  for (let strand = 0; strand < 2; strand++) {
    const pts: THREE.Vector3[] = [];
    const phase = strand * Math.PI;
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = phase + t * Math.PI * 6;
      const r = 1.05 - Math.sin(t * Math.PI) * 0.2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, t * height, Math.sin(a) * r));
    }
    const tube = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.14, 7, false)),
      vineMat,
    );
    vines.add(tube);
  }

  // Rising glowing ring rungs along the pillar
  const ringCount = Math.max(4, Math.floor(height / 2.2));
  const ringGeo = track(new THREE.TorusGeometry(1.12, 0.055, 6, 22));
  for (let i = 0; i < ringCount; i++) {
    const ring = new THREE.Mesh(ringGeo, vineMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ((i + 0.5) / ringCount) * height;
    vines.add(ring);
  }

  return {
    group,
    vines,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Animated glowing coiled 3D Ambush Serpent that strikes on Snake events. */
export function createAmbushSerpent(isAlpha: boolean): {
  group: THREE.Group;
  headPivot: THREE.Group;
  tongue: THREE.Mesh;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const scaleColor = isAlpha ? 0x6e2bb8 : 0x258a54;
  const glowColor = isAlpha ? 0xff499e : 0x7eff4d;

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: scaleColor,
      emissive: isAlpha ? 0x3b0859 : 0x0d3d20,
      emissiveIntensity: 0.82,
      roughness: 0.26,
      metalness: 0.22,
      clearcoat: 0.65,
    }),
  );
  attachFresnelRim(bodyMat, glowColor, 1.2, 2.1);
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: glowColor }));
  const fangMat = track(new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.2 }));
  const tongueMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b5c }));

  // Coiled rising body curve
  const pts: THREE.Vector3[] = [];
  const steps = 38;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * Math.PI * 5.2;
    const r = (1 - t * 0.68) * (isAlpha ? 1.45 : 1.05);
    const y = t * (isAlpha ? 2.5 : 1.85);
    pts.push(new THREE.Vector3(Math.cos(a) * r, y + 0.2, Math.sin(a) * r));
  }
  const bodyTube = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, isAlpha ? 0.28 : 0.21, 8, false)),
    bodyMat,
  );
  bodyTube.castShadow = true;
  group.add(bodyTube);

  // Articulated striking head at top of coil
  const tip = pts[pts.length - 1];
  const headPivot = new THREE.Group();
  headPivot.position.copy(tip);
  group.add(headPivot);

  const hood = new THREE.Mesh(
    track(new THREE.SphereGeometry(isAlpha ? 0.56 : 0.42, 12, 10)),
    bodyMat,
  );
  hood.scale.set(1.25, 0.85, 0.45);
  hood.position.set(0, 0.1, -0.1);
  headPivot.add(hood);

  const snout = new THREE.Mesh(
    track(new THREE.ConeGeometry(isAlpha ? 0.38 : 0.28, isAlpha ? 0.92 : 0.72, 6)),
    bodyMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.12, 0.35);
  headPivot.add(snout);

  // Glowing venomous eyes
  const eyeGeo = track(new THREE.SphereGeometry(isAlpha ? 0.1 : 0.075, 8, 8));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.2, 0.26, 0.28);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.2, 0.26, 0.28);
  headPivot.add(eyeL, eyeR);

  // Twin curved fangs
  const fangGeo = track(new THREE.ConeGeometry(0.04, 0.22, 5));
  const fangL = new THREE.Mesh(fangGeo, fangMat);
  fangL.rotation.x = Math.PI;
  fangL.position.set(-0.11, -0.08, 0.55);
  const fangR = new THREE.Mesh(fangGeo, fangMat);
  fangR.rotation.x = Math.PI;
  fangR.position.set(0.11, -0.08, 0.55);
  headPivot.add(fangL, fangR);

  // Flickering forked tongue
  const tongue = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.025, 0.46)), tongueMat);
  tongue.position.set(0, -0.04, 0.74);
  headPivot.add(tongue);

  // Warning aura ring beneath serpent
  const aura = new THREE.Mesh(
    track(new THREE.RingGeometry(1.1, 1.55, 28)),
    track(
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.06;
  group.add(aura);

  if (isAlpha) {
    group.scale.setScalar(1.22);
  }

  return {
    group,
    headPivot,
    tongue,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Glowing collectible Snake Pinata orb mesh. */
export function createCollectibleOrbMesh(): {
  group: THREE.Group;
  ring: THREE.Mesh;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const sphereGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffe0a3 });
  const ringGeo = new THREE.TorusGeometry(0.4, 0.035, 6, 18);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });

  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  group.add(sphere, ring);

  return {
    group,
    ring,
    dispose: () => {
      sphereGeo.dispose();
      sphereMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}

/** Glowing floating Golden Leaf Crown worn by the #1 ranked player, visible across the entire forest. */
export function createGoldenLeafCrown(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const goldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffd54f,
      emissive: 0xd98a00,
      emissiveIntensity: 0.9,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.6,
    }),
  );
  const gemMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8cc }));

  const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.42, 0.065, 8, 24)), goldMat);
  band.rotation.x = Math.PI / 2;
  group.add(band);

  // Leafy crown spikes arranged radially
  const leafGeo = track(new THREE.ConeGeometry(0.14, 0.42, 4));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(leafGeo, goldMat);
    spike.position.set(Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42);
    spike.rotation.z = -Math.cos(a) * 0.26;
    spike.rotation.x = Math.sin(a) * 0.26;
    group.add(spike);
  }

  // Beacon star floating cleanly above crown for long-range sightlines
  const star = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.15, 0)), gemMat);
  star.position.y = 0.62;
  group.add(star);

  return {
    group,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Protective Mongoose Charm aura ring & dome burst. */
export function createShieldAura(): { mesh: THREE.Mesh; dispose: () => void } {
  const geo = new THREE.SphereGeometry(1.18, 18, 14);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x52f5d4,
    transparent: true,
    opacity: 0.18,
    wireframe: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 1.1;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Elevated 3D Victory Podium with Gold (1st), Silver (2nd), and Bronze (3rd) pedestals. */
export function createVictoryPodium(): {
  group: THREE.Group;
  slotPositions: THREE.Vector3[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Grand stone sanctuary deck
  const baseMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2a4037, roughness: 0.78, metalness: 0.12 }),
  );
  const deck = new THREE.Mesh(track(new THREE.CylinderGeometry(8.5, 7.6, 1.2, 24)), baseMat);
  deck.position.y = -0.6;
  deck.receiveShadow = true;
  group.add(deck);

  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf2c85b,
      emissive: 0x704900,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.25,
    }),
  );
  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(8.5, 0.16, 10, 40)), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.05;
  group.add(rim);

  // Pedestals: [rankIdx 0=1st center, 1=2nd left, 2=3rd right]
  const specs = [
    { x: 0, z: 0, h: 2.5, r: 1.5, color: 0xf5c542, metal: 0.9 },
    { x: -3.2, z: 0.4, h: 1.75, r: 1.35, color: 0xcbd5e1, metal: 0.82 },
    { x: 3.2, z: 0.4, h: 1.25, r: 1.35, color: 0xd98c54, metal: 0.78 },
  ];

  const slotPositions: THREE.Vector3[] = [];
  specs.forEach((s) => {
    const pMat = track(
      new THREE.MeshPhysicalMaterial({
        color: s.color,
        metalness: s.metal,
        roughness: 0.26,
        clearcoat: 0.5,
      }),
    );
    const col = new THREE.Mesh(track(new THREE.CylinderGeometry(s.r, s.r * 1.08, s.h, 16)), pMat);
    col.position.set(s.x, s.h * 0.5, s.z);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
    slotPositions.push(new THREE.Vector3(s.x, s.h, s.z));
  });

  // Glowing golden backdrop arch behind the 1st place winner
  const arch = new THREE.Mesh(track(new THREE.TorusGeometry(4.4, 0.18, 10, 32, Math.PI)), rimMat);
  arch.position.set(0, 1.2, -1.8);
  group.add(arch);

  return {
    group,
    slotPositions,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
