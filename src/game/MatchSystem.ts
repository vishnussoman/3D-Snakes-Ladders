import * as THREE from 'three';
import type { EmoteId, GiftKind, LeaderboardEntry, MatchPhase, SuperlativeBadge } from './types';

export interface BotProfile {
  id: string;
  name: string;
  colorCss: string;
  tunic: number;
  scarf: number;
  hat: number;
  pack: number;
}

export const BOT_ROSTER: BotProfile[] = [
  { id: 'bot-1', name: 'Coral Fox', colorCss: '#ff7d66', tunic: 0xc4513d, scarf: 0xffd166, hat: 0x6b3f2b, pack: 0x8f5b3c },
  { id: 'bot-2', name: 'Cobalt Jay', colorCss: '#60b5ff', tunic: 0x356ea8, scarf: 0x9de6ff, hat: 0x454e63, pack: 0x64789c },
  { id: 'bot-3', name: 'Amber Moth', colorCss: '#ffc857', tunic: 0xb88628, scarf: 0xfff0b3, hat: 0x694d2e, pack: 0x9e7130 },
  { id: 'bot-4', name: 'Berry Lynx', colorCss: '#e879c8', tunic: 0x913b78, scarf: 0xffc2eb, hat: 0x4f3045, pack: 0x733a61 },
  { id: 'bot-5', name: 'Slate Hare', colorCss: '#9cd9cf', tunic: 0x4e7570, scarf: 0xffa67a, hat: 0x3c4a4a, pack: 0x5d7a76 },
];

export const EMOTE_TEXT: Record<EmoteId, string> = {
  over_here: 'Over Here!',
  watch_out: 'Watch Out!',
  haha: 'Haha!',
};

export interface PhaseLightingPreset {
  topColor: THREE.Color;
  midColor: THREE.Color;
  horizonColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  crownLightIntensity: number;
  canopyLightIntensity: number;
  godRayColor: THREE.Color;
  godRayOpacity: number;
  nightFactor: number;
  particleColorA: THREE.Color;
  particleColorB: THREE.Color;
  particleOpacity: number;
}

export const PHASE_PRESETS: Record<MatchPhase, PhaseLightingPreset> = {
  dawn: {
    topColor: new THREE.Color(0x0d2b36),      // deep emerald/teal zenith shadow
    midColor: new THREE.Color(0x1f5c52),      // rich teal-emerald mid sky
    horizonColor: new THREE.Color(0xffbe76),  // warm amber Golden Hour horizon
    fogColor: new THREE.Color(0x183c42),      // atmospheric deep teal mist
    fogDensity: 0.0082,
    sunColor: new THREE.Color(0xffbe76),      // low-angle warm amber sunlight
    sunIntensity: 2.85,
    sunPos: new THREE.Vector3(48, 26, 22),    // low-angle dramatic long shadows
    hemiSky: new THREE.Color(0xffd394),       // warm golden sky bounce
    hemiGround: new THREE.Color(0x0d2b36),    // deep teal ground shadow bounce
    hemiIntensity: 1.08,
    rimColor: new THREE.Color(0x00f5d4),      // crisp cyan rim separation
    rimIntensity: 0.92,
    crownLightIntensity: 68,
    canopyLightIntensity: 38,
    godRayColor: new THREE.Color(0xffbe76),
    godRayOpacity: 0.19,
    nightFactor: 0.0,
    particleColorA: new THREE.Color(0xffbe76), // warm drifting fireflies / pollen
    particleColorB: new THREE.Color(0xffe6a3), // sunlit golden motes
    particleOpacity: 0.9,
  },
  twilight: {
    topColor: new THREE.Color(0x1c1438),
    midColor: new THREE.Color(0x6e285c),
    horizonColor: new THREE.Color(0xffb703),
    fogColor: new THREE.Color(0x4a2946), // dusk violet-amber haze
    fogDensity: 0.0108,
    sunColor: new THREE.Color(0xffb703),
    sunIntensity: 2.05,
    sunPos: new THREE.Vector3(-42, 28, -28),
    hemiSky: new THREE.Color(0xffb703),
    hemiGround: new THREE.Color(0x0f2429),
    hemiIntensity: 0.86,
    rimColor: new THREE.Color(0xb5179e), // mystic violet rim
    rimIntensity: 1.18,
    crownLightIntensity: 78,
    canopyLightIntensity: 52,
    godRayColor: new THREE.Color(0xffb703),
    godRayOpacity: 0.13,
    nightFactor: 0.48,
    particleColorA: new THREE.Color(0xffb703), // warm amber fireflies
    particleColorB: new THREE.Color(0x00f5d4), // cyan sparks
    particleOpacity: 0.94,
  },
  moonlit: {
    topColor: new THREE.Color(0x061018),
    midColor: new THREE.Color(0x0f2429),
    horizonColor: new THREE.Color(0x1f5c4d),
    fogColor: new THREE.Color(0x0b1f29), // deep bioluminescent shadow mist
    fogDensity: 0.0114,
    sunColor: new THREE.Color(0x9ff5eb),
    sunIntensity: 1.38,
    sunPos: new THREE.Vector3(24, 58, -34),
    hemiSky: new THREE.Color(0x00f5d4),
    hemiGround: new THREE.Color(0x0f2429),
    hemiIntensity: 0.78,
    rimColor: new THREE.Color(0x00f5d4),
    rimIntensity: 1.58,
    crownLightIntensity: 118,
    canopyLightIntensity: 84,
    godRayColor: new THREE.Color(0x00f5d4),
    godRayOpacity: 0.095,
    nightFactor: 1.0,
    particleColorA: new THREE.Color(0x00f5d4), // Ori cyan wisps
    particleColorB: new THREE.Color(0xffb703), // golden embers
    particleOpacity: 0.98,
  },
};

export function getPhaseInfo(progress01: number): {
  phase: MatchPhase;
  label: string;
  multiplier: number;
} {
  if (progress01 < 0.4) {
    return { phase: 'dawn', label: 'Dawn Forage', multiplier: 1 };
  }
  if (progress01 < 0.8) {
    return { phase: 'twilight', label: 'Twilight Shift', multiplier: 1 };
  }
  return { phase: 'moonlit', label: 'Moonlit Frenzy', multiplier: 2 };
}

/** Weight gift archetypes dynamically based on the active match phase. */
export function pickPhaseGiftKind(phase: MatchPhase, fallback: GiftKind): GiftKind {
  const r = Math.random();
  if (phase === 'dawn') {
    if (r < 0.56) return 'acorn';
    if (r < 0.88) return 'prism';
    if (r < 0.97) return 'lantern';
    return 'totem';
  }
  if (phase === 'twilight') {
    if (r < 0.16) return 'acorn';
    if (r < 0.36) return 'prism';
    if (r < 0.7) return 'lantern';
    return 'totem';
  }
  // Moonlit Frenzy: high stakes!
  if (r < 0.25) return 'prism';
  if (r < 0.6) return 'lantern';
  return 'totem';
}

export function computeSuperlatives(standings: LeaderboardEntry[]): SuperlativeBadge[] {
  if (standings.length === 0) return [];
  const bestBy = (fn: (e: LeaderboardEntry) => number): LeaderboardEntry =>
    standings.reduce((best, cur) => (fn(cur) > fn(best) ? cur : best), standings[0]);

  const snakeMag = bestBy((e) => e.snakeBites);
  const climber = bestBy((e) => e.ladderClimbs);
  const vulture = bestBy((e) => e.orbsStolen);
  const risk = bestBy((e) => e.highRiskOpened);

  return [
    {
      title: 'Snake Magnet',
      winnerName: snakeMag.name,
      winnerColor: snakeMag.color,
      statLabel: `${snakeMag.snakeBites} bites`,
    },
    {
      title: 'Sky Climber',
      winnerName: climber.name,
      winnerColor: climber.color,
      statLabel: `${climber.ladderClimbs} vines`,
    },
    {
      title: 'Loot Vulture',
      winnerName: vulture.name,
      winnerColor: vulture.color,
      statLabel: `${vulture.orbsStolen} orbs`,
    },
    {
      title: 'Risk Taker',
      winnerName: risk.name,
      winnerColor: risk.color,
      statLabel: `${risk.highRiskOpened} rare gifts`,
    },
  ];
}
