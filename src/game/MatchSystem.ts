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
  { id: 'bot-1', name: 'Coral Fox', colorCss: '#ff6f59', tunic: 0xd94f48, scarf: 0xff8a7a, hat: 0xc2aa88, pack: 0x9c7f60 },
  { id: 'bot-2', name: 'Cobalt Jay', colorCss: '#4da8ff', tunic: 0x267be0, scarf: 0x7ac4ff, hat: 0xc4b092, pack: 0x8f7e6a },
  { id: 'bot-3', name: 'Amber Moth', colorCss: '#ffd166', tunic: 0xd99b18, scarf: 0xffe47a, hat: 0xb89a72, pack: 0x8c6d4c },
  { id: 'bot-4', name: 'Plum Lynx', colorCss: '#c87de8', tunic: 0x8e3fb0, scarf: 0xd89ef0, hat: 0xc2a988, pack: 0x8a7568 },
  { id: 'bot-5', name: 'Teal Hare', colorCss: '#38e8d2', tunic: 0x169e8a, scarf: 0x66f5e0, hat: 0xc4b090, pack: 0x877b68 },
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
    topColor: new THREE.Color(0x528276),      // airy sunlit sage-teal sky
    midColor: new THREE.Color(0x88b39c),      // soft luminous golden-sage canopy haze
    horizonColor: new THREE.Color(0xffdca0),  // warm sky gold mist at horizon
    fogColor: new THREE.Color(0x6d9a86),      // bright atmospheric golden-sage fog
    fogDensity: 0.0085,
    sunColor: new THREE.Color(0xffe0a3),      // soft warm golden sunlight
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(44, 34, 24),
    hemiSky: new THREE.Color(0xffefd0),       // warm sunlit sky fill
    hemiGround: new THREE.Color(0x3a5f49),    // clean mossy forest bounce (no black mud)
    hemiIntensity: 1.25,
    rimColor: new THREE.Color(0xffdca0),      // subtle warm sunlit rim
    rimIntensity: 0.42,
    crownLightIntensity: 56,
    canopyLightIntensity: 28,
    godRayColor: new THREE.Color(0xffdca0),
    godRayOpacity: 0.24,
    nightFactor: 0.0,
    particleColorA: new THREE.Color(0xffdf99), // warm drifting pollen motes
    particleColorB: new THREE.Color(0xfff4d4), // sunlit dust
    particleOpacity: 0.78,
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
