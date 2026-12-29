import type {
  ArcRamp,
  BounceMushroom,
  DiskPlatform,
  FernProp,
  GiftSpawn,
  GrassProp,
  LogProp,
  MushroomProp,
  RibbonBridge,
  RockProp,
  TierId,
  TreeProp,
  TrunkCollider,
} from './types';

export const ARENA_PLAYABLE_RADIUS = 43.5;
export const ARENA_TERRAIN_RADIUS = 115;

export const TIER_HEIGHT = {
  floor: 0,
  canopy: 12,
  crown: 24,
} as const;

/** Deterministic seeded PRNG (Mulberry32) so the forest layout is stable every run. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Analytical mossy forest bowl height function.
 * Single source of truth for terrain mesh vertices, prop grounding, and player collision.
 */
export function getFloorHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Keep the central sanctuary & spawn clearing gently sculpted so ramps land cleanly.
  const clearingFlat = Math.min(1, Math.max(0, (r - 12) / 14));
  const rollingHills =
    (Math.sin(x * 0.075) * Math.cos(z * 0.072) * 0.92 +
      Math.sin((x + z) * 0.13) * 0.36 +
      Math.cos(x * 0.17 - z * 0.15) * 0.24) *
    (0.32 + 0.68 * clearingFlat);

  // Subtle sunken mossy clearings in open glades between support trees
  const clearingA = Math.exp(-((x - 10) * (x - 10) + (z - 14) * (z - 14)) / 62) * -0.45;
  const clearingB = Math.exp(-((x + 12) * (x + 12) + (z - 11) * (z - 11)) / 58) * -0.42;
  const clearingC = Math.exp(-((x + 3) * (x + 3) + (z + 18) * (z + 18)) / 72) * -0.48;

  // Raised root mound beneath the central Golden Canopy Tree (fades gently before r = 9)
  const centerMound = Math.exp(-(r * r) / 28) * 0.85;

  // Raised root mounds beneath the 6 ancient support trunks (r = 28 at 60° steps)
  let supportMounds = 0;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const dx = x - Math.cos(a) * 28.0;
    const dz = z - Math.sin(a) * 28.0;
    supportMounds += Math.exp(-(dx * dx + dz * dz) / 22) * 1.15;
  }

  // Keep player spawn path around (0, 22.8) smooth for grounded framing
  const spawnFade = Math.min(1, Math.hypot(x, z - 22.8) / 6.5);
  const organic =
    (rollingHills + clearingA + clearingB + clearingC) * (0.35 + 0.65 * spawnFade) +
    centerMound +
    supportMounds;

  // Subtle bowl dish inside playable zone (r <= 40), rising smoothly into mossy cliffs outside.
  let bowl = 0;
  if (r > 32) {
    const t = (r - 32) / 36;
    const smoothT = Math.min(t, 1.8);
    bowl = smoothT * smoothT * 12.2;
  }
  if (r > 52) {
    const rimNoise =
      Math.sin(Math.atan2(z, x) * 7.0) * 2.5 +
      Math.cos(Math.atan2(z, x) * 11.0 + 0.8) * 1.6;
    const rimFade = Math.min(1, (r - 52) / 16);
    bowl += rimNoise * rimFade;
  }

  return organic * Math.max(0.28, 1 - Math.max(0, r - 44) / 28) + bowl;
}

export function getTierFromY(y: number): TierId {
  if (y >= 19.5) return 'crown';
  if (y >= 8.2) return 'canopy';
  return 'floor';
}

export function getTierLabel(tier: TierId): string {
  switch (tier) {
    case 'crown':
      return 'Crown';
    case 'canopy':
      return 'Canopy';
    default:
      return 'Floor';
  }
}

export interface ArenaData {
  spawn: { x: number; y: number; z: number; yaw: number };
  tierSpawnPoints: Record<TierId, { x: number; y: number; z: number; yaw: number }>;
  trunks: TrunkCollider[];
  disks: DiskPlatform[];
  bridges: RibbonBridge[];
  ramps: ArcRamp[];
  bounceMushrooms: BounceMushroom[];
  giftSpawns: GiftSpawn[];
  forestTrees: TreeProp[];
  outerGiantTrees: TreeProp[];
  mushrooms: MushroomProp[];
  ferns: FernProp[];
  grassTufts: GrassProp[];
  fallenLogs: LogProp[];
  rocks: RockProp[];
}

export function buildArenaData(): ArenaData {
  const rng = createRng(42071);

  const trunks: TrunkCollider[] = [];
  const disks: DiskPlatform[] = [];
  const bridges: RibbonBridge[] = [];
  const ramps: ArcRamp[] = [];
  const bounceMushrooms: BounceMushroom[] = [];

  // Central Golden Canopy Tree trunk
  trunks.push({
    id: 'golden-trunk',
    x: 0,
    z: 0,
    radiusBottom: 2.75,
    radiusTop: 1.7,
    height: 30,
  });

  // 6 ancient outer support trunks framing the opening sightline (no trunk straight ahead at z>0, x=0)
  const supportAngles = [0, 60, 120, 180, 240, 300].map((d) => (d * Math.PI) / 180);
  const supportTrunkRadius = 28.0;
  const canopyRingRadius = 21.0;

  supportAngles.forEach((angle, i) => {
    const tx = Math.cos(angle) * supportTrunkRadius;
    const tz = Math.sin(angle) * supportTrunkRadius;
    trunks.push({
      id: `support-trunk-${i}`,
      x: tx,
      z: tz,
      radiusBottom: 1.8,
      radiusTop: 1.05,
      height: 29,
    });

    // Tier 2 wide leafy Canopy platform hugging each support tree inward
    const px = Math.cos(angle) * canopyRingRadius;
    const pz = Math.sin(angle) * canopyRingRadius;
    disks.push({
      id: `canopy-pad-${i}`,
      tier: 'canopy',
      cx: px,
      cz: pz,
      radius: 5.1,
      topY: TIER_HEIGHT.canopy,
      thickness: 0.95,
      style: 'canopy',
      supportAngle: angle,
    });
  });

  // Central Tier 2 Canopy Atrium Ring around the Golden Trunk
  disks.push({
    id: 'canopy-center-ring',
    tier: 'canopy',
    cx: 0,
    cz: 0,
    radius: 7.2,
    topY: TIER_HEIGHT.canopy,
    thickness: 1.0,
    style: 'canopy',
    innerHoleRadius: 2.15,
  });

  // Tier 2 outer hexagon of wooden suspension bridges
  for (let i = 0; i < supportAngles.length; i++) {
    const a1 = supportAngles[i];
    const a2 = supportAngles[(i + 1) % supportAngles.length];
    const p1x = Math.cos(a1) * canopyRingRadius;
    const p1z = Math.sin(a1) * canopyRingRadius;
    const p2x = Math.cos(a2) * canopyRingRadius;
    const p2z = Math.sin(a2) * canopyRingRadius;

    // Trim bridge endpoints slightly inside each circular platform for crisp seating
    const dx = p2x - p1x;
    const dz = p2z - p1z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const inset = 4.4;

    bridges.push({
      id: `canopy-bridge-${i}`,
      tier: 'canopy',
      ax: p1x + ux * inset,
      ay: TIER_HEIGHT.canopy,
      az: p1z + uz * inset,
      bx: p2x - ux * inset,
      by: TIER_HEIGHT.canopy,
      bz: p2z - uz * inset,
      width: 3.1,
      sag: 0.65,
      style: 'wood',
      hasRails: true,
    });
  }

  // Tier 2 radial wide branch bridges connecting platforms inward to central ring (at 0°, 120°, 240°, 300°)
  [0, 2, 4, 5].forEach((idx) => {
    const angle = supportAngles[idx];
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    bridges.push({
      id: `canopy-spoke-${idx}`,
      tier: 'canopy',
      ax: ux * 6.5,
      ay: TIER_HEIGHT.canopy,
      az: uz * 6.5,
      bx: ux * (canopyRingRadius - 4.3),
      by: TIER_HEIGHT.canopy,
      bz: uz * (canopyRingRadius - 4.3),
      width: 3.3,
      sag: 0.15,
      style: 'branch',
      hasRails: true,
    });
  });

  // Tier 3 Sunlit Crown central sanctuary ring around Golden Canopy Tree
  disks.push({
    id: 'crown-sanctuary',
    tier: 'crown',
    cx: 0,
    cz: 0,
    radius: 7.4,
    topY: TIER_HEIGHT.crown,
    thickness: 0.85,
    style: 'sanctuary',
    innerHoleRadius: 1.75,
  });

  // Tier 3 narrow ancient treetop platforms offset by 30° from Tier 2 for dramatic vertical sightlines
  const crownAngles = [30, 90, 150, 210, 270, 330].map((d) => (d * Math.PI) / 180);
  const crownRingRadius = 18.8;
  crownAngles.forEach((angle, i) => {
    const px = Math.cos(angle) * crownRingRadius;
    const pz = Math.sin(angle) * crownRingRadius;
    disks.push({
      id: `crown-pad-${i}`,
      tier: 'crown',
      cx: px,
      cz: pz,
      radius: 3.8,
      topY: TIER_HEIGHT.crown,
      thickness: 0.72,
      style: 'crown',
      supportAngle: angle,
    });
  });

  // Tier 3 slender golden-trimmed sky bridges around the crown ring
  for (let i = 0; i < crownAngles.length; i++) {
    const a1 = crownAngles[i];
    const a2 = crownAngles[(i + 1) % crownAngles.length];
    const p1x = Math.cos(a1) * crownRingRadius;
    const p1z = Math.sin(a1) * crownRingRadius;
    const p2x = Math.cos(a2) * crownRingRadius;
    const p2z = Math.sin(a2) * crownRingRadius;
    const dx = p2x - p1x;
    const dz = p2z - p1z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const inset = 3.2;

    bridges.push({
      id: `crown-bridge-${i}`,
      tier: 'crown',
      ax: p1x + ux * inset,
      ay: TIER_HEIGHT.crown,
      az: p1z + uz * inset,
      bx: p2x - ux * inset,
      by: TIER_HEIGHT.crown,
      bz: p2z - uz * inset,
      width: 2.3,
      sag: 0.35,
      style: 'gold',
      hasRails: true,
    });
  }

  // Tier 3 radial sky-bridges into the Golden Sanctuary (every other platform: 30°, 150°, 270°)
  [0, 2, 4].forEach((idx) => {
    const angle = crownAngles[idx];
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    bridges.push({
      id: `crown-spoke-${idx}`,
      tier: 'crown',
      ax: ux * 6.7,
      ay: TIER_HEIGHT.crown,
      az: uz * 6.7,
      bx: ux * (crownRingRadius - 3.1),
      by: TIER_HEIGHT.crown,
      bz: uz * (crownRingRadius - 3.1),
      width: 2.4,
      sag: 0.1,
      style: 'gold',
      hasRails: true,
    });
  });

  // Walkable spiral arc ramps: Floor -> Canopy (symmetrically flanking left & right of spawn view!)
  const ramp1Radius = 13.6;
  const r1WestStartAngle = (122 * Math.PI) / 180;
  const r1WestEndAngle = (242 * Math.PI) / 180; // connects right behind Tier 2 West/SW bridge
  const wStartX = Math.cos(r1WestStartAngle) * ramp1Radius;
  const wStartZ = Math.sin(r1WestStartAngle) * ramp1Radius;
  const wEndX = Math.cos(r1WestEndAngle) * ramp1Radius;
  const wEndZ = Math.sin(r1WestEndAngle) * ramp1Radius;

  ramps.push({
    id: 'ramp-floor-canopy-west',
    fromTier: 'floor',
    toTier: 'canopy',
    cx: 0,
    cz: 0,
    radius: ramp1Radius,
    startAngle: r1WestStartAngle,
    endAngle: r1WestEndAngle,
    startY: getFloorHeight(wStartX, wStartZ),
    endY: TIER_HEIGHT.canopy,
    width: 2.8,
    segments: 20,
    style: 'emerald',
  });

  // Connect West ramp top smoothly to Tier 2 Central Ring & West Platform (240° spoke is right there!)
  disks.push({
    id: 'canopy-landing-west',
    tier: 'canopy',
    cx: wEndX,
    cz: wEndZ,
    radius: 2.8,
    topY: TIER_HEIGHT.canopy,
    thickness: 0.75,
    style: 'landing',
  });

  // East Floor -> Canopy Ramp (symmetric mirror across Z axis: 58° -> -62°)
  const r1EastStartAngle = (58 * Math.PI) / 180;
  const r1EastEndAngle = (-62 * Math.PI) / 180;
  const eStartX = Math.cos(r1EastStartAngle) * ramp1Radius;
  const eStartZ = Math.sin(r1EastStartAngle) * ramp1Radius;
  const eEndX = Math.cos(r1EastEndAngle) * ramp1Radius;
  const eEndZ = Math.sin(r1EastEndAngle) * ramp1Radius;

  ramps.push({
    id: 'ramp-floor-canopy-east',
    fromTier: 'floor',
    toTier: 'canopy',
    cx: 0,
    cz: 0,
    radius: ramp1Radius,
    startAngle: r1EastStartAngle,
    endAngle: r1EastEndAngle,
    startY: getFloorHeight(eStartX, eStartZ),
    endY: TIER_HEIGHT.canopy,
    width: 2.8,
    segments: 20,
    style: 'emerald',
  });

  disks.push({
    id: 'canopy-landing-east',
    tier: 'canopy',
    cx: eEndX,
    cz: eEndZ,
    radius: 2.8,
    topY: TIER_HEIGHT.canopy,
    thickness: 0.75,
    style: 'landing',
  });

  // Small floor entry step pads so the ramp mouths read clearly from the Floor
  disks.push(
    {
      id: 'floor-entry-west',
      tier: 'floor',
      cx: wStartX,
      cz: wStartZ,
      radius: 2.5,
      topY: getFloorHeight(wStartX, wStartZ) + 0.08,
      thickness: 0.35,
      style: 'landing',
    },
    {
      id: 'floor-entry-east',
      tier: 'floor',
      cx: eStartX,
      cz: eStartZ,
      radius: 2.5,
      topY: getFloorHeight(eStartX, eStartZ) + 0.08,
      thickness: 0.35,
      style: 'landing',
    },
  );

  // Walkable spiral golden sky-ramps: Canopy -> Crown
  const ramp2Radius = 11.4;
  // Starts at 240° (right off Tier 2 spoke #4!) and sweeps up to 360° (East)
  const r2StartAngle = (240 * Math.PI) / 180;
  const r2EndAngle = (360 * Math.PI) / 180;
  const r2StartX = Math.cos(r2StartAngle) * ramp2Radius;
  const r2StartZ = Math.sin(r2StartAngle) * ramp2Radius;
  const r2EndX = Math.cos(r2EndAngle) * ramp2Radius;
  const r2EndZ = Math.sin(r2EndAngle) * ramp2Radius;

  ramps.push({
    id: 'ramp-canopy-crown-north',
    fromTier: 'canopy',
    toTier: 'crown',
    cx: 0,
    cz: 0,
    radius: ramp2Radius,
    startAngle: r2StartAngle,
    endAngle: r2EndAngle,
    startY: TIER_HEIGHT.canopy,
    endY: TIER_HEIGHT.crown,
    width: 2.35,
    segments: 20,
    style: 'gold',
  });

  // Connect ramp2 top to Golden Sanctuary ring via a short golden bridge
  disks.push({
    id: 'crown-landing-east',
    tier: 'crown',
    cx: r2EndX,
    cz: r2EndZ,
    radius: 2.45,
    topY: TIER_HEIGHT.crown,
    thickness: 0.6,
    style: 'sanctuary',
  });

  bridges.push({
    id: 'crown-landing-link',
    tier: 'crown',
    ax: 6.7,
    ay: TIER_HEIGHT.crown,
    az: 0,
    bx: r2EndX - 1.6,
    by: TIER_HEIGHT.crown,
    bz: r2EndZ,
    width: 2.3,
    sag: 0.04,
    style: 'gold',
    hasRails: true,
  });

  // Connect ramp2 bottom cleanly with a small landing hugging Tier 2 spoke #4
  disks.push({
    id: 'canopy-ramp2-base',
    tier: 'canopy',
    cx: r2StartX,
    cz: r2StartZ,
    radius: 2.5,
    topY: TIER_HEIGHT.canopy,
    thickness: 0.65,
    style: 'landing',
  });

  // Glowing bouncy spring-mushrooms aligned directly beneath Tier 2 spoke walkways for joyful vertical leaps
  const floorBounceCoords = [
    { id: 'bounce-f1', x: -6.0, z: 10.4, colorHex: 0x3ef0be }, // beneath 120° canopy-spoke-2
    { id: 'bounce-f2', x: 6.0, z: -10.4, colorHex: 0x3ef0be }, // beneath 300° canopy-spoke-5
    { id: 'bounce-f3', x: 11.5, z: 0, colorHex: 0x3ef0be }, // beneath 0° canopy-spoke-0
  ];
  floorBounceCoords.forEach((b) => {
    bounceMushrooms.push({
      id: b.id,
      x: b.x,
      y: getFloorHeight(b.x, b.z),
      z: b.z,
      capRadius: 1.55,
      bounceVelocity: 29.0, // apex ~15.8m cleanly clears Y=12 canopy height!
      colorHex: b.colorHex,
      tier: 'floor',
    });
  });

  // Bounce mushrooms on Tier 2 central ring launching up to Tier 3 Crown sanctuary
  bounceMushrooms.push(
    {
      id: 'bounce-c1',
      x: 4.9,
      y: TIER_HEIGHT.canopy,
      z: 3.1,
      capRadius: 1.25,
      bounceVelocity: 29.0, // apex ~15.8m above canopy (Y~27.8) cleanly clears Y=24 crown!
      colorHex: 0xffd15c,
      tier: 'canopy',
    },
    {
      id: 'bounce-c2',
      x: -4.9,
      y: TIER_HEIGHT.canopy,
      z: -3.1,
      capRadius: 1.25,
      bounceVelocity: 29.0,
      colorHex: 0xffd15c,
      tier: 'canopy',
    },
  );

  // Decorative stylized organic forest trees in bowl perimeter & dense outer giant tree wall
  const forestTrees: TreeProp[] = [];
  const outerGiantTrees: TreeProp[] = [];
  const treeTints = [0x1f5c4d, 0x267056, 0x388e5a, 0x4aa35c, 0x67b85f, 0x88c963, 0x2a6950];

  // Inner bowl edge accents kept outside ARENA_PLAYABLE_RADIUS (43.5) so players never clip through them
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const r = 44.8 + rng() * 6.0;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x - 0, z - 28) < 6.5) continue;
    forestTrees.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 0.85 + rng() * 0.58,
      rotation: rng() * Math.PI * 2,
      tint: treeTints[Math.floor(rng() * treeTints.length)],
    });
  }

  // Mid cliff rim grove (r = 45..64)
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const r = 45 + rng() * 19;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    forestTrees.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 1.15 + rng() * 0.82,
      rotation: rng() * Math.PI * 2,
      tint: treeTints[Math.floor(rng() * treeTints.length)],
    });
  }

  // Dense towering outer wall of giant background trees (r = 60..96) so no empty void is ever visible
  for (let i = 0; i < 108; i++) {
    const ring = i % 2 === 0 ? 60 + rng() * 16 : 75 + rng() * 21;
    const angle = (i / 108) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const x = Math.cos(angle) * ring;
    const z = Math.sin(angle) * ring;
    outerGiantTrees.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 1.85 + rng() * 1.45,
      rotation: rng() * Math.PI * 2,
      tint: treeTints[Math.floor(rng() * treeTints.length)],
    });
  }

  // Glowing floor mushrooms + Tier 2 Canopy platform mushrooms (warm amber, soft cyan & moss green)
  const mushrooms: MushroomProp[] = [];
  const glowColors = [0x00f5d4, 0x00f5d4, 0xffb703, 0xffb703, 0x88c963];
  for (let i = 0; i < 72; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 4.6 + rng() * 35;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 24) < 3.5) continue;
    mushrooms.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 0.48 + rng() * 0.85,
      rotation: rng() * Math.PI * 2,
      colorHex: glowColors[Math.floor(rng() * glowColors.length)],
    });
  }
  // Scatter glowing mushrooms around Tier 2 Canopy platform rims
  disks.forEach((disk) => {
    if (disk.tier !== 'canopy' || disk.style === 'landing' || disk.innerHoleRadius) return;
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      const r = disk.radius * (0.72 + rng() * 0.18);
      mushrooms.push({
        x: disk.cx + Math.cos(a) * r,
        y: disk.topY,
        z: disk.cz + Math.sin(a) * r,
        scale: 0.42 + rng() * 0.44,
        rotation: rng() * Math.PI * 2,
        colorHex: glowColors[Math.floor(rng() * glowColors.length)],
      });
    }
  });

  // Compact moss-green ferns kept outside primary walkable clearings so legs stay unobstructed
  const ferns: FernProp[] = [];
  for (let i = 0; i < 145; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 7.5 + rng() * 34;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 22.8) < 6.8) continue;
    if (Math.hypot(x, z - 14.5) < 3.2) continue;
    if (bounceMushrooms.some((bm) => bm.tier === 'floor' && Math.hypot(x - bm.x, z - bm.z) < 2.8)) continue;
    ferns.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 0.55 + rng() * 0.45,
      rotation: rng() * Math.PI * 2,
    });
  }
  disks.forEach((disk) => {
    if (disk.tier !== 'canopy' || disk.style === 'landing') return;
    const count = disk.innerHoleRadius ? 8 : 3;
    for (let k = 0; k < count; k++) {
      const a = rng() * Math.PI * 2;
      const r = disk.innerHoleRadius
        ? disk.radius - 0.55 - rng() * 0.45
        : disk.radius * (0.78 + rng() * 0.14);
      ferns.push({
        x: disk.cx + Math.cos(a) * r,
        y: disk.topY,
        z: disk.cz + Math.sin(a) * r,
        scale: 0.42 + rng() * 0.3,
        rotation: rng() * Math.PI * 2,
      });
    }
  });

  // Hundreds of soft swaying grass blade tufts kept out of immediate spawn clearing
  const grassTufts: GrassProp[] = [];
  for (let i = 0; i < 560; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 5.2 + Math.pow(rng(), 0.75) * 37;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 22.8) < 4.5) continue;
    grassTufts.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 0.52 + rng() * 0.58,
      rotation: rng() * Math.PI * 2,
    });
  }

  // Fallen mossy logs grounding Tier 1 floor & natural accents near Tier 2 canopy pads
  const fallenLogs: LogProp[] = [];
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const r = 10.5 + rng() * 26;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 22.8) < 5.2) continue;
    fallenLogs.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scale: 0.72 + rng() * 0.68,
      rotationY: rng() * Math.PI * 2,
      tiltZ: (rng() - 0.5) * 0.1,
    });
  }

  // Mossy boulders grounding the bowl and framing the perimeter
  const rocks: RockProp[] = [];
  for (let i = 0; i < 58; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 7.5 + rng() * 38;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 23) < 4.5) continue;
    rocks.push({
      x,
      y: getFloorHeight(x, z),
      z,
      scaleX: 0.75 + rng() * 1.85,
      scaleY: 0.55 + rng() * 1.05,
      scaleZ: 0.75 + rng() * 1.6,
      rotation: rng() * Math.PI * 2,
    });
  }

  const spawnX = 0;
  const spawnZ = 22.8;
  const spawnY = getFloorHeight(spawnX, spawnZ);

  // Curated mystery gift spawns across all 3 tiers (clear of trunks, ramps, and spawn center)
  const giftSpawns: GiftSpawn[] = [
    // --- Tier 1: Mossy Forest Floor (rich medium-range sightline coverage from every angle) ---
    { id: 'gift-f-acorn-1', kind: 'acorn', tier: 'floor', x: -3.4, y: getFloorHeight(-3.4, 17.6), z: 17.6 },
    { id: 'gift-f-acorn-2', kind: 'acorn', tier: 'floor', x: 3.4, y: getFloorHeight(3.4, 17.2), z: 17.2 },
    { id: 'gift-f-acorn-3', kind: 'acorn', tier: 'floor', x: -16.5, y: getFloorHeight(-16.5, -5.0), z: -5.0 },
    { id: 'gift-f-acorn-4', kind: 'acorn', tier: 'floor', x: 16.5, y: getFloorHeight(16.5, -5.0), z: -5.0 },
    { id: 'gift-f-acorn-5', kind: 'acorn', tier: 'floor', x: 10.5, y: getFloorHeight(10.5, 9.2), z: 9.2 },
    { id: 'gift-f-prism-1', kind: 'prism', tier: 'floor', x: 0.0, y: getFloorHeight(0.0, 14.5), z: 14.5 },
    { id: 'gift-f-prism-2', kind: 'prism', tier: 'floor', x: -10.8, y: getFloorHeight(-10.8, -11.5), z: -11.5 },
    { id: 'gift-f-prism-3', kind: 'prism', tier: 'floor', x: 0.0, y: getFloorHeight(0.0, -14.8), z: -14.8 },
    { id: 'gift-f-lantern-1', kind: 'lantern', tier: 'floor', x: 10.8, y: getFloorHeight(10.8, -11.5), z: -11.5 },
    { id: 'gift-f-lantern-2', kind: 'lantern', tier: 'floor', x: -18.5, y: getFloorHeight(-18.5, 14.5), z: 14.5 },
    { id: 'gift-f-lantern-3', kind: 'lantern', tier: 'floor', x: -10.8, y: getFloorHeight(-10.8, 8.6), z: 8.6 },

    // --- Tier 2: Hanging Canopy (Y = 12) ---
    { id: 'gift-c-acorn-1', kind: 'acorn', tier: 'canopy', x: 21.0, y: TIER_HEIGHT.canopy, z: 0.0 },
    { id: 'gift-c-acorn-2', kind: 'acorn', tier: 'canopy', x: -21.0, y: TIER_HEIGHT.canopy, z: 0.0 },
    { id: 'gift-c-prism-1', kind: 'prism', tier: 'canopy', x: 10.5, y: TIER_HEIGHT.canopy, z: 18.2 },
    { id: 'gift-c-prism-2', kind: 'prism', tier: 'canopy', x: -10.5, y: TIER_HEIGHT.canopy, z: 18.2 },
    { id: 'gift-c-lantern-1', kind: 'lantern', tier: 'canopy', x: 0.0, y: TIER_HEIGHT.canopy, z: -5.2 },
    { id: 'gift-c-lantern-2', kind: 'lantern', tier: 'canopy', x: 10.5, y: TIER_HEIGHT.canopy, z: -18.2 },
    { id: 'gift-c-totem-1', kind: 'totem', tier: 'canopy', x: -10.5, y: TIER_HEIGHT.canopy, z: -18.2 },
    { id: 'gift-c-totem-2', kind: 'totem', tier: 'canopy', x: 0.0, y: TIER_HEIGHT.canopy, z: 5.0 },
    { id: 'gift-c-acorn-3', kind: 'acorn', tier: 'canopy', x: 5.2, y: TIER_HEIGHT.canopy, z: 0.0 },
    { id: 'gift-c-prism-3', kind: 'prism', tier: 'canopy', x: -5.2, y: TIER_HEIGHT.canopy, z: 0.0 },

    // --- Tier 3: Sunlit Crown (Y = 24) ---
    { id: 'gift-cr-acorn-1', kind: 'acorn', tier: 'crown', x: -16.3, y: TIER_HEIGHT.crown, z: 9.4 },
    { id: 'gift-cr-prism-1', kind: 'prism', tier: 'crown', x: 16.3, y: TIER_HEIGHT.crown, z: 9.4 },
    { id: 'gift-cr-lantern-1', kind: 'lantern', tier: 'crown', x: 0.0, y: TIER_HEIGHT.crown, z: 18.8 },
    { id: 'gift-cr-lantern-2', kind: 'lantern', tier: 'crown', x: 0.0, y: TIER_HEIGHT.crown, z: -18.8 },
    { id: 'gift-cr-totem-1', kind: 'totem', tier: 'crown', x: -16.3, y: TIER_HEIGHT.crown, z: -9.4 },
    { id: 'gift-cr-totem-2', kind: 'totem', tier: 'crown', x: 16.3, y: TIER_HEIGHT.crown, z: -9.4 },
    { id: 'gift-cr-totem-3', kind: 'totem', tier: 'crown', x: 0.0, y: TIER_HEIGHT.crown, z: -4.8 },
  ];

  return {
    spawn: { x: spawnX, y: spawnY, z: spawnZ, yaw: 0 },
    tierSpawnPoints: {
      floor: { x: spawnX, y: spawnY, z: spawnZ, yaw: 0 },
      canopy: { x: 0, y: TIER_HEIGHT.canopy, z: 5.2, yaw: 0 },
      crown: { x: 0, y: TIER_HEIGHT.crown, z: 5.0, yaw: 0 },
    },
    trunks,
    disks,
    bridges,
    ramps,
    bounceMushrooms,
    giftSpawns,
    forestTrees,
    outerGiantTrees,
    mushrooms,
    ferns,
    grassTufts,
    fallenLogs,
    rocks,
  };
}
