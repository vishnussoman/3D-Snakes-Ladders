export type TierId = 'floor' | 'canopy' | 'crown';

export type GiftKind = 'acorn' | 'prism' | 'lantern' | 'totem';

export type GiftOutcome = 'points' | 'ladder' | 'snake';

export type MatchState = 'menu' | 'playing' | 'podium';

export type MatchPhase = 'dawn' | 'twilight' | 'moonlit';

export type MatchDurationMode = 'standard' | 'quick';

export type UtilityItem = 'mongoose' | 'decoy';

export type EmoteId = 'over_here' | 'watch_out' | 'haha';

export type GraphicsQuality = 'high' | 'low';

export interface NearbyGiftInfo {
  id: string;
  kind: GiftKind;
  label: string;
  inspectProgress: number; // 0..1 while holding F / Inspect
  revealedOutcome: GiftOutcome | null;
  screenX: number; // px from left
  screenY: number; // px from top
  inView: boolean;
}

export interface FloatingPopup {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  screenX: number;
  screenY: number;
  opacity: number;
  scale: number;
}

export interface NameplateInfo {
  id: string;
  name: string;
  score: number;
  color: string;
  tierLabel: string;
  isLeader: boolean;
  screenX: number;
  screenY: number;
  opacity: number;
}

export interface SpeechBubbleInfo {
  id: number;
  text: string;
  screenX: number;
  screenY: number;
  opacity: number;
  isPlayer: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  tier: TierId;
  tierLabel: string;
  color: string;
  isPlayer: boolean;
  rank: number;
  hasShield: boolean;
  snakeBites: number;
  ladderClimbs: number;
  orbsStolen: number;
  highRiskOpened: number;
}

export interface SuperlativeBadge {
  title: string;
  winnerName: string;
  winnerColor: string;
  statLabel: string;
}

export interface PodiumData {
  standings: LeaderboardEntry[];
  superlatives: SuperlativeBadge[];
  durationMode: MatchDurationMode;
}

export interface HudSnapshot {
  matchState: MatchState;
  phase: MatchPhase;
  phaseLabel: string;
  multiplier: number;
  timeRemaining: number; // seconds
  totalDuration: number;
  tier: TierId;
  tierLabel: string;
  elevation: number;
  stamina: number; // 0..100
  score: number;
  fps: number;
  isSprinting: boolean;
  isGrounded: boolean;
  isExhausted: boolean;
  isStunned: boolean;
  isOnLadder: boolean;
  isInspecting: boolean;
  isTransitioning: boolean;
  goldenFlash: number;
  hasMongooseCharm: boolean;
  decoyCount: number;
  leaderboard: LeaderboardEntry[];
  nameplates: NameplateInfo[];
  speechBubbles: SpeechBubbleInfo[];
  nearbyGift: NearbyGiftInfo | null;
  popups: FloatingPopup[];
  podium: PodiumData | null;
}

export interface VirtualInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive = forward)
  sprint: boolean;
  jumpPressed: boolean;
  openPressed: boolean;
  inspectHeld: boolean;
}

export interface GiftSpawn {
  id: string;
  kind: GiftKind;
  tier: TierId;
  x: number;
  y: number;
  z: number;
}

export interface DiskPlatform {
  id: string;
  tier: TierId;
  cx: number;
  cz: number;
  radius: number;
  topY: number;
  thickness: number;
  style: 'canopy' | 'crown' | 'sanctuary' | 'landing';
  innerHoleRadius?: number;
  supportAngle?: number;
}

export interface RibbonBridge {
  id: string;
  tier: TierId;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  width: number;
  sag: number; // positive sags downward at midpoint
  style: 'wood' | 'branch' | 'gold';
  hasRails: boolean;
}

export interface ArcRamp {
  id: string;
  fromTier: TierId;
  toTier: TierId;
  cx: number;
  cz: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  startY: number;
  endY: number;
  width: number;
  segments: number;
  style: 'emerald' | 'gold';
}

export interface TrunkCollider {
  id: string;
  x: number;
  z: number;
  radiusBottom: number;
  radiusTop: number;
  height: number;
}

export interface BounceMushroom {
  id: string;
  x: number;
  y: number;
  z: number;
  capRadius: number;
  bounceVelocity: number;
  colorHex: number;
  tier: TierId;
}

export interface TreeProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  tint: number;
}

export interface MushroomProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  colorHex: number;
}

export interface FernProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
}

export interface RockProp {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotation: number;
}

export interface GrassProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
}

export interface LogProp {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tiltZ: number;
}

