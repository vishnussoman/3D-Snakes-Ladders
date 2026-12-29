import { ARENA_PLAYABLE_RADIUS, getFloorHeight, type ArenaData } from './arenaLayout';
import type { ArcRamp, BounceMushroom, RibbonBridge } from './types';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_FOOT_MARGIN = 0.02;
export const STEP_UP_HEIGHT = 0.72;

export interface GroundHit {
  height: number;
  surfaceId: string;
}

/** Exact catenary surface height of a suspension bridge or radial walkway. */
export function getBridgeSurfaceY(bridge: RibbonBridge, t: number): number {
  const linearY = bridge.ay + (bridge.by - bridge.ay) * t;
  const sagFactor = 4 * t * (1 - t); // 0 at ends, 1 at midpoint
  return linearY - bridge.sag * sagFactor;
}

/** Exact horizontal position + surface height along a circular spiral arc ramp. */
export function sampleArcRamp(
  ramp: ArcRamp,
  t: number,
  out?: { x: number; y: number; z: number; angle: number },
): { x: number; y: number; z: number; angle: number } {
  const angle = ramp.startAngle + (ramp.endAngle - ramp.startAngle) * t;
  const x = ramp.cx + Math.cos(angle) * ramp.radius;
  const z = ramp.cz + Math.sin(angle) * ramp.radius;
  const y = ramp.startY + (ramp.endY - ramp.startY) * t;
  if (out) {
    out.x = x;
    out.y = y;
    out.z = z;
    out.angle = angle;
    return out;
  }
  return { x, y, z, angle };
}

/** Normalize angle difference into (-PI, PI]. */
function normalizeAngleDiff(angle: number, target: number): number {
  let d = angle - target;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Finds the highest walkable surface underneath (x, z) that is reachable from `currentFootY`.
 * Zero heap allocations per call.
 */
export function querySupportSurface(
  arena: ArenaData,
  x: number,
  z: number,
  currentFootY: number,
  allowStepUp: boolean,
  out: GroundHit,
): GroundHit {
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(z)) z = arena.spawn.z;
  if (!Number.isFinite(currentFootY)) currentFootY = getFloorHeight(x, z);
  const floorY = getFloorHeight(x, z);
  let bestY = floorY;
  let bestId = 'floor';

  const maxReachY = allowStepUp ? currentFootY + STEP_UP_HEIGHT : currentFootY + 0.12;

  // 1. Circular / Ring Platforms (tightened slightly so boots stay seated inside the rim)
  for (let i = 0; i < arena.disks.length; i++) {
    const d = arena.disks[i];
    if (d.topY > maxReachY || d.topY < bestY) continue;
    const dist = Math.hypot(x - d.cx, z - d.cz);
    if (dist <= d.radius - 0.16) {
      if (d.innerHoleRadius && dist < d.innerHoleRadius + 0.16) continue;
      bestY = d.topY;
      bestId = d.id;
    }
  }

  // 2. Suspension Bridges & Radial Walkways
  for (let i = 0; i < arena.bridges.length; i++) {
    const b = arena.bridges[i];
    const abx = b.bx - b.ax;
    const abz = b.bz - b.az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-4) continue;

    const rawT = ((x - b.ax) * abx + (z - b.az) * abz) / lenSq;
    if (rawT < -0.04 || rawT > 1.04) continue;
    const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;

    const projX = b.ax + abx * t;
    const projZ = b.az + abz * t;
    const distSq = (x - projX) * (x - projX) + (z - projZ) * (z - projZ);
    const halfW = b.width * 0.5 + PLAYER_FOOT_MARGIN;
    if (distSq > halfW * halfW) continue;

    const surfY = getBridgeSurfaceY(b, t);
    if (surfY <= maxReachY && surfY > bestY) {
      bestY = surfY;
      bestId = b.id;
    }
  }

  // 3. Curved Spiral Arc Ramps
  for (let i = 0; i < arena.ramps.length; i++) {
    const r = arena.ramps[i];
    const dx = x - r.cx;
    const dz = z - r.cz;
    const dist = Math.hypot(dx, dz);
    const radialDiff = Math.abs(dist - r.radius);
    if (radialDiff > r.width * 0.5 + PLAYER_FOOT_MARGIN) continue;

    const angle = Math.atan2(dz, dx);
    const span = r.endAngle - r.startAngle;
    const dir = span >= 0 ? 1 : -1;
    const absSpan = Math.abs(span);

    // Measure angular progress from startAngle along sweep direction
    let delta = normalizeAngleDiff(angle, r.startAngle) * dir;
    if (delta < -0.14) delta += Math.PI * 2;
    const tRaw = delta / absSpan;
    if (tRaw < -0.04 || tRaw > 1.04) continue;
    const t = tRaw < 0 ? 0 : tRaw > 1 ? 1 : tRaw;

    const surfY = r.startY + (r.endY - r.startY) * t;
    if (surfY <= maxReachY && surfY > bestY) {
      bestY = surfY;
      bestId = r.id;
    }
  }

  out.height = bestY;
  out.surfaceId = bestId;
  return out;
}

/**
 * Finds the highest surface directly beneath (x, y, z) regardless of step-up height
 * (used for projecting the player's dynamic contact shadow).
 */
export function queryShadowSurfaceY(
  arena: ArenaData,
  x: number,
  z: number,
  playerY: number,
): number {
  let bestY = getFloorHeight(x, z);
  const ceiling = playerY + 0.35;

  for (let i = 0; i < arena.disks.length; i++) {
    const d = arena.disks[i];
    if (d.topY > ceiling || d.topY < bestY) continue;
    const dist = Math.hypot(x - d.cx, z - d.cz);
    if (dist <= d.radius) {
      if (d.innerHoleRadius && dist < d.innerHoleRadius) continue;
      bestY = d.topY;
    }
  }

  for (let i = 0; i < arena.bridges.length; i++) {
    const b = arena.bridges[i];
    const abx = b.bx - b.ax;
    const abz = b.bz - b.az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-4) continue;
    const t = ((x - b.ax) * abx + (z - b.az) * abz) / lenSq;
    if (t < 0 || t > 1) continue;
    const projX = b.ax + abx * t;
    const projZ = b.az + abz * t;
    const halfW = b.width * 0.5;
    if ((x - projX) * (x - projX) + (z - projZ) * (z - projZ) > halfW * halfW) continue;
    const surfY = getBridgeSurfaceY(b, t);
    if (surfY <= ceiling && surfY > bestY) bestY = surfY;
  }

  for (let i = 0; i < arena.ramps.length; i++) {
    const r = arena.ramps[i];
    const dx = x - r.cx;
    const dz = z - r.cz;
    if (Math.abs(Math.hypot(dx, dz) - r.radius) > r.width * 0.5) continue;
    const angle = Math.atan2(dz, dx);
    const span = r.endAngle - r.startAngle;
    const dir = span >= 0 ? 1 : -1;
    let delta = normalizeAngleDiff(angle, r.startAngle) * dir;
    if (delta < -0.05) delta += Math.PI * 2;
    const t = delta / Math.abs(span);
    if (t < 0 || t > 1) continue;
    const surfY = r.startY + (r.endY - r.startY) * t;
    if (surfY <= ceiling && surfY > bestY) bestY = surfY;
  }

  return bestY;
}

/**
 * Push player horizontally out of solid tree trunks & boulders and keep them inside the natural bowl rim.
 * Sanitizes NaN/Infinity coordinates defensively.
 */
export function resolveHorizontalCollisions(
  arena: ArenaData,
  pos: { x: number; y: number; z: number },
): void {
  if (!Number.isFinite(pos.x)) pos.x = 0;
  if (!Number.isFinite(pos.z)) pos.z = arena.spawn.z;
  if (!Number.isFinite(pos.y)) pos.y = getFloorHeight(pos.x, pos.z);

  // 1. Solid tree trunks (tapered cylinder radius adjusted for trunk base elevation)
  for (let i = 0; i < arena.trunks.length; i++) {
    const t = arena.trunks[i];
    const baseY = getFloorHeight(t.x, t.z);
    if (pos.y > baseY + t.height) continue;
    const hRatio = Math.max(0, Math.min(1, (pos.y - baseY) / Math.max(0.1, t.height)));
    const trunkR = t.radiusBottom + (t.radiusTop - t.radiusBottom) * hRatio;
    const minDist = trunkR + PLAYER_RADIUS;

    const dx = pos.x - t.x;
    const dz = pos.z - t.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-4) {
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      } else {
        pos.z += minDist;
      }
    }
  }

  // 2. Solid rocks inside the playable bowl
  for (let i = 0; i < arena.rocks.length; i++) {
    const rk = arena.rocks[i];
    if (pos.y > rk.y + rk.scaleY * 1.1) continue;
    const rockR = Math.max(rk.scaleX, rk.scaleZ) * 0.72;
    const minDist = rockR + PLAYER_RADIUS;
    const dx = pos.x - rk.x;
    const dz = pos.z - rk.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-4) {
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      } else {
        pos.z += minDist;
      }
    }
  }

  // 3. Natural forest bowl boundary
  const r = Math.hypot(pos.x, pos.z);
  if (r > ARENA_PLAYABLE_RADIUS) {
    const s = ARENA_PLAYABLE_RADIUS / r;
    pos.x *= s;
    pos.z *= s;
  }
}

/** Checks if player steps onto a glowing bouncy mushroom. */
export function findTriggeredBounceMushroom(
  arena: ArenaData,
  x: number,
  y: number,
  z: number,
  vy: number,
): BounceMushroom | null {
  if (vy > 8) return null;
  for (let i = 0; i < arena.bounceMushrooms.length; i++) {
    const m = arena.bounceMushrooms[i];
    const capTop = m.y + 0.85;
    if (y < m.y - 0.5 || y > capTop + 0.85) continue;
    const dist = Math.hypot(x - m.x, z - m.z);
    if (dist <= m.capRadius + 0.15) return m;
  }
  return null;
}
