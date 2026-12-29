import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './Audio';
import {
  buildArenaData,
  getFloorHeight,
  getTierFromY,
  getTierLabel,
  TIER_HEIGHT,
  type ArenaData,
} from './arenaLayout';
import {
  findTriggeredBounceMushroom,
  queryShadowSurfaceY,
  querySupportSurface,
  resolveHorizontalCollisions,
  type GroundHit,
} from './collision';
import {
  createArcRampMesh,
  createBounceMushroomMesh,
  createExplorerCharacter,
  createGodRays,
  createGoldenCrownTree,
  createPlatformMesh,
  createSkyDome,
  createSupportTree,
  createSuspensionBridgeMesh,
  createTerrainMesh,
  type ExplorerRig,
} from './geometryBuilders';
import {
  createAmbushSerpent,
  createCollectibleOrbMesh,
  createGiftMesh,
  createGoldenLeafCrown,
  createShieldAura,
  createSpiritVineLadder,
  createVictoryPodium,
  GIFT_LABELS,
  type GiftMeshRig,
} from './giftBuilders';
import {
  BOT_ROSTER,
  computeSuperlatives,
  EMOTE_TEXT,
  getPhaseInfo,
  PHASE_PRESETS,
  pickPhaseGiftKind,
  type BotProfile,
} from './MatchSystem';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import type {
  EmoteId,
  FloatingPopup,
  GiftKind,
  GiftOutcome,
  GiftSpawn,
  HudSnapshot,
  LeaderboardEntry,
  MatchDurationMode,
  MatchPhase,
  MatchState,
  NameplateInfo,
  NearbyGiftInfo,
  PodiumData,
  SpeechBubbleInfo,
  TierId,
  VirtualInputState,
} from './types';

// Pre-allocated math helpers for zero GC pressure in the per-frame render loop
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _hit: GroundHit = { height: 0, surfaceId: 'floor' };
const _desiredCamPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const MOVE_SPEED = 7.4;
const SPRINT_SPEED = 12.6;
const BOT_SPEED = 6.3;
const GRAVITY = 26.5;
const JUMP_VELOCITY = 12.4;
const TERMINAL_VELOCITY = -34;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER_TIME = 0.12;
const STAMINA_DRAIN = 32;
const STAMINA_REGEN = 26;
const STAMINA_REGEN_DELAY = 0.55;
const INSPECT_DURATION = 1.5;
const TELL_DURATION = 3.0;
const STUN_DURATION = 1.2;
const GIFT_RESPAWN_TIME = 15.0;
const GIFT_INTERACT_RADIUS = 4.2;
const PODIUM_ORIGIN = new THREE.Vector3(0, 62, 0);

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ActiveGift {
  spawn: GiftSpawn;
  rig: GiftMeshRig;
  active: boolean;
  respawnTimer: number;
  outcome: GiftOutcome;
  pointsDelta: number;
  superEffect: boolean;
  inspectProgress: number;
  revealedOutcome: GiftOutcome | null;
  tellTimer: number;
  tellSpawnAcc: number;
  phase: number;
  isDecoy: boolean;
  isRainDrop: boolean;
  ownerId: string | null;
  fallY?: number;
  targetY?: number;
}

interface ActiveVine {
  id: number;
  group: THREE.Group;
  vines: THREE.Group;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  life: number;
  maxLife: number;
  dispose: () => void;
}

interface ActiveSerpent {
  group: THREE.Group;
  headPivot: THREE.Group;
  tongue: THREE.Mesh;
  life: number;
  maxLife: number;
  dispose: () => void;
}

interface PinataOrb {
  group: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  value: number;
  age: number;
  maxAge: number;
  dispose: () => void;
}

interface WorldPopup {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
}

interface SpeechBubble {
  id: number;
  actorId: string;
  text: string;
  isPlayer: boolean;
  age: number;
  maxAge: number;
}

interface RideState {
  elapsed: number;
  duration: number;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
}

interface KnockState {
  elapsed: number;
  duration: number;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  peakY: number;
  orbBudget: number;
  orbsSpawned: boolean;
}

interface ActorStats {
  score: number;
  snakeBites: number;
  ladderClimbs: number;
  orbsStolen: number;
  highRiskOpened: number;
}

interface BotActor {
  profile: BotProfile;
  rig: ExplorerRig;
  shieldMesh: THREE.Mesh;
  stunHalo: THREE.Group;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  yaw: number;
  tier: TierId;
  isGrounded: boolean;
  walkCycle: number;
  stunTimer: number;
  hasMongooseCharm: boolean;
  decoyCount: number;
  ladderRide: RideState | null;
  snakeKnock: KnockState | null;
  lastHijackedVineId: number;
  stats: ActorStats;
  targetX: number;
  targetZ: number;
  targetGiftId: string | null;
  thinkTimer: number;
  openCooldown: number;
  emoteTimer: number;
  dispose: () => void;
}

function rollGiftOutcome(kind: GiftKind): {
  outcome: GiftOutcome;
  pointsDelta: number;
  superEffect: boolean;
} {
  const r = Math.random();
  if (kind === 'acorn') {
    if (r < 0.8) {
      return { outcome: 'points', pointsDelta: 15 + Math.floor(Math.random() * 16), superEffect: false };
    }
    if (r < 0.95) {
      return { outcome: 'ladder', pointsDelta: 20, superEffect: false };
    }
    return { outcome: 'snake', pointsDelta: -18, superEffect: false };
  }
  if (kind === 'prism') {
    if (r < 0.55) {
      return { outcome: 'ladder', pointsDelta: 40, superEffect: false };
    }
    if (r < 0.8) {
      return { outcome: 'points', pointsDelta: 35, superEffect: false };
    }
    return { outcome: 'snake', pointsDelta: -35, superEffect: false };
  }
  if (kind === 'lantern') {
    if (r < 0.5) {
      return { outcome: 'points', pointsDelta: 75, superEffect: false };
    }
    return { outcome: 'snake', pointsDelta: -45, superEffect: false };
  }
  // Coiled Totem
  if (r < 0.45) {
    if (Math.random() < 0.5) {
      return { outcome: 'points', pointsDelta: 140, superEffect: true };
    }
    return { outcome: 'ladder', pointsDelta: 80, superEffect: true };
  }
  return { outcome: 'snake', pointsDelta: -90, superEffect: true };
}

export class GameEngine {
  private readonly mountEl: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onContextLost?: (lost: boolean) => void;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly arena: ArenaData;
  private readonly textures: ProceduralTextures;
  private readonly materials: MaterialLibrary;
  private readonly explorer: ExplorerRig;
  private readonly playerShieldMesh: THREE.Mesh;
  private readonly stunHalo: THREE.Group;
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly goldenCrown: { group: THREE.Group; dispose: () => void };
  private readonly podiumRig: { group: THREE.Group; slotPositions: THREE.Vector3[]; dispose: () => void };
  private readonly sound = new SoundEngine();

  // Dynamic phase lighting handles
  private skyUniforms!: Record<string, { value: unknown }>;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private crownLight!: THREE.PointLight;
  private canopyLight!: THREE.PointLight;
  private fog!: THREE.FogExp2;

  private readonly extraDisposables: (() => void)[] = [];
  private readonly bounceCaps: { cap: THREE.Group; phase: number; squash: number }[] = [];
  private readonly goldenLanterns: THREE.Mesh[] = [];
  private ambientPoints!: THREE.Points;
  private ambientBaseX!: Float32Array;
  private ambientBaseY!: Float32Array;
  private ambientBaseZ!: Float32Array;
  private ambientSpeed!: Float32Array;

  // Colored burst & sensory-tell particle pool
  private readonly burstMax = 180;
  private readonly burstPool: BurstParticle[] = [];
  private burstPoints!: THREE.Points;
  private burstPosAttr!: THREE.BufferAttribute;
  private burstColAttr!: THREE.BufferAttribute;

  // Match & phase state
  private matchState: MatchState = 'menu';
  private durationMode: MatchDurationMode = 'standard';
  private totalDuration = 360;
  private timeRemaining = 360;
  private currentPhase: MatchPhase = 'dawn';
  private activeBotCount = 4;
  private giftRainTimer = 4.0;
  private podiumData: PodiumData | null = null;
  private podiumOrbitAngle = 0;

  // Entities
  private readonly gifts: ActiveGift[] = [];
  private readonly activeVines: ActiveVine[] = [];
  private readonly activeSerpents: ActiveSerpent[] = [];
  private readonly pinataOrbs: PinataOrb[] = [];
  private readonly worldPopups: WorldPopup[] = [];
  private readonly speechBubbles: SpeechBubble[] = [];
  private readonly bots: BotActor[] = [];
  private nextPopupId = 1;
  private nextBubbleId = 1;
  private nextVineId = 1;
  private nextDynamicGiftId = 1;
  private nearbyGift: ActiveGift | null = null;
  private orbCombo = 0;
  private orbComboTimer = 0;
  private leaderId: string | null = null;

  // Player state
  private readonly playerPos = { x: 0, y: 0, z: 0 };
  private readonly playerVel = { x: 0, y: 0, z: 0 };
  private playerYaw = 0;
  private isGrounded = true;
  private currentSurfaceId = 'floor';
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private stamina = 100;
  private staminaDelay = 0;
  private isExhausted = false;
  private isSprinting = false;
  private hasMongooseCharm = false;
  private decoyCount = 0;
  private stunTimer = 0;
  private lastHijackedVineId = -1;
  private currentTier: TierId = 'floor';
  private walkCycle = 0;
  private footstepTimer = 0;
  private landingSquash = 0;
  private elapsed = 0;
  private ladderRide: RideState | null = null;
  private snakeKnock: KnockState | null = null;
  private playerStats: ActorStats = {
    score: 0,
    snakeBites: 0,
    ladderClimbs: 0,
    orbsStolen: 0,
    highRiskOpened: 0,
  };

  // Camera orbit state
  private camYaw = 0;
  private camPitch = -0.06;
  private camDistance = 10.6;
  private camCurrentPos = new THREE.Vector3();
  private camCurrentLook = new THREE.Vector3();
  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private readonly keys = new Set<string>();
  private readonly virtualInput: VirtualInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    openPressed: false,
    inspectHeld: false,
  };
  private prevVirtualJump = false;
  private prevVirtualOpen = false;
  private pendingOpenTap = false;

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  constructor(
    mountEl: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onContextLost?: (lost: boolean) => void,
  ) {
    this.mountEl = mountEl;
    this.onHudUpdate = onHudUpdate;
    this.onContextLost = onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde2c3);
    this.fog = new THREE.FogExp2(0xaecbb8, 0.008);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();
    this.extraDisposables.push(() => envTex.dispose());

    const aspect = (mountEl.clientWidth || window.innerWidth) / Math.max(1, mountEl.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.25, 340);

    this.arena = buildArenaData();
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.materials = createMaterialLibrary(this.textures);

    this.setupLighting();
    this.buildWorld();

    // Player Explorer + Shield Aura + Stun Halo
    this.explorer = createExplorerCharacter();
    this.scene.add(this.explorer.root);

    const shield = createShieldAura();
    this.playerShieldMesh = shield.mesh;
    this.playerShieldMesh.visible = false;
    this.explorer.root.add(this.playerShieldMesh);
    this.extraDisposables.push(shield.dispose);

    this.stunHalo = this.makeStunHalo();
    this.explorer.root.add(this.stunHalo);

    // Floating Golden Leaf Crown (moves dynamically to #1 player or rival!)
    this.goldenCrown = createGoldenLeafCrown();
    this.goldenCrown.group.visible = false;
    this.scene.add(this.goldenCrown.group);
    this.extraDisposables.push(this.goldenCrown.dispose);

    // Victory 3D Podium elevated cleanly above the sunlit forest dome
    this.podiumRig = createVictoryPodium();
    this.podiumRig.group.position.copy(PODIUM_ORIGIN);
    this.podiumRig.group.visible = false;
    this.scene.add(this.podiumRig.group);
    this.extraDisposables.push(this.podiumRig.dispose);

    const shadowGeo = new THREE.PlaneGeometry(1.55, 1.55);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, this.materials.contactShadow);
    this.scene.add(this.contactShadowMesh);
    this.extraDisposables.push(() => shadowGeo.dispose());

    this.setupAmbientParticles();
    this.setupBurstParticles();

    // Spawn 4 lively preview bots right away for the live Menu background
    this.spawnBots(4);
    this.resetPlayerPosition();

    this.computeCameraGoal(this.camCurrentPos, this.camCurrentLook);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTime = performance.now();
    this.tick();
  }

  private makeStunHalo(): THREE.Group {
    const halo = new THREE.Group();
    halo.position.set(0, 2.38, 0);
    halo.visible = false;
    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffea6b });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
      halo.add(star);
    }
    this.extraDisposables.push(() => {
      starGeo.dispose();
      starMat.dispose();
    });
    return halo;
  }

  private setupLighting(): void {
    const dawn = PHASE_PRESETS.dawn;
    this.hemiLight = new THREE.HemisphereLight(dawn.hemiSky.clone(), dawn.hemiGround.clone(), dawn.hemiIntensity);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(dawn.sunColor.clone(), dawn.sunIntensity);
    this.sunLight.position.copy(dawn.sunPos);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 145;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(dawn.rimColor.clone(), dawn.rimIntensity);
    this.rimLight.position.set(-36, 28, -32);
    this.scene.add(this.rimLight);

    this.crownLight = new THREE.PointLight(0xffd275, dawn.crownLightIntensity, 38, 1.35);
    this.crownLight.position.set(0, 27.5, 0);
    this.scene.add(this.crownLight);

    this.canopyLight = new THREE.PointLight(0x4cf0c4, dawn.canopyLightIntensity, 32, 1.45);
    this.canopyLight.position.set(0, 12.2, 0);
    this.scene.add(this.canopyLight);
  }

  private buildWorld(): void {
    const sky = createSkyDome();
    this.skyUniforms = sky.userData.uniforms as Record<string, { value: unknown }>;
    this.scene.add(sky);
    this.extraDisposables.push(() => {
      sky.geometry.dispose();
      (sky.material as THREE.Material).dispose();
    });

    const terrain = createTerrainMesh(this.materials);
    this.scene.add(terrain);
    this.extraDisposables.push(() => terrain.geometry.dispose());

    const goldenTree = createGoldenCrownTree(this.materials);
    this.scene.add(goldenTree.group);
    this.goldenLanterns.push(...goldenTree.lanterns);
    this.extraDisposables.push(goldenTree.dispose);

    const rays = createGodRays();
    this.scene.add(rays.group);
    this.extraDisposables.push(rays.dispose);

    for (let i = 1; i < this.arena.trunks.length; i++) {
      const t = this.arena.trunks[i];
      const built = createSupportTree(t.x, t.z, t.radiusBottom, t.radiusTop, t.height, this.materials);
      this.scene.add(built.group);
      this.extraDisposables.push(built.dispose);
    }

    this.arena.disks.forEach((disk) => {
      const built = createPlatformMesh(disk, this.materials);
      this.scene.add(built.group);
      this.extraDisposables.push(built.dispose);
    });

    this.arena.bridges.forEach((bridge) => {
      const built = createSuspensionBridgeMesh(bridge, this.materials);
      this.scene.add(built.group);
      this.extraDisposables.push(built.dispose);
    });

    this.arena.ramps.forEach((ramp) => {
      const built = createArcRampMesh(ramp, this.materials);
      this.scene.add(built.group);
      this.extraDisposables.push(built.dispose);
    });

    this.arena.bounceMushrooms.forEach((m, idx) => {
      const built = createBounceMushroomMesh(m, this.materials);
      this.scene.add(built.group);
      this.bounceCaps.push({ cap: built.cap, phase: idx * 1.15, squash: 0 });
      this.extraDisposables.push(built.dispose);
    });

    this.buildInstancedForestTrees();
    this.buildInstancedMushrooms();
    this.buildInstancedFerns();
    this.buildInstancedRocks();
    this.buildBaseGifts();
  }

  private buildBaseGifts(): void {
    this.arena.giftSpawns.forEach((spawn, idx) => {
      const rig = createGiftMesh(spawn.kind);
      rig.root.position.set(spawn.x, spawn.y, spawn.z);
      this.scene.add(rig.root);
      const rolled = rollGiftOutcome(spawn.kind);
      this.gifts.push({
        spawn: { ...spawn },
        rig,
        active: true,
        respawnTimer: 0,
        outcome: rolled.outcome,
        pointsDelta: rolled.pointsDelta,
        superEffect: rolled.superEffect,
        inspectProgress: 0,
        revealedOutcome: null,
        tellTimer: 0,
        tellSpawnAcc: 0,
        phase: idx * 0.91,
        isDecoy: false,
        isRainDrop: false,
        ownerId: null,
      });
    });
  }

  private replaceGiftMeshKind(g: ActiveGift, newKind: GiftKind): void {
    if (g.spawn.kind === newKind) return;
    this.scene.remove(g.rig.root);
    g.rig.dispose();
    g.spawn.kind = newKind;
    g.rig = createGiftMesh(newKind);
    g.rig.root.position.set(g.spawn.x, g.spawn.y, g.spawn.z);
    this.scene.add(g.rig.root);
  }

  private clearDynamicEntities(): void {
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.isDecoy || g.isRainDrop) {
        this.scene.remove(g.rig.root);
        g.rig.dispose();
        this.gifts.splice(i, 1);
      }
    }
    this.activeVines.forEach((v) => {
      this.scene.remove(v.group);
      v.dispose();
    });
    this.activeVines.length = 0;

    this.activeSerpents.forEach((s) => {
      this.scene.remove(s.group);
      s.dispose();
    });
    this.activeSerpents.length = 0;

    this.pinataOrbs.forEach((o) => {
      this.scene.remove(o.group);
      o.dispose();
    });
    this.pinataOrbs.length = 0;
    this.worldPopups.length = 0;
    this.speechBubbles.length = 0;
  }

  private spawnBots(count: number): void {
    // Clear existing bots cleanly
    this.bots.forEach((b) => {
      this.scene.remove(b.rig.root);
      b.dispose();
    });
    this.bots.length = 0;

    const clamped = Math.max(3, Math.min(5, count));
    for (let i = 0; i < clamped; i++) {
      const profile = BOT_ROSTER[i];
      const rig = createExplorerCharacter({
        tunic: profile.tunic,
        scarf: profile.scarf,
        hat: profile.hat,
        pack: profile.pack,
      });
      const shield = createShieldAura();
      shield.mesh.visible = false;
      rig.root.add(shield.mesh);

      const stunHalo = this.makeStunHalo();
      rig.root.add(stunHalo);

      const ang = ((i + 1) / (clamped + 1)) * Math.PI * 2;
      const sx = Math.cos(ang) * 14.5;
      const sz = Math.sin(ang) * 14.5;
      const sy = getFloorHeight(sx, sz);
      rig.root.position.set(sx, sy, sz);
      this.scene.add(rig.root);

      this.bots.push({
        profile,
        rig,
        shieldMesh: shield.mesh,
        stunHalo,
        pos: { x: sx, y: sy, z: sz },
        vel: { x: 0, y: 0, z: 0 },
        yaw: -ang,
        tier: 'floor',
        isGrounded: true,
        walkCycle: i * 1.4,
        stunTimer: 0,
        hasMongooseCharm: false,
        decoyCount: 0,
        ladderRide: null,
        snakeKnock: null,
        lastHijackedVineId: -1,
        stats: { score: 0, snakeBites: 0, ladderClimbs: 0, orbsStolen: 0, highRiskOpened: 0 },
        targetX: sx,
        targetZ: sz,
        targetGiftId: null,
        thinkTimer: 0.4 + i * 0.25,
        openCooldown: 0.8,
        emoteTimer: 5 + Math.random() * 6,
        dispose: () => {
          rig.dispose();
          shield.dispose();
        },
      });
    }
  }

  private resetPlayerPosition(): void {
    this.playerPos.x = this.arena.spawn.x;
    this.playerPos.y = this.arena.spawn.y;
    this.playerPos.z = this.arena.spawn.z;
    this.playerVel.x = 0;
    this.playerVel.y = 0;
    this.playerVel.z = 0;
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = -0.06;
    this.camDistance = 10.6;
    this.currentTier = 'floor';
    this.isGrounded = true;
    this.ladderRide = null;
    this.snakeKnock = null;
    this.stunTimer = 0;
    this.stamina = 100;
    this.isExhausted = false;
    this.explorer.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.explorer.root.rotation.set(0, 0, 0);
  }

  public startMatch(durationMode: MatchDurationMode, botCount: number): void {
    this.sound.unlock();
    this.durationMode = durationMode;
    this.totalDuration = durationMode === 'quick' ? 180 : 360;
    this.timeRemaining = this.totalDuration;
    this.activeBotCount = Math.max(3, Math.min(5, botCount));
    this.currentPhase = 'dawn';
    this.matchState = 'playing';
    this.podiumData = null;
    this.podiumRig.group.visible = false;
    this.giftRainTimer = 4.0;
    this.leaderId = null;
    this.goldenCrown.group.visible = false;

    this.clearDynamicEntities();
    this.gifts.forEach((g) => {
      g.active = true;
      g.respawnTimer = 0;
      g.inspectProgress = 0;
      g.revealedOutcome = null;
      g.tellTimer = 0;
      const rolled = rollGiftOutcome(g.spawn.kind);
      g.outcome = rolled.outcome;
      g.pointsDelta = rolled.pointsDelta;
      g.superEffect = rolled.superEffect;
      g.rig.root.scale.setScalar(1);
      g.rig.root.visible = true;
    });

    this.playerStats = { score: 0, snakeBites: 0, ladderClimbs: 0, orbsStolen: 0, highRiskOpened: 0 };
    this.hasMongooseCharm = false;
    this.decoyCount = 0;
    this.playerShieldMesh.visible = false;
    this.resetPlayerPosition();
    this.spawnBots(this.activeBotCount);

    this.pushPopup('DAWN FORAGE', 0, 4.5, 16, '#ffd966', '3-TIER MATCH START', 2.0);
    this.sound.playPhaseShift(false);
    this.emitHud();
  }

  public returnToMenu(): void {
    this.matchState = 'menu';
    this.podiumData = null;
    this.podiumRig.group.visible = false;
    this.clearDynamicEntities();
    this.resetPlayerPosition();
    this.spawnBots(this.activeBotCount);
    this.emitHud();
  }

  public useDecoyBox(): void {
    if (this.matchState !== 'playing' || this.decoyCount <= 0 || this.ladderRide || this.snakeKnock) return;
    this.sound.unlock();
    this.decoyCount--;

    // Drop a fake glittering Faceted Prism right behind the explorer!
    const bx = this.playerPos.x + Math.sin(this.playerYaw) * 2.1;
    const bz = this.playerPos.z + Math.cos(this.playerYaw) * 2.1;
    const by = queryShadowSurfaceY(this.arena, bx, bz, this.playerPos.y + 0.5);

    const rig = createGiftMesh('prism');
    rig.root.position.set(bx, by, bz);
    this.scene.add(rig.root);
    this.gifts.push({
      spawn: {
        id: `decoy-${this.nextDynamicGiftId++}`,
        kind: 'prism',
        tier: getTierFromY(by),
        x: bx,
        y: by,
        z: bz,
      },
      rig,
      active: true,
      respawnTimer: 0,
      outcome: 'snake',
      pointsDelta: -25,
      superEffect: false,
      inspectProgress: 0,
      revealedOutcome: null,
      tellTimer: 0,
      tellSpawnAcc: 0,
      phase: Math.random() * 6,
      isDecoy: true,
      isRainDrop: false,
      ownerId: 'player',
    });

    this.sound.playDecoyDrop();
    this.spawnBurst(bx, by + 0.8, bz, 14, 3.0, 0x3ef2ff);
    this.pushPopup('DECOY PLACED', bx, by + 2.0, bz, '#5ceeff', 'Guaranteed Mini-Snake!', 1.4);
    this.emitHud();
  }

  public triggerEmote(emote: EmoteId): void {
    if (this.matchState !== 'playing') return;
    this.sound.unlock();
    this.sound.playEmotePop();
    this.pushSpeechBubble('player', EMOTE_TEXT[emote], true);
    this.emitHud();
  }

  private pushSpeechBubble(actorId: string, text: string, isPlayer: boolean): void {
    // Keep at most one active bubble per actor
    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      if (this.speechBubbles[i].actorId === actorId) {
        this.speechBubbles.splice(i, 1);
      }
    }
    this.speechBubbles.push({
      id: this.nextBubbleId++,
      actorId,
      text,
      isPlayer,
      age: 0,
      maxAge: 2.6,
    });
  }

  private buildInstancedForestTrees(): void {
    const trees = this.arena.forestTrees;
    if (trees.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 6.2, 7);
    trunkGeo.translate(0, 2.8, 0);
    const cone1Geo = new THREE.ConeGeometry(2.7, 5.2, 7);
    cone1Geo.translate(0, 6.8, 0);
    const cone2Geo = new THREE.ConeGeometry(2.05, 4.4, 7);
    cone2Geo.translate(0, 9.6, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, this.materials.bark, trees.length);
    const lower = new THREE.InstancedMesh(cone1Geo, this.materials.foliageDark, trees.length);
    const upper = new THREE.InstancedMesh(cone2Geo, this.materials.foliageDark, trees.length);
    trunks.castShadow = true;
    lower.castShadow = true;
    upper.castShadow = true;

    trees.forEach((t, i) => {
      _dummy.position.set(t.x, t.y - 0.35, t.z);
      _dummy.rotation.set(0, t.rotation, 0);
      _dummy.scale.set(t.scale, t.scale * (0.94 + (i % 5) * 0.04), t.scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);
      lower.setMatrixAt(i, _dummy.matrix);
      upper.setMatrixAt(i, _dummy.matrix);

      _color.setHex(t.tint);
      lower.setColorAt(i, _color);
      _color.multiplyScalar(1.18);
      upper.setColorAt(i, _color);
    });

    trunks.instanceMatrix.needsUpdate = true;
    lower.instanceMatrix.needsUpdate = true;
    upper.instanceMatrix.needsUpdate = true;
    if (lower.instanceColor) lower.instanceColor.needsUpdate = true;
    if (upper.instanceColor) upper.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    lower.computeBoundingSphere();
    upper.computeBoundingSphere();
    this.scene.add(trunks, lower, upper);
    this.extraDisposables.push(() => {
      trunkGeo.dispose();
      cone1Geo.dispose();
      cone2Geo.dispose();
    });
  }

  private buildInstancedMushrooms(): void {
    const list = this.arena.mushrooms;
    if (list.length === 0) return;

    const stemGeo = new THREE.CylinderGeometry(0.08, 0.13, 0.45, 7);
    stemGeo.translate(0, 0.2, 0);
    const capGeo = new THREE.SphereGeometry(0.32, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.6);
    capGeo.scale(1, 0.56, 1);
    capGeo.translate(0, 0.38, 0);

    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stems = new THREE.InstancedMesh(stemGeo, this.materials.mushroomStem, list.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, list.length);

    list.forEach((m, i) => {
      _dummy.position.set(m.x, m.y - 0.04, m.z);
      _dummy.rotation.set(0, m.rotation, 0);
      _dummy.scale.setScalar(m.scale);
      _dummy.updateMatrix();
      stems.setMatrixAt(i, _dummy.matrix);
      caps.setMatrixAt(i, _dummy.matrix);
      _color.setHex(m.colorHex);
      caps.setColorAt(i, _color);
    });
    stems.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
    stems.computeBoundingSphere();
    caps.computeBoundingSphere();
    this.scene.add(stems, caps);
    this.extraDisposables.push(() => {
      stemGeo.dispose();
      capGeo.dispose();
      capMat.dispose();
    });
  }

  private buildInstancedFerns(): void {
    const list = this.arena.ferns;
    if (list.length === 0) return;
    const positions: number[] = [];
    const normals: number[] = [];
    const fronds = 5;
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = -sa * 0.14;
      const pz = ca * 0.14;
      positions.push(
        0, 0.04, 0, ca * 0.42 + px, 0.36, sa * 0.42 + pz, ca * 0.42 - px, 0.36, sa * 0.42 - pz,
        ca * 0.42 - px, 0.36, sa * 0.42 - pz, ca * 0.42 + px, 0.36, sa * 0.42 + pz, ca * 0.88, 0.14, sa * 0.88,
      );
      for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.InstancedMesh(geo, this.materials.fern, list.length);
    list.forEach((f, i) => {
      _dummy.position.set(f.x, f.y - 0.05, f.z);
      _dummy.rotation.set(0, f.rotation, 0);
      _dummy.scale.setScalar(f.scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.32 + (i % 7) * 0.012, 0.45, 0.38 + (i % 4) * 0.04);
      mesh.setColorAt(i, _color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
    this.extraDisposables.push(() => geo.dispose());
  }

  private buildInstancedRocks(): void {
    const list = this.arena.rocks;
    if (list.length === 0) return;
    const geo = new THREE.DodecahedronGeometry(0.9, 0);
    const mesh = new THREE.InstancedMesh(geo, this.materials.rock, list.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    list.forEach((r, i) => {
      _dummy.position.set(r.x, r.y + r.scaleY * 0.2, r.z);
      _dummy.rotation.set(0.15 * (i % 3), r.rotation, 0.1 * (i % 2));
      _dummy.scale.set(r.scaleX, r.scaleY, r.scaleZ);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
    this.extraDisposables.push(() => geo.dispose());
  }

  private setupAmbientParticles(): void {
    const count = 170;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.ambientBaseX = new Float32Array(count);
    this.ambientBaseY = new Float32Array(count);
    this.ambientBaseZ = new Float32Array(count);
    this.ambientSpeed = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 34;
      const y = 1 + Math.random() * 32;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      this.ambientBaseX[i] = x;
      this.ambientBaseY[i] = y;
      this.ambientBaseZ[i] = z;
      this.ambientSpeed[i] = 0.35 + Math.random() * 0.6;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      _color.setHex(y > 16 ? 0xffe185 : i % 2 === 0 ? 0x7efce0 : 0xf7e9a3);
      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.72,
      map: this.textures.sparkSprite,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      sizeAttenuation: true,
    });
    this.ambientPoints = new THREE.Points(geo, mat);
    this.ambientPoints.frustumCulled = false;
    this.scene.add(this.ambientPoints);
    this.extraDisposables.push(() => {
      geo.dispose();
      mat.dispose();
    });
  }

  private setupBurstParticles(): void {
    const pos = new Float32Array(this.burstMax * 3);
    const col = new Float32Array(this.burstMax * 3);
    for (let i = 0; i < this.burstMax; i++) {
      this.burstPool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
      pos[i * 3 + 1] = -999;
      col[i * 3] = 1;
      col[i * 3 + 1] = 0.9;
      col[i * 3 + 2] = 0.55;
    }
    const geo = new THREE.BufferGeometry();
    this.burstPosAttr = new THREE.BufferAttribute(pos, 3);
    this.burstColAttr = new THREE.BufferAttribute(col, 3);
    geo.setAttribute('position', this.burstPosAttr);
    geo.setAttribute('color', this.burstColAttr);
    const mat = new THREE.PointsMaterial({
      size: 0.72,
      map: this.textures.sparkSprite,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      sizeAttenuation: true,
    });
    this.burstPoints = new THREE.Points(geo, mat);
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);
    this.extraDisposables.push(() => {
      geo.dispose();
      mat.dispose();
    });
  }

  private spawnBurst(x: number, y: number, z: number, count: number, speed: number, colorHex = 0xffe48c): void {
    let spawned = 0;
    _color.setHex(colorHex);
    const cArr = this.burstColAttr.array as Float32Array;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (p.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const rSpeed = speed * (0.4 + Math.random() * 0.7);
      p.x = x;
      p.y = y + 0.15;
      p.z = z;
      p.vx = Math.cos(a) * rSpeed;
      p.vy = 2.0 + Math.random() * speed * 1.1;
      p.vz = Math.sin(a) * rSpeed;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.life = p.maxLife;
      cArr[i * 3] = _color.r;
      cArr[i * 3 + 1] = _color.g;
      cArr[i * 3 + 2] = _color.b;
      spawned++;
    }
    this.burstColAttr.needsUpdate = true;
  }

  private spawnTellParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    life = 0.75,
  ): void {
    _color.setHex(colorHex);
    const cArr = this.burstColAttr.array as Float32Array;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (p.life > 0) continue;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.maxLife = life;
      p.life = life;
      cArr[i * 3] = _color.r;
      cArr[i * 3 + 1] = _color.g;
      cArr[i * 3 + 2] = _color.b;
      this.burstColAttr.needsUpdate = true;
      return;
    }
  }

  private pushPopup(
    text: string,
    x: number,
    y: number,
    z: number,
    color: string,
    subtext?: string,
    maxAge = 1.45,
  ): void {
    this.worldPopups.push({
      id: this.nextPopupId++,
      text,
      subtext,
      color,
      x,
      y,
      z,
      age: 0,
      maxAge,
    });
    if (this.worldPopups.length > 16) this.worldPopups.shift();
  }

  public setVirtualInput(partial: Partial<VirtualInputState>): void {
    if (partial.moveX !== undefined) this.virtualInput.moveX = partial.moveX;
    if (partial.moveY !== undefined) this.virtualInput.moveY = partial.moveY;
    if (partial.sprint !== undefined) this.virtualInput.sprint = partial.sprint;
    if (partial.jumpPressed !== undefined) this.virtualInput.jumpPressed = partial.jumpPressed;
    if (partial.openPressed !== undefined) this.virtualInput.openPressed = partial.openPressed;
    if (partial.inspectHeld !== undefined) this.virtualInput.inspectHeld = partial.inspectHeld;
  }

  public triggerQuickOpen(): void {
    this.sound.unlock();
    this.pendingOpenTap = true;
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public teleportToTier(tier: TierId): void {
    if (this.matchState !== 'playing') return;
    this.sound.unlock();
    const target = this.arena.tierSpawnPoints[tier];
    this.playerPos.x = target.x;
    this.playerPos.y = target.y;
    this.playerPos.z = target.z;
    this.playerVel.x = 0;
    this.playerVel.y = 0;
    this.playerVel.z = 0;
    this.playerYaw = target.yaw;
    this.camYaw = target.yaw;
    this.isGrounded = true;
    this.currentTier = tier;
    this.spawnBurst(target.x, target.y, target.z, 18, 3.6);
    this.sound.playTierChime(tier === 'crown');
    this.emitHud();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.sound.unlock();
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (this.matchState === 'playing') {
      if (code === 'Space' && !this.keys.has('Space')) {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      if (code === 'KeyE' && !this.keys.has('KeyE')) {
        this.pendingOpenTap = true;
      }
      if (code === 'KeyQ' && !this.keys.has('KeyQ')) {
        this.useDecoyBox();
      }
      if (code === 'Digit1' && !this.keys.has('Digit1')) this.triggerEmote('over_here');
      if (code === 'Digit2' && !this.keys.has('Digit2')) this.triggerEmote('watch_out');
      if (code === 'Digit3' && !this.keys.has('Digit3')) this.triggerEmote('haha');
    }
    this.keys.add(code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = e.pointerType === 'touch' ? 0.0062 : 0.0048;
    this.camYaw -= dx * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * sens, -0.45, 1.05);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.activePointerId) {
      this.isDragging = false;
      this.activePointerId = null;
    }
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.008, 5.2, 20);
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLost?.(true);
  };

  private readonly handleContextRestored = (): void => {
    this.onContextLost?.(false);
  };

  private findSafeTierLanding(tier: TierId, refX: number, refZ: number): { x: number; y: number; z: number } {
    if (tier === 'floor') {
      const r = Math.hypot(refX, refZ);
      const scale = r > 22 ? 20 / r : 1;
      const x = r < 4.2 ? 0 : refX * scale;
      const z = r < 4.2 ? 8.5 : refZ * scale;
      return { x, y: getFloorHeight(x, z), z };
    }
    let best = this.arena.tierSpawnPoints[tier];
    let bestDist = Infinity;
    for (let i = 0; i < this.arena.disks.length; i++) {
      const d = this.arena.disks[i];
      if (d.tier !== tier || d.style === 'landing') continue;
      const dist = Math.hypot(d.cx - refX, d.cz - refZ);
      if (dist < bestDist) {
        bestDist = dist;
        if (d.innerHoleRadius) {
          const ang = Math.atan2(refZ - d.cz, refX - d.cx);
          const safeR = (d.innerHoleRadius + d.radius) * 0.55;
          best = { x: d.cx + Math.cos(ang) * safeR, y: d.topY, z: d.cz + Math.sin(ang) * safeR, yaw: 0 };
        } else {
          best = { x: d.cx, y: d.topY, z: d.cz, yaw: 0 };
        }
      }
    }
    return { x: best.x, y: best.y, z: best.z };
  }

  private getMultiplier(): number {
    return this.currentPhase === 'moonlit' ? 2 : 1;
  }

  private openGiftForActor(gift: ActiveGift, bot: BotActor | null): void {
    if (!gift.active || gift.isRainDrop) return;
    if (!bot && (this.ladderRide || this.snakeKnock)) return;
    if (bot && (bot.ladderRide || bot.snakeKnock)) return;

    const actorId = bot ? bot.profile.id : 'player';
    const actorPos = bot ? bot.pos : this.playerPos;
    const actorTier = bot ? bot.tier : this.currentTier;
    const stats = bot ? bot.stats : this.playerStats;
    const mult = this.getMultiplier();

    if (gift.spawn.kind === 'lantern' || gift.spawn.kind === 'totem') {
      stats.highRiskOpened++;
    }

    gift.active = false;
    gift.respawnTimer = GIFT_RESPAWN_TIME;
    gift.inspectProgress = 0;
    gift.revealedOutcome = null;
    gift.tellTimer = 0;
    gift.rig.root.visible = false;

    const gx = gift.spawn.x;
    const gy = gift.spawn.y;
    const gz = gift.spawn.z;

    if (gift.outcome === 'points') {
      const gained = gift.pointsDelta * mult;
      stats.score += gained;

      // 10% chance for a utility item (Mongoose Charm or Decoy Box)
      let utilityText: string | undefined;
      if (Math.random() < 0.1) {
        if (Math.random() < 0.5) {
          if (bot) bot.hasMongooseCharm = true;
          else this.hasMongooseCharm = true;
          utilityText = '+ MONGOOSE CHARM';
        } else {
          if (bot) bot.decoyCount = Math.min(3, bot.decoyCount + 1);
          else this.decoyCount = Math.min(3, this.decoyCount + 1);
          utilityText = '+ DECOY BOX';
        }
      }

      const big = gained >= 70;
      if (!bot) this.sound.playGiftPoints(big);
      this.spawnBurst(gx, gy + 1.0, gz, big ? 28 : 16, big ? 4.8 : 3.2, 0xffd966);
      this.pushPopup(
        `+${gained}`,
        gx,
        gy + 2.1,
        gz,
        '#ffd966',
        utilityText ?? (gift.superEffect ? 'MEGA JACKPOT!' : mult === 2 ? '2X MOONLIT!' : bot ? bot.profile.name : 'GIFT'),
        1.55,
      );
      if (bot && big && Math.random() < 0.45) {
        this.pushSpeechBubble(bot.profile.id, EMOTE_TEXT.haha, false);
      }
      return;
    }

    if (gift.outcome === 'ladder') {
      const gained = gift.pointsDelta * mult;
      stats.score += gained;
      stats.ladderClimbs++;

      let targetTier: TierId = actorTier === 'floor' ? 'canopy' : 'crown';
      if (gift.superEffect) targetTier = 'crown';

      if (actorTier === 'crown') {
        const bonus = (gift.superEffect ? 60 : 40) * mult;
        stats.score += bonus;
        const vine = createSpiritVineLadder(7.5);
        vine.group.position.set(gx, gy, gz);
        this.scene.add(vine.group);
        this.activeVines.push({
          id: this.nextVineId++,
          group: vine.group,
          vines: vine.vines,
          x: gx,
          y: gy,
          z: gz,
          tx: gx,
          ty: gy,
          tz: gz,
          life: 0,
          maxLife: 2.5,
          dispose: vine.dispose,
        });
        if (!bot) {
          this.playerVel.y = 14.5;
          this.isGrounded = false;
          this.sound.playLadderLaunch();
        }
        this.spawnBurst(gx, gy + 1.0, gz, 24, 4.4, 0x4df2c5);
        this.pushPopup(`+${gained + bonus}`, gx, gy + 2.2, gz, '#4df2c5', 'SKY LADDER!', 1.65);
        return;
      }

      const dest = this.findSafeTierLanding(targetTier, gx, gz);
      const vineHeight = Math.max(8, dest.y - gy + 2.5);
      const vine = createSpiritVineLadder(vineHeight);
      vine.group.position.set(actorPos.x, actorPos.y, actorPos.z);
      this.scene.add(vine.group);
      const vineId = this.nextVineId++;
      this.activeVines.push({
        id: vineId,
        group: vine.group,
        vines: vine.vines,
        x: actorPos.x,
        y: actorPos.y,
        z: actorPos.z,
        tx: dest.x,
        ty: dest.y,
        tz: dest.z,
        life: 0,
        maxLife: 2.5,
        dispose: vine.dispose,
      });

      const ride: RideState = {
        elapsed: 0,
        duration: gift.superEffect ? 1.45 : 1.15,
        sx: actorPos.x,
        sy: actorPos.y,
        sz: actorPos.z,
        tx: dest.x,
        ty: dest.y,
        tz: dest.z,
      };
      if (bot) {
        bot.ladderRide = ride;
        bot.lastHijackedVineId = vineId;
        bot.vel.x = 0;
        bot.vel.y = 0;
        bot.vel.z = 0;
        bot.isGrounded = false;
        if (Math.random() < 0.4) this.pushSpeechBubble(bot.profile.id, EMOTE_TEXT.over_here, false);
      } else {
        this.ladderRide = ride;
        this.lastHijackedVineId = vineId;
        this.playerVel.x = 0;
        this.playerVel.y = 0;
        this.playerVel.z = 0;
        this.isGrounded = false;
        this.sound.playLadderLaunch();
      }
      this.spawnBurst(gx, gy + 0.8, gz, 26, 4.6, 0x4df2c5);
      this.pushPopup('LADDER!', gx, gy + 2.3, gz, '#4df2c5', `+${gained} PTS`, 1.7);
      return;
    }

    // --- SNAKE (Check Mongoose Charm Auto-Block first!) ---
    const hasShield = bot ? bot.hasMongooseCharm : this.hasMongooseCharm;
    if (hasShield) {
      if (bot) bot.hasMongooseCharm = false;
      else this.hasMongooseCharm = false;

      if (!bot) this.sound.playShieldBlock();
      this.spawnBurst(actorPos.x, actorPos.y + 1.2, actorPos.z, 26, 4.5, 0x52f5d4);
      this.pushPopup('BLOCKED!', actorPos.x, actorPos.y + 2.4, actorPos.z, '#52f5d4', 'Mongoose Charm', 1.65);
      if (bot && Math.random() < 0.6) this.pushSpeechBubble(bot.profile.id, EMOTE_TEXT.haha, false);
      return;
    }

    // Real Snake Bite!
    stats.snakeBites++;
    const isAlpha = gift.superEffect;
    const intendedLoss = Math.abs(gift.pointsDelta) * mult;
    const actualLoss = Math.min(stats.score, intendedLoss);
    stats.score = Math.max(0, stats.score - actualLoss);

    const serpent = createAmbushSerpent(isAlpha);
    serpent.group.position.set(gx, gy, gz);
    serpent.group.lookAt(actorPos.x, gy, actorPos.z);
    this.scene.add(serpent.group);
    this.activeSerpents.push({
      group: serpent.group,
      headPivot: serpent.headPivot,
      tongue: serpent.tongue,
      life: 0,
      maxLife: 2.6,
      dispose: serpent.dispose,
    });

    if (bot) {
      bot.stunTimer = STUN_DURATION;
      if (gift.isDecoy && gift.ownerId === 'player') {
        this.pushSpeechBubble('player', EMOTE_TEXT.haha, true);
      } else if (Math.random() < 0.45) {
        this.pushSpeechBubble(bot.profile.id, EMOTE_TEXT.watch_out, false);
      }
    } else {
      this.stunTimer = STUN_DURATION;
      this.sound.playSnakeBite();
    }

    this.spawnBurst(gx, gy + 1.0, gz, 24, 4.6, isAlpha ? 0xd05cff : 0x6ef257);
    this.pushPopup(
      gift.isDecoy ? 'DECOY TRAP!' : isAlpha ? 'ALPHA SNAKE!' : 'SNAKE BITE!',
      gx,
      gy + 2.4,
      gz,
      isAlpha ? '#f472b6' : '#ff7b5c',
      actualLoss > 0 ? `-${actualLoss} PTS` : actorId === 'player' ? 'NO POINTS LOST' : bot!.profile.name,
      1.75,
    );

    const targetTier: TierId = isAlpha ? 'floor' : actorTier === 'crown' ? 'canopy' : 'floor';
    const orbBudget = actualLoss > 0 ? Math.max(0, Math.round(actualLoss * 0.5)) : 0;

    if (actorTier === 'floor' && !isAlpha) {
      const dx = actorPos.x - gx;
      const dz = actorPos.z - gz;
      const d = Math.hypot(dx, dz) || 1;
      const vel = bot ? bot.vel : this.playerVel;
      vel.x = (dx / d) * 6.5;
      vel.z = (dz / d) * 6.5;
      vel.y = 7.5;
      if (bot) bot.isGrounded = false;
      else this.isGrounded = false;
      this.spawnSnakePinata(actorPos.x, actorPos.y + 1.2, actorPos.z, orbBudget);
    } else if (actorTier !== targetTier) {
      const dest = this.findSafeTierLanding(targetTier, gx, gz);
      const knock: KnockState = {
        elapsed: 0,
        duration: 0.92,
        sx: actorPos.x,
        sy: actorPos.y,
        sz: actorPos.z,
        tx: dest.x,
        ty: dest.y,
        tz: dest.z,
        peakY: Math.max(actorPos.y, dest.y) + 3.2,
        orbBudget,
        orbsSpawned: false,
      };
      if (bot) {
        bot.snakeKnock = knock;
        bot.vel.x = 0;
        bot.vel.y = 0;
        bot.vel.z = 0;
        bot.isGrounded = false;
      } else {
        this.snakeKnock = knock;
        this.playerVel.x = 0;
        this.playerVel.y = 0;
        this.playerVel.z = 0;
        this.isGrounded = false;
      }
    } else {
      this.spawnSnakePinata(actorPos.x, actorPos.y + 1.2, actorPos.z, orbBudget);
    }
  }

  private spawnSnakePinata(x: number, y: number, z: number, totalValue: number): void {
    const count = 5 + Math.floor(Math.random() * 4);
    const baseVal = totalValue > 0 ? Math.floor(totalValue / count) : 0;
    let remainder = totalValue > 0 ? totalValue - baseVal * count : 0;

    for (let i = 0; i < count; i++) {
      const val = baseVal + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      const built = createCollectibleOrbMesh();
      built.group.position.set(x, y, z);
      this.scene.add(built.group);
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 3.2 + Math.random() * 2.8;
      this.pinataOrbs.push({
        group: built.group,
        ring: built.ring,
        x,
        y,
        z,
        vx: Math.cos(angle) * spd,
        vy: 6.2 + Math.random() * 3.8,
        vz: Math.sin(angle) * spd,
        value: val,
        age: 0,
        maxAge: 14.0,
        dispose: built.dispose,
      });
    }
    this.spawnBurst(x, y, z, 18, 4.0, 0xffd966);
  }

  private spawnGoldenTreeRainGift(): void {
    // Limit active rain drops so scene stays snappy & clean
    const activeRain = this.gifts.filter((g) => g.isRainDrop && g.active).length;
    if (activeRain >= 6) return;

    const tierPick = Math.random();
    let rx = 0;
    let rz = 0;
    let targetY = 0;
    let tier: TierId = 'floor';

    if (tierPick < 0.35) {
      // Drop onto Tier 3 Sanctuary / Crown ring
      const a = Math.random() * Math.PI * 2;
      const r = 3.6 + Math.random() * 2.8;
      rx = Math.cos(a) * r;
      rz = Math.sin(a) * r;
      targetY = TIER_HEIGHT.crown;
      tier = 'crown';
    } else if (tierPick < 0.7) {
      const a = Math.random() * Math.PI * 2;
      const r = 3.8 + Math.random() * 2.6;
      rx = Math.cos(a) * r;
      rz = Math.sin(a) * r;
      targetY = TIER_HEIGHT.canopy;
      tier = 'canopy';
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = 7 + Math.random() * 14;
      rx = Math.cos(a) * r;
      rz = Math.sin(a) * r;
      targetY = getFloorHeight(rx, rz);
      tier = 'floor';
    }

    const kind: GiftKind = Math.random() < 0.45 ? 'totem' : Math.random() < 0.75 ? 'lantern' : 'prism';
    const rig = createGiftMesh(kind);
    const startY = 33.5;
    rig.root.position.set(rx, startY, rz);
    this.scene.add(rig.root);
    const rolled = rollGiftOutcome(kind);

    this.gifts.push({
      spawn: { id: `rain-${this.nextDynamicGiftId++}`, kind, tier, x: rx, y: targetY, z: rz },
      rig,
      active: true,
      respawnTimer: 0,
      outcome: rolled.outcome,
      pointsDelta: rolled.pointsDelta,
      superEffect: rolled.superEffect,
      inspectProgress: 0,
      revealedOutcome: null,
      tellTimer: 0,
      tellSpawnAcc: 0,
      phase: Math.random() * 6,
      isDecoy: false,
      isRainDrop: true,
      ownerId: null,
      fallY: startY,
      targetY,
    });
    this.spawnBurst(rx, startY - 1, rz, 12, 3.0, 0xffd966);
  }

  private updatePhaseLighting(dt: number): void {
    const preset = PHASE_PRESETS[this.currentPhase];
    const lam = 1.4;
    const t = 1 - Math.exp(-lam * dt);

    (this.skyUniforms.topColor.value as THREE.Color).lerp(preset.topColor, t);
    (this.skyUniforms.midColor.value as THREE.Color).lerp(preset.midColor, t);
    (this.skyUniforms.horizonColor.value as THREE.Color).lerp(preset.horizonColor, t);
    this.fog.color.lerp(preset.fogColor, t);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, preset.fogDensity, t);
    (this.scene.background as THREE.Color).lerp(preset.fogColor, t);

    this.sunLight.color.lerp(preset.sunColor, t);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, preset.sunIntensity, t);
    this.sunLight.position.lerp(preset.sunPos, t);

    this.hemiLight.color.lerp(preset.hemiSky, t);
    this.hemiLight.groundColor.lerp(preset.hemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, preset.hemiIntensity, t);

    this.rimLight.color.lerp(preset.rimColor, t);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, preset.rimIntensity, t);

    this.crownLight.intensity = THREE.MathUtils.lerp(this.crownLight.intensity, preset.crownLightIntensity, t);
    this.canopyLight.intensity = THREE.MathUtils.lerp(this.canopyLight.intensity, preset.canopyLightIntensity, t);
  }

  private finishMatch(): void {
    this.matchState = 'podium';
    this.podiumOrbitAngle = 0;
    const standings = this.computeLeaderboard();
    const superlatives = computeSuperlatives(standings);
    this.podiumData = { standings, superlatives, durationMode: this.durationMode };

    this.podiumRig.group.visible = true;
    // Place Top 3 actual explorer rigs on Gold (0), Silver (1), Bronze (2) pedestals!
    const top3 = standings.slice(0, 3);
    top3.forEach((entry, rankIdx) => {
      const slot = this.podiumRig.slotPositions[rankIdx];
      const wx = PODIUM_ORIGIN.x + slot.x;
      const wy = PODIUM_ORIGIN.y + slot.y;
      const wz = PODIUM_ORIGIN.z + slot.z;

      if (entry.isPlayer) {
        this.explorer.root.position.set(wx, wy, wz);
        this.explorer.root.rotation.set(0, Math.PI, 0);
        this.explorer.bodyPivot.rotation.set(0, 0, 0);
        this.stunHalo.visible = false;
      } else {
        const bot = this.bots.find((b) => b.profile.id === entry.id);
        if (bot) {
          bot.rig.root.position.set(wx, wy, wz);
          bot.rig.root.rotation.set(0, Math.PI, 0);
          bot.rig.bodyPivot.rotation.set(0, 0, 0);
          bot.stunHalo.visible = false;
        }
      }
      if (rankIdx === 0) {
        this.goldenCrown.group.visible = true;
        this.goldenCrown.group.position.set(wx, wy + 2.55, wz);
      }
    });

    this.sound.playPodiumFanfare();
    this.spawnBurst(PODIUM_ORIGIN.x, PODIUM_ORIGIN.y + 4, PODIUM_ORIGIN.z, 36, 5.5, 0xffd966);
    this.emitHud();
  }

  private updateGiftsAndEvents(dt: number): void {
    // 1. Update Match Timer & Phase Transitions when playing
    if (this.matchState === 'playing') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      const progress = 1 - this.timeRemaining / Math.max(1, this.totalDuration);
      const pInfo = getPhaseInfo(progress);
      if (pInfo.phase !== this.currentPhase) {
        this.currentPhase = pInfo.phase;
        this.sound.playPhaseShift(pInfo.phase === 'moonlit');
        this.pushPopup(
          pInfo.label.toUpperCase(),
          this.playerPos.x,
          this.playerPos.y + 3.6,
          this.playerPos.z,
          pInfo.phase === 'moonlit' ? '#63f5ff' : '#ffa95c',
          pInfo.phase === 'moonlit' ? '2X POINTS & PENALTIES!' : 'Lanterns & Totems Rising',
          2.6,
        );
      }

      if (this.currentPhase === 'moonlit') {
        this.giftRainTimer -= dt;
        if (this.giftRainTimer <= 0) {
          this.giftRainTimer = 4.2;
          this.spawnGoldenTreeRainGift();
        }
      }

      if (this.timeRemaining <= 0) {
        this.finishMatch();
        return;
      }
    }

    // 2. Update gifts
    let bestGift: ActiveGift | null = null;
    let bestDistSq = GIFT_INTERACT_RADIUS * GIFT_INTERACT_RADIUS;
    const isInspectingKey = this.keys.has('KeyF') || this.virtualInput.inspectHeld;

    if (this.virtualInput.openPressed && !this.prevVirtualOpen) {
      this.pendingOpenTap = true;
    }
    this.prevVirtualOpen = this.virtualInput.openPressed;

    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (!g.active) {
        if (g.isDecoy || g.isRainDrop) {
          this.scene.remove(g.rig.root);
          g.rig.dispose();
          this.gifts.splice(i, 1);
          continue;
        }
        g.respawnTimer -= dt;
        if (g.respawnTimer <= 0) {
          const nextKind = pickPhaseGiftKind(this.currentPhase, g.spawn.kind);
          this.replaceGiftMeshKind(g, nextKind);
          g.active = true;
          const rolled = rollGiftOutcome(nextKind);
          g.outcome = rolled.outcome;
          g.pointsDelta = rolled.pointsDelta;
          g.superEffect = rolled.superEffect;
          g.inspectProgress = 0;
          g.revealedOutcome = null;
          g.tellTimer = 0;
          g.rig.root.scale.setScalar(0.01);
          g.rig.root.visible = true;
        }
        continue;
      }

      // Handle falling Moonlit Frenzy rain gifts
      if (g.isRainDrop && g.fallY !== undefined && g.targetY !== undefined) {
        g.fallY -= 11.5 * dt;
        if (g.fallY <= g.targetY) {
          g.fallY = g.targetY;
          g.isRainDrop = false;
          this.spawnBurst(g.spawn.x, g.targetY + 0.4, g.spawn.z, 12, 3.0, 0xffd966);
        }
        g.rig.root.position.set(g.spawn.x, g.fallY, g.spawn.z);
        continue;
      }

      if (g.rig.root.scale.x < 0.995) {
        g.rig.root.scale.setScalar(THREE.MathUtils.damp(g.rig.root.scale.x, 1, 8, dt));
      }

      const t = this.elapsed + g.phase;
      if (g.spawn.kind === 'prism') {
        g.rig.body.rotation.y += dt * 1.45;
        g.rig.body.position.y = Math.sin(t * 2.2) * 0.14;
      } else if (g.spawn.kind === 'lantern') {
        g.rig.body.rotation.z = Math.sin(t * 1.85) * 0.18;
        g.rig.body.rotation.x = Math.cos(t * 1.35) * 0.08;
      } else if (g.spawn.kind === 'totem') {
        g.rig.body.rotation.y += dt * 0.55;
      } else {
        g.rig.body.rotation.y += dt * 0.7;
        g.rig.body.position.y = Math.sin(t * 2.6) * 0.08;
      }
      g.rig.orbitRing.rotation.z += dt * 0.9;

      if (g.tellTimer > 0) {
        g.tellTimer -= dt;
        g.tellSpawnAcc += dt;
        if (g.revealedOutcome === 'snake') {
          g.rig.body.rotation.z += Math.sin(this.elapsed * 34) * 0.09;
          g.rig.root.position.x = g.spawn.x + Math.sin(this.elapsed * 42) * 0.045;
          if (g.tellSpawnAcc >= 0.08) {
            g.tellSpawnAcc = 0;
            const a = Math.random() * Math.PI * 2;
            this.spawnTellParticle(
              g.spawn.x + Math.cos(a) * 0.4,
              g.spawn.y + 0.55,
              g.spawn.z + Math.sin(a) * 0.4,
              Math.cos(a) * 0.5,
              0.7 + Math.random() * 0.5,
              Math.sin(a) * 0.5,
              0x58e06c,
              0.95,
            );
          }
        } else if (g.revealedOutcome === 'ladder') {
          if (g.tellSpawnAcc >= 0.055) {
            g.tellSpawnAcc = 0;
            const a = this.elapsed * 6.5 + Math.random() * 0.8;
            this.spawnTellParticle(
              g.spawn.x + Math.cos(a) * 0.75,
              g.spawn.y + 0.25,
              g.spawn.z + Math.sin(a) * 0.75,
              -Math.sin(a) * 1.4,
              2.6 + Math.random() * 1.1,
              Math.cos(a) * 1.4,
              0x38f2ff,
              0.85,
            );
          }
        } else if (g.revealedOutcome === 'points') {
          if (g.tellSpawnAcc >= 0.07) {
            g.tellSpawnAcc = 0;
            const a = Math.random() * Math.PI * 2;
            const r = 0.25 + Math.random() * 0.65;
            this.spawnTellParticle(
              g.spawn.x + Math.cos(a) * r,
              g.spawn.y + 0.5 + Math.random() * 0.8,
              g.spawn.z + Math.sin(a) * r,
              0,
              1.1 + Math.random() * 0.6,
              0,
              0xffdc66,
              0.72,
            );
          }
        }
        if (g.tellTimer <= 0) {
          g.revealedOutcome = null;
          g.rig.root.position.x = g.spawn.x;
        }
      } else {
        g.rig.root.position.x = g.spawn.x;
      }

      if (this.matchState === 'playing') {
        const dy = Math.abs(this.playerPos.y - g.spawn.y);
        if (dy <= 3.0) {
          const dx = this.playerPos.x - g.spawn.x;
          const dz = this.playerPos.z - g.spawn.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestGift = g;
          }
        }
      }
    }

    this.nearbyGift = bestGift;
    for (let i = 0; i < this.gifts.length; i++) {
      const g = this.gifts[i];
      const mat = g.rig.groundRing.material as THREE.MeshBasicMaterial;
      if (g === bestGift) {
        mat.opacity = 0.64 + Math.sin(this.elapsed * 6) * 0.14;
        g.rig.groundRing.scale.setScalar(1.18);
      } else {
        mat.opacity = 0.24;
        g.rig.groundRing.scale.setScalar(1.0);
      }
    }

    if (this.matchState === 'playing' && bestGift && !this.ladderRide && !this.snakeKnock && this.stunTimer <= 0) {
      if (this.pendingOpenTap) {
        this.pendingOpenTap = false;
        this.openGiftForActor(bestGift, null);
      } else if (isInspectingKey && bestGift.tellTimer <= 0) {
        bestGift.inspectProgress = Math.min(1, bestGift.inspectProgress + dt / INSPECT_DURATION);
        if (bestGift.inspectProgress >= 1) {
          bestGift.inspectProgress = 0;
          bestGift.revealedOutcome = bestGift.outcome;
          bestGift.tellTimer = TELL_DURATION;
          bestGift.tellSpawnAcc = 0;
          if (bestGift.outcome === 'ladder') this.sound.playTellLadder();
          else if (bestGift.outcome === 'snake') this.sound.playTellSnake();
          else this.sound.playTellPoints();
        }
      } else {
        bestGift.inspectProgress = Math.max(0, bestGift.inspectProgress - dt * 2.4);
      }
    } else {
      this.pendingOpenTap = false;
      this.gifts.forEach((g) => (g.inspectProgress = Math.max(0, g.inspectProgress - dt * 2.4)));
    }

    // 3. Active Spirit Vines + Player Hijack Check!
    for (let i = this.activeVines.length - 1; i >= 0; i--) {
      const v = this.activeVines[i];
      v.life += dt;
      v.vines.rotation.y += dt * 3.2;

      if (
        this.matchState === 'playing' &&
        !this.ladderRide &&
        !this.snakeKnock &&
        this.lastHijackedVineId !== v.id &&
        v.life < v.maxLife - 0.2 &&
        v.ty > v.y + 2
      ) {
        const d = Math.hypot(this.playerPos.x - v.x, this.playerPos.z - v.z);
        if (d < 1.65 && Math.abs(this.playerPos.y - v.y) < 2.2) {
          this.lastHijackedVineId = v.id;
          this.playerStats.ladderClimbs++;
          this.ladderRide = {
            elapsed: 0,
            duration: 1.05,
            sx: this.playerPos.x,
            sy: this.playerPos.y,
            sz: this.playerPos.z,
            tx: v.tx,
            ty: v.ty,
            tz: v.tz,
          };
          this.sound.playLadderLaunch();
          this.pushPopup('HIJACKED!', v.x, v.y + 2.4, v.z, '#4df2c5', 'SPIRIT VINE', 1.4);
        }
      }

      if (v.life > v.maxLife - 0.55) {
        const s = Math.max(0.01, (v.maxLife - v.life) / 0.55);
        v.group.scale.set(s, 1, s);
      }
      if (v.life >= v.maxLife) {
        this.scene.remove(v.group);
        v.dispose();
        this.activeVines.splice(i, 1);
      }
    }

    // 4. Active Serpents
    for (let i = this.activeSerpents.length - 1; i >= 0; i--) {
      const s = this.activeSerpents[i];
      s.life += dt;
      const lunge = Math.sin(Math.min(1, s.life / 0.28) * Math.PI) * 0.55;
      s.headPivot.position.z = Math.sin(s.life * 8) * 0.08 + lunge;
      s.headPivot.rotation.x = lunge * 0.35;
      s.tongue.visible = Math.sin(s.life * 28) > 0;
      if (s.life > s.maxLife - 0.45) {
        s.group.scale.setScalar(Math.max(0.01, (s.maxLife - s.life) / 0.45));
      }
      if (s.life >= s.maxLife) {
        this.scene.remove(s.group);
        s.dispose();
        this.activeSerpents.splice(i, 1);
      }
    }

    // 5. Collectible Snake Pinata Orbs (both Player AND Bots race to snatch them!)
    if (this.orbComboTimer > 0) {
      this.orbComboTimer -= dt;
      if (this.orbComboTimer <= 0) this.orbCombo = 0;
    }

    for (let i = this.pinataOrbs.length - 1; i >= 0; i--) {
      const o = this.pinataOrbs[i];
      o.age += dt;
      o.ring.rotation.x += dt * 3.1;
      o.ring.rotation.y += dt * 2.2;

      o.vy -= 21 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      o.vx = THREE.MathUtils.damp(o.vx, 0, 2.2, dt);
      o.vz = THREE.MathUtils.damp(o.vz, 0, 2.2, dt);

      querySupportSurface(this.arena, o.x, o.z, o.y + 0.6, true, _hit);
      if (o.y < _hit.height + 0.4) {
        o.y = _hit.height + 0.4;
        o.vy = Math.abs(o.vy) > 1.6 ? -o.vy * 0.46 : 0;
      }

      let collectedByBot: BotActor | null = null;
      let playerDist = Math.hypot(this.playerPos.x - o.x, this.playerPos.y + 1.0 - o.y, this.playerPos.z - o.z);
      if (o.age > 0.45 && playerDist < 2.8) {
        const pull = (1 - playerDist / 2.8) * 14 * dt;
        o.x += ((this.playerPos.x - o.x) / Math.max(0.01, playerDist)) * pull;
        o.y += ((this.playerPos.y + 1.0 - o.y) / Math.max(0.01, playerDist)) * pull;
        o.z += ((this.playerPos.z - o.z) / Math.max(0.01, playerDist)) * pull;
        playerDist = Math.hypot(this.playerPos.x - o.x, this.playerPos.y + 1.0 - o.y, this.playerPos.z - o.z);
      }

      if (o.age > 0.45 && playerDist < 1.0) {
        if (o.value > 0) {
          this.playerStats.score += o.value;
          this.playerStats.orbsStolen++;
          this.pushPopup(`+${o.value}`, o.x, o.y + 0.8, o.z, '#7ff7d5', undefined, 0.95);
        }
        this.sound.playOrbPickup(this.orbCombo++);
        this.orbComboTimer = 2.0;
        this.spawnBurst(o.x, o.y, o.z, 7, 2.0, 0xffe48c);
        this.scene.remove(o.group);
        o.dispose();
        this.pinataOrbs.splice(i, 1);
        continue;
      }

      if (o.age > 0.55) {
        for (let bi = 0; bi < this.bots.length; bi++) {
          const b = this.bots[bi];
          if (Math.hypot(b.pos.x - o.x, b.pos.y + 1.0 - o.y, b.pos.z - o.z) < 1.45) {
            collectedByBot = b;
            break;
          }
        }
      }
      if (collectedByBot) {
        if (o.value > 0) {
          collectedByBot.stats.score += o.value;
          collectedByBot.stats.orbsStolen++;
        }
        this.spawnBurst(o.x, o.y, o.z, 6, 1.8, 0xffe48c);
        this.scene.remove(o.group);
        o.dispose();
        this.pinataOrbs.splice(i, 1);
        continue;
      }

      o.group.position.set(o.x, o.y + Math.sin(this.elapsed * 4 + i) * 0.08, o.z);
      if (o.age >= o.maxAge) {
        this.scene.remove(o.group);
        o.dispose();
        this.pinataOrbs.splice(i, 1);
      }
    }

    // 6. Age floating popups & speech bubbles
    for (let i = this.worldPopups.length - 1; i >= 0; i--) {
      this.worldPopups[i].age += dt;
      this.worldPopups[i].y += dt * 1.45;
      if (this.worldPopups[i].age >= this.worldPopups[i].maxAge) this.worldPopups.splice(i, 1);
    }
    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      this.speechBubbles[i].age += dt;
      if (this.speechBubbles[i].age >= this.speechBubbles[i].maxAge) this.speechBubbles.splice(i, 1);
    }
  }

  private updateBots(dt: number): void {
    const isPlaying = this.matchState === 'playing';
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      b.shieldMesh.visible = b.hasMongooseCharm;
      b.shieldMesh.rotation.y += dt * 1.1;

      if (b.ladderRide) {
        const r = b.ladderRide;
        r.elapsed += dt;
        const t = Math.min(1, r.elapsed / r.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        b.pos.x = THREE.MathUtils.lerp(r.sx, r.tx, ease);
        b.pos.y = THREE.MathUtils.lerp(r.sy, r.ty, ease);
        b.pos.z = THREE.MathUtils.lerp(r.sz, r.tz, ease);
        b.rig.root.position.set(b.pos.x, b.pos.y, b.pos.z);
        b.rig.root.rotation.y += dt * 7;
        b.tier = getTierFromY(b.pos.y);
        if (t >= 1) {
          b.ladderRide = null;
          b.isGrounded = true;
          b.thinkTimer = 0.2;
        }
        continue;
      }

      if (b.snakeKnock) {
        const k = b.snakeKnock;
        k.elapsed += dt;
        const t = Math.min(1, k.elapsed / k.duration);
        b.pos.x = THREE.MathUtils.lerp(k.sx, k.tx, t);
        b.pos.z = THREE.MathUtils.lerp(k.sz, k.tz, t);
        const linY = THREE.MathUtils.lerp(k.sy, k.ty, t);
        b.pos.y = linY + 4 * t * (1 - t) * (k.peakY - Math.max(k.sy, k.ty));
        b.rig.root.position.set(b.pos.x, b.pos.y, b.pos.z);
        b.rig.root.rotation.y += dt * 10;
        b.stunHalo.visible = true;
        b.stunHalo.rotation.y += dt * 6;
        b.tier = getTierFromY(b.pos.y);
        if (t >= 1) {
          b.snakeKnock = null;
          b.isGrounded = true;
          if (!k.orbsSpawned) {
            k.orbsSpawned = true;
            this.spawnSnakePinata(b.pos.x, b.pos.y + 1.2, b.pos.z, k.orbBudget);
          }
        }
        continue;
      }

      if (b.stunTimer > 0) {
        b.stunTimer = Math.max(0, b.stunTimer - dt);
        b.stunHalo.visible = true;
        b.stunHalo.rotation.y += dt * 6.5;
      } else {
        b.stunHalo.visible = false;
      }

      b.openCooldown = Math.max(0, b.openCooldown - dt);
      b.thinkTimer -= dt;
      b.emoteTimer -= dt;

      if (isPlaying && b.emoteTimer <= 0) {
        b.emoteTimer = 14 + Math.random() * 14;
        if (Math.random() < 0.45) {
          const eList: EmoteId[] = ['over_here', 'watch_out', 'haha'];
          this.pushSpeechBubble(b.profile.id, EMOTE_TEXT[eList[Math.floor(Math.random() * eList.length)]], false);
        }
      }

      // Decision making when playing
      if (b.thinkTimer <= 0) {
        b.thinkTimer = 0.55 + Math.random() * 0.5;
        b.targetGiftId = null;

        if (isPlaying) {
          // 1. Scramble for Snake Pinata orbs!
          let bestOrb: PinataOrb | null = null;
          let bestOrbDist = 16;
          for (let oi = 0; oi < this.pinataOrbs.length; oi++) {
            const o = this.pinataOrbs[oi];
            if (Math.abs(o.y - b.pos.y) > 3.2) continue;
            const d = Math.hypot(o.x - b.pos.x, o.z - b.pos.z);
            if (d < bestOrbDist) {
              bestOrbDist = d;
              bestOrb = o;
            }
          }

          if (bestOrb) {
            b.targetX = bestOrb.x;
            b.targetZ = bestOrb.z;
          } else {
            // 2. Hijack active Spirit Vine inside its 2.5s window!
            let bestVine: ActiveVine | null = null;
            let bestVineDist = 13;
            for (let vi = 0; vi < this.activeVines.length; vi++) {
              const v = this.activeVines[vi];
              if (v.id === b.lastHijackedVineId || v.life >= v.maxLife - 0.35 || v.ty <= v.y + 2) continue;
              if (Math.abs(v.y - b.pos.y) > 2.5) continue;
              const d = Math.hypot(v.x - b.pos.x, v.z - b.pos.z);
              if (d < bestVineDist) {
                bestVineDist = d;
                bestVine = v;
              }
            }

            if (bestVine) {
              b.targetX = bestVine.x;
              b.targetZ = bestVine.z;
            } else {
              // 3. Chase highest-value active gift on same tier (or roam!)
              let bestScore = -Infinity;
              let bestGift: ActiveGift | null = null;
              for (let gi = 0; gi < this.gifts.length; gi++) {
                const g = this.gifts[gi];
                if (!g.active || g.isRainDrop || g.spawn.tier !== b.tier) continue;
                const d = Math.hypot(g.spawn.x - b.pos.x, g.spawn.z - b.pos.z);
                const desirability =
                  g.spawn.kind === 'totem' ? 28 : g.spawn.kind === 'lantern' ? 22 : g.spawn.kind === 'prism' ? 18 : 12;
                const s = desirability - d * 0.75 + Math.random() * 5;
                if (s > bestScore) {
                  bestScore = s;
                  bestGift = g;
                }
              }

              if (bestGift) {
                b.targetX = bestGift.spawn.x;
                b.targetZ = bestGift.spawn.z;
                b.targetGiftId = bestGift.spawn.id;
              } else {
                const a = Math.random() * Math.PI * 2;
                const r = b.tier === 'floor' ? 10 + Math.random() * 14 : 4.5 + Math.random() * 2;
                b.targetX = Math.cos(a) * r;
                b.targetZ = Math.sin(a) * r;
              }
            }
          }
        } else {
          // Gentle scenic idle roaming in menu preview
          const a = Math.random() * Math.PI * 2;
          const r = 10 + Math.random() * 12;
          b.targetX = Math.cos(a) * r;
          b.targetZ = Math.sin(a) * r;
        }
      }

      // Move toward target
      const dx = b.targetX - b.pos.x;
      const dz = b.targetZ - b.pos.z;
      const dist = Math.hypot(dx, dz);
      const speed = b.stunTimer > 0 ? 0 : isPlaying ? BOT_SPEED : 3.2;

      if (dist > 0.65 && speed > 0) {
        const vx = (dx / dist) * speed;
        const vz = (dz / dist) * speed;
        b.vel.x = THREE.MathUtils.damp(b.vel.x, vx, 9, dt);
        b.vel.z = THREE.MathUtils.damp(b.vel.z, vz, 9, dt);
      } else {
        b.vel.x = THREE.MathUtils.damp(b.vel.x, 0, 10, dt);
        b.vel.z = THREE.MathUtils.damp(b.vel.z, 0, 10, dt);
      }

      b.pos.x += b.vel.x * dt;
      b.pos.z += b.vel.z * dt;
      resolveHorizontalCollisions(this.arena, b.pos);

      b.vel.y = Math.max(TERMINAL_VELOCITY, b.vel.y - GRAVITY * dt);
      b.pos.y += b.vel.y * dt;
      querySupportSurface(this.arena, b.pos.x, b.pos.z, b.pos.y + 0.6, true, _hit);
      if (b.pos.y <= _hit.height) {
        b.pos.y = _hit.height;
        b.vel.y = 0;
        b.isGrounded = true;
      } else {
        b.isGrounded = false;
      }
      b.tier = getTierFromY(b.pos.y);

      // Check Spirit Vine hijack for bots!
      if (isPlaying && !b.ladderRide && b.stunTimer <= 0) {
        for (let vi = 0; vi < this.activeVines.length; vi++) {
          const v = this.activeVines[vi];
          if (v.id === b.lastHijackedVineId || v.life >= v.maxLife - 0.25 || v.ty <= v.y + 2) continue;
          if (Math.abs(b.pos.y - v.y) < 2.2 && Math.hypot(b.pos.x - v.x, b.pos.z - v.z) < 1.55) {
            b.lastHijackedVineId = v.id;
            b.stats.ladderClimbs++;
            b.ladderRide = { elapsed: 0, duration: 1.05, sx: b.pos.x, sy: b.pos.y, sz: b.pos.z, tx: v.tx, ty: v.ty, tz: v.tz };
            break;
          }
        }
      }

      // Open target gift when arrived
      if (isPlaying && b.openCooldown <= 0 && b.targetGiftId && !b.ladderRide && !b.snakeKnock && b.stunTimer <= 0) {
        const gift = this.gifts.find((g) => g.spawn.id === b.targetGiftId && g.active && !g.isRainDrop);
        if (gift && Math.hypot(gift.spawn.x - b.pos.x, gift.spawn.z - b.pos.z) < 2.0 && Math.abs(gift.spawn.y - b.pos.y) < 2.5) {
          b.openCooldown = 1.6;
          this.openGiftForActor(gift, b);
          b.targetGiftId = null;
          b.thinkTimer = 0.2;
        }
      }

      // Animate bot explorer rig
      const hs = Math.hypot(b.vel.x, b.vel.z);
      if (hs > 0.35) {
        const targetYaw = Math.atan2(-b.vel.x, -b.vel.z);
        let diff = targetYaw - b.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.yaw += diff * (1 - Math.exp(-10 * dt));
        b.walkCycle += dt * 9.0;
        const swing = Math.sin(b.walkCycle) * 0.62;
        b.rig.leftLeg.rotation.x = swing;
        b.rig.rightLeg.rotation.x = -swing;
        b.rig.leftArm.rotation.x = -swing * 0.78;
        b.rig.rightArm.rotation.x = swing * 0.78;
        b.rig.bodyPivot.position.y = Math.abs(Math.sin(b.walkCycle)) * 0.08;
      } else {
        b.rig.leftLeg.rotation.x = THREE.MathUtils.damp(b.rig.leftLeg.rotation.x, 0, 10, dt);
        b.rig.rightLeg.rotation.x = THREE.MathUtils.damp(b.rig.rightLeg.rotation.x, 0, 10, dt);
        b.rig.leftArm.rotation.x = THREE.MathUtils.damp(b.rig.leftArm.rotation.x, 0, 10, dt);
        b.rig.rightArm.rotation.x = THREE.MathUtils.damp(b.rig.rightArm.rotation.x, 0, 10, dt);
        b.rig.bodyPivot.position.y = Math.sin(this.elapsed * 2.2 + i) * 0.02;
      }
      b.rig.root.position.set(b.pos.x, b.pos.y, b.pos.z);
      b.rig.root.rotation.y = b.yaw;
    }
  }

  private updatePlayer(dt: number): void {
    this.playerShieldMesh.visible = this.hasMongooseCharm;
    this.playerShieldMesh.rotation.y += dt * 1.1;

    if (this.matchState === 'podium') {
      // Celebratory idle bounce for player if on podium
      this.explorer.bodyPivot.position.y = Math.abs(Math.sin(this.elapsed * 4.5)) * 0.14;
      this.explorer.leftArm.rotation.x = -2.4 + Math.sin(this.elapsed * 6) * 0.25;
      this.explorer.rightArm.rotation.x = -2.4 - Math.sin(this.elapsed * 6) * 0.25;
      return;
    }

    if (this.matchState === 'menu') {
      this.explorer.bodyPivot.position.y = Math.sin(this.elapsed * 2.0) * 0.03;
      this.explorer.leftArm.rotation.x = 0;
      this.explorer.rightArm.rotation.x = 0;
      return;
    }

    if (this.ladderRide) {
      const ride = this.ladderRide;
      ride.elapsed += dt;
      const t = Math.min(1, ride.elapsed / ride.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.playerPos.x = THREE.MathUtils.lerp(ride.sx, ride.tx, ease);
      this.playerPos.y = THREE.MathUtils.lerp(ride.sy, ride.ty, ease);
      this.playerPos.z = THREE.MathUtils.lerp(ride.sz, ride.tz, ease);
      this.explorer.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.explorer.root.rotation.y += dt * 7.5;
      this.explorer.leftArm.rotation.x = -2.2;
      this.explorer.rightArm.rotation.x = -2.2;
      this.contactShadowMesh.position.set(this.playerPos.x, ride.ty + 0.04, this.playerPos.z);
      this.materials.contactShadow.opacity = 0.2;
      this.currentTier = getTierFromY(this.playerPos.y);
      if (t >= 1) {
        this.ladderRide = null;
        this.isGrounded = true;
        this.playerVel.y = 0;
        this.spawnBurst(this.playerPos.x, this.playerPos.y, this.playerPos.z, 20, 4.0, 0x4df2c5);
        this.sound.playTierChime(this.currentTier === 'crown');
      }
      return;
    }

    if (this.snakeKnock) {
      const knock = this.snakeKnock;
      knock.elapsed += dt;
      const t = Math.min(1, knock.elapsed / knock.duration);
      this.playerPos.x = THREE.MathUtils.lerp(knock.sx, knock.tx, t);
      this.playerPos.z = THREE.MathUtils.lerp(knock.sz, knock.tz, t);
      const linearY = THREE.MathUtils.lerp(knock.sy, knock.ty, t);
      this.playerPos.y = linearY + Math.max(0, 4 * t * (1 - t) * (knock.peakY - Math.max(knock.sy, knock.ty)));
      this.explorer.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.explorer.root.rotation.y += dt * 11;
      this.stunHalo.visible = true;
      this.stunHalo.rotation.y += dt * 6;
      this.currentTier = getTierFromY(this.playerPos.y);
      if (t >= 1) {
        this.snakeKnock = null;
        this.isGrounded = true;
        this.landingSquash = 0.3;
        this.sound.playLand(18);
        if (!knock.orbsSpawned) {
          knock.orbsSpawned = true;
          this.spawnSnakePinata(this.playerPos.x, this.playerPos.y + 1.25, this.playerPos.z, knock.orbBudget);
        }
      }
      return;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.stunHalo.visible = true;
      this.stunHalo.rotation.y += dt * 6.5;
    } else {
      this.stunHalo.visible = false;
    }

    let inputX = this.stunTimer > 0 ? 0 : this.virtualInput.moveX;
    let inputZ = this.stunTimer > 0 ? 0 : this.virtualInput.moveY;
    if (this.stunTimer <= 0) {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ -= 1;
    }

    const inputMag = Math.hypot(inputX, inputZ);
    if (inputMag > 1) {
      inputX /= inputMag;
      inputZ /= inputMag;
    }
    const isMoving = inputMag > 0.06;

    if (this.virtualInput.jumpPressed && !this.prevVirtualJump) {
      this.sound.unlock();
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    }
    this.prevVirtualJump = this.virtualInput.jumpPressed;

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualInput.sprint) && isMoving;

    if (wantsSprint && !this.isExhausted && this.stamina > 0.5) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN * dt);
      this.staminaDelay = STAMINA_REGEN_DELAY;
      if (this.stamina <= 0.1) {
        this.isExhausted = true;
        this.isSprinting = false;
      }
    } else {
      this.isSprinting = false;
      if (this.staminaDelay > 0) this.staminaDelay -= dt;
      else {
        this.stamina = Math.min(100, this.stamina + STAMINA_REGEN * dt);
        if (this.isExhausted && this.stamina >= 28) this.isExhausted = false;
      }
    }

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const worldDirX = inputX * cosY - inputZ * sinY;
    const worldDirZ = -inputX * sinY - inputZ * cosY;

    const targetSpeed = this.isSprinting ? SPRINT_SPEED : MOVE_SPEED;
    const accel = this.isGrounded ? 15.0 : 6.5;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, worldDirX * targetSpeed, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, worldDirZ * targetSpeed, accel, dt);

    if (this.isGrounded) this.coyoteTimer = COYOTE_TIME;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.stunTimer <= 0) {
      this.playerVel.y = JUMP_VELOCITY;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.playJump();
    }

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    resolveHorizontalCollisions(this.arena, this.playerPos);

    const prevY = this.playerPos.y;
    const wasGrounded = this.isGrounded;
    this.playerVel.y = Math.max(TERMINAL_VELOCITY, this.playerVel.y - GRAVITY * dt);
    this.playerPos.y += this.playerVel.y * dt;

    querySupportSurface(this.arena, this.playerPos.x, this.playerPos.z, Math.max(prevY, this.playerPos.y), wasGrounded || this.playerVel.y <= 0.5, _hit);

    if (this.playerPos.y <= _hit.height && this.playerVel.y <= 1.2) {
      const impact = -this.playerVel.y;
      this.playerPos.y = _hit.height;
      this.playerVel.y = 0;
      this.currentSurfaceId = _hit.surfaceId;
      this.isGrounded = true;
      if (!wasGrounded && impact > 4.5) {
        this.landingSquash = Math.min(0.28, impact / 45);
        this.sound.playLand(impact);
      }
    } else if (wasGrounded && this.playerPos.y - _hit.height <= 0.52 && this.playerVel.y <= 0) {
      this.playerPos.y = _hit.height;
      this.playerVel.y = 0;
      this.currentSurfaceId = _hit.surfaceId;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    const bounceHit = findTriggeredBounceMushroom(this.arena, this.playerPos.x, this.playerPos.y, this.playerPos.z, this.playerVel.y);
    if (bounceHit) {
      this.playerVel.y = bounceHit.bounceVelocity;
      this.isGrounded = false;
      this.sound.playBounce();
      this.spawnBurst(bounceHit.x, bounceHit.y + 0.9, bounceHit.z, 22, 4.4);
      const idx = this.arena.bounceMushrooms.indexOf(bounceHit);
      if (idx >= 0 && this.bounceCaps[idx]) this.bounceCaps[idx].squash = 0.42;
    }

    const newTier = getTierFromY(this.playerPos.y);
    if (newTier !== this.currentTier) {
      const upgraded = (this.currentTier === 'floor' && newTier !== 'floor') || (this.currentTier === 'canopy' && newTier === 'crown');
      this.currentTier = newTier;
      if (upgraded) this.sound.playTierChime(newTier === 'crown');
    }

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (horizSpeed > 0.35) {
      const targetYaw = Math.atan2(-this.playerVel.x, -this.playerVel.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-12 * dt));
    }

    this.explorer.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.explorer.root.rotation.y = this.playerYaw;

    this.landingSquash = THREE.MathUtils.damp(this.landingSquash, 0, 12, dt);
    const stretchY = this.isGrounded ? 1 - this.landingSquash : THREE.MathUtils.clamp(1 + this.playerVel.y * 0.012, 0.9, 1.15);
    const squashXZ = 1 / Math.sqrt(stretchY);
    this.explorer.bodyPivot.scale.set(squashXZ, stretchY, squashXZ);

    if (this.isGrounded && horizSpeed > 0.35) {
      this.walkCycle += dt * (this.isSprinting ? 13.5 : 9.4);
      const amp = Math.min(1, horizSpeed / MOVE_SPEED);
      const swing = Math.sin(this.walkCycle) * 0.65 * amp;
      this.explorer.leftLeg.rotation.x = swing;
      this.explorer.rightLeg.rotation.x = -swing;
      this.explorer.leftArm.rotation.x = -swing * 0.82;
      this.explorer.rightArm.rotation.x = swing * 0.82;
      this.explorer.bodyPivot.position.y = Math.abs(Math.sin(this.walkCycle)) * 0.1 * amp;
      this.explorer.bodyPivot.rotation.x = (this.isSprinting ? 0.16 : 0.06) * amp;
      this.explorer.scarfTail.rotation.x = 0.45 + 0.55 * amp + Math.sin(this.elapsed * 14) * 0.16;

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = this.isSprinting ? 0.25 : 0.36;
        this.sound.playFootstep(this.isSprinting, this.currentSurfaceId !== 'floor');
      }
    } else if (!this.isGrounded) {
      this.explorer.leftLeg.rotation.x = THREE.MathUtils.damp(this.explorer.leftLeg.rotation.x, 0.36, 10, dt);
      this.explorer.rightLeg.rotation.x = THREE.MathUtils.damp(this.explorer.rightLeg.rotation.x, -0.28, 10, dt);
      this.explorer.leftArm.rotation.x = THREE.MathUtils.damp(this.explorer.leftArm.rotation.x, -0.55, 10, dt);
      this.explorer.rightArm.rotation.x = THREE.MathUtils.damp(this.explorer.rightArm.rotation.x, -0.55, 10, dt);
      this.explorer.bodyPivot.position.y = THREE.MathUtils.damp(this.explorer.bodyPivot.position.y, 0, 10, dt);
      this.explorer.bodyPivot.rotation.x = THREE.MathUtils.damp(this.explorer.bodyPivot.rotation.x, 0.05, 8, dt);
      this.explorer.scarfTail.rotation.x = 0.85 + Math.sin(this.elapsed * 18) * 0.2;
    } else {
      this.explorer.leftLeg.rotation.x = THREE.MathUtils.damp(this.explorer.leftLeg.rotation.x, 0, 10, dt);
      this.explorer.rightLeg.rotation.x = THREE.MathUtils.damp(this.explorer.rightLeg.rotation.x, 0, 10, dt);
      this.explorer.leftArm.rotation.x = THREE.MathUtils.damp(this.explorer.leftArm.rotation.x, 0, 10, dt);
      this.explorer.rightArm.rotation.x = THREE.MathUtils.damp(this.explorer.rightArm.rotation.x, 0, 10, dt);
      this.explorer.bodyPivot.position.y = Math.sin(this.elapsed * 2.2) * 0.025;
      this.explorer.bodyPivot.rotation.x = THREE.MathUtils.damp(this.explorer.bodyPivot.rotation.x, 0, 10, dt);
      this.explorer.scarfTail.rotation.x = 0.32 + Math.sin(this.elapsed * 3.1) * 0.08;
    }

    const shadowY = queryShadowSurfaceY(this.arena, this.playerPos.x, this.playerPos.z, this.playerPos.y);
    const heightAbove = Math.max(0, this.playerPos.y - shadowY);
    this.contactShadowMesh.position.set(this.playerPos.x, shadowY + 0.04, this.playerPos.z);
    this.contactShadowMesh.scale.setScalar(Math.max(0.38, 1 - heightAbove * 0.085));
    this.materials.contactShadow.opacity = Math.max(0.14, 0.56 - heightAbove * 0.055);
  }

  private computeCameraGoal(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const focusY = this.playerPos.y + 2.25;
    outLook.set(this.playerPos.x, focusY, this.playerPos.z);
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);
    const cx = this.playerPos.x + Math.sin(this.camYaw) * cosP * this.camDistance;
    const cz = this.playerPos.z + Math.cos(this.camYaw) * cosP * this.camDistance;
    let cy = focusY + sinP * this.camDistance + 0.5;
    const floorUnderCam = getFloorHeight(cx, cz) + 1.05;
    if (cy < floorUnderCam) cy = floorUnderCam;
    outPos.set(cx, cy, cz);
  }

  private updateCamera(dt: number): void {
    if (this.matchState === 'menu') {
      this.camYaw += dt * 0.14;
      const r = 30.5;
      _desiredCamPos.set(Math.sin(this.camYaw) * r, 16.5, Math.cos(this.camYaw) * r);
      _camLookTarget.set(0, 12.5, 0);
    } else if (this.matchState === 'podium') {
      this.podiumOrbitAngle += dt * 0.25;
      const sway = Math.sin(this.podiumOrbitAngle) * 3.8;
      _desiredCamPos.set(PODIUM_ORIGIN.x + sway, PODIUM_ORIGIN.y + 4.4, PODIUM_ORIGIN.z + 11.2);
      _camLookTarget.set(PODIUM_ORIGIN.x, PODIUM_ORIGIN.y + 2.8, PODIUM_ORIGIN.z);
    } else {
      this.computeCameraGoal(_desiredCamPos, _camLookTarget);
    }

    const followLambda = this.matchState === 'playing' ? 11.5 : 3.2;
    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _desiredCamPos.x, followLambda, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _desiredCamPos.y, followLambda, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _desiredCamPos.z, followLambda, dt);
    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, _camLookTarget.x, 10, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, _camLookTarget.y, 10, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, _camLookTarget.z, 10, dt);

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    const targetFov = this.matchState === 'playing' && this.isSprinting ? 64 : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateLeaderCrown(dt: number): void {
    const standings = this.computeLeaderboard();
    const top = standings[0];
    if (!top || top.score <= 0) {
      this.leaderId = null;
      this.goldenCrown.group.visible = false;
      return;
    }
    this.leaderId = top.id;
    this.goldenCrown.group.visible = true;
    this.goldenCrown.group.rotation.y += dt * 1.8;

    if (this.matchState === 'podium') {
      const slot = this.podiumRig.slotPositions[0];
      this.goldenCrown.group.position.set(
        PODIUM_ORIGIN.x + slot.x,
        PODIUM_ORIGIN.y + slot.y + 2.65 + Math.sin(this.elapsed * 3) * 0.09,
        PODIUM_ORIGIN.z + slot.z,
      );
      return;
    }

    if (top.isPlayer) {
      this.goldenCrown.group.position.set(
        this.playerPos.x,
        this.playerPos.y + 2.68 + Math.sin(this.elapsed * 3.5) * 0.08,
        this.playerPos.z,
      );
    } else {
      const bot = this.bots.find((b) => b.profile.id === top.id);
      if (bot) {
        this.goldenCrown.group.position.set(
          bot.pos.x,
          bot.pos.y + 2.68 + Math.sin(this.elapsed * 3.5) * 0.08,
          bot.pos.z,
        );
      }
    }
  }

  private computeLeaderboard(): LeaderboardEntry[] {
    const entries: LeaderboardEntry[] = [
      {
        id: 'player',
        name: 'You',
        score: this.playerStats.score,
        tier: this.currentTier,
        tierLabel: getTierLabel(this.currentTier),
        color: '#63f5c8',
        isPlayer: true,
        rank: 1,
        hasShield: this.hasMongooseCharm,
        snakeBites: this.playerStats.snakeBites,
        ladderClimbs: this.playerStats.ladderClimbs,
        orbsStolen: this.playerStats.orbsStolen,
        highRiskOpened: this.playerStats.highRiskOpened,
      },
      ...this.bots.map((b) => ({
        id: b.profile.id,
        name: b.profile.name,
        score: b.stats.score,
        tier: b.tier,
        tierLabel: getTierLabel(b.tier),
        color: b.profile.colorCss,
        isPlayer: false,
        rank: 1,
        hasShield: b.hasMongooseCharm,
        snakeBites: b.stats.snakeBites,
        ladderClimbs: b.stats.ladderClimbs,
        orbsStolen: b.stats.orbsStolen,
        highRiskOpened: b.stats.highRiskOpened,
      })),
    ];

    entries.sort((a, b) => b.score - a.score || (a.isPlayer ? -1 : 1));
    entries.forEach((e, idx) => (e.rank = idx + 1));
    return entries;
  }

  private updateAnimations(dt: number): void {
    for (let i = 0; i < this.goldenLanterns.length; i++) {
      const pod = this.goldenLanterns[i];
      pod.rotation.y += dt * 0.9;
      pod.position.y += Math.sin(this.elapsed * 1.8 + i * 0.8) * dt * 0.16;
    }

    for (let i = 0; i < this.bounceCaps.length; i++) {
      const item = this.bounceCaps[i];
      item.squash = THREE.MathUtils.damp(item.squash, 0, 9, dt);
      const breath = 1 + Math.sin(this.elapsed * 2.6 + item.phase) * 0.035;
      item.cap.scale.set(breath + item.squash * 0.55, breath - item.squash * 0.72, breath + item.squash * 0.55);
    }

    const attr = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.ambientSpeed.length; i++) {
      const sp = this.ambientSpeed[i];
      const t = this.elapsed * sp + i * 0.9;
      arr[i * 3] = this.ambientBaseX[i] + Math.sin(t) * 0.95;
      arr[i * 3 + 1] = this.ambientBaseY[i] + Math.cos(t * 0.7) * 0.85;
      arr[i * 3 + 2] = this.ambientBaseZ[i] + Math.sin(t * 0.5 + 1.2) * 0.95;
    }
    attr.needsUpdate = true;

    const bArr = this.burstPosAttr.array as Float32Array;
    let burstDirty = false;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) bArr[i * 3 + 1] = -999;
      else {
        bArr[i * 3] = p.x;
        bArr[i * 3 + 1] = p.y;
        bArr[i * 3 + 2] = p.z;
      }
      burstDirty = true;
    }
    if (burstDirty) this.burstPosAttr.needsUpdate = true;
  }

  private emitHud(): void {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    const leaderboard = this.computeLeaderboard();

    let nearbyInfo: NearbyGiftInfo | null = null;
    if (this.matchState === 'playing' && this.nearbyGift && this.nearbyGift.active) {
      const g = this.nearbyGift;
      _projVec.set(g.spawn.x, g.spawn.y + 2.35, g.spawn.z).project(this.camera);
      nearbyInfo = {
        id: g.spawn.id,
        kind: g.spawn.kind,
        label: GIFT_LABELS[g.spawn.kind],
        inspectProgress: g.inspectProgress,
        revealedOutcome: g.revealedOutcome,
        screenX: (_projVec.x * 0.5 + 0.5) * w,
        screenY: (-_projVec.y * 0.5 + 0.5) * h,
        inView: _projVec.z >= -1 && _projVec.z <= 1,
      };
    }

    const nameplates: NameplateInfo[] = [];
    if (this.matchState === 'playing') {
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        _projVec.set(b.pos.x, b.pos.y + 2.55, b.pos.z).project(this.camera);
        if (_projVec.z < -1 || _projVec.z > 1) continue;
        const d = Math.hypot(b.pos.x - this.playerPos.x, b.pos.y - this.playerPos.y, b.pos.z - this.playerPos.z);
        if (d > 58) continue;
        nameplates.push({
          id: b.profile.id,
          name: b.profile.name,
          score: b.stats.score,
          color: b.profile.colorCss,
          tierLabel: getTierLabel(b.tier),
          isLeader: this.leaderId === b.profile.id,
          screenX: (_projVec.x * 0.5 + 0.5) * w,
          screenY: (-_projVec.y * 0.5 + 0.5) * h,
          opacity: Math.max(0.35, 1 - Math.max(0, d - 28) / 34),
        });
      }
    }

    const speechBubbles: SpeechBubbleInfo[] = [];
    for (let i = 0; i < this.speechBubbles.length; i++) {
      const sb = this.speechBubbles[i];
      let ax = this.playerPos.x;
      let ay = this.playerPos.y;
      let az = this.playerPos.z;
      if (!sb.isPlayer) {
        const b = this.bots.find((x) => x.profile.id === sb.actorId);
        if (!b) continue;
        ax = b.pos.x;
        ay = b.pos.y;
        az = b.pos.z;
      }
      _projVec.set(ax, ay + 3.15, az).project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const t = sb.age / sb.maxAge;
      speechBubbles.push({
        id: sb.id,
        text: sb.text,
        screenX: (_projVec.x * 0.5 + 0.5) * w,
        screenY: (-_projVec.y * 0.5 + 0.5) * h,
        opacity: t < 0.78 ? 1 : Math.max(0, 1 - (t - 0.78) / 0.22),
        isPlayer: sb.isPlayer,
      });
    }

    const popups: FloatingPopup[] = [];
    for (let i = 0; i < this.worldPopups.length; i++) {
      const p = this.worldPopups[i];
      _projVec.set(p.x, p.y, p.z).project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const t = p.age / p.maxAge;
      popups.push({
        id: p.id,
        text: p.text,
        subtext: p.subtext,
        color: p.color,
        screenX: (_projVec.x * 0.5 + 0.5) * w,
        screenY: (-_projVec.y * 0.5 + 0.5) * h,
        opacity: t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3),
        scale: t < 0.14 ? 0.7 + (t / 0.14) * 0.42 : 1.12 - Math.min(0.12, (t - 0.14) * 0.5),
      });
    }

    const pInfo = getPhaseInfo(1 - this.timeRemaining / Math.max(1, this.totalDuration));

    this.onHudUpdate({
      matchState: this.matchState,
      phase: this.currentPhase,
      phaseLabel: pInfo.label,
      multiplier: this.getMultiplier(),
      timeRemaining: this.timeRemaining,
      totalDuration: this.totalDuration,
      tier: this.currentTier,
      tierLabel: getTierLabel(this.currentTier),
      elevation: Math.max(0, Math.round(this.playerPos.y)),
      stamina: Math.round(this.stamina),
      score: this.playerStats.score,
      isSprinting: this.isSprinting,
      isGrounded: this.isGrounded,
      isExhausted: this.isExhausted,
      isStunned: this.stunTimer > 0 || this.snakeKnock !== null,
      isOnLadder: this.ladderRide !== null,
      hasMongooseCharm: this.hasMongooseCharm,
      decoyCount: this.decoyCount,
      leaderboard,
      nameplates,
      speechBubbles,
      nearbyGift: nearbyInfo,
      popups,
      podium: this.podiumData,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private readonly tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.updatePhaseLighting(dt);
    this.updateGiftsAndEvents(dt);
    this.updateBots(dt);
    this.updatePlayer(dt);
    this.updateLeaderCrown(dt);
    this.updateCamera(dt);
    this.updateAnimations(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.gifts.forEach((g) => g.rig.dispose());
    this.bots.forEach((b) => b.dispose());
    this.activeVines.forEach((v) => v.dispose());
    this.activeSerpents.forEach((s) => s.dispose());
    this.pinataOrbs.forEach((o) => o.dispose());
    this.explorer.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.extraDisposables.forEach((fn) => fn());
    this.sound.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.mountEl) this.mountEl.removeChild(dom);
  }
}
