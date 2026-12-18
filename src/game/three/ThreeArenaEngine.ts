import * as THREE from 'three';
import { HERO_MAP, PET_MAP, TRAIT_MAP, UNIT_MAP } from '../../data/roster';
import {
  analyzePlayerBoardTelemetry,
  applyAscensionBonus,
  applyStarScaling,
  ARMORED_HP_MULT,
  BOSS_INTERVAL_SEC,
  canPlaceUnitWithCaps,
  canPlantHitLayer,
  checkMotherTreeVictory,
  checkTriVictory,
  computeEffectiveBugLayer,
  computeLevelMultiplier,
  computePermanentTraitBonuses,
  computePetPotencyMult,
  computeSellRefund,
  computeSplashHitDamage,
  computeSummonerTrackMultipliers,
  computeSummonerTrackUpgradeCost,
  computeTileBonus,
  computeTowerPlacementCost,
  computeTraitPotencyMult,
  computeUpgradeCost,
  decodeSummonerTraitIndex,
  DISRUPTOR_DURATION_SEC,
  DISRUPTOR_RADIUS,
  encodeSummonerTraitIndex,
  getBossCountdownSec,
  getGamePhaseInfo,
  getMandatoryBossForWave,
  getMaxSummonerCap,
  getMaxTowersForCategory,
  getNextSummonerIncreaseCountdownSec,
  getSummonerPassiveDewRate,
  getUnitFootprintRadius,
  isValidTriTurfPosition,
  isValidTurfPosition,
  pickNextAiAction,
  resolveTriSectorOwner,
  selectSplashTargets,
  SPLASH_DEFAULT_MAX_TARGETS,
  SPLASH_MAX_TARGETS,
  SUMMONER_TRAIT_COST,
  SUMMONER_TRAITS,
  SWIFT_SPEED_MULT,
} from '../rules';
import { MAPS, TRI_CENTER, TRI_MAPS, TRI_SECTOR_ANGLES, TRI_WORLD_SIZE } from '../maps';
import { soundEngine } from '../../audio/soundEngine';
import {
  AdminSettings,
  BugTemplate,
  CameraMode,
  CutsceneHudState,
  DefensePathSet,
  Difficulty,
  GameMode,
  GamePhaseId,
  HeroDef,
  HeroId,
  HudSnapshot,
  InspectedTowerSnapshot,
  MapDef,
  MapId,
  MatchActionEvent,
  MatchActionType,
  MovementLayer,
  PetDef,
  PlacedTowerSummary,
  PlayerOwner,
  SummonerTraitId,
  TargetPriority,
  TowerCounts,
  TraitDef,
  TriMapDef,
  UnitCategory,
  UnitDef,
} from '../../types/game';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import {
  buildBugMesh,
  buildGiantSunflower,
  buildGoldenFountain,
  buildHeroMesh,
  buildMotherTreeMesh,
  buildPetMesh,
  buildTowerMesh,
  getToyMaterial,
  setSoftwareMaterialMode,
} from './models';
import {
  computeCenteredOrbitCamera,
  resolveCircleObstacles,
  stepMomentumVelocity,
  WorldCollider,
} from './spatialPhysics';
import {
  BugStatusAuraRig,
  CompositeProjectileRig,
  configureCompositeProjectile,
  createBugStatusAuraRig,
  createCompositeProjectileRig,
  createMuzzleFlashRig,
  createRiftPortalRig,
  createSharedVfxMaterials,
  getRiftColors,
  getUnitMuzzleLocalOffset,
  MuzzleFlashRig,
  ProjectileVisualKind,
  RiftPortalRig,
  SharedVfxMaterials,
} from './vfxRigs';

export interface MatchConfig {
  mapId: MapId;
  mode: GameMode;
  difficulty: Difficulty;
  p1Deck: number[];
  p1UnitStars: Record<string, number>;
  p1UnitAscensions?: Record<string, number>;
  p1PermanentTraitLevels?: Record<string, number>;
  p1CrownRelicUnlocked?: boolean;
  p1HeroId: HeroId;
  p1PetId: string;
  p1PetStar?: number;
  p1TraitId: string | null;
  p1TraitStar: number;
  skipIntro?: boolean;
  p1Name?: string;
  p2Name?: string;
  p2Deck?: number[];
  p2UnitStars?: Record<string, number>;
  p2HeroId?: HeroId;
  p2PetId?: string;
  p2PetStar?: number;
  p2TraitId?: string | null;
  p2TraitStar?: number;
  p2StartingDewBonus?: number;
  p3Name?: string;
  p3Deck?: number[];
  p3UnitStars?: Record<string, number>;
  p3HeroId?: HeroId;
  p3PetId?: string;
  p3PetStar?: number;
  p3TraitId?: string | null;
  p3TraitStar?: number;
  aiHpMult?: number;
  aiDewMult?: number;
  seasonStageNumber?: number;
  onLocalMatchAction?: (ev: {
    action: MatchActionType;
    unitId: number;
    clientTowerId: string;
    x: number;
    y: number;
    priority: TargetPriority;
  }) => void;
}

const WORLD_SCALE = 0.064; // 1680 -> 107.52 units, 945 -> 60.48 units
const WORLD_RANGE_SCALE = 1.18;

interface PlacedTower {
  id: string;
  owner: PlayerOwner;
  unitId: number;
  starLevel: number;
  towerLevel: number;
  hpLevel: number;
  speedLevel: number;
  summonerTrait: SummonerTraitId | null;
  disruptedTimer: number;
  priority: TargetPriority;
  totalSpent: number;
  x: number;
  y: number;
  isFertile: boolean;
  fireTimer: number;
  cycleTimer: number;
  healTimer: number;
  squash: number;
  barrelRecoil: number;
  aimAngle: number;
  actionTimer: number;
  altBarrelToggle: boolean;
  mesh: THREE.Group;
}

interface ActiveBug {
  id: number;
  owner: PlayerOwner;
  targetOwner: PlayerOwner;
  unit: UnitDef | null;
  name: string;
  isBoss: boolean;
  shape: BugTemplate['shape'];
  summonerTrait: SummonerTraitId | null;
  hp: number;
  maxHp: number;
  speed: number;
  treeDamage: number;
  bountyDew: number;
  baseLayer: MovementLayer;
  hybridToLayer?: MovementLayer;
  currentLayer: MovementLayer;
  path: { x: number; y: number }[];
  segIndex: number;
  segProgress: number;
  totalProgress: number;
  totalPathLen: number;
  x: number;
  y: number;
  weaverSeed?: number;
  weaveSeed: number;
  hitFlash: number;
  lastCritFlash: boolean;
  spawnPop: number;
  erupted: boolean;
  slowTimer: number;
  slowMult: number;
  weakTimer: number;
  weakMult: number;
  burnTimer: number;
  burnDps: number;
  burnTickAccum: number;
  burnOwner: PlayerOwner;
  trailTimer: number;
  mesh: THREE.Group;
}

interface ActiveProjectile {
  active: boolean;
  owner: PlayerOwner;
  x: number;
  y: number;
  zHeight: number;
  vx: number;
  vy: number;
  vz: number;
  targetBugId: number | null;
  targetX: number;
  targetY: number;
  damage: number;
  splashRadius: number;
  slowAmount: number;
  slowDurationSec: number;
  weakAmount: number;
  weakDurationSec: number;
  burnDps: number;
  burnDurationSec: number;
  hitsLayers: MovementLayer[];
  color: string;
  isCrit: boolean;
  kind: ProjectileVisualKind;
  life: number;
  lobDuration: number;
  lobProgress: number;
  lobStartX: number;
  lobStartY: number;
  trailAccum: number;
  rig: CompositeProjectileRig;
}

interface ActiveParticle {
  active: boolean;
  x3: number;
  y3: number;
  z3: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mesh: THREE.Mesh;
}

interface ActiveShockwave {
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius3: number;
  mesh: THREE.Mesh;
}

interface ActiveBeam {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseRadius: number;
}

interface ActiveActionFx {
  active: boolean;
  kind: 'spikes' | 'chomp' | 'boulder' | 'flame';
  group: THREE.Group;
  life: number;
  maxLife: number;
  x3: number;
  y3: number;
  z3: number;
  dirX: number;
  dirZ: number;
}

interface ActivePuddle {
  x: number;
  y: number;
  radius: number;
  damagePerSec: number;
  hitsLayers: MovementLayer[];
  owner: PlayerOwner;
  life: number;
  tickTimer: number;
  mesh: THREE.Mesh;
}

interface FloatingOverlayText {
  x3: number;
  y3: number;
  z3: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface AmbientMote {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

const PRIORITIES: TargetPriority[] = ['FIRST', 'STRONG', 'CLOSE', 'AIR_SUB'];

export class ThreeArenaEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private map: MapDef | TriMapDef;
  private config: MatchConfig;
  private getAdminSettings: () => AdminSettings;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (winner: PlayerOwner, snapshot: HudSnapshot) => void;

  private p1Hero: HeroDef;
  private p1Pet: PetDef;
  private p1PetMult = 1;
  private p2PetMult = 1;
  private p3PetMult = 1;
  private p1Trait: TraitDef | null;
  private p1TraitMult = 1;
  private p1UnitAscensions: Record<string, number> = {};
  private p1PermBonuses = {
    dewIncomeBonus: 0,
    plantDamageBonus: 0,
    treeMaxHpBonus: 0,
    bugSpeedBonus: 0,
    summonRateBonus: 0,
  };
  private p1CrownRelicUnlocked = false;
  private p1Kills = 0;

  private p2Hero: HeroDef;
  private p2Pet: PetDef;
  private p2Trait: TraitDef | null = null;
  private p2TraitMult = 1;
  private p2Kills = 0;
  private p2UnitStars: Record<string, number> = {};

  private p3Hero: HeroDef;
  private p3Pet: PetDef;
  private p3Trait: TraitDef | null = null;
  private p3TraitMult = 1;
  private p3Kills = 0;
  private p3UnitStars: Record<string, number> = {};

  private isTriMode = false;
  private isOnlineTri = false;
  private isOnlinePvp = false;
  private isOnlineAny = false;
  private isSandbox = false;
  private sandboxPlacementSide: 1 | 2 = 1;

  private p1Hp: number;
  private p1MaxHp: number;
  private p2Hp: number;
  private p2MaxHp: number;
  private p3Hp = 0;
  private p3MaxHp = 0;
  private p1Alive = true;
  private p2Alive = true;
  private p3Alive = false;
  private p1Dew = 180;
  private p2Dew = 180;
  private p3Dew = 180;
  private matchTime = 0;
  private winner: PlayerOwner | null = null;

  private p1DamageDealt = 0;
  private p1BugsSummoned = 0;
  private p1DewEarned = 0;

  private cooldownsP1: Record<number, number> = {};
  private cooldownsP2: Record<number, number> = {};
  private cooldownsP3: Record<number, number> = {};
  private p2Deck: number[] = [1, 3, 5, 8, 21, 22];
  private p3Deck: number[] = [41, 5, 7, 8, 22, 26];

  private towers: PlacedTower[] = [];
  private bugs: ActiveBug[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private shockwaves: ActiveShockwave[] = [];
  private beams: ActiveBeam[] = [];
  private muzzleFlashes: MuzzleFlashRig[] = [];
  private riftPortals: RiftPortalRig[] = [];
  private bugStatusAuras: BugStatusAuraRig[] = [];
  private vfxMats: SharedVfxMaterials = createSharedVfxMaterials();
  private supportTethers: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  private actionFx: ActiveActionFx[] = [];
  private puddles: ActivePuddle[] = [];
  private floatingTexts: FloatingOverlayText[] = [];
  private ambientMotes: AmbientMote[] = [];
  private fertileRings: THREE.Mesh[] = [];
  private windmillHub: THREE.Group | null = null;
  private floatingMonoliths: THREE.Object3D[] = [];
  private tetherTimer = 0;

  private nextBugId = 1;
  private nextTowerId = 1;
  private aiTimer = 0.65;
  private aiPatrolTimer = 0;
  private aiJumpY = 0;
  private aiJumpVy = 0;
  private aiHeroAbilityCd = 16;
  private p3AiTimer = 0.95;
  private p3AiPatrolTimer = 0;
  private p3JumpY = 0;
  private p3JumpVy = 0;
  private p3AiHeroAbilityCd = 20;
  private petRegenTimer = 0;
  private p2PetRegenTimer = 0;
  private p3PetRegenTimer = 0;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private p1TreeFlash = 0;
  private p2TreeFlash = 0;
  private p3TreeFlash = 0;
  private hudEmitAccum = 0;
  private lastPhase: GamePhaseId = 'sprout';

  // Mandatory Symmetrical Boss State (30s in Stage 6, 120s otherwise)
  private bossWaveCount = 0;
  private bossIntervalSec = BOSS_INTERVAL_SEC;
  private nextBossAtSec = BOSS_INTERVAL_SEC;
  private activeBossName: string | null = null;

  // Hero Avatar & Ability State
  private heroMesh!: THREE.Group;
  private heroPetMesh!: THREE.Group;
  private heroPos = new THREE.Vector3(-30.7, 0, 5.2);
  private heroVx = 0;
  private heroVz = 0;
  private heroVelY = 0;
  private heroGrounded = true;
  private heroYaw = Math.PI / 2; // Facing +X toward center portal!
  private heroWalkDist = 0;
  private arenaColliders: WorldCollider[] = [];
  private heroJumpSquash = 0;
  private heroAbilityCd = 0;
  private heroAbilityActiveLeft = 0;
  private timeStopDomeMesh!: THREE.Mesh;
  private abilityBannerTimer = 0;

  // Online PvP & AI Opponent Warden State (P2 + P3 in Tri-Duel)
  private remoteHeroMesh: THREE.Group | null = null;
  private remotePetMesh: THREE.Group | null = null;
  private remoteHeroPos = new THREE.Vector3(18.2, 0, 3.4);
  private remoteHeroTargetPos = new THREE.Vector3(18.2, 0, 3.4);
  private remoteHeroYaw = -Math.PI / 2;
  private remoteHeroWalkDist = 0;
  private p2AbilityActiveLeft = 0;
  private remoteTimeStopDomeMesh: THREE.Mesh | null = null;

  private p3HeroMesh: THREE.Group | null = null;
  private p3PetMesh: THREE.Group | null = null;
  private p3HeroPos = new THREE.Vector3(0, 0, -28);
  private p3HeroTargetPos = new THREE.Vector3(0, 0, -28);
  private p3HeroYaw = 0;
  private p3HeroWalkDist = 0;
  private p3AbilityActiveLeft = 0;
  private p3TimeStopDomeMesh: THREE.Mesh | null = null;

  private processedRemoteEventIds = new Set<string>();
  private remoteTowerIdMap = new Map<string, { id: string; owner: PlayerOwner }>();

  // Input State (separated held vs edge-triggered)
  private keysHeld = new Set<string>();
  private moveVec = { x: 0, y: 0 }; // touch joystick (-1..1)

  // Cutscene State
  private cutsceneKind: CutsceneHudState['kind'] = null;
  private cutsceneTimer = 0;
  private cutsceneDuration = 0;
  private cutsceneTitle = '';
  private cutsceneSubtitle = '';
  private cutsceneAccent = '#10B981';

  private p1TreeMesh!: THREE.Group;
  private p2TreeMesh!: THREE.Group;
  private p3TreeMesh: THREE.Group | null = null;
  private portalGroup!: THREE.Group;
  private previewGroup!: THREE.Group;
  private previewValidMesh!: THREE.Mesh;
  private previewRangeBorder!: THREE.Mesh;
  private previewRangeFill!: THREE.Mesh;
  private previewMeshCache = new Map<number, THREE.Group>();
  private previewActiveUnitId: number | null = null;
  private previewActiveValid: boolean | null = null;
  private previewGhostValidMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.48,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    roughness: 0.4,
  });
  private previewGhostInvalidMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xe11d48,
    emissiveIntensity: 0.52,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    roughness: 0.4,
  });
  private ghostPos2D: { x: number; y: number } | null = null;
  private ghostState: {
    unitId: number;
    valid: boolean;
    reason?: string;
    cost: number;
    canAfford: boolean;
  } | null = null;
  private inspectRangeBorder!: THREE.Mesh;
  private inspectRangeFill!: THREE.Mesh;
  private selectedTowerId: string | null = null;
  private autoUpgradeIds = new Set<string>();
  private nearbyTowerId: string | null = null;
  private onContextLost?: (e: Event) => void;
  private onContextRestored?: () => void;

  private cameraMode: CameraMode = 'roblox_3p';
  private robloxYaw = -Math.PI / 2; // Behind hero looking toward center!
  private robloxPitch = 0.52;
  private robloxDist = 14.5;
  private shiftLockActive = false;
  private currentCamPos = new THREE.Vector3(-42.0, 10.5, 6.0);
  private currentLookAt = new THREE.Vector3(-30.7, 1.55, 5.2);
  private currentFov = 58;

  private raycaster = new THREE.Raycaster();
  private ndcVec = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _hitPoint = new THREE.Vector3();
  private _projVec = new THREE.Vector3();
  private _camTargetPos = new THREE.Vector3();
  private _camTargetLook = new THREE.Vector3();
  private _vA = new THREE.Vector3();
  private _vB = new THREE.Vector3();
  private _vMid = new THREE.Vector3();

  private paused = false;
  private destroyed = false;
  private rafId = 0;
  private softTimerId: number | null = null;
  private lastTs = 0;

  constructor(
    container: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    config: MatchConfig,
    cameraMode: CameraMode,
    getAdminSettings: () => AdminSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (winner: PlayerOwner, snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.config = config;
    this.cameraMode = cameraMode;
    this.getAdminSettings = getAdminSettings;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.isTriMode = config.mode === 'tri_ai' || config.mode === 'tri_online';
    this.isOnlineTri = config.mode === 'tri_online';
    this.isOnlinePvp = config.mode === 'online_pvp';
    this.isOnlineAny = this.isOnlinePvp || this.isOnlineTri;
    this.isSandbox = config.mode === 'sandbox';

    this.map = this.isTriMode ? TRI_MAPS[config.mapId] : MAPS[config.mapId];

    if (this.isTriMode) {
      const a1 = TRI_SECTOR_ANGLES[1];
      const a2 = TRI_SECTOR_ANGLES[2];
      const a3 = TRI_SECTOR_ANGLES[3];
      this.heroPos.set(
        this.to3DX(TRI_CENTER + Math.cos(a1) * 430),
        0,
        this.to3DZ(TRI_CENTER + Math.sin(a1) * 430)
      );
      this.heroYaw = -a1 + Math.PI / 2;
      this.robloxYaw = a1 - Math.PI / 2;
      this.remoteHeroPos.set(
        this.to3DX(TRI_CENTER + Math.cos(a2) * 430),
        0,
        this.to3DZ(TRI_CENTER + Math.sin(a2) * 430)
      );
      this.remoteHeroTargetPos.copy(this.remoteHeroPos);
      this.p3HeroPos.set(
        this.to3DX(TRI_CENTER + Math.cos(a3) * 430),
        0,
        this.to3DZ(TRI_CENTER + Math.sin(a3) * 430)
      );
      this.p3HeroTargetPos.copy(this.p3HeroPos);
      this.p3Alive = true;
    } else {
      this.heroPos.set(this.to3DX(360), 0, this.to3DZ(560));
      this.remoteHeroPos.set(this.to3DX(this.map.worldWidth - 360), 0, this.to3DZ(560));
      this.remoteHeroTargetPos.copy(this.remoteHeroPos);
      this.p3Alive = false;
    }

    this.p1Hero = HERO_MAP[config.p1HeroId] || HERO_MAP.jm;
    this.p1Pet = PET_MAP[config.p1PetId] || PET_MAP.dewdrop_slime;
    this.p1PetMult = computePetPotencyMult(config.p1PetStar || 1);
    this.p2PetMult = computePetPotencyMult(config.p2PetStar || 1);
    this.p3PetMult = computePetPotencyMult(config.p3PetStar || 1);
    this.p1Trait = config.p1TraitId ? TRAIT_MAP[config.p1TraitId] || null : null;
    this.p1TraitMult = computeTraitPotencyMult(config.p1TraitStar || 1);
    this.p1UnitAscensions = config.p1UnitAscensions || {};
    this.p1CrownRelicUnlocked = Boolean(config.p1CrownRelicUnlocked);
    this.p1PermBonuses = computePermanentTraitBonuses(
      config.p1PermanentTraitLevels,
      this.p1CrownRelicUnlocked
    );
    this.bossIntervalSec = config.seasonStageNumber === 6 ? 30 : BOSS_INTERVAL_SEC;
    this.nextBossAtSec = this.bossIntervalSec;

    this.p2Hero = HERO_MAP[config.p2HeroId || 'jm'] || HERO_MAP.jm;
    this.p2Pet = PET_MAP[config.p2PetId || 'dewdrop_slime'] || PET_MAP.dewdrop_slime;
    this.p2Trait =
      (this.isOnlineAny || config.mode === 'ai' || config.mode === 'tri_ai') && config.p2TraitId
        ? TRAIT_MAP[config.p2TraitId] || null
        : null;
    this.p2TraitMult = computeTraitPotencyMult(config.p2TraitStar || 1);
    this.p2UnitStars = config.p2UnitStars || {};

    this.p3Hero = HERO_MAP[config.p3HeroId || 'mikmik'] || HERO_MAP.mikmik;
    this.p3Pet = PET_MAP[config.p3PetId || 'baby_ladybug'] || PET_MAP.baby_ladybug;
    this.p3Trait = config.p3TraitId ? TRAIT_MAP[config.p3TraitId] || null : null;
    this.p3TraitMult = computeTraitPotencyMult(config.p3TraitStar || 1);
    this.p3UnitStars = config.p3UnitStars || {};

    const traitTreeHp = Math.round((this.p1Trait?.treeMaxHpBonus || 0) * this.p1TraitMult);
    const traitStartDew = Math.round((this.p1Trait?.startingDewBonus || 0) * this.p1TraitMult);
    this.p1Dew = this.isSandbox ? 50000 : 180 + traitStartDew;
    this.p1MaxHp =
      this.map.treeMaxHp +
      Math.round(this.p1Pet.treeMaxHpBonus * this.p1PetMult) +
      traitTreeHp +
      this.p1PermBonuses.treeMaxHpBonus;

    if (this.isOnlineAny) {
      const p2TraitTreeHp = Math.round((this.p2Trait?.treeMaxHpBonus || 0) * this.p2TraitMult);
      const p2TraitStartDew = Math.round((this.p2Trait?.startingDewBonus || 0) * this.p2TraitMult);
      this.p2Dew = 180 + p2TraitStartDew;
      this.p2MaxHp = this.map.treeMaxHp + this.p2Pet.treeMaxHpBonus + p2TraitTreeHp;
      this.p2Deck = config.p2Deck?.length ? config.p2Deck : [1, 3, 5, 6, 21, 22];

      if (this.isOnlineTri) {
        const p3TraitTreeHp = Math.round((this.p3Trait?.treeMaxHpBonus || 0) * this.p3TraitMult);
        const p3TraitStartDew = Math.round((this.p3Trait?.startingDewBonus || 0) * this.p3TraitMult);
        this.p3Dew = 180 + p3TraitStartDew;
        this.p3MaxHp = this.map.treeMaxHp + this.p3Pet.treeMaxHpBonus + p3TraitTreeHp;
        this.p3Deck = config.p3Deck?.length ? config.p3Deck : [1, 3, 5, 6, 21, 22];
      }
    } else if (this.isSandbox) {
      this.p2Dew = 50000;
      this.p2MaxHp = this.map.treeMaxHp * 4;
      this.p1MaxHp = this.map.treeMaxHp * 4;
      this.p2Deck = config.p1Deck;
    } else {
      const aiHeroId: HeroId =
        config.p2HeroId ||
        (config.difficulty === 'nightmare'
          ? 'raizel'
          : config.difficulty === 'normal'
          ? 'mikmik'
          : 'jm');
      this.p2Hero = HERO_MAP[aiHeroId] || HERO_MAP.jm;
      this.p2Pet =
        PET_MAP[config.p2PetId || ''] ||
        (config.difficulty === 'nightmare'
          ? PET_MAP.mini_bumblebee
          : config.difficulty === 'normal'
          ? PET_MAP.baby_ladybug
          : PET_MAP.dewdrop_slime);
      const baseAiDew = config.difficulty === 'nightmare' ? 280 : config.difficulty === 'normal' ? 230 : 200;
      this.p2Dew = baseAiDew + (config.p2StartingDewBonus || 0);
      this.p2MaxHp = Math.round(this.map.treeMaxHp * (config.aiHpMult || 1));
      if (config.p2Deck?.length) {
        this.p2Deck = config.p2Deck;
      } else {
        this.chooseAiDeck();
      }
      this.aiTimer = 0.25;

      if (this.isTriMode) {
        const p3HeroId: HeroId =
          config.p3HeroId || (aiHeroId === 'raizel' ? 'jm' : aiHeroId === 'mikmik' ? 'raizel' : 'mikmik');
        this.p3Hero = HERO_MAP[p3HeroId] || HERO_MAP.mikmik;
        this.p3Pet =
          PET_MAP[config.p3PetId || ''] ||
          (config.difficulty === 'nightmare' ? PET_MAP.baby_ladybug : PET_MAP.dewdrop_slime);
        this.p3Dew = baseAiDew;
        this.p3MaxHp = this.map.treeMaxHp;
        this.p3Deck = config.p3Deck?.length
          ? config.p3Deck
          : config.difficulty === 'nightmare'
          ? [42, 15, 19, 44, 35, 38]
          : config.difficulty === 'normal'
          ? [41, 6, 7, 10, 23, 25]
          : [1, 4, 5, 6, 21, 23];
        this.p3AiTimer = 0.55;
      }
    }
    this.p1Hp = this.p1MaxHp;
    this.p2Hp = this.p2MaxHp;
    this.p3Hp = this.p3MaxHp;

    const probeCanvas = document.createElement('canvas');
    const probeGl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl as WebGLRenderingContext) : false;
    try {
      (probeGl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore
    }

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(200, container.clientHeight || window.innerHeight);

    setSoftwareMaterialMode(this.isSoftwareGl);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.6 : Math.min(window.devicePixelRatio || 1, 2.5));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.map.id === 'magma_forge' || this.map.id === 'frost_glacier' ? 0.98 : 1.06;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.onContextLost = (ev: Event) => {
      ev.preventDefault();
      this.paused = true;
    };
    this.onContextRestored = () => {
      this.paused = false;
      this.lastTs = performance.now();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
    this.container.appendChild(this.renderer.domElement);

    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;

    this.scene = new THREE.Scene();
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const skyColor = isCavern
      ? 0x162e24
      : isForge
      ? 0x221b1d
      : isFrost
      ? 0x153147
      : isAstral
      ? 0x1c103a
      : 0x7ccbff;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(
      skyColor,
      isCavern ? 0.0068 : isForge ? 0.0056 : isFrost ? 0.0050 : 0.0046
    );

    this.envTex = createEnvironmentTexture(this.renderer);
    if (!this.isSoftwareGl) {
      this.scene.environment = this.envTex;
    }

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.25, 320);
    this.assets = createSharedThreeAssets(
      this.isSoftwareGl,
      this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    );

    this.buildLights();
    this.buildArenaDiorama();
    this.buildHeroAndPet();
    this.buildPreviewAndInspectRings();
    this.initPools();

    if (!config.skipIntro) {
      this.startCutscene(
        'intro',
        2.8,
        this.map.name.toUpperCase(),
        this.isSandbox
          ? 'SANDBOX LAB · Unlimited Caps & Dual-Side Building'
          : this.isTriMode
          ? `${config.p1Name || this.p1Hero.name} vs ${config.p2Name || this.p2Hero.name} vs ${config.p3Name || this.p3Hero.name} · 1v1v1 Tri-Duel`
          : this.isOnlinePvp
          ? `${config.p1Name || this.p1Hero.name} vs ${config.p2Name || this.p2Hero.name} · Live 1v1`
          : config.seasonStageNumber
          ? `Season 1 Chapter ${config.seasonStageNumber} · vs ${config.p2Name || this.p2Hero.name}`
          : `Warden ${this.p1Hero.name} Entering Arena · Twin Bosses Every 2:00`,
        this.map.themeAccent
      );
    }

    this.applyImmediateCameraPose(w / h);
    this.resize();
    this.emitHud();
    this.render();
    soundEngine.setMusicScene('early');
    this.startLoop();
  }

  private to3DX(x2d: number): number {
    return (x2d - this.map.worldWidth / 2) * WORLD_SCALE;
  }

  private to3DZ(y2d: number): number {
    return (y2d - this.map.worldHeight / 2) * WORLD_SCALE;
  }

  private from3D(x3: number, z3: number): { x: number; y: number } {
    return {
      x: x3 / WORLD_SCALE + this.map.worldWidth / 2,
      y: z3 / WORLD_SCALE + this.map.worldHeight / 2,
    };
  }

  private isOwnerAlive(owner: PlayerOwner): boolean {
    if (owner === 1) return this.p1Alive;
    if (owner === 2) return this.p2Alive;
    return this.p3Alive;
  }

  private getTreePos(owner: PlayerOwner): { x: number; y: number } {
    if (owner === 1) return this.map.p1TreePos;
    if (owner === 2) return this.map.p2TreePos;
    return (this.map as TriMapDef).p3TreePos || this.map.p2TreePos;
  }

  private getDefensePaths(owner: PlayerOwner): DefensePathSet {
    if (owner === 1) return this.map.p1DefensePaths;
    if (owner === 2) return this.map.p2DefensePaths;
    return (this.map as TriMapDef).p3DefensePaths || this.map.p2DefensePaths;
  }

  private getTowerFacingYaw(owner: PlayerOwner, x2d: number, y2d: number): number {
    if (!this.isTriMode) {
      return owner === 2 ? Math.PI : 0;
    }
    const tx3 = this.to3DX(x2d);
    const tz3 = this.to3DZ(y2d);
    return -Math.atan2(-tz3, -tx3);
  }

  private chooseAiDeck() {
    if (this.config.difficulty === 'easy') {
      this.p2Deck = [1, 3, 5, 6, 21, 22];
    } else if (this.config.difficulty === 'normal') {
      this.p2Deck = [41, 5, 7, 8, 22, 26];
    } else {
      this.p2Deck = [42, 15, 18, 44, 36, 39];
    }
  }

  private buildLights() {
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const hemi = new THREE.HemisphereLight(
      isCavern
        ? 0x86efac
        : isForge
        ? 0xe5c6b3
        : isFrost
        ? 0xbae6fd
        : isAstral
        ? 0xe9d5ff
        : 0xe0f2fe,
      isCavern
        ? 0x143326
        : isForge
        ? 0x2f1b17
        : isFrost
        ? 0x0c3a5b
        : isAstral
        ? 0x2e1065
        : 0x166534,
      isForge || isFrost ? 0.86 : 0.92
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isCavern ? 0xd9f99d : isForge ? 0xf7d7be : isFrost ? 0xe0f2fe : isAstral ? 0xf3e8ff : 0xfffbeb,
      isForge ? 1.24 : isFrost ? 1.22 : isCavern ? 1.3 : 1.42
    );
    sun.position.set(28, 52, 34);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      const halfSpan = this.isTriMode ? 68 : 64;
      const halfVert = this.isTriMode ? 68 : 38;
      sun.shadow.camera.left = -halfSpan;
      sun.shadow.camera.right = halfSpan;
      sun.shadow.camera.top = halfVert;
      sun.shadow.camera.bottom = -halfVert;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 160;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(
      isCavern ? 0x38bdf8 : isForge ? 0xea8c55 : isFrost ? 0x7dd3fc : isAstral ? 0xc084fc : 0xfde047,
      isForge || isFrost ? 0.36 : 0.45
    );
    rim.position.set(-18, 14, -16);
    this.scene.add(rim);
  }

  private addBiomeLandmarksAndProps(isTri: boolean) {
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const cliffMat = isCavern
      ? this.assets.mat.cliffCavern
      : isForge
      ? this.assets.mat.cliffForge
      : isFrost
      ? this.assets.mat.cliffFrost
      : isAstral
      ? this.assets.mat.cliffAstral
      : this.assets.mat.cliffMeadow;

    const treeLeafMat = getToyMaterial(
      isCavern ? '#7C3AED' : isForge ? '#B91C1C' : isFrost ? '#38BDF8' : isAstral ? '#C084FC' : '#16A34A',
      { emissive: isCavern || isAstral ? 0.24 : isForge || isFrost ? 0.14 : 0.04, clearcoat: 0.45 }
    );
    const treeAccentLeafMat = getToyMaterial(
      isCavern ? '#38BDF8' : isForge ? '#EA580C' : isFrost ? '#BAE6FD' : isAstral ? '#F472B6' : '#4ADE80',
      { emissive: isCavern || isForge ? 0.2 : 0.04 }
    );

    const addCornerProp = (px: number, pz: number, rot = 0) => {
      if (this.map.id === 'sunlit_meadow') {
        const sunFlower = buildGiantSunflower(this.assets);
        sunFlower.scale.setScalar(1.22);
        sunFlower.position.set(px, 0.3, pz);
        sunFlower.rotation.y = rot;
        this.scene.add(sunFlower);
      } else if (isCavern) {
        const stem = new THREE.Mesh(this.assets.geo.cyl1, this.assets.mat.whiteFence);
        stem.scale.set(0.7, 2.3, 0.7);
        stem.position.set(px, 1.35, pz);
        const cap = new THREE.Mesh(this.assets.geo.cone1, this.assets.mat.crystalTrim);
        cap.scale.set(2.5, 1.3, 2.5);
        cap.position.set(px, 2.8, pz);
        this.scene.add(stem, cap);
      } else {
        const accentMat = isForge
          ? this.assets.mat.magmaTrim
          : isFrost
          ? this.assets.mat.frostTrim
          : this.assets.mat.astralTrim;
        const spire = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
        spire.scale.set(2.2, 3.8, 2.2);
        spire.position.set(px, 2.1, pz);
        const beacon = new THREE.Mesh(this.assets.geo.octa1, accentMat);
        beacon.scale.set(1.35, 1.9, 1.35);
        beacon.position.set(px, 4.9, pz);
        this.scene.add(spire, beacon);
      }
    };

    const addSculptedTree = (tx: number, tz: number, ty = 0.25) => {
      const treeGeo = isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.box1;
      const trunk = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.darkWood);
      trunk.scale.set(0.75, 1.8, 0.75);
      trunk.position.set(tx, ty + 0.9, tz);
      const crownLow = new THREE.Mesh(treeGeo, treeLeafMat);
      crownLow.scale.set(2.15, 1.55, 2.15);
      crownLow.position.set(tx, ty + 2.35, tz);
      crownLow.castShadow = true;
      const crownTop = new THREE.Mesh(treeGeo, treeAccentLeafMat);
      crownTop.scale.set(1.35, 1.25, 1.35);
      crownTop.position.set(tx, ty + 3.4, tz);
      crownTop.castShadow = true;
      this.scene.add(trunk, crownLow, crownTop);
    };

    if (!isTri) {
      // Sculpted Terrace Risers & Perimeter Flora on North / South cliffs
      for (const zEdge of [-31.0, 31.0]) {
        const terrace = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
        terrace.scale.set(106, 0.9, 5.2);
        terrace.position.set(0, 0.2, zEdge + (zEdge > 0 ? 2.4 : -2.4));
        terrace.receiveShadow = true;
        this.scene.add(terrace);
      }
      for (let i = -46; i <= 46; i += 9.2) {
        if (Math.abs(i) < 5) continue;
        for (const zEdge of [-31.5, 31.5]) {
          addSculptedTree(i, zEdge + (zEdge > 0 ? 1.8 : -1.8), 0.5);
        }
      }
      for (const [px, pz] of [[-28, -32], [28, -32], [-28, 32], [28, 32]]) {
        addCornerProp(px, pz);
      }
      if (this.map.id === 'sunlit_meadow') {
        const mill = new THREE.Group();
        const tower = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.whiteFence);
        tower.scale.set(1.85, 4.1, 1.85);
        tower.position.y = 2.05;
        const roof = new THREE.Mesh(this.assets.geo.cone1, getToyMaterial('#EF4444'));
        roof.scale.set(2.3, 1.5, 2.3);
        roof.position.y = 4.6;
        this.windmillHub = new THREE.Group();
        this.windmillHub.position.set(0, 3.4, 1.05);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.wood);
          const a = (b * Math.PI) / 2;
          blade.scale.set(0.35, 2.1, 0.14);
          blade.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
          blade.rotation.z = a + Math.PI / 2;
          this.windmillHub.add(blade);
        }
        mill.add(tower, roof, this.windmillHub);
        mill.scale.setScalar(1.3);
        mill.position.set(-22, 0.5, -34.2);
        this.scene.add(mill);

        const fountainBg = buildGoldenFountain(this.assets);
        fountainBg.scale.setScalar(1.15);
        fountainBg.position.set(22, 0.5, -34.5);
        this.scene.add(fountainBg);
      } else {
        const accentMat = isCavern
          ? this.assets.mat.crystalTrim
          : isForge
          ? this.assets.mat.magmaTrim
          : isFrost
          ? this.assets.mat.frostTrim
          : this.assets.mat.astralTrim;
        for (const sx of [-16, 16]) {
          const mono = new THREE.Mesh(this.assets.geo.octa1, accentMat);
          mono.scale.set(1.75, 3.5, 1.75);
          mono.position.set(sx, 3.4, -33.2);
          this.scene.add(mono);
          this.floatingMonoliths.push(mono);
        }
      }
    } else {
      // Sculpted Circular Outer Cliff Buttresses & Trees around 1v1v1 Plateau
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.12;
        const rEdge = 54.5;
        const px = Math.cos(a) * rEdge;
        const pz = Math.sin(a) * rEdge;
        const ledge = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
        ledge.scale.set(6.5, 1.4 + (i % 3) * 0.45, 5.2);
        ledge.position.set(px, 0.25, pz);
        ledge.rotation.y = -a;
        ledge.receiveShadow = true;
        this.scene.add(ledge);
        if (i % 2 === 0) {
          addSculptedTree(Math.cos(a) * 53.0, Math.sin(a) * 53.0, 0.7);
        } else {
          addCornerProp(Math.cos(a) * 53.5, Math.sin(a) * 53.5, -a);
        }
      }
      const accentMat = isCavern
        ? this.assets.mat.crystalTrim
        : isForge
        ? this.assets.mat.magmaTrim
        : isFrost
        ? this.assets.mat.frostTrim
        : isAstral
        ? this.assets.mat.astralTrim
        : this.assets.mat.goldTrim;
      for (const a of [Math.PI / 2, -Math.PI / 6, (-5 * Math.PI) / 6]) {
        const mono = new THREE.Mesh(this.assets.geo.octa1, accentMat);
        mono.scale.set(1.65, 3.2, 1.65);
        mono.position.set(Math.cos(a) * 52, 3.2, Math.sin(a) * 52);
        this.scene.add(mono);
        this.floatingMonoliths.push(mono);
      }
    }
  }

  private buildArenaDiorama() {
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const turfMat = isCavern
      ? this.assets.mat.turfCavern
      : isForge
      ? this.assets.mat.turfForge
      : isFrost
      ? this.assets.mat.turfFrost
      : isAstral
      ? this.assets.mat.turfAstral
      : this.assets.mat.turfMeadow;
    const cliffMat = isCavern
      ? this.assets.mat.cliffCavern
      : isForge
      ? this.assets.mat.cliffForge
      : isFrost
      ? this.assets.mat.cliffFrost
      : isAstral
      ? this.assets.mat.cliffAstral
      : this.assets.mat.cliffMeadow;
    const pathMat = isCavern
      ? this.assets.mat.pathCavern
      : isForge
      ? this.assets.mat.pathForge
      : isFrost
      ? this.assets.mat.pathFrost
      : isAstral
      ? this.assets.mat.pathAstral
      : this.assets.mat.pathMeadow;

    if (!this.isTriMode) {
      // 1. Sculpted 1v1 Terrain & Stepped Cliff Skirts
      const turf = new THREE.Mesh(this.assets.geo.brick1, turfMat);
      turf.scale.set(112, 0.9, 64);
      turf.position.set(0, -0.45, 0);
      turf.receiveShadow = true;
      this.scene.add(turf);

      const cliffLayer1 = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      cliffLayer1.scale.set(107, 2.8, 59);
      cliffLayer1.position.set(0, -2.2, 0);
      this.scene.add(cliffLayer1);

      const cliffLayer2 = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      cliffLayer2.scale.set(95, 3.5, 50);
      cliffLayer2.position.set(0, -5.0, 0);
      this.scene.add(cliffLayer2);
    } else {
      // 1b. Sculpted 12-sided Circular Plateau Island for 1v1v1 Tri-Duel
      const topDiscGeo = new THREE.CylinderGeometry(54, 56, 1.0, 12);
      const topDisc = new THREE.Mesh(topDiscGeo, turfMat);
      topDisc.position.set(0, -0.5, 0);
      topDisc.receiveShadow = true;
      this.scene.add(topDisc);

      const cliff1Geo = new THREE.CylinderGeometry(51, 48, 3.0, 12);
      const cliff1 = new THREE.Mesh(cliff1Geo, cliffMat);
      cliff1.position.set(0, -2.5, 0);
      this.scene.add(cliff1);

      const cliff2Geo = new THREE.CylinderGeometry(45, 39, 3.8, 12);
      const cliff2 = new THREE.Mesh(cliff2Geo, cliffMat);
      cliff2.position.set(0, -5.8, 0);
      this.scene.add(cliff2);
    }

    // 2. Calibrated Eye-Comfort Surrounding Sea / Cooled Magma / Arctic Ocean / Astral Void
    const seaMat = getToyMaterial(
      isCavern
        ? '#1E1B4B'
        : isForge
        ? '#8C2D12'
        : isFrost
        ? '#0369A1'
        : isAstral
        ? '#2E1065'
        : '#0EA5E9',
      {
        emissive: isForge ? 0.24 : isCavern || isAstral ? 0.22 : 0.08,
        roughness: isForge || isFrost ? 0.30 : 0.18,
        clearcoat: isForge ? 0.45 : 0.78,
      }
    );
    const seaPlane = new THREE.Mesh(this.assets.geo.box1, seaMat);
    seaPlane.scale.set(440, 0.4, 380);
    seaPlane.position.set(0, -3.6, 0);
    this.scene.add(seaPlane);

    // Distant floating diorama islands around horizon depth
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.18;
      const dist = (this.isTriMode ? 96 : 82) + (i % 3) * 14;
      const ix = Math.cos(a) * dist;
      const iz = Math.sin(a) * (this.isTriMode ? dist : dist * 0.68);
      const isl = new THREE.Group();
      const top = new THREE.Mesh(this.assets.geo.brick1, turfMat);
      top.scale.set(12 + (i % 3) * 3.0, 1.4, 9.5 + (i % 2) * 2.5);
      const base = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      base.scale.set(9.0, 3.8, 7.5);
      base.position.y = -2.3;
      const landmark = new THREE.Mesh(
        isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.brick1,
        getToyMaterial(
          isCavern
            ? '#7C3AED'
            : isForge
            ? '#C2410C'
            : isFrost
            ? '#7DD3FC'
            : isAstral
            ? '#E879F9'
            : '#22C55E',
          {
            emissive: isCavern || isAstral ? 0.25 : isForge || isFrost ? 0.16 : 0.05,
          }
        )
      );
      landmark.position.y = 2.1;
      landmark.scale.set(2.4, 3.6 + (i % 3) * 1.1, 2.4);
      isl.add(top, base, landmark);
      isl.position.set(ix, -1.8 + (i % 3) * 0.55, iz);
      this.scene.add(isl);
    }

    // 3. Sector Dividers (1v1 river/fissure OR 1v1v1 3-ray chasms at π/2, -π/6, -5π/6)
    const dividerMat = getToyMaterial(
      isForge ? '#C2410C' : isFrost ? '#38BDF8' : isAstral ? '#E879F9' : '#38BDF8',
      { emissive: isForge ? 0.28 : 0.34, roughness: 0.22, clearcoat: 0.7 }
    );
    if (!this.isTriMode) {
      const divider = new THREE.Mesh(this.assets.geo.brick1, dividerMat);
      divider.scale.set(1.6, 0.13, 61.0);
      divider.position.set(0, 0.015, 0);
      this.scene.add(divider);
      for (const bz of [-14.8, 0, 14.8]) {
        const bridge = new THREE.Mesh(
          this.assets.geo.brick1,
          bz === 0 ? this.assets.mat.stone : this.assets.mat.wood
        );
        bridge.scale.set(bz === 0 ? 4.8 : 3.8, 0.2, bz === 0 ? 4.8 : 3.4);
        bridge.position.set(0, 0.12, bz);
        bridge.receiveShadow = true;
        this.scene.add(bridge);
      }
    } else {
      for (const rayAngle of [Math.PI / 2, -Math.PI / 6, (-5 * Math.PI) / 6]) {
        const ray = new THREE.Mesh(this.assets.geo.brick1, dividerMat);
        ray.scale.set(53.0, 0.14, 1.35);
        ray.position.set(Math.cos(rayAngle) * 26.5, 0.02, Math.sin(rayAngle) * 26.5);
        ray.rotation.y = -rayAngle;
        this.scene.add(ray);
      }
      // Center Tri-Nexus circular stone plaza
      const hubDisc = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.22, 12), this.assets.mat.stone);
      hubDisc.position.set(0, 0.08, 0);
      hubDisc.receiveShadow = true;
      this.scene.add(hubDisc);
    }

    // 4. Extruded LEGO Brick Paths + Stone Curb Borders + Glowing Chevrons
    const curbMat = isForge
      ? this.assets.mat.magmaTrim
      : isFrost
      ? this.assets.mat.frostTrim
      : isAstral
      ? this.assets.mat.astralTrim
      : this.assets.mat.stone;
    const addPathList = (pathList: { x: number; y: number }[][], isSub = false) => {
      for (const pts of pathList) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = this.to3DX(pts[i].x);
          const az = this.to3DZ(pts[i].y);
          const bx = this.to3DX(pts[i + 1].x);
          const bz = this.to3DZ(pts[i + 1].y);
          const len = Math.hypot(bx - ax, bz - az);
          const ang = -Math.atan2(bz - az, bx - ax);

          const slab = new THREE.Mesh(
            this.assets.geo.brick1,
            isSub
              ? isFrost
                ? this.assets.mat.frostTrim
                : isAstral
                ? this.assets.mat.astralTrim
                : this.assets.mat.crystalTrim
              : pathMat
          );
          slab.scale.set(len + (isSub ? 1.55 : 3.0), isSub ? 0.14 : 0.18, isSub ? 1.55 : 3.0);
          slab.position.set((ax + bx) / 2, isSub ? 0.04 : 0.05, (az + bz) / 2);
          slab.rotation.y = ang;
          slab.receiveShadow = true;
          this.scene.add(slab);

          if (!isSub && len > 3.6) {
            for (const side of [-1.62, 1.62]) {
              const curb = new THREE.Mesh(this.assets.geo.brick1, curbMat);
              curb.scale.set(len - 3.0, 0.22, 0.22);
              curb.position.set(
                (ax + bx) / 2 - Math.sin(ang) * side,
                0.08,
                (az + bz) / 2 - Math.cos(ang) * side
              );
              curb.rotation.y = ang;
              this.scene.add(curb);
            }
          }
        }
      }
    };

    const allDefenseSets = this.isTriMode
      ? [
          this.getDefensePaths(1),
          this.getDefensePaths(2),
          this.getDefensePaths(3),
        ]
      : [this.map.p1DefensePaths, this.map.p2DefensePaths];

    for (const dp of allDefenseSets) {
      addPathList([dp.upper, dp.lower]);
      if (dp.upper !== dp.lower) {
        addPathList([dp.underground], true);
      }
    }

    const markerMat = getToyMaterial(
      isCavern ? '#A855F7' : isForge ? '#EA580C' : isFrost ? '#38BDF8' : isAstral ? '#FDE047' : '#F59E0B',
      { emissive: isForge ? 0.28 : 0.36, roughness: 0.3 }
    );
    for (const dp of allDefenseSets) {
      for (const pts of [dp.upper]) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = this.to3DX(pts[i].x);
          const az = this.to3DZ(pts[i].y);
          const bx = this.to3DX(pts[i + 1].x);
          const bz = this.to3DZ(pts[i + 1].y);
          const ang = -Math.atan2(bz - az, bx - ax);
          for (const t of [0.33, 0.67]) {
            const stone = new THREE.Mesh(this.assets.geo.brick1, markerMat);
            stone.scale.set(0.55, 0.08, 0.9);
            stone.position.set(ax + (bx - ax) * t, 0.14, az + (bz - az) * t);
            stone.rotation.y = ang;
            this.scene.add(stone);
          }
        }
      }
    }

    // 5. Fertile Flowerbeds / Ember / Permafrost / Starlight Pads
    for (const z of this.map.fertileZones) {
      const r3 = z.radius * WORLD_SCALE;
      const disc = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.fertileGlow);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(this.to3DX(z.x), 0.03, this.to3DZ(z.y));
      disc.scale.setScalar(r3);
      this.scene.add(disc);

      const border = new THREE.Mesh(
        this.assets.geo.ringThin,
        isForge
          ? this.assets.mat.magmaTrim
          : isFrost
          ? this.assets.mat.frostTrim
          : isAstral
          ? this.assets.mat.astralTrim
          : this.assets.mat.goldTrim
      );
      border.rotation.x = -Math.PI / 2;
      border.position.set(this.to3DX(z.x), 0.04, this.to3DZ(z.y));
      border.scale.setScalar(r3);
      this.scene.add(border);
      this.fertileRings.push(border);
    }

    // 6. Sculpted Perimeter Cliffs, Props & Landmarks
    this.addBiomeLandmarksAndProps(this.isTriMode);

    // 7. Gentle Pooled Ambient Motes
    const moteMat = getToyMaterial(
      isCavern
        ? '#7DD3FC'
        : isForge
        ? '#FB923C'
        : isFrost
        ? '#E0F2FE'
        : isAstral
        ? '#F5D0FE'
        : '#FEF08A',
      { emissive: isForge ? 0.45 : isFrost ? 0.35 : 0.65, roughness: 0.2 }
    );
    const moteSpread = this.isTriMode ? 96 : 96;
    const moteDepth = this.isTriMode ? 96 : 52;
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(this.assets.geo.octa1, moteMat);
      const bx = ((i * 211) % moteSpread) - moteSpread / 2;
      const by = 0.8 + (i % 6) * 0.95;
      const bz = ((i * 137) % moteDepth) - moteDepth / 2;
      m.scale.setScalar(0.11 + (i % 3) * 0.035);
      m.position.set(bx, by, bz);
      this.scene.add(m);
      this.ambientMotes.push({
        mesh: m,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        phase: i * 0.7,
        speed: 0.85 + (i % 4) * 0.3,
      });
    }

    // 8. Grand Rebuilt Mid / Hive Rift Centerpiece (biome-themed landmark, clear combat sightlines)
    this.portalGroup = new THREE.Group();
    const midPrimaryHex = isForge ? '#F97316' : isFrost ? '#38BDF8' : isAstral ? '#E879F9' : isCavern ? '#2DD4BF' : '#34D399';
    const midSecondaryHex = isForge ? '#FDE047' : isFrost ? '#E0F2FE' : isAstral ? '#F472B6' : isCavern ? '#38BDF8' : '#FBBF24';
    const midBasinHex = isForge ? '#7C2D12' : isFrost ? '#0369A1' : isAstral ? '#4C1D95' : isCavern ? '#134E4A' : '#065F46';
    const midStoneHex = isForge ? '#44403C' : isFrost ? '#E2E8F0' : isAstral ? '#312E81' : isCavern ? '#475569' : '#CBD5E1';
    const midTrimHex = isForge ? '#F59E0B' : isFrost ? '#7DD3FC' : isAstral ? '#FDE047' : isCavern ? '#5EEAD4' : '#F59E0B';

    const midStoneMat = getToyMaterial(midStoneHex, { roughness: 0.56 });
    const midDarkStoneMat = getToyMaterial(isFrost ? '#94A3B8' : isAstral ? '#1E1B4B' : '#1E293B', { roughness: 0.62 });
    const midTrimMat = getToyMaterial(midTrimHex, { emissive: 0.35, roughness: 0.28 });
    const midGlowMat = getToyMaterial(midPrimaryHex, { emissive: 0.85, roughness: 0.16 });
    const midCoreMat = getToyMaterial(midSecondaryHex, { emissive: 1.0, roughness: 0.12 });
    const midBasinMat = getToyMaterial(midBasinHex, { emissive: 0.42, roughness: 0.18 });

    // Flush sunken octagonal plaza & compass ring inlays
    const outerRadius = this.isTriMode ? 5.6 : 4.8;
    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(outerRadius, outerRadius + 0.35, 0.14, this.isTriMode ? 12 : 8),
      midDarkStoneMat
    );
    basePlinth.position.y = -0.02;
    basePlinth.receiveShadow = true;
    const innerRingFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(outerRadius * 0.78, outerRadius * 0.82, 0.17, 32),
      midStoneMat
    );
    innerRingFloor.position.y = -0.01;
    innerRingFloor.receiveShadow = true;
    const energyBasin = new THREE.Mesh(
      new THREE.CylinderGeometry(this.isTriMode ? 2.15 : 1.78, this.isTriMode ? 1.85 : 1.5, 0.2, 32),
      midBasinMat
    );
    energyBasin.position.y = 0.01;
    const basinRim = new THREE.Mesh(this.assets.geo.torus1, midTrimMat);
    basinRim.rotation.x = Math.PI / 2;
    basinRim.scale.setScalar(this.isTriMode ? 2.18 : 1.82);
    basinRim.position.y = 0.12;
    this.portalGroup.add(basePlinth, innerRingFloor, energyBasin, basinRim);

    // Directional compass rays radiating cleanly along lanes (no bumps/dots!)
    const rayAngles = this.isTriMode
      ? [Math.PI / 2, -Math.PI / 6, (-5 * Math.PI) / 6, -Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
      : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (const a of rayAngles) {
      const ray = new THREE.Mesh(this.assets.geo.brick1, midGlowMat);
      ray.scale.set(0.28, 0.05, 1.85);
      ray.position.set(Math.sin(a) * (outerRadius * 0.62), 0.11, Math.cos(a) * (outerRadius * 0.62));
      ray.rotation.y = a;
      this.portalGroup.add(ray);
    }

    // Spinning layered vortex energy ring & floating crystal core
    const portalRing = new THREE.Mesh(this.assets.geo.torus1, midGlowMat);
    portalRing.rotation.x = Math.PI / 2;
    portalRing.scale.setScalar(this.isTriMode ? 1.75 : 1.48);
    portalRing.position.y = 0.16;

    const portalCore = new THREE.Mesh(this.assets.geo.octa1, midCoreMat);
    portalCore.position.y = 2.05;
    portalCore.scale.set(0.68, 1.25, 0.68);

    const haloOuter = new THREE.Mesh(this.assets.geo.torus1, midTrimMat);
    haloOuter.position.y = 2.05;
    haloOuter.scale.setScalar(1.38);
    haloOuter.rotation.x = Math.PI / 3;

    const haloInner = new THREE.Mesh(this.assets.geo.torus1, midGlowMat);
    haloInner.position.y = 2.05;
    haloInner.scale.setScalar(1.02);
    haloInner.rotation.y = Math.PI / 4;

    const vortexRing = new THREE.Mesh(
      new THREE.RingGeometry(this.isTriMode ? 0.95 : 0.72, this.isTriMode ? 1.82 : 1.45, 36),
      new THREE.MeshBasicMaterial({
        color: midPrimaryHex,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    vortexRing.rotation.x = -Math.PI / 2;
    vortexRing.position.y = 0.14;

    this.portalGroup.add(portalRing, portalCore, haloOuter, haloInner, vortexRing);
    this.portalGroup.userData.coreMesh = portalCore;
    this.portalGroup.userData.haloOuter = haloOuter;
    this.portalGroup.userData.haloInner = haloInner;
    this.portalGroup.userData.vortexRing = vortexRing;
    this.portalGroup.userData.coreBaseY = 2.05;

    const addCrystalPier = (px: number, pz: number, height: number) => {
      const pier = new THREE.Group();
      pier.position.set(px, 0, pz);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.78, 0.45, 8), midDarkStoneMat);
      foot.position.y = 0.22;
      foot.castShadow = true;
      const shaft = new THREE.Mesh(this.assets.geo.brick1, midStoneMat);
      shaft.scale.set(0.82, height, 0.82);
      shaft.position.y = 0.45 + height / 2;
      shaft.castShadow = true;
      const collar = new THREE.Mesh(this.assets.geo.brick1, midTrimMat);
      collar.scale.set(1.02, 0.22, 1.02);
      collar.position.y = 0.45 + height - 0.18;
      const glowStrip = new THREE.Mesh(this.assets.geo.brick1, midGlowMat);
      glowStrip.scale.set(0.24, height * 0.72, 0.9);
      glowStrip.position.y = 0.45 + height * 0.5;
      const spire = new THREE.Mesh(this.assets.geo.octa1, midCoreMat);
      spire.scale.set(0.32, 0.65, 0.32);
      spire.position.y = 0.45 + height + 0.58;
      // Warm rim brazier on the inner base
      const brazierCup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.22, 8), midDarkStoneMat);
      brazierCup.position.set(0, 1.15, pz < 0 ? 0.62 : -0.62);
      const flame = new THREE.Mesh(this.assets.geo.octa1, midCoreMat);
      flame.scale.set(0.16, 0.28, 0.16);
      flame.position.set(0, 1.42, pz < 0 ? 0.62 : -0.62);
      pier.add(foot, shaft, collar, glowStrip, spire, brazierCup, flame);
      this.portalGroup.add(pier);
    };

    if (!this.isTriMode) {
      addCrystalPier(0, -2.05, 3.1);
      addCrystalPier(0, 2.05, 3.1);
      // Curved-feel stepped archway bridge with keystone crest
      const archBeamL = new THREE.Mesh(this.assets.geo.brick1, midStoneMat);
      archBeamL.scale.set(0.92, 0.52, 2.2);
      archBeamL.position.set(0, 3.85, -1.1);
      archBeamL.rotation.x = -0.18;
      const archBeamR = new THREE.Mesh(this.assets.geo.brick1, midStoneMat);
      archBeamR.scale.set(0.92, 0.52, 2.2);
      archBeamR.position.set(0, 3.85, 1.1);
      archBeamR.rotation.x = 0.18;
      const keystone = new THREE.Mesh(this.assets.geo.octa1, midTrimMat);
      keystone.scale.set(0.62, 0.72, 0.62);
      keystone.position.set(0, 4.25, 0);
      const crownTrim = new THREE.Mesh(this.assets.geo.torus1, midGlowMat);
      crownTrim.scale.set(0.92, 0.92, 0.5);
      crownTrim.position.set(0, 4.25, 0);
      crownTrim.rotation.y = Math.PI / 2;
      this.portalGroup.add(archBeamL, archBeamR, keystone, crownTrim);
      // Flanking bridge entry lanterns for crisp Mid framing
      for (const lx of [-4.2, 4.2]) {
        for (const lz of [-2.85, 2.85]) {
          const post = new THREE.Mesh(this.assets.geo.cyl1, midDarkStoneMat);
          post.scale.set(0.14, 1.35, 0.14);
          post.position.set(lx, 0.68, lz);
          const lamp = new THREE.Mesh(this.assets.geo.octa1, midGlowMat);
          lamp.scale.set(0.2, 0.28, 0.2);
          lamp.position.set(lx, 1.48, lz);
          this.portalGroup.add(post, lamp);
        }
      }
    } else {
      for (const a of [Math.PI / 2, -Math.PI / 6, (-5 * Math.PI) / 6]) {
        addCrystalPier(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 3.25);
      }
      const crownRing = new THREE.Mesh(this.assets.geo.torus1, midStoneMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.scale.setScalar(2.6);
      crownRing.position.y = 3.92;
      const crownGlow = new THREE.Mesh(this.assets.geo.torus1, midGlowMat);
      crownGlow.rotation.x = Math.PI / 2;
      crownGlow.scale.setScalar(2.35);
      crownGlow.position.y = 3.96;
      const nexusGem = new THREE.Mesh(this.assets.geo.octa1, midCoreMat);
      nexusGem.scale.set(0.55, 0.9, 0.55);
      nexusGem.position.y = 4.65;
      this.portalGroup.add(crownRing, crownGlow, nexusGem);
    }

    // Soft translucent sky-beacon column rising from Mid center (zero obstruction!)
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.1, 7.5, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: midPrimaryHex,
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.y = 3.85;
    this.portalGroup.add(beacon);

    this.portalGroup.position.set(0, 0.05, 0);
    this.scene.add(this.portalGroup);

    // 9. Mother Trees & Solid Colliders
    const p1TreeX = this.to3DX(this.map.p1TreePos.x);
    const p1TreeZ = this.to3DZ(this.map.p1TreePos.y);
    this.p1TreeMesh = buildMotherTreeMesh(1, this.map.id, this.assets);
    this.p1TreeMesh.position.set(p1TreeX, 0, p1TreeZ);
    this.p1TreeMesh.scale.setScalar(1.38);
    this.scene.add(this.p1TreeMesh);

    const p2TreeX = this.to3DX(this.map.p2TreePos.x);
    const p2TreeZ = this.to3DZ(this.map.p2TreePos.y);
    this.p2TreeMesh = buildMotherTreeMesh(2, this.map.id, this.assets);
    this.p2TreeMesh.position.set(p2TreeX, 0, p2TreeZ);
    this.p2TreeMesh.scale.setScalar(1.38);
    this.scene.add(this.p2TreeMesh);

    this.arenaColliders = [
      { kind: 'circle', x: p1TreeX, z: p1TreeZ, radius: 2.5, label: 'P1 Mother Tree' },
      { kind: 'circle', x: p2TreeX, z: p2TreeZ, radius: 2.5, label: 'P2 Mother Tree' },
    ];

    if (this.isTriMode) {
      const p3Pos = this.getTreePos(3);
      const p3TreeX = this.to3DX(p3Pos.x);
      const p3TreeZ = this.to3DZ(p3Pos.y);
      this.p3TreeMesh = buildMotherTreeMesh(3, this.map.id, this.assets);
      this.p3TreeMesh.position.set(p3TreeX, 0, p3TreeZ);
      this.p3TreeMesh.scale.setScalar(1.38);
      this.scene.add(this.p3TreeMesh);

      this.arenaColliders.push(
        { kind: 'circle', x: p3TreeX, z: p3TreeZ, radius: 2.5, label: 'P3 Mother Tree' },
        { kind: 'circle', x: 0, z: 0, radius: 2.9, label: 'Tri-Nexus Core' }
      );
    } else {
      this.arenaColliders.push(
        { kind: 'circle', x: 0, z: -2.05, radius: 0.85, label: 'Hive Rift North Pier' },
        { kind: 'circle', x: 0, z: 2.05, radius: 0.85, label: 'Hive Rift South Pier' }
      );
    }
  }

  private buildHeroAndPet() {
    this.heroMesh = buildHeroMesh(this.p1Hero, this.assets);
    this.heroMesh.position.copy(this.heroPos);
    this.heroMesh.rotation.y = this.heroYaw;
    this.scene.add(this.heroMesh);

    this.heroPetMesh = buildPetMesh(this.p1Pet, this.assets);
    this.heroPetMesh.position.set(this.heroPos.x - 1.2, 0, this.heroPos.z + 1.0);
    this.scene.add(this.heroPetMesh);

    // JM Time-Stop Clockwork Ground Ring VFX mesh (hidden until activated)
    const domeGeo = new THREE.RingGeometry(0.9, 1.0, 48);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.timeStopDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.timeStopDomeMesh.rotation.x = -Math.PI / 2;
    this.timeStopDomeMesh.position.set(this.heroPos.x * 0.7, 0.14, this.heroPos.z * 0.7);
    this.timeStopDomeMesh.scale.setScalar(24.0);
    this.timeStopDomeMesh.visible = false;
    this.scene.add(this.timeStopDomeMesh);

    if (this.isOnlineAny || this.config.mode === 'ai' || this.isTriMode) {
      this.remoteHeroMesh = buildHeroMesh(this.p2Hero, this.assets);
      this.remoteHeroMesh.position.copy(this.remoteHeroPos);
      this.remoteHeroMesh.rotation.y = this.remoteHeroYaw;
      this.scene.add(this.remoteHeroMesh);

      this.remotePetMesh = buildPetMesh(this.p2Pet, this.assets);
      this.remotePetMesh.position.set(this.remoteHeroPos.x + 1.2, 0, this.remoteHeroPos.z + 1.0);
      this.scene.add(this.remotePetMesh);

      this.remoteTimeStopDomeMesh = new THREE.Mesh(domeGeo, domeMat);
      this.remoteTimeStopDomeMesh.rotation.x = -Math.PI / 2;
      this.remoteTimeStopDomeMesh.position.set(this.remoteHeroPos.x * 0.7, 0.14, this.remoteHeroPos.z * 0.7);
      this.remoteTimeStopDomeMesh.scale.setScalar(24.0);
      this.remoteTimeStopDomeMesh.visible = false;
      this.scene.add(this.remoteTimeStopDomeMesh);
    }

    if (this.isTriMode) {
      this.p3HeroMesh = buildHeroMesh(this.p3Hero, this.assets);
      this.p3HeroMesh.position.copy(this.p3HeroPos);
      this.p3HeroMesh.rotation.y = this.p3HeroYaw;
      this.scene.add(this.p3HeroMesh);

      this.p3PetMesh = buildPetMesh(this.p3Pet, this.assets);
      this.p3PetMesh.position.set(this.p3HeroPos.x + 1.2, 0, this.p3HeroPos.z - 1.0);
      this.scene.add(this.p3PetMesh);

      this.p3TimeStopDomeMesh = new THREE.Mesh(domeGeo, domeMat);
      this.p3TimeStopDomeMesh.rotation.x = -Math.PI / 2;
      this.p3TimeStopDomeMesh.position.set(this.p3HeroPos.x * 0.7, 0.14, this.p3HeroPos.z * 0.7);
      this.p3TimeStopDomeMesh.scale.setScalar(24.0);
      this.p3TimeStopDomeMesh.visible = false;
      this.scene.add(this.p3TimeStopDomeMesh);
    }
  }

  private buildPreviewAndInspectRings() {
    this.previewGroup = new THREE.Group();
    this.previewValidMesh = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.validRing);
    this.previewValidMesh.rotation.x = -Math.PI / 2;
    this.previewValidMesh.position.y = 0.08;
    this.previewValidMesh.scale.setScalar(0.65);

    this.previewRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.previewRangeFill.rotation.x = -Math.PI / 2;
    this.previewRangeFill.position.y = 0.06;

    this.previewRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.previewRangeBorder.rotation.x = -Math.PI / 2;
    this.previewRangeBorder.position.y = 0.07;

    this.previewGroup.add(this.previewValidMesh, this.previewRangeFill, this.previewRangeBorder);
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);

    this.inspectRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.inspectRangeFill.rotation.x = -Math.PI / 2;
    this.inspectRangeFill.position.y = 0.05;
    this.inspectRangeFill.visible = false;
    this.scene.add(this.inspectRangeFill);

    this.inspectRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.inspectRangeBorder.rotation.x = -Math.PI / 2;
    this.inspectRangeBorder.position.y = 0.06;
    this.inspectRangeBorder.visible = false;
    this.scene.add(this.inspectRangeBorder);
  }

  private initPools() {
    for (let i = 0; i < 64; i++) {
      const rig = createCompositeProjectileRig(this.assets);
      this.scene.add(rig.group);
      this.projectiles.push({
        active: false,
        owner: 1,
        x: 0,
        y: 0,
        zHeight: 0.6,
        vx: 0,
        vy: 0,
        vz: 0,
        targetBugId: null,
        targetX: 0,
        targetY: 0,
        damage: 0,
        splashRadius: 0,
        slowAmount: 0,
        slowDurationSec: 0,
        weakAmount: 0,
        weakDurationSec: 0,
        burnDps: 0,
        burnDurationSec: 0,
        hitsLayers: ['ground'],
        color: '#86EFAC',
        isCrit: false,
        kind: 'direct',
        life: 0,
        lobDuration: 0.45,
        lobProgress: 0,
        lobStartX: 0,
        lobStartY: 0,
        trailAccum: 0,
        rig,
      });
    }

    for (let i = 0; i < 180; i++) {
      const m = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#FBBF24', { emissive: 0.6 }));
      m.visible = false;
      this.scene.add(m);
      this.particles.push({
        active: false,
        x3: 0,
        y3: 0,
        z3: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0.14,
        mesh: m,
      });
    }

    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.sonarRing.clone());
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.shockwaves.push({ active: false, life: 0, maxLife: 0.5, maxRadius3: 3, mesh: m });
    }

    // Pooled additive-feel cylindrical beams (railgun, prism, tesla, orbital sun/yggdrasil, heal rays)
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.assets.geo.beamCyl, mat);
      m.visible = false;
      this.scene.add(m);
      this.beams.push({ active: false, mesh: m, mat, life: 0, maxLife: 0.25, baseRadius: 0.12 });
    }

    // Pooled 3D Directional Muzzle Flash Starbursts
    for (let i = 0; i < 28; i++) {
      const mf = createMuzzleFlashRig(this.assets);
      this.scene.add(mf.group);
      this.muzzleFlashes.push(mf);
    }

    // Pooled 3D Dimensional Rift Portals for Summoner & Boss Lane Entrances
    for (let i = 0; i < 16; i++) {
      const rp = createRiftPortalRig(this.assets);
      this.scene.add(rp.group);
      this.riftPortals.push(rp);
    }

    // Pooled 3D Elemental Bug Status Auras (Slow frost shards, Weak runes, Burn embers)
    for (let i = 0; i < 64; i++) {
      const sa = createBugStatusAuraRig(this.assets);
      this.scene.add(sa.group);
      this.bugStatusAuras.push(sa);
    }

    // Pooled continuous Support Tether beams (linked from Support towers to allies/bugs)
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.assets.geo.beamCyl, mat);
      m.visible = false;
      this.scene.add(m);
      this.supportTethers.push({ mesh: m, mat });
    }

    // Pooled Special Action VFX (Root Spikes #13, Void Chomp Jaws #16, Tectonic Boulder #17, Flame Cone #14)
    const spikeMat = getToyMaterial('#22C55E', { emissive: 0.65, roughness: 0.24 });
    const barkSpikeMat = getToyMaterial('#451A03', { roughness: 0.55 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const offsets: [number, number, number, number, number][] = [
        [0, 0.72, 0, 0.44, 1.45],
        [0.46, 0.46, 0.34, 0.3, 1.02],
        [-0.44, 0.46, -0.34, 0.3, 1.02],
        [0.38, 0.42, -0.4, 0.28, 0.94],
        [-0.38, 0.42, 0.4, 0.28, 0.94],
        [0.62, 0.32, 0, 0.24, 0.78],
        [-0.62, 0.32, 0, 0.24, 0.78],
      ];
      offsets.forEach(([ox, oy, oz, r, h], idx) => {
        const cone = new THREE.Mesh(this.assets.geo.cone1, idx % 2 === 0 ? spikeMat : barkSpikeMat);
        cone.position.set(ox, oy, oz);
        cone.scale.set(r, h, r);
        cone.rotation.z = ox === 0 ? 0 : ox > 0 ? -0.18 : 0.18;
        g.add(cone);
      });
      g.visible = false;
      this.scene.add(g);
      this.actionFx.push({
        active: false,
        kind: 'spikes',
        group: g,
        life: 0,
        maxLife: 0.42,
        x3: 0,
        y3: 0,
        z3: 0,
        dirX: 1,
        dirZ: 0,
      });
    }

    const chompMat = getToyMaterial('#9333EA', { emissive: 0.75, roughness: 0.22 });
    const toothMat = getToyMaterial('#F3E8FF', { emissive: 1.05, roughness: 0.12 });
    const voidRingMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const topJaw = new THREE.Group();
      const botJaw = new THREE.Group();
      const tMesh = new THREE.Mesh(this.assets.geo.brick1, chompMat);
      tMesh.scale.set(1.08, 0.26, 1.08);
      tMesh.position.set(0, 0.48, 0);
      topJaw.add(tMesh);
      const bMesh = new THREE.Mesh(this.assets.geo.brick1, chompMat);
      bMesh.scale.set(1.08, 0.26, 1.08);
      bMesh.position.set(0, -0.48, 0);
      botJaw.add(bMesh);
      for (const tz of [-0.36, 0, 0.36]) {
        const tt = new THREE.Mesh(this.assets.geo.cone1, toothMat);
        tt.scale.set(0.16, 0.28, 0.16);
        tt.rotation.x = Math.PI;
        tt.position.set(0.38, 0.24, tz);
        topJaw.add(tt);
        const bt = new THREE.Mesh(this.assets.geo.cone1, toothMat);
        bt.scale.set(0.16, 0.28, 0.16);
        bt.position.set(0.38, -0.24, tz);
        botJaw.add(bt);
      }
      const voidRing = new THREE.Mesh(this.assets.geo.torus1, voidRingMat);
      voidRing.rotation.y = Math.PI / 2;
      voidRing.scale.setScalar(1.25);
      g.add(topJaw, botJaw, voidRing);
      g.userData.topJaw = topJaw;
      g.userData.botJaw = botJaw;
      g.userData.voidRing = voidRing;
      g.visible = false;
      this.scene.add(g);
      this.actionFx.push({
        active: false,
        kind: 'chomp',
        group: g,
        life: 0,
        maxLife: 0.36,
        x3: 0,
        y3: 0,
        z3: 0,
        dirX: 1,
        dirZ: 0,
      });
    }

    const boulderMat = getToyMaterial('#F59E0B', { emissive: 0.55, roughness: 0.4 });
    const boulderCore = getToyMaterial('#FEF08A', { emissive: 1.05, roughness: 0.16 });
    const magmaShell = getToyMaterial('#EA580C', { emissive: 0.85, roughness: 0.25 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(this.assets.geo.brick1, boulderMat);
      rock.scale.set(1.12, 1.12, 1.12);
      const crack = new THREE.Mesh(this.assets.geo.octa1, boulderCore);
      crack.scale.set(0.76, 1.24, 0.76);
      const corona = new THREE.Mesh(this.assets.geo.torus1, magmaShell);
      corona.rotation.x = Math.PI / 2;
      corona.scale.setScalar(1.25);
      g.add(rock, crack, corona);
      g.visible = false;
      this.scene.add(g);
      this.actionFx.push({
        active: false,
        kind: 'boulder',
        group: g,
        life: 0,
        maxLife: 0.3,
        x3: 0,
        y3: 0,
        z3: 0,
        dirX: 1,
        dirZ: 0,
      });
    }

    const flameOuterMat = getToyMaterial('#EF4444', { emissive: 0.85, roughness: 0.24 });
    const flameMat = getToyMaterial('#F97316', { emissive: 0.98, roughness: 0.18 });
    const flameCoreMat = getToyMaterial('#FEF08A', { emissive: 1.15, roughness: 0.1 });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const rim = new THREE.Mesh(this.assets.geo.cone1, flameOuterMat);
      rim.rotation.z = -Math.PI / 2;
      rim.position.set(1.08, 0, 0);
      rim.scale.set(1.15, 2.25, 1.15);
      const outer = new THREE.Mesh(this.assets.geo.cone1, flameMat);
      outer.rotation.z = -Math.PI / 2;
      outer.position.set(0.95, 0, 0);
      outer.scale.set(0.88, 1.85, 0.88);
      const inner = new THREE.Mesh(this.assets.geo.cone1, flameCoreMat);
      inner.rotation.z = -Math.PI / 2;
      inner.position.set(0.75, 0, 0);
      inner.scale.set(0.48, 1.35, 0.48);
      g.add(rim, outer, inner);
      g.visible = false;
      this.scene.add(g);
      this.actionFx.push({
        active: false,
        kind: 'flame',
        group: g,
        life: 0,
        maxLife: 0.28,
        x3: 0,
        y3: 0,
        z3: 0,
        dirX: 1,
        dirZ: 0,
      });
    }
  }

  // === CAMERA & CUTSCENES ===
  private startCutscene(
    kind: NonNullable<CutsceneHudState['kind']>,
    duration: number,
    title: string,
    subtitle: string,
    accentColor: string
  ) {
    this.cutsceneKind = kind;
    this.cutsceneDuration = duration;
    this.cutsceneTimer = duration;
    this.cutsceneTitle = title;
    this.cutsceneSubtitle = subtitle;
    this.cutsceneAccent = accentColor;
    this.emitHud();
  }

  public skipCutscene() {
    if (!this.cutsceneKind) return;
    this.cutsceneKind = null;
    this.cutsceneTimer = 0;
    this.emitHud();
  }

  private getTargetCameraPose(aspect: number): {
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
    fov: number;
  } {
    // Cutscene Camera Overrides
    if (this.cutsceneKind === 'intro' && this.cutsceneDuration > 0) {
      const p = 1 - Math.max(0, this.cutsceneTimer) / this.cutsceneDuration;
      if (p < 0.45) {
        const t = p / 0.45;
        this._camTargetPos.set(THREE.MathUtils.lerp(24, 3, t), 11.5, THREE.MathUtils.lerp(13, 15, t));
        this._camTargetLook.set(THREE.MathUtils.lerp(20, 0, t), 1.6, 0);
        return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 48 };
      }
      const t = (p - 0.45) / 0.55;
      this._camTargetPos.set(
        THREE.MathUtils.lerp(3, this.heroPos.x - 9.0, t),
        THREE.MathUtils.lerp(11.5, 6.2, t),
        THREE.MathUtils.lerp(15, this.heroPos.z + 5.2, t)
      );
      this._camTargetLook.set(
        THREE.MathUtils.lerp(0, this.heroPos.x, t),
        1.55,
        THREE.MathUtils.lerp(0, this.heroPos.z, t)
      );
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 53 };
    }

    if (this.cutsceneKind === 'boss' && this.cutsceneDuration > 0) {
      const p = 1 - Math.max(0, this.cutsceneTimer) / this.cutsceneDuration;
      const sway = Math.sin(p * Math.PI) * 5.2;
      this._camTargetPos.set(-8.5, 10.5 - p * 1.6, 13.5 - sway);
      this._camTargetLook.set(0, 2.2, 0);
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 46 };
    }

    if (this.winner) {
      const winPos = this.getTreePos(this.winner);
      const a = this.matchTime * 0.8;
      this._camTargetPos.set(
        this.to3DX(winPos.x) + Math.cos(a) * 15.0,
        8.5,
        this.to3DZ(winPos.y) + Math.sin(a) * 15.0
      );
      this._camTargetLook.set(this.to3DX(winPos.x), 2.0, this.to3DZ(winPos.y));
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 46 };
    }

    if (this.cameraMode === 'roblox_3p') {
      const distBoost = aspect > 1.7 ? 1.0 : 0;
      const dist = this.robloxDist + distBoost;
      const pose = computeCenteredOrbitCamera(
        this.heroPos.x,
        this.heroPos.y + 1.55,
        this.heroPos.z,
        this.robloxYaw,
        this.robloxPitch,
        dist,
        0.9
      );
      let camY = pose.camY;
      const p1tx = this.to3DX(this.map.p1TreePos.x);
      const p1tz = this.to3DZ(this.map.p1TreePos.y);
      const p2tx = this.to3DX(this.map.p2TreePos.x);
      const p2tz = this.to3DZ(this.map.p2TreePos.y);
      const d1 = Math.hypot(pose.camX - p1tx, pose.camZ - p1tz);
      const d2 = Math.hypot(pose.camX - p2tx, pose.camZ - p2tz);
      let minTreeDist = Math.min(d1, d2);
      if (this.isTriMode) {
        const p3pos = this.getTreePos(3);
        const d3 = Math.hypot(pose.camX - this.to3DX(p3pos.x), pose.camZ - this.to3DZ(p3pos.y));
        minTreeDist = Math.min(minTreeDist, d3);
      }
      if (minTreeDist < 7.8) {
        const blend = 1 - Math.max(0, Math.min(1, (minTreeDist - 3.2) / 4.6));
        camY = Math.max(camY, THREE.MathUtils.lerp(camY, 7.8, blend));
      }
      this._camTargetPos.set(pose.camX, camY, pose.camZ);
      this._camTargetLook.set(pose.lookX, pose.lookY, pose.lookZ);
      return {
        pos: this._camTargetPos,
        lookAt: this._camTargetLook,
        fov: aspect < 1 ? 62 : 58,
      };
    }

    const aspectScale = aspect < 1.65 ? 1.65 / Math.max(0.85, aspect) : 1.0;
    if (this.cameraMode === 'top_2d') {
      if (this.isTriMode) {
        this._camTargetPos.set(0, 114 * aspectScale, 22 * aspectScale);
        this._camTargetLook.set(0, 0, 0);
        return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 44 };
      }
      this._camTargetPos.set(0, 94 * aspectScale, 16 * aspectScale);
      this._camTargetLook.set(0, 0, 0);
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 40 };
    }
    if (this.isTriMode) {
      this._camTargetPos.set(0, 78 * aspectScale, 66 * aspectScale);
      this._camTargetLook.set(0, 0, 1.2);
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 45 };
    }
    this._camTargetPos.set(0, 62 * aspectScale, 50 * aspectScale);
    this._camTargetLook.set(0, 0, 0.6);
    return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 43 };
  }

  private applyImmediateCameraPose(aspect: number) {
    const target = this.getTargetCameraPose(aspect);
    this.currentCamPos.copy(target.pos);
    this.currentLookAt.copy(target.lookAt);
    this.currentFov = target.fov;
    this.camera.position.copy(this.currentCamPos);
    this.camera.fov = this.currentFov;
    this.camera.lookAt(this.currentLookAt);
    this.camera.updateProjectionMatrix();
  }

  // === PUBLIC CONTROLS ===
  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (this.paused) this.render();
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number) {
    if (this.cameraMode !== 'roblox_3p') return;
    this.robloxYaw += deltaYaw;
    this.robloxPitch = THREE.MathUtils.clamp(this.robloxPitch + deltaPitch, 0.14, 1.16);
  }

  public setShiftLockActive(active: boolean) {
    this.shiftLockActive = active;
  }

  public zoomCamera(delta: number) {
    if (this.cameraMode !== 'roblox_3p') return;
    this.robloxDist = THREE.MathUtils.clamp(this.robloxDist + delta, 6.5, 28.0);
  }

  public getHeroPose() {
    return {
      x: this.heroPos.x,
      y: this.heroPos.y,
      z: this.heroPos.z,
      yaw: this.heroYaw,
      camX: this.camera.position.x,
      camZ: this.camera.position.z,
      lookX: this.currentLookAt.x,
      lookZ: this.currentLookAt.z,
      dist: this.robloxDist,
    };
  }

  public setKeyHeld(code: string, held: boolean) {
    if (held) this.keysHeld.add(code);
    else this.keysHeld.delete(code);
  }

  public clearAllHeldInputs() {
    this.keysHeld.clear();
    this.moveVec.x = 0;
    this.moveVec.y = 0;
    this.heroVx = 0;
    this.heroVz = 0;
  }

  public setTouchMoveVector(x: number, y: number) {
    this.moveVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveVec.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public triggerJump() {
    if (this.paused || this.winner || !this.heroGrounded) return;
    this.heroVelY = 7.4;
    this.heroGrounded = false;
    this.heroJumpSquash = 0.25;
    soundEngine.playJump();
  }

  public triggerHeroAbility(): boolean {
    if (this.paused || this.winner || !this.p1Alive || this.heroAbilityCd > 0) return false;
    this.heroAbilityCd = this.p1Hero.activeCooldownSec;
    this.heroAbilityActiveLeft = this.p1Hero.activeDurationSec;
    this.abilityBannerTimer = 2.2;
    soundEngine.playHeroAbility(this.p1Hero.id);
    this.triggerShake(0.45);
    this.hitstopTimer = 0.05;

    this.spawnBurst(this.heroPos.x, 1.4, this.heroPos.z, this.p1Hero.accentColor, 20);
    this.spawnShockwave(this.heroPos.x, this.heroPos.z, 4.2, this.p1Hero.primaryColor);
    this.addFloatingText(
      this.heroPos.x,
      2.6,
      this.heroPos.z,
      `${this.p1Hero.activeSkillName.toUpperCase()}!`,
      this.p1Hero.accentColor,
      true
    );

    if (this.p1Hero.id === 'jm') {
      // Time Stop: flash clockwork rings across P1 lane
      this.timeStopDomeMesh.visible = true;
      for (const b of this.bugs) {
        if (b.targetOwner === 1 && b.hp > 0) {
          this.spawnShockwave(this.to3DX(b.x), this.to3DZ(b.y), 1.2, '#38BDF8');
        }
      }
    } else if (this.p1Hero.id === 'raizel') {
      // Overdrive: burst every P1 Plant Defender
      for (const t of this.towers) {
        if (t.owner === 1 && UNIT_MAP[t.unitId]?.category === 'plant') {
          this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.5, '#F97316');
          this.spawnBurst(this.to3DX(t.x), 0.9, this.to3DZ(t.y), '#FDE047', 6);
        }
      }
    } else if (this.p1Hero.id === 'mikmik') {
      // Swarm Boost: instant bonus wave from ALL P1 summoners + buff existing P1 bugs
      for (const t of this.towers) {
        if (t.owner === 1) {
          const u = UNIT_MAP[t.unitId];
          if (u?.category === 'summoner') {
            this.spawnBugFromUnit(1, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
            this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.4, '#A855F7');
          }
        }
      }
      for (const b of this.bugs) {
        if (b.owner === 1 && b.hp > 0) {
          b.hp = Math.round(b.hp * 1.35);
          b.maxHp = Math.max(b.maxHp, b.hp);
          this.spawnBurst(this.to3DX(b.x), 0.6, this.to3DZ(b.y), '#FDE047', 6);
        }
      }
    }

    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'ability',
        unitId: 0,
        clientTowerId: '',
        x: 0,
        y: 0,
        priority: 'FIRST',
      });
    }

    this.emitHud();
    return true;
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.clearAllHeldInputs();
      soundEngine.setMusicScene('silent');
    } else {
      this.lastTs = performance.now();
      this.syncMusicToMatch();
    }
  }

  private syncMusicToMatch() {
    if (this.activeBossName) {
      soundEngine.setMusicScene('boss');
      return;
    }
    const phase = getGamePhaseInfo(this.matchTime).phase;
    soundEngine.setMusicScene(
      phase === 'sprout' ? 'early' : phase === 'bloom' ? 'mid' : 'late'
    );
  }

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(200, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;
    if (this.paused) this.render();
  }

  public screenToWorld2D(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndcVec, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._hitPoint);
    if (!hit) return null;
    return this.from3D(hit.x, hit.z);
  }

  // === SANDBOX HELPERS ===
  public setSandboxPlacementSide(side: 1 | 2) {
    this.sandboxPlacementSide = side;
  }

  public getSandboxPlacementSide(): 1 | 2 {
    return this.sandboxPlacementSide;
  }

  public sandboxAddDew(amount = 50000) {
    this.p1Dew += amount;
    this.p2Dew += amount;
    if (this.isTriMode) this.p3Dew += amount;
    soundEngine.playDewdropChime();
    this.addFloatingText(this.heroPos.x, 2.2, this.heroPos.z, `+${amount.toLocaleString()} DEW`, '#38BDF8', true);
    this.emitHud();
  }

  public sandboxClearAll() {
    for (const t of this.towers) this.scene.remove(t.mesh);
    this.towers = [];
    this.autoUpgradeIds.clear();
    for (const b of this.bugs) this.scene.remove(b.mesh);
    this.bugs = [];
    for (const pd of this.puddles) this.scene.remove(pd.mesh);
    this.puddles = [];
    for (const bm of this.beams) {
      bm.active = false;
      bm.mesh.visible = false;
    }
    for (const st of this.supportTethers) {
      st.mesh.visible = false;
    }
    for (const fx of this.actionFx) {
      fx.active = false;
      fx.group.visible = false;
    }
    for (const pr of this.projectiles) {
      pr.active = false;
      pr.rig.group.visible = false;
    }
    for (const mf of this.muzzleFlashes) {
      mf.active = false;
      mf.group.visible = false;
    }
    for (const rp of this.riftPortals) {
      rp.active = false;
      rp.group.visible = false;
    }
    for (const sa of this.bugStatusAuras) {
      sa.group.visible = false;
    }
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
  }

  private getOrCreatePreviewMesh(unit: UnitDef): THREE.Group {
    let g = this.previewMeshCache.get(unit.id);
    if (!g) {
      g = buildTowerMesh(unit, 1, 1, this.assets, null);
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          m.material = this.previewGhostValidMat;
        }
      });
      g.visible = false;
      this.previewGroup.add(g);
      this.previewMeshCache.set(unit.id, g);
    }
    return g;
  }

  private updatePreviewAtWorldPoint(unitId: number, wx: number, wy: number) {
    const unit = UNIT_MAP[unitId];
    if (!unit) {
      this.clearPreview();
      return;
    }
    const placeOwner: PlayerOwner = this.isSandbox ? (wx >= this.map.worldWidth / 2 ? 2 : 1) : 1;
    const ownerTowers = this.towers.filter((t) => t.owner === placeOwner);
    const posCheck = this.isTriMode
      ? isValidTriTurfPosition(this.map.id, placeOwner, wx, wy, ownerTowers, this.isSandbox, unit.id)
      : isValidTurfPosition(
          this.map.id,
          placeOwner === 2 ? 2 : 1,
          wx,
          wy,
          ownerTowers,
          this.isSandbox,
          unit.id
        );
    const counts = this.getTowerCounts(placeOwner);
    const sameCount = ownerTowers.filter((t) => t.unitId === unit.id).length;
    const capCheck = canPlaceUnitWithCaps(counts, unit, sameCount, this.matchTime, this.isSandbox);
    const cost = this.isSandbox ? 0 : computeTowerPlacementCost(unit.cost, sameCount);
    const canAfford = this.isSandbox || this.p1Dew >= cost;
    const cdLeft = this.isSandbox ? 0 : this.cooldownsP1[unit.id] || 0;
    const valid = posCheck.valid && capCheck.allowed && canAfford && cdLeft <= 0;
    const reason = !posCheck.valid
      ? posCheck.reason
      : !capCheck.allowed
      ? capCheck.reason
      : !canAfford
      ? `Need ${cost.toLocaleString()} Dew`
      : cdLeft > 0
      ? `Cooldown ${cdLeft.toFixed(1)}s`
      : undefined;

    if (this.previewActiveUnitId !== unit.id) {
      if (this.previewActiveUnitId !== null) {
        const oldGhost = this.previewMeshCache.get(this.previewActiveUnitId);
        if (oldGhost) oldGhost.visible = false;
      }
      this.previewActiveUnitId = unit.id;
      this.previewActiveValid = null;
    }

    const ghost = this.getOrCreatePreviewMesh(unit);
    ghost.visible = true;
    ghost.rotation.y = this.getTowerFacingYaw(placeOwner, wx, wy);
    if (this.previewActiveValid !== valid) {
      this.previewActiveValid = valid;
      const mat = valid ? this.previewGhostValidMat : this.previewGhostInvalidMat;
      ghost.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).material = mat;
        }
      });
    }

    this.ghostPos2D = { x: wx, y: wy };
    this.ghostState = { unitId: unit.id, valid, reason, cost, canAfford };
    this.previewGroup.visible = true;
    this.previewGroup.position.set(this.to3DX(wx), 0, this.to3DZ(wy));
    this.previewValidMesh.material = valid ? this.assets.mat.validRing : this.assets.mat.invalidRing;
    this.previewValidMesh.scale.setScalar(getUnitFootprintRadius(unit.id) * WORLD_SCALE * 1.15);

    const auraR = unit.auraRadius || unit.range || 0;
    const showRange = (unit.category === 'plant' || unit.category === 'support') && auraR > 0;
    this.previewRangeFill.visible = showRange;
    this.previewRangeBorder.visible = showRange;
    if (showRange && auraR > 0) {
      const rangeBonus =
        unit.category === 'plant' ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
      const r3 = auraR * WORLD_RANGE_SCALE * rangeBonus * WORLD_SCALE;
      this.previewRangeFill.scale.setScalar(r3);
      this.previewRangeBorder.scale.setScalar(r3);
    }
  }

  public previewPlacement(unitId: number | null, clientX: number | null, clientY: number | null) {
    if (!unitId || clientX === null || clientY === null || this.winner || (!this.isSandbox && !this.p1Alive)) {
      this.clearPreview();
      return;
    }
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) {
      this.previewGroup.visible = false;
      return;
    }
    this.updatePreviewAtWorldPoint(unitId, pt.x, pt.y);
  }

  public previewUnitAtDefaultSpot(unitId: number) {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return;
    const unit = UNIT_MAP[unitId];
    if (!unit) return;
    const placeOwner: PlayerOwner = this.isSandbox ? this.sandboxPlacementSide : 1;
    const ownerTowers = this.towers.filter((t) => t.owner === placeOwner);
    const h2 = this.from3D(this.heroPos.x, this.heroPos.z);
    const fwdX = Math.sin(this.heroYaw) * 52;
    const fwdY = Math.cos(this.heroYaw) * 52;
    const candidates: [number, number][] = [
      [h2.x + fwdX, h2.y + fwdY],
      [h2.x, h2.y + 42],
      [h2.x, h2.y - 42],
      [h2.x + 42, h2.y],
      [h2.x - 42, h2.y],
      [this.map.fertileZones[0]?.x ?? h2.x, this.map.fertileZones[0]?.y ?? h2.y],
    ];
    let chosen: { x: number; y: number } = { x: h2.x + fwdX, y: h2.y + fwdY };
    for (const [cx, cy] of candidates) {
      const check = this.isTriMode
        ? isValidTriTurfPosition(this.map.id, placeOwner, cx, cy, ownerTowers, this.isSandbox, unit.id)
        : isValidTurfPosition(
            this.map.id,
            placeOwner === 2 ? 2 : 1,
            cx,
            cy,
            ownerTowers,
            this.isSandbox,
            unit.id
          );
      if (check.valid) {
        chosen = { x: cx, y: cy };
        break;
      }
    }
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.updatePreviewAtWorldPoint(unitId, chosen.x, chosen.y);
    this.emitHud();
  }

  public moveGhostAtScreenPoint(unitId: number, clientX: number, clientY: number): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return false;
    this.updatePreviewAtWorldPoint(unitId, pt.x, pt.y);
    this.emitHud();
    return true;
  }

  public confirmGhostPlacement(): { ok: boolean; reason?: string } {
    if (!this.ghostState || !this.ghostPos2D) {
      return { ok: false, reason: 'Tap the garden first to position your unit' };
    }
    const placeOwner: PlayerOwner = this.isSandbox
      ? this.ghostPos2D.x >= this.map.worldWidth / 2
        ? 2
        : 1
      : 1;
    const res = this.tryPlaceUnit(placeOwner, this.ghostState.unitId, this.ghostPos2D.x, this.ghostPos2D.y);
    if (res.ok) {
      this.clearPreview();
    }
    return res;
  }

  public clearPreview() {
    const hadGhost = Boolean(this.ghostState || this.previewGroup.visible);
    this.previewGroup.visible = false;
    this.ghostPos2D = null;
    this.ghostState = null;
    if (hadGhost) this.emitHud();
  }

  public placeUnitNearHero(unitId: number): { ok: boolean; reason?: string } {
    if (!this.isSandbox && !this.p1Alive) {
      return { ok: false, reason: 'Your Mother Tree has fallen' };
    }
    const h2 = this.from3D(this.heroPos.x, this.heroPos.z);
    const placeOwner: PlayerOwner = this.isSandbox ? this.sandboxPlacementSide : 1;
    const fwdX = Math.sin(this.heroYaw) * 62;
    const fwdY = Math.cos(this.heroYaw) * 62;
    const offsets: [number, number][] = [
      [fwdX, fwdY],
      [0, 56],
      [0, -56],
      [56, 0],
      [-56, 0],
      [50, 50],
      [-50, -50],
    ];
    let lastReason = 'No valid turf near hero';
    for (const [ox, oy] of offsets) {
      const res = this.tryPlaceUnit(placeOwner, unitId, h2.x + ox, h2.y + oy);
      if (res.ok) return res;
      if (res.reason) lastReason = res.reason;
    }
    return { ok: false, reason: lastReason };
  }

  public handleTapAtScreenPoint(
    clientX: number,
    clientY: number,
    selectedUnitId: number | null
  ): { action: 'placed' | 'inspected' | 'cleared' | 'blocked'; message?: string } {
    if (this.winner) return { action: 'blocked' };
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { action: 'blocked' };

    let nearest: PlacedTower | null = null;
    let minD = Infinity;
    for (const t of this.towers) {
      if (!this.isSandbox && t.owner !== 1) continue;
      const hitRadius = getUnitFootprintRadius(t.unitId) * 1.15;
      const d = Math.hypot(t.x - pt.x, t.y - pt.y);
      if (d <= hitRadius && d < minD) {
        minD = d;
        nearest = t;
      }
    }
    if (nearest && !selectedUnitId) {
      this.selectedTowerId = nearest.id;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'inspected' };
    }

    if (selectedUnitId) {
      if (!this.isSandbox && !this.p1Alive) {
        return { action: 'blocked', message: 'Your Mother Tree has fallen!' };
      }
      if (nearest) {
        this.selectedTowerId = nearest.id;
        this.syncInspectRing();
        this.emitHud();
        return { action: 'inspected' };
      }
      const placeOwner: PlayerOwner = this.isSandbox ? (pt.x >= this.map.worldWidth / 2 ? 2 : 1) : 1;
      const res = this.tryPlaceUnit(placeOwner, selectedUnitId, pt.x, pt.y);
      if (res.ok) {
        this.selectedTowerId = null;
        this.syncInspectRing();
        this.clearPreview();
        return { action: 'placed' };
      }
      this.selectedTowerId = null;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'blocked', message: res.reason };
    }

    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
    return { action: 'cleared' };
  }

  public tryPlaceAtScreenPoint(
    owner: PlayerOwner,
    unitId: number,
    clientX: number,
    clientY: number
  ): { ok: boolean; reason?: string } {
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { ok: false, reason: 'Off arena turf' };
    const resolvedOwner: PlayerOwner = this.isSandbox ? (pt.x >= this.map.worldWidth / 2 ? 2 : 1) : owner;
    return this.tryPlaceUnit(resolvedOwner, unitId, pt.x, pt.y);
  }

  public tryPlaceUnit(
    owner: PlayerOwner,
    unitId: number,
    x: number,
    y: number,
    isRemoteReplay = false
  ): { ok: boolean; towerId?: string; reason?: string } {
    if (this.winner) return { ok: false, reason: 'Match finished' };
    const unit = UNIT_MAP[unitId];
    if (!unit) return { ok: false, reason: 'Unknown unit' };

    const effectiveOwner: PlayerOwner = this.isSandbox ? (x >= this.map.worldWidth / 2 ? 2 : 1) : owner;
    if (!isRemoteReplay && !this.isSandbox && !this.isOwnerAlive(effectiveOwner)) {
      return { ok: false, reason: 'Territory eliminated' };
    }

    const cds =
      effectiveOwner === 1 ? this.cooldownsP1 : effectiveOwner === 2 ? this.cooldownsP2 : this.cooldownsP3;
    if (!isRemoteReplay && !this.isSandbox && (cds[unitId] || 0) > 0) {
      return { ok: false, reason: 'Unit cooling down' };
    }

    const ownerTowers = this.towers.filter((t) => t.owner === effectiveOwner);
    const sameCopies = ownerTowers.filter((t) => t.unitId === unitId).length;
    const counts = this.getTowerCounts(effectiveOwner);
    const capCheck = canPlaceUnitWithCaps(counts, unit, sameCopies, this.matchTime, this.isSandbox);
    if (!isRemoteReplay && !capCheck.allowed) {
      return { ok: false, reason: capCheck.reason };
    }

    const posCheck = this.isTriMode
      ? isValidTriTurfPosition(this.map.id, effectiveOwner, x, y, ownerTowers, this.isSandbox, unit.id)
      : isValidTurfPosition(
          this.map.id,
          effectiveOwner === 3 ? 1 : effectiveOwner,
          x,
          y,
          ownerTowers,
          this.isSandbox,
          unit.id
        );
    if (!isRemoteReplay && !posCheck.valid) {
      return { ok: false, reason: posCheck.reason };
    }

    const cost = this.isSandbox ? 0 : computeTowerPlacementCost(unit.cost, sameCopies);
    const dew = effectiveOwner === 1 ? this.p1Dew : effectiveOwner === 2 ? this.p2Dew : this.p3Dew;
    if (!isRemoteReplay && !this.isSandbox && dew < cost) {
      return { ok: false, reason: `Need ${cost.toLocaleString()} Dew` };
    }

    if (effectiveOwner === 1) this.p1Dew -= cost;
    else if (effectiveOwner === 2) this.p2Dew = Math.max(0, this.p2Dew - cost);
    else this.p3Dew = Math.max(0, this.p3Dew - cost);

    const admin = this.getAdminSettings();
    const heroCdr =
      effectiveOwner === 1
        ? this.p1Hero.cooldownReduction || 0
        : effectiveOwner === 2 && this.isOnlineAny
        ? this.p2Hero.cooldownReduction || 0
        : effectiveOwner === 3 && this.isOnlineTri
        ? this.p3Hero.cooldownReduction || 0
        : 0;
    const traitCdr =
      effectiveOwner === 1
        ? (this.p1Trait?.cooldownReduction || 0) * this.p1TraitMult
        : effectiveOwner === 2 && this.isOnlineAny
        ? (this.p2Trait?.cooldownReduction || 0) * this.p2TraitMult
        : effectiveOwner === 3 && this.isOnlineTri
        ? (this.p3Trait?.cooldownReduction || 0) * this.p3TraitMult
        : 0;
    const totalCdr = Math.min(0.65, heroCdr + traitCdr);
    cds[unitId] =
      this.isSandbox || (effectiveOwner === 1 && admin.instantCooldowns)
        ? 0
        : Math.max(0.5, unit.cooldown * (1 - totalCdr));

    const starLevel =
      effectiveOwner === 1
        ? this.config.p1UnitStars[String(unitId)] || (this.isSandbox ? 5 : 1)
        : effectiveOwner === 2 && this.isOnlineAny
        ? this.p2UnitStars[String(unitId)] || 1
        : effectiveOwner === 3 && this.isOnlineTri
        ? this.p3UnitStars[String(unitId)] || 1
        : this.isSandbox
        ? 5
        : this.config.difficulty === 'nightmare'
        ? 3
        : 1;

    const facingYaw = this.getTowerFacingYaw(effectiveOwner, x, y);
    const mesh = buildTowerMesh(unit, effectiveOwner, 1, this.assets, null);
    mesh.position.set(this.to3DX(x), 0, this.to3DZ(y));
    mesh.rotation.y = facingYaw;
    this.scene.add(mesh);

    const tower: PlacedTower = {
      id: `tw_${this.nextTowerId++}`,
      owner: effectiveOwner,
      unitId,
      starLevel,
      towerLevel: 1,
      hpLevel: 1,
      speedLevel: 1,
      summonerTrait: null,
      disruptedTimer: 0,
      priority: 'FIRST',
      totalSpent: cost,
      x,
      y,
      isFertile: posCheck.isFertile,
      fireTimer: 0.15,
      cycleTimer: unit.category === 'summoner' ? 0.5 : (unit.cycleSeconds || 5) * 0.6,
      healTimer: 0,
      squash: 0.35,
      barrelRecoil: 0,
      aimAngle: facingYaw,
      actionTimer: 0,
      altBarrelToggle: false,
      mesh,
    };
    this.towers.push(tower);
    this.spawnBurst(this.to3DX(x), 0.45, this.to3DZ(y), unit.glowColor, 12);
    if (effectiveOwner === 1 || this.isSandbox) {
      soundEngine.playPlace();
      if (this.isOnlineAny && !isRemoteReplay && this.config.onLocalMatchAction) {
        this.config.onLocalMatchAction({
          action: 'place',
          unitId,
          clientTowerId: tower.id,
          x,
          y,
          priority: tower.priority,
        });
      }
    }
    this.emitHud();
    return { ok: true, towerId: tower.id };
  }

  public inspectNearbyTower(): boolean {
    if (!this.nearbyTowerId) return false;
    this.selectedTowerId = this.nearbyTowerId;
    this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.upgradeTowerById(this.selectedTowerId);
  }

  public upgradeSelectedTowerTrack(track: 'hp' | 'speed'): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.upgradeTowerTrack(this.selectedTowerId, track);
  }

  public buySelectedSummonerTrait(traitId: SummonerTraitId): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.buySummonerTrait(this.selectedTowerId, traitId);
  }

  public buySummonerTrait(towerId: string, traitId: SummonerTraitId): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t || t.summonerTrait) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit || unit.category !== 'summoner') return false;
    const traitDef = SUMMONER_TRAITS[traitId];
    if (!traitDef) return false;

    const cost = this.isSandbox ? 0 : SUMMONER_TRAIT_COST;
    if (!this.isSandbox && this.p1Dew < cost) return false;

    this.p1Dew -= cost;
    t.summonerTrait = traitId;
    t.totalSpent += cost;
    t.squash = 0.48;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, traitId);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    t.mesh.rotation.y = this.getTowerFacingYaw(t.owner, t.x, t.y);
    this.scene.add(t.mesh);

    soundEngine.playTraitUnlock();
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 2.4, traitDef.accentHex);
    this.spawnBurst(this.to3DX(t.x), 0.95, this.to3DZ(t.y), traitDef.accentHex, 18);
    this.addFloatingText(
      this.to3DX(t.x),
      1.6,
      this.to3DZ(t.y),
      `${traitDef.name.toUpperCase()} MUTATION!`,
      traitDef.accentHex,
      true
    );
    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'buy_trait',
        unitId: encodeSummonerTraitIndex(traitId),
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
    return true;
  }

  public sellSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.sellTowerById(this.selectedTowerId);
  }

  public cycleSelectedTowerPriority() {
    if (!this.selectedTowerId) return;
    const t = this.towers.find(
      (tw) => tw.id === this.selectedTowerId && (this.isSandbox || tw.owner === 1)
    );
    if (!t) return;
    const idx = PRIORITIES.indexOf(t.priority);
    t.priority = PRIORITIES[(idx + 1) % PRIORITIES.length];
    soundEngine.playUiTap();
    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'priority',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
  }

  public clearSelection() {
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
  }

  public focusTowerById(towerId: string): boolean {
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    this.selectedTowerId = t.id;
    this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeTowerTrack(towerId: string, track: 'hp' | 'speed'): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit || unit.category !== 'summoner') return false;
    const curLv = track === 'hp' ? t.hpLevel : t.speedLevel;
    const cost = this.isSandbox
      ? curLv >= 5
        ? null
        : 0
      : computeSummonerTrackUpgradeCost(unit.cost, curLv);
    if (cost === null || (!this.isSandbox && this.p1Dew < cost)) return false;

    this.p1Dew -= cost;
    if (track === 'hp') t.hpLevel += 1;
    else t.speedLevel += 1;
    t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
    t.totalSpent += cost;
    t.squash = 0.42;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, t.summonerTrait);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    t.mesh.rotation.y = this.getTowerFacingYaw(t.owner, t.x, t.y);
    this.scene.add(t.mesh);

    soundEngine.playUpgrade();
    const accent = track === 'hp' ? '#10B981' : '#38BDF8';
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.9, accent);
    this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), accent, 14);
    this.addFloatingText(
      this.to3DX(t.x),
      1.45,
      this.to3DZ(t.y),
      track === 'hp' ? `HP LV.${t.hpLevel}!` : `SPD LV.${t.speedLevel}!`,
      accent,
      true
    );
    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: track === 'hp' ? 'upgrade_hp' : 'upgrade_speed',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    if (this.selectedTowerId === t.id) this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeTowerById(towerId: string): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit) return false;
    if (unit.category === 'summoner') {
      return this.upgradeTowerTrack(towerId, t.hpLevel <= t.speedLevel ? 'hp' : 'speed');
    }
    const cost = this.isSandbox
      ? t.towerLevel >= 5
        ? null
        : 0
      : computeUpgradeCost(unit.cost, t.towerLevel);
    if (cost === null || (!this.isSandbox && this.p1Dew < cost)) return false;

    this.p1Dew -= cost;
    t.towerLevel += 1;
    t.totalSpent += cost;
    t.squash = 0.42;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, t.summonerTrait);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    t.mesh.rotation.y = this.getTowerFacingYaw(t.owner, t.x, t.y);
    this.scene.add(t.mesh);

    soundEngine.playUpgrade();
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.9, '#F59E0B');
    this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), '#FDE047', 14);
    this.addFloatingText(this.to3DX(t.x), 1.45, this.to3DZ(t.y), `LV.${t.towerLevel}!`, '#F59E0B', true);
    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'upgrade',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    if (this.selectedTowerId === t.id) this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public sellTowerById(towerId: string): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const idx = this.towers.findIndex(
      (tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1)
    );
    if (idx === -1) return false;
    const t = this.towers[idx];
    const refund = this.isSandbox ? 0 : computeSellRefund(t.totalSpent);
    this.p1Dew += refund;
    this.p1DewEarned += refund;
    this.scene.remove(t.mesh);
    this.towers.splice(idx, 1);
    this.autoUpgradeIds.delete(towerId);
    if (this.selectedTowerId === towerId) {
      this.selectedTowerId = null;
      this.syncInspectRing();
    }
    soundEngine.playSell();
    this.spawnBurst(this.to3DX(t.x), 0.55, this.to3DZ(t.y), '#FBBF24', 12);
    if (refund > 0) {
      this.addFloatingText(this.to3DX(t.x), 1.15, this.to3DZ(t.y), `+${refund}`, '#F59E0B', true);
    }
    if (this.isOnlineAny && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'sell',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
    return true;
  }

  private isTowerMaxed(t: PlacedTower, unit: UnitDef): boolean {
    return unit.category === 'summoner'
      ? t.hpLevel >= 5 && t.speedLevel >= 5
      : t.towerLevel >= 5;
  }

  public toggleAutoUpgradeTower(towerId: string): boolean {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit || this.isTowerMaxed(t, unit)) {
      this.autoUpgradeIds.delete(towerId);
      this.emitHud();
      return false;
    }
    if (this.autoUpgradeIds.has(towerId)) {
      this.autoUpgradeIds.delete(towerId);
      this.emitHud();
      return false;
    }
    this.autoUpgradeIds.add(towerId);
    this.processAutoUpgrades();
    this.emitHud();
    return this.autoUpgradeIds.has(towerId);
  }

  private processAutoUpgrades(): void {
    if (this.winner || (!this.isSandbox && !this.p1Alive) || this.autoUpgradeIds.size === 0) {
      return;
    }
    for (const id of Array.from(this.autoUpgradeIds)) {
      const t = this.towers.find((tw) => tw.id === id && (this.isSandbox || tw.owner === 1));
      const unit = t ? UNIT_MAP[t.unitId] : null;
      if (!t || !unit || this.isTowerMaxed(t, unit)) {
        this.autoUpgradeIds.delete(id);
        continue;
      }
      let safety = 0;
      while (safety < 8 && !this.isTowerMaxed(t, unit)) {
        if (!this.upgradeTowerById(id)) break;
        safety++;
      }
      if (this.isTowerMaxed(t, unit)) {
        this.autoUpgradeIds.delete(id);
      }
    }
  }

  public upgradeAllAffordableTowers(
    scope: 'all' | 'units' | 'summoners' = 'all'
  ): { upgraded: number; spent: number } {
    if (this.winner || (!this.isSandbox && !this.p1Alive)) return { upgraded: 0, spent: 0 };
    let upgraded = 0;
    let spent = 0;
    let madeProgress = true;
    while (madeProgress) {
      madeProgress = false;
      const candidates = this.towers
        .filter((t) => {
          if (!this.isSandbox && t.owner !== 1) return false;
          const u = UNIT_MAP[t.unitId];
          if (!u) return false;
          if (scope === 'summoners') return u.category === 'summoner' && !this.isTowerMaxed(t, u);
          return u.category !== 'summoner' && t.towerLevel < 5;
        })
        .map((t) => {
          const u = UNIT_MAP[t.unitId]!;
          if (u.category === 'summoner') {
            const track: 'hp' | 'speed' = t.hpLevel <= t.speedLevel ? 'hp' : 'speed';
            const curLv = track === 'hp' ? t.hpLevel : t.speedLevel;
            const cost = this.isSandbox
              ? curLv >= 5
                ? null
                : 0
              : computeSummonerTrackUpgradeCost(u.cost, curLv);
            return { t, u, cost, track };
          }
          const cost = this.isSandbox ? 0 : computeUpgradeCost(u.cost, t.towerLevel);
          return { t, u, cost, track: null as 'hp' | 'speed' | null };
        })
        .filter(
          (x): x is { t: PlacedTower; u: UnitDef; cost: number; track: 'hp' | 'speed' | null } =>
            x.cost !== null
        )
        .sort((a, b) => a.cost - b.cost);

      for (const item of candidates) {
        if (this.isSandbox || this.p1Dew >= item.cost) {
          if (item.track) {
            if (!this.upgradeTowerTrack(item.t.id, item.track)) continue;
            spent += item.cost;
            upgraded += 1;
            madeProgress = true;
            break;
          }
          this.p1Dew -= item.cost;
          spent += item.cost;
          upgraded += 1;
          item.t.towerLevel += 1;
          item.t.totalSpent += item.cost;
          item.t.squash = 0.4;
          this.scene.remove(item.t.mesh);
          item.t.mesh = buildTowerMesh(item.u, item.t.owner, item.t.towerLevel, this.assets, item.t.summonerTrait);
          item.t.mesh.position.set(this.to3DX(item.t.x), 0, this.to3DZ(item.t.y));
          item.t.mesh.rotation.y = this.getTowerFacingYaw(item.t.owner, item.t.x, item.t.y);
          this.scene.add(item.t.mesh);
          this.spawnShockwave(this.to3DX(item.t.x), this.to3DZ(item.t.y), 1.6, '#F59E0B');
          madeProgress = true;
          break;
        }
      }
    }
    if (upgraded > 0) {
      soundEngine.playUpgrade();
      this.addFloatingText(this.heroPos.x, 2.3, this.heroPos.z, `UPGRADED ${upgraded}!`, '#F59E0B', true);
      if (this.isOnlineAny && this.config.onLocalMatchAction && scope !== 'summoners') {
        this.config.onLocalMatchAction({
          action: 'upgrade_all',
          unitId: 0,
          clientTowerId: '',
          x: 0,
          y: 0,
          priority: 'FIRST',
        });
      }
      if (this.selectedTowerId) this.syncInspectRing();
      this.emitHud();
    }
    return { upgraded, spent };
  }

  // === ONLINE MULTIPLAYER SYNC HELPERS ===
  public setRemoteHeroPose(remoteHeroX: number, remoteHeroZ: number, targetSlot: 2 | 3 = 2) {
    if (!this.isOnlineAny) return;
    if (this.isOnlineTri) {
      const delta = TRI_SECTOR_ANGLES[targetSlot] - TRI_SECTOR_ANGLES[1];
      const cos = Math.cos(delta);
      const sin = Math.sin(delta);
      const rx = THREE.MathUtils.clamp(remoteHeroX * cos - remoteHeroZ * sin, -52.0, 52.0);
      const rz = THREE.MathUtils.clamp(remoteHeroX * sin + remoteHeroZ * cos, -52.0, 52.0);
      if (targetSlot === 2) this.remoteHeroTargetPos.set(rx, 0, rz);
      else this.p3HeroTargetPos.set(rx, 0, rz);
      return;
    }
    // Mirror opponent's local left-side pose onto our right turf
    this.remoteHeroTargetPos.set(
      THREE.MathUtils.clamp(-remoteHeroX, -52.0, 52.0),
      0,
      THREE.MathUtils.clamp(remoteHeroZ, -28.8, 28.8)
    );
  }

  public applyRemoteMatchAction(ev: MatchActionEvent, sourceSlot: 2 | 3 = 2) {
    if (!this.isOnlineAny || this.winner) return;
    if (this.processedRemoteEventIds.has(ev.id)) return;
    this.processedRemoteEventIds.add(ev.id);

    const owner: PlayerOwner = this.isOnlineTri ? sourceSlot : 2;
    const mapKey = `${owner}:${ev.clientTowerId}`;
    const accentHex = owner === 2 ? '#FB7185' : '#38BDF8';

    if (ev.action === 'place') {
      if (!this.isOwnerAlive(owner)) return;
      let mx = this.map.worldWidth - ev.x;
      let my = ev.y;
      if (this.isOnlineTri) {
        const delta = TRI_SECTOR_ANGLES[owner] - TRI_SECTOR_ANGLES[1];
        const dx = ev.x - TRI_CENTER;
        const dy = ev.y - TRI_CENTER;
        mx = TRI_CENTER + dx * Math.cos(delta) - dy * Math.sin(delta);
        my = TRI_CENTER + dx * Math.sin(delta) + dy * Math.cos(delta);
      }
      const res = this.tryPlaceUnit(owner, ev.unitId, mx, my, true);
      if (res.ok && res.towerId && ev.clientTowerId) {
        this.remoteTowerIdMap.set(mapKey, { id: res.towerId, owner });
      }
      return;
    }

    if (ev.action === 'upgrade' || ev.action === 'upgrade_hp' || ev.action === 'upgrade_speed') {
      const ref = this.remoteTowerIdMap.get(mapKey);
      const t = ref ? this.towers.find((tw) => tw.id === ref.id && tw.owner === owner) : null;
      if (!t) return;
      const unit = UNIT_MAP[t.unitId];
      if (!unit) return;
      let cost = 0;
      if (ev.action === 'upgrade_hp' || ev.action === 'upgrade_speed') {
        const curLv = ev.action === 'upgrade_hp' ? t.hpLevel : t.speedLevel;
        if (curLv >= 5) return;
        cost = computeSummonerTrackUpgradeCost(unit.cost, curLv) || 0;
        if (ev.action === 'upgrade_hp') t.hpLevel += 1;
        else t.speedLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
        t.totalSpent += cost;
      } else {
        if (t.towerLevel >= 5) return;
        cost = computeUpgradeCost(unit.cost, t.towerLevel) || 0;
        t.towerLevel += 1;
        t.totalSpent += cost;
      }
      if (owner === 2) this.p2Dew = Math.max(0, this.p2Dew - cost);
      else this.p3Dew = Math.max(0, this.p3Dew - cost);
      t.squash = 0.4;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(unit, owner, t.towerLevel, this.assets, t.summonerTrait);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = this.getTowerFacingYaw(owner, t.x, t.y);
      this.scene.add(t.mesh);
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.8, accentHex);
      this.emitHud();
      return;
    }

    if (ev.action === 'buy_trait') {
      const ref = this.remoteTowerIdMap.get(mapKey);
      const t = ref ? this.towers.find((tw) => tw.id === ref.id && tw.owner === owner) : null;
      const traitId = decodeSummonerTraitIndex(ev.unitId);
      if (!t || t.summonerTrait || !traitId) return;
      const unit = UNIT_MAP[t.unitId];
      if (!unit || unit.category !== 'summoner') return;
      t.summonerTrait = traitId;
      t.totalSpent += SUMMONER_TRAIT_COST;
      if (owner === 2) this.p2Dew = Math.max(0, this.p2Dew - SUMMONER_TRAIT_COST);
      else this.p3Dew = Math.max(0, this.p3Dew - SUMMONER_TRAIT_COST);
      t.squash = 0.45;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(unit, owner, t.towerLevel, this.assets, traitId);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = this.getTowerFacingYaw(owner, t.x, t.y);
      this.scene.add(t.mesh);
      const traitDef = SUMMONER_TRAITS[traitId];
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 2.3, traitDef.accentHex);
      this.emitHud();
      return;
    }

    if (ev.action === 'sell') {
      const ref = this.remoteTowerIdMap.get(mapKey);
      const idx = ref ? this.towers.findIndex((tw) => tw.id === ref.id && tw.owner === owner) : -1;
      if (idx === -1) return;
      const t = this.towers[idx];
      const refDew = computeSellRefund(t.totalSpent);
      if (owner === 2) this.p2Dew += refDew;
      else this.p3Dew += refDew;
      this.scene.remove(t.mesh);
      this.towers.splice(idx, 1);
      this.remoteTowerIdMap.delete(mapKey);
      this.spawnBurst(this.to3DX(t.x), 0.55, this.to3DZ(t.y), accentHex, 10);
      this.emitHud();
      return;
    }

    if (ev.action === 'priority') {
      const ref = this.remoteTowerIdMap.get(mapKey);
      const t = ref ? this.towers.find((tw) => tw.id === ref.id && tw.owner === owner) : null;
      if (t) t.priority = ev.priority;
      return;
    }

    if (ev.action === 'upgrade_all') {
      let madeProgress = true;
      while (madeProgress) {
        madeProgress = false;
        const candidates = this.towers
          .filter((t) => t.owner === owner && t.towerLevel < 5)
          .map((t) => {
            const u = UNIT_MAP[t.unitId];
            const cost =
              u && u.category !== 'summoner' ? computeUpgradeCost(u.cost, t.towerLevel) : null;
            return { t, u, cost };
          })
          .filter((x): x is { t: PlacedTower; u: UnitDef; cost: number } => x.cost !== null && Boolean(x.u))
          .sort((a, b) => a.cost - b.cost);

        for (const item of candidates) {
          const curDew = owner === 2 ? this.p2Dew : this.p3Dew;
          if (curDew >= item.cost) {
            if (owner === 2) this.p2Dew -= item.cost;
            else this.p3Dew -= item.cost;
            item.t.towerLevel += 1;
            item.t.totalSpent += item.cost;
            item.t.squash = 0.4;
            this.scene.remove(item.t.mesh);
            item.t.mesh = buildTowerMesh(item.u, owner, item.t.towerLevel, this.assets, item.t.summonerTrait);
            item.t.mesh.position.set(this.to3DX(item.t.x), 0, this.to3DZ(item.t.y));
            item.t.mesh.rotation.y = this.getTowerFacingYaw(owner, item.t.x, item.t.y);
            this.scene.add(item.t.mesh);
            this.spawnShockwave(this.to3DX(item.t.x), this.to3DZ(item.t.y), 1.5, accentHex);
            madeProgress = true;
            break;
          }
        }
      }
      this.emitHud();
      return;
    }

    if (ev.action === 'ability') {
      if (!this.isOwnerAlive(owner)) return;
      const heroDef = owner === 2 ? this.p2Hero : this.p3Hero;
      const hPos = owner === 2 ? this.remoteHeroPos : this.p3HeroPos;
      const dome = owner === 2 ? this.remoteTimeStopDomeMesh : this.p3TimeStopDomeMesh;
      if (owner === 2) this.p2AbilityActiveLeft = heroDef.activeDurationSec;
      else this.p3AbilityActiveLeft = heroDef.activeDurationSec;

      this.spawnBurst(hPos.x, 1.4, hPos.z, heroDef.accentColor, 18);
      this.spawnShockwave(hPos.x, hPos.z, 4.0, heroDef.primaryColor);
      this.addFloatingText(
        hPos.x,
        2.5,
        hPos.z,
        `${heroDef.activeSkillName.toUpperCase()}!`,
        accentHex,
        true
      );
      if (heroDef.id === 'jm' && dome) {
        dome.visible = true;
      } else if (heroDef.id === 'mikmik') {
        for (const t of this.towers) {
          if (t.owner === owner) {
            const u = UNIT_MAP[t.unitId];
            if (u?.category === 'summoner') {
              this.spawnBugFromUnit(owner, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
              this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.4, '#A855F7');
            }
          }
        }
        for (const b of this.bugs) {
          if (b.owner === owner && b.hp > 0) {
            b.hp = Math.round(b.hp * 1.35);
            b.maxHp = Math.max(b.maxHp, b.hp);
          }
        }
      }
      this.emitHud();
    }
  }

  public getMatchSyncState() {
    return {
      heroX: this.heroPos.x,
      heroZ: this.heroPos.z,
      p1Hp: Math.round(this.p1Hp),
      p2Hp: Math.round(this.p2Hp),
      p3Hp: Math.round(this.p3Hp),
      winner: this.winner,
    };
  }

  public syncAuthoritativeHpFromHost(localTreeHp: number, p2TreeHp: number, p3TreeHp?: number) {
    if (!this.isOnlineAny || this.winner) return;
    if (Math.abs(this.p1Hp - localTreeHp) > 25 || (localTreeHp === 0 && this.p1Alive)) {
      this.p1Hp = Math.max(0, Math.min(this.p1MaxHp, localTreeHp));
      if (this.isTriMode && this.p1Hp <= 0 && this.p1Alive) {
        this.handlePlayerEliminated(1);
      }
    }
    if (Math.abs(this.p2Hp - p2TreeHp) > 25 || (p2TreeHp === 0 && this.p2Alive)) {
      this.p2Hp = Math.max(0, Math.min(this.p2MaxHp, p2TreeHp));
      if (this.isTriMode && this.p2Hp <= 0 && this.p2Alive) {
        this.handlePlayerEliminated(2);
      }
    }
    if (this.isOnlineTri && typeof p3TreeHp === 'number') {
      if (Math.abs(this.p3Hp - p3TreeHp) > 25 || (p3TreeHp === 0 && this.p3Alive)) {
        this.p3Hp = Math.max(0, Math.min(this.p3MaxHp, p3TreeHp));
        if (this.p3Hp <= 0 && this.p3Alive) {
          this.handlePlayerEliminated(3);
        }
      }
    }
  }

  public forceFinishFromRemote(winner: PlayerOwner) {
    if (this.winner) return;
    this.winner = winner;
    this.emitHud();
    this.onMatchEnd(winner, this.buildHudSnapshot());
  }

  // === ADMIN HELPERS ===
  public adminAddDewdrops(amount = 10000) {
    this.p1Dew += amount;
    this.p1DewEarned += amount;
    soundEngine.playDewdropChime();
    this.addFloatingText(this.heroPos.x, 2.2, this.heroPos.z, `+${amount.toLocaleString()} DEW`, '#0EA5E9', true);
    this.emitHud();
  }

  public adminHealMotherTree() {
    this.p1Hp = this.p1MaxHp;
    soundEngine.playUpgrade();
    this.spawnShockwave(this.to3DX(this.map.p1TreePos.x), this.to3DZ(this.map.p1TreePos.y), 3.2, '#10B981');
    this.emitHud();
  }

  public adminKillEnemyBugs() {
    for (const b of this.bugs) {
      if (b.targetOwner === 1) b.hp = 0;
    }
    this.cleanupDeadBugs();
    this.emitHud();
  }

  public adminSpawnTestBossWave() {
    this.triggerMandatoryBossWave(this.bossWaveCount + 1);
    this.emitHud();
  }

  // === SIMULATION LOOP ===
  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      if (!this.paused) {
        this.step(rawDt);
        this.render();
      }
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
  }

  private scheduleNext(cb: () => void) {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.softTimerId = window.setTimeout(cb, 110);
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  private step(rawDt: number) {
    const admin = this.getAdminSettings();
    const dt = rawDt * (admin.gameSpeed || 1);

    // Cutscene timer ticks in real time
    if (this.cutsceneKind) {
      this.cutsceneTimer -= rawDt;
      if (this.cutsceneTimer <= 0) {
        this.cutsceneKind = null;
        this.cutsceneTimer = 0;
        this.emitHud();
      }
    }

    // Update Hero Movement & Jump (always responsive in real time)
    this.updateHeroMovement(rawDt);

    // Smoothly damp camera & apply decaying trauma*trauma shake
    const aspect = this.camera.aspect || 1.77;
    const targetPose = this.getTargetCameraPose(aspect);
    const camK = this.cameraMode === 'roblox_3p' && !this.cutsceneKind ? 14 : 6;
    const alpha = 1 - Math.exp(-camK * rawDt);
    this.currentCamPos.lerp(targetPose.pos, alpha);
    this.currentLookAt.lerp(targetPose.lookAt, alpha);
    const prevFov = this.currentFov;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetPose.fov, 8, rawDt);

    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 1.9);
      const mag = this.shakeTrauma * this.shakeTrauma * 0.45;
      this.camera.position.set(
        this.currentCamPos.x + (Math.random() - 0.5) * mag,
        this.currentCamPos.y + (Math.random() - 0.5) * mag * 0.5,
        this.currentCamPos.z + (Math.random() - 0.5) * mag
      );
    } else {
      this.camera.position.copy(this.currentCamPos);
    }
    this.camera.lookAt(this.currentLookAt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01 || Math.abs(prevFov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Animate Rebuilt Mid / Hive Rift Centerpiece & Environmental Landmarks
    if (this.portalGroup) {
      const core = this.portalGroup.userData.coreMesh as THREE.Object3D | undefined;
      const haloOuter = this.portalGroup.userData.haloOuter as THREE.Object3D | undefined;
      const haloInner = this.portalGroup.userData.haloInner as THREE.Object3D | undefined;
      const vortexRing = this.portalGroup.userData.vortexRing as THREE.Object3D | undefined;
      const coreBaseY = (this.portalGroup.userData.coreBaseY as number) || 2.05;
      if (core) {
        core.rotation.y += rawDt * 2.1;
        core.position.y = coreBaseY + Math.sin(this.matchTime * 2.4) * 0.22;
      }
      if (haloOuter) {
        haloOuter.rotation.z += rawDt * 1.15;
        haloOuter.rotation.y += rawDt * 0.65;
        haloOuter.position.y = coreBaseY + Math.sin(this.matchTime * 2.4) * 0.22;
      }
      if (haloInner) {
        haloInner.rotation.x -= rawDt * 1.55;
        haloInner.rotation.z += rawDt * 0.9;
        haloInner.position.y = coreBaseY + Math.sin(this.matchTime * 2.4) * 0.22;
      }
      if (vortexRing) {
        vortexRing.rotation.z += rawDt * 0.95;
      }
    }
    if (this.windmillHub) {
      this.windmillHub.rotation.z += rawDt * 1.3;
    }
    for (let i = 0; i < this.floatingMonoliths.length; i++) {
      const m = this.floatingMonoliths[i];
      m.rotation.y += rawDt * 0.9;
      m.position.y = 2.4 + Math.sin(this.matchTime * 1.8 + i) * 0.25;
    }
    const g1 = this.p1TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    const g2 = this.p2TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    const g3 = this.p3TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    if (g1 && this.p1Alive) g1.rotation.y += rawDt * 1.4;
    if (g2 && this.p2Alive) g2.rotation.y -= rawDt * 1.4;
    if (g3 && this.p3Alive) g3.rotation.y += rawDt * 1.4;

    if (this.p1TreeFlash > 0) this.p1TreeFlash = Math.max(0, this.p1TreeFlash - rawDt);
    if (this.p2TreeFlash > 0) this.p2TreeFlash = Math.max(0, this.p2TreeFlash - rawDt);
    if (this.p3TreeFlash > 0) this.p3TreeFlash = Math.max(0, this.p3TreeFlash - rawDt);

    if (this.winner) {
      this.matchTime += rawDt;
      this.updateVfx(rawDt);
      return;
    }

    // Hitstop pauses gameplay simulation briefly for tactile impact while VFX tick
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.updateVfx(rawDt);
      return;
    }

    // Pause simulation wave progression during the 3s Intro Cutscene
    if (this.cutsceneKind === 'intro') {
      this.updateVfx(rawDt);
      return;
    }

    this.matchTime += dt;

    // Hero Ability Cooldown & Active Timers
    if (this.heroAbilityCd > 0) {
      this.heroAbilityCd = admin.instantCooldowns ? 0 : Math.max(0, this.heroAbilityCd - dt);
    }
    if (this.heroAbilityActiveLeft > 0) {
      this.heroAbilityActiveLeft = Math.max(0, this.heroAbilityActiveLeft - dt);
      if (this.heroAbilityActiveLeft <= 0) {
        this.timeStopDomeMesh.visible = false;
      }
    }
    if (this.timeStopDomeMesh.visible) {
      this.timeStopDomeMesh.rotation.z += rawDt * 0.85;
    }

    if (this.p2AbilityActiveLeft > 0) {
      this.p2AbilityActiveLeft = Math.max(0, this.p2AbilityActiveLeft - dt);
      if (this.p2AbilityActiveLeft <= 0 && this.remoteTimeStopDomeMesh) {
        this.remoteTimeStopDomeMesh.visible = false;
      }
    }
    if (this.remoteTimeStopDomeMesh?.visible) {
      this.remoteTimeStopDomeMesh.rotation.z -= rawDt * 0.85;
    }

    if (this.p3AbilityActiveLeft > 0) {
      this.p3AbilityActiveLeft = Math.max(0, this.p3AbilityActiveLeft - dt);
      if (this.p3AbilityActiveLeft <= 0 && this.p3TimeStopDomeMesh) {
        this.p3TimeStopDomeMesh.visible = false;
      }
    }
    if (this.p3TimeStopDomeMesh?.visible) {
      this.p3TimeStopDomeMesh.rotation.z += rawDt * 0.85;
    }

    // Mandatory Symmetrical Boss Spawn (30s Stage 6 / 120s Standard)!
    if (this.matchTime >= this.nextBossAtSec) {
      this.nextBossAtSec += this.bossIntervalSec;
      this.triggerMandatoryBossWave(this.bossWaveCount + 1);
    }

    // Economy Phase Scaling
    const phase = getGamePhaseInfo(this.matchTime);
    if (phase.phase !== this.lastPhase) {
      this.lastPhase = phase.phase;
      if (phase.phase !== 'sprout') {
        soundEngine.playPhaseTransition(phase.phase as 'bloom' | 'overgrowth' | 'apex');
        this.addFloatingText(0, 2.5, 0, phase.label.toUpperCase(), '#F59E0B', true);
      }
      this.syncMusicToMatch();
    }

    const mult = admin.dewMultiplier || 1;
    const traitDewBonus = (this.p1Trait?.dewIncomeBonus || 0) * this.p1TraitMult;
    const heroDewBonus = this.p1Hero.dewIncomeBonus || 0;
    const permDewBonus = this.p1PermBonuses.dewIncomeBonus;
    const p1SumBonus = this.getOwnerSummonerPassiveDew(1);
    const p2SumBonus = this.getOwnerSummonerPassiveDew(2);
    const p3SumBonus = this.isTriMode ? this.getOwnerSummonerPassiveDew(3) : 0;
    const p1Gain = this.p1Alive
      ? (phase.passiveDewPerSec + p1SumBonus) *
        (1 + this.p1Pet.dewIncomeBonus * this.p1PetMult + traitDewBonus + heroDewBonus + permDewBonus) *
        mult *
        dt
      : 0;
    const aiRateMult =
      this.config.aiDewMult ||
      (this.config.difficulty === 'nightmare' ? 1.28 : this.config.difficulty === 'easy' ? 0.9 : 1.05);

    let p2Gain = 0;
    if (this.p2Alive) {
      if (this.isOnlineAny) {
        const p2TraitDew = (this.p2Trait?.dewIncomeBonus || 0) * this.p2TraitMult;
        const p2HeroDew = this.p2Hero.dewIncomeBonus || 0;
        p2Gain =
          (phase.passiveDewPerSec + p2SumBonus) *
          (1 + this.p2Pet.dewIncomeBonus + p2TraitDew + p2HeroDew) *
          dt;
      } else if (!this.isSandbox) {
        p2Gain = (phase.passiveDewPerSec + p2SumBonus) * aiRateMult * mult * dt;
      }
    }

    let p3Gain = 0;
    if (this.isTriMode && this.p3Alive) {
      if (this.isOnlineTri) {
        const p3TraitDew = (this.p3Trait?.dewIncomeBonus || 0) * this.p3TraitMult;
        const p3HeroDew = this.p3Hero.dewIncomeBonus || 0;
        p3Gain =
          (phase.passiveDewPerSec + p3SumBonus) *
          (1 + this.p3Pet.dewIncomeBonus + p3TraitDew + p3HeroDew) *
          dt;
      } else if (!this.isSandbox) {
        p3Gain = (phase.passiveDewPerSec + p3SumBonus) * aiRateMult * mult * dt;
      }
    }

    if (!this.isSandbox) {
      this.p1Dew += p1Gain;
      this.p2Dew += p2Gain;
      this.p3Dew += p3Gain;
      this.p1DewEarned += p1Gain;
    }
    this.processAutoUpgrades();

    // Pet regen every 10s (living Mother Trees only)
    if (this.p1Alive && this.p1Pet.treeRegenPer10s > 0) {
      this.petRegenTimer += dt;
      if (this.petRegenTimer >= 10) {
        this.petRegenTimer -= 10;
        const healAmt = Math.round(this.p1Pet.treeRegenPer10s * this.p1PetMult);
        this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + healAmt);
        this.addFloatingText(
          this.to3DX(this.map.p1TreePos.x),
          3.4,
          this.to3DZ(this.map.p1TreePos.y),
          `+${healAmt} HP`,
          '#10B981'
        );
      }
    }
    if (this.p2Alive && this.isOnlineAny && this.p2Pet.treeRegenPer10s > 0) {
      this.p2PetRegenTimer += dt;
      if (this.p2PetRegenTimer >= 10) {
        this.p2PetRegenTimer -= 10;
        this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + this.p2Pet.treeRegenPer10s);
      }
    }
    if (this.isOnlineTri && this.p3Alive && this.p3Pet.treeRegenPer10s > 0) {
      this.p3PetRegenTimer += dt;
      if (this.p3PetRegenTimer >= 10) {
        this.p3PetRegenTimer -= 10;
        this.p3Hp = Math.min(this.p3MaxHp, this.p3Hp + this.p3Pet.treeRegenPer10s);
      }
    }

    for (const k of Object.keys(this.cooldownsP1)) {
      const id = Number(k);
      this.cooldownsP1[id] = admin.instantCooldowns ? 0 : Math.max(0, this.cooldownsP1[id] - dt);
    }
    for (const k of Object.keys(this.cooldownsP2)) {
      const id = Number(k);
      this.cooldownsP2[id] = Math.max(0, this.cooldownsP2[id] - dt);
    }
    for (const k of Object.keys(this.cooldownsP3)) {
      const id = Number(k);
      this.cooldownsP3[id] = Math.max(0, this.cooldownsP3[id] - dt);
    }

    if (this.config.mode === 'ai' || this.config.mode === 'tri_ai') {
      if (this.p2Alive) this.updateAiForOwner(2, dt);
      if (this.isTriMode && this.p3Alive) this.updateAiForOwner(3, dt);
    }
    this.updateTowers(dt);
    this.updateBugs(dt);
    this.updateProjectiles(dt);
    this.updatePuddles(dt);
    this.cleanupDeadBugs();
    this.updateSupportTethers(rawDt);
    this.updateVfx(dt);

    const w = this.isTriMode
      ? checkTriVictory(this.p1Hp, this.p2Hp, this.p3Hp)
      : checkMotherTreeVictory(this.p1Hp, this.p2Hp);
    if (w) {
      this.winner = w;
      this.emitHud();
      this.onMatchEnd(w, this.buildHudSnapshot());
      return;
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.14) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateHeroMovement(rawDt: number) {
    let ix = this.moveVec.x;
    let iz = this.moveVec.y;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iz -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iz += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;

    const steerYaw = this.cameraMode === 'roblox_3p' ? this.robloxYaw : 0;
    const mom = stepMomentumVelocity(
      this.heroVx,
      this.heroVz,
      ix,
      iz,
      steerYaw,
      38,
      28,
      14.8,
      rawDt
    );
    this.heroVx = mom.vx;
    this.heroVz = mom.vz;

    const prevX = this.heroPos.x;
    const prevZ = this.heroPos.z;
    const resolved = resolveCircleObstacles(
      prevX + this.heroVx * rawDt,
      prevZ + this.heroVz * rawDt,
      0.72,
      this.arenaColliders,
      this.isTriMode
        ? { minX: -52.0, maxX: 52.0, minZ: -52.0, maxZ: 52.0 }
        : { minX: -52.0, maxX: 52.0, minZ: -28.8, maxZ: 28.8 }
    );
    if (this.isTriMode) {
      const rDist = Math.hypot(resolved.x, resolved.z);
      if (rDist > 51.5) {
        const s = 51.5 / rDist;
        resolved.x *= s;
        resolved.z *= s;
      }
    }
    this.heroPos.x = resolved.x;
    this.heroPos.z = resolved.z;

    const dx = resolved.x - prevX;
    const dz = resolved.z - prevZ;
    const movedDist = Math.hypot(dx, dz);
    if (resolved.hit && rawDt > 1e-4) {
      this.heroVx = THREE.MathUtils.clamp(dx / rawDt, -14.8, 14.8);
      this.heroVz = THREE.MathUtils.clamp(dz / rawDt, -14.8, 14.8);
    }

    const actualSpeed = rawDt > 1e-4 ? movedDist / rawDt : 0;
    if (movedDist > 0.002) {
      this.heroWalkDist += movedDist;
    }

    if (this.shiftLockActive && this.cameraMode === 'roblox_3p') {
      const desiredYaw = this.robloxYaw + Math.PI;
      let diff = desiredYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * Math.min(1, rawDt * 18);
    } else if (mom.targetYaw !== null) {
      let diff = mom.targetYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * Math.min(1, rawDt * 12);
    }

    // Jump gravity & squash-and-stretch
    if (!this.heroGrounded) {
      this.heroVelY -= 21 * rawDt;
      this.heroPos.y += this.heroVelY * rawDt;
      if (this.heroPos.y <= 0) {
        this.heroPos.y = 0;
        this.heroVelY = 0;
        this.heroGrounded = true;
        this.heroJumpSquash = -0.22;
      }
    }
    this.heroJumpSquash = THREE.MathUtils.damp(this.heroJumpSquash, 0, 12, rawDt);

    this.heroMesh.position.copy(this.heroPos);
    this.heroMesh.rotation.y = this.heroYaw;
    const stretch = 1 + this.heroJumpSquash;
    const widen = 1 - this.heroJumpSquash * 0.55;
    this.heroMesh.scale.set(widen, stretch, widen);

    // Distance-synced limb swing
    const swing = actualSpeed > 0.35 && this.heroGrounded ? Math.sin(this.heroWalkDist * 2.2) * 0.65 : 0;
    const leftLeg = this.heroMesh.userData.leftLeg as THREE.Object3D | undefined;
    const rightLeg = this.heroMesh.userData.rightLeg as THREE.Object3D | undefined;
    const leftArm = this.heroMesh.userData.leftArm as THREE.Object3D | undefined;
    const rightArm = this.heroMesh.userData.rightArm as THREE.Object3D | undefined;
    if (leftLeg) leftLeg.rotation.x = swing;
    if (rightLeg) rightLeg.rotation.x = -swing;
    if (leftArm) leftArm.rotation.x = -swing * 0.8;
    if (rightArm) rightArm.rotation.x = -0.25 + swing * 0.8;

    // Companion Pet smoothly trails behind hero
    const desiredPetX = this.heroPos.x - Math.sin(this.heroYaw) * 1.15 - Math.cos(this.heroYaw) * 0.7;
    const desiredPetZ = this.heroPos.z - Math.cos(this.heroYaw) * 1.15 + Math.sin(this.heroYaw) * 0.7;
    const pAlpha = 1 - Math.exp(-6 * rawDt);
    this.heroPetMesh.position.x = THREE.MathUtils.lerp(this.heroPetMesh.position.x, desiredPetX, pAlpha);
    this.heroPetMesh.position.z = THREE.MathUtils.lerp(this.heroPetMesh.position.z, desiredPetZ, pAlpha);
    const pBody = this.heroPetMesh.userData.body as THREE.Object3D | undefined;
    if (pBody) pBody.position.y = Math.abs(Math.sin(this.matchTime * 4.2)) * 0.18;

    const isAiMatch = this.config.mode === 'ai' || this.config.mode === 'tri_ai';

    // Remote PvP or Walking AI Opponent Avatar & Pet movement (P2)
    if ((this.isOnlineAny || isAiMatch) && this.remoteHeroMesh) {
      this.remoteHeroMesh.visible = this.p2Alive;
      if (this.remotePetMesh) this.remotePetMesh.visible = this.p2Alive;
      if (this.p2Alive) {
        const rDx = this.remoteHeroTargetPos.x - this.remoteHeroPos.x;
        const rDz = this.remoteHeroTargetPos.z - this.remoteHeroPos.z;
        const rDist = Math.hypot(rDx, rDz);

        if (isAiMatch) {
          const moveSpd = 6.2;
          if (rDist > 0.14) {
            const step = Math.min(rDist, moveSpd * rawDt);
            this.remoteHeroPos.x += (rDx / rDist) * step;
            this.remoteHeroPos.z += (rDz / rDist) * step;
            this.remoteHeroWalkDist += step;
            const rTargetYaw = Math.atan2(rDx, rDz);
            let rDiff = rTargetYaw - this.remoteHeroYaw;
            while (rDiff > Math.PI) rDiff -= Math.PI * 2;
            while (rDiff < -Math.PI) rDiff += Math.PI * 2;
            this.remoteHeroYaw += rDiff * Math.min(1, rawDt * 11);
          }
          if (this.aiJumpY > 0 || this.aiJumpVy > 0) {
            this.aiJumpVy -= 21 * rawDt;
            this.aiJumpY += this.aiJumpVy * rawDt;
            if (this.aiJumpY <= 0) {
              this.aiJumpY = 0;
              this.aiJumpVy = 0;
            }
          }
          this.remoteHeroPos.y = this.aiJumpY;
        } else {
          const rAlpha = 1 - Math.exp(-8 * rawDt);
          this.remoteHeroPos.lerp(this.remoteHeroTargetPos, rAlpha);
          if (rDist > 0.08) {
            this.remoteHeroWalkDist += rDist * rAlpha;
            const rTargetYaw = Math.atan2(rDx, rDz);
            let rDiff = rTargetYaw - this.remoteHeroYaw;
            while (rDiff > Math.PI) rDiff -= Math.PI * 2;
            while (rDiff < -Math.PI) rDiff += Math.PI * 2;
            this.remoteHeroYaw += rDiff * Math.min(1, rawDt * 10);
          }
        }

        this.remoteHeroMesh.position.copy(this.remoteHeroPos);
        this.remoteHeroMesh.rotation.y = this.remoteHeroYaw;
        const isMoving = rDist > 0.16;
        const rSwing = isMoving ? Math.sin(this.remoteHeroWalkDist * 2.5) * 0.65 : 0;
        const rLL = this.remoteHeroMesh.userData.leftLeg as THREE.Object3D | undefined;
        const rRL = this.remoteHeroMesh.userData.rightLeg as THREE.Object3D | undefined;
        const rLA = this.remoteHeroMesh.userData.leftArm as THREE.Object3D | undefined;
        const rRA = this.remoteHeroMesh.userData.rightArm as THREE.Object3D | undefined;
        if (rLL) rLL.rotation.x = rSwing;
        if (rRL) rRL.rotation.x = -rSwing;
        if (rLA) rLA.rotation.x = isMoving ? -rSwing * 0.8 : Math.sin(this.matchTime * 2) * 0.08;
        if (rRA) rRA.rotation.x = isMoving ? -0.25 + rSwing * 0.8 : -0.3 + Math.sin(this.matchTime * 2) * 0.08;

        if (this.remotePetMesh) {
          const rpX = this.remoteHeroPos.x - Math.sin(this.remoteHeroYaw) * 1.15 - Math.cos(this.remoteHeroYaw) * 0.7;
          const rpZ = this.remoteHeroPos.z - Math.cos(this.remoteHeroYaw) * 1.15 + Math.sin(this.remoteHeroYaw) * 0.7;
          this.remotePetMesh.position.x = THREE.MathUtils.lerp(this.remotePetMesh.position.x, rpX, pAlpha);
          this.remotePetMesh.position.z = THREE.MathUtils.lerp(this.remotePetMesh.position.z, rpZ, pAlpha);
          const rpBody = this.remotePetMesh.userData.body as THREE.Object3D | undefined;
          if (rpBody) rpBody.position.y = Math.abs(Math.sin(this.matchTime * 4.2 + 1.2)) * 0.18;
        }
      }
    }

    // Tri-Duel P3 Hero & Pet movement
    if (this.isTriMode && this.p3HeroMesh) {
      this.p3HeroMesh.visible = this.p3Alive;
      if (this.p3PetMesh) this.p3PetMesh.visible = this.p3Alive;
      if (this.p3Alive) {
        const p3Dx = this.p3HeroTargetPos.x - this.p3HeroPos.x;
        const p3Dz = this.p3HeroTargetPos.z - this.p3HeroPos.z;
        const p3Dist = Math.hypot(p3Dx, p3Dz);

        if (isAiMatch) {
          const moveSpd = 6.2;
          if (p3Dist > 0.14) {
            const step = Math.min(p3Dist, moveSpd * rawDt);
            this.p3HeroPos.x += (p3Dx / p3Dist) * step;
            this.p3HeroPos.z += (p3Dz / p3Dist) * step;
            this.p3HeroWalkDist += step;
            const p3TargetYaw = Math.atan2(p3Dx, p3Dz);
            let p3Diff = p3TargetYaw - this.p3HeroYaw;
            while (p3Diff > Math.PI) p3Diff -= Math.PI * 2;
            while (p3Diff < -Math.PI) p3Diff += Math.PI * 2;
            this.p3HeroYaw += p3Diff * Math.min(1, rawDt * 11);
          }
          if (this.p3JumpY > 0 || this.p3JumpVy > 0) {
            this.p3JumpVy -= 21 * rawDt;
            this.p3JumpY += this.p3JumpVy * rawDt;
            if (this.p3JumpY <= 0) {
              this.p3JumpY = 0;
              this.p3JumpVy = 0;
            }
          }
          this.p3HeroPos.y = this.p3JumpY;
        } else {
          const rAlpha = 1 - Math.exp(-8 * rawDt);
          this.p3HeroPos.lerp(this.p3HeroTargetPos, rAlpha);
          if (p3Dist > 0.08) {
            this.p3HeroWalkDist += p3Dist * rAlpha;
            const p3TargetYaw = Math.atan2(p3Dx, p3Dz);
            let p3Diff = p3TargetYaw - this.p3HeroYaw;
            while (p3Diff > Math.PI) p3Diff -= Math.PI * 2;
            while (p3Diff < -Math.PI) p3Diff += Math.PI * 2;
            this.p3HeroYaw += p3Diff * Math.min(1, rawDt * 10);
          }
        }

        this.p3HeroMesh.position.copy(this.p3HeroPos);
        this.p3HeroMesh.rotation.y = this.p3HeroYaw;
        const isMoving3 = p3Dist > 0.16;
        const s3 = isMoving3 ? Math.sin(this.p3HeroWalkDist * 2.5) * 0.65 : 0;
        const lL3 = this.p3HeroMesh.userData.leftLeg as THREE.Object3D | undefined;
        const rL3 = this.p3HeroMesh.userData.rightLeg as THREE.Object3D | undefined;
        const lA3 = this.p3HeroMesh.userData.leftArm as THREE.Object3D | undefined;
        const rA3 = this.p3HeroMesh.userData.rightArm as THREE.Object3D | undefined;
        if (lL3) lL3.rotation.x = s3;
        if (rL3) rL3.rotation.x = -s3;
        if (lA3) lA3.rotation.x = isMoving3 ? -s3 * 0.8 : Math.sin(this.matchTime * 2 + 1) * 0.08;
        if (rA3) rA3.rotation.x = isMoving3 ? -0.25 + s3 * 0.8 : -0.3 + Math.sin(this.matchTime * 2 + 1) * 0.08;

        if (this.p3PetMesh) {
          const ppX = this.p3HeroPos.x - Math.sin(this.p3HeroYaw) * 1.15 - Math.cos(this.p3HeroYaw) * 0.7;
          const ppZ = this.p3HeroPos.z - Math.cos(this.p3HeroYaw) * 1.15 + Math.sin(this.p3HeroYaw) * 0.7;
          this.p3PetMesh.position.x = THREE.MathUtils.lerp(this.p3PetMesh.position.x, ppX, pAlpha);
          this.p3PetMesh.position.z = THREE.MathUtils.lerp(this.p3PetMesh.position.z, ppZ, pAlpha);
          const ppBody = this.p3PetMesh.userData.body as THREE.Object3D | undefined;
          if (ppBody) ppBody.position.y = Math.abs(Math.sin(this.matchTime * 4.2 + 2.4)) * 0.18;
        }
      }
    }

    // Find nearest P1 tower within interaction range
    const h2 = this.from3D(this.heroPos.x, this.heroPos.z);
    let nearestId: string | null = null;
    let minD = 92;
    for (const t of this.towers) {
      if (t.owner !== 1) continue;
      const d = Math.hypot(t.x - h2.x, t.y - h2.y);
      if (d < minD) {
        minD = d;
        nearestId = t.id;
      }
    }
    this.nearbyTowerId = nearestId;
  }

  private triggerMandatoryBossWave(waveNum: number) {
    this.bossWaveCount = waveNum;
    const bossDef = getMandatoryBossForWave(waveNum);
    this.activeBossName = bossDef.title;

    const stage6Trait: SummonerTraitId | null =
      this.config.seasonStageNumber === 6
        ? (['armored', 'disruptor', 'swift'] as SummonerTraitId[])[(waveNum - 1) % 3]
        : null;

    // Spawn symmetrical Bosses & Dimensional Rift Portals onto all living Mother Tree lanes!
    const bossTargets: PlayerOwner[] = [];
    if (this.p1Alive) bossTargets.push(1);
    if (this.p2Alive) bossTargets.push(2);
    if (this.isTriMode && this.p3Alive) bossTargets.push(3);

    for (const targetOwner of bossTargets) {
      const defPaths = this.getDefensePaths(targetOwner);
      const gatePt = bossDef.bug.layer === 'underground' ? defPaths.underground[0] : defPaths.upper[0];
      const nextPt = bossDef.bug.layer === 'underground' ? defPaths.underground[1] : defPaths.upper[1];
      const dirYaw = nextPt ? -Math.atan2(nextPt.y - gatePt.y, nextPt.x - gatePt.x) : 0;
      this.spawnRiftPortal(
        this.to3DX(gatePt.x),
        bossDef.bug.layer === 'airborne' ? 2.15 : 0.95,
        this.to3DZ(gatePt.y),
        bossDef.bug.layer,
        targetOwner === 1 ? stage6Trait : null,
        true,
        bossDef.bug.accentColor,
        dirYaw
      );
      this.spawnCustomBug(
        targetOwner === 1 ? 2 : 1,
        bossDef.bug,
        1,
        1,
        1,
        null,
        targetOwner === 1 ? stage6Trait : null,
        targetOwner
      );
    }

    this.spawnBeamPillar(0, 0, bossDef.bug.accentColor);
    this.spawnShockwave(0, 0, 5.2, bossDef.bug.accentColor);
    this.triggerShake(0.55);
    soundEngine.playSummon(true);
    this.syncMusicToMatch();

    this.startCutscene(
      'boss',
      2.4,
      stage6Trait
        ? `APEX ${SUMMONER_TRAITS[stage6Trait].name.toUpperCase()} BOSS WAVE ${waveNum}`
        : `${this.isTriMode ? 'TRI-BOSS' : 'TWIN BOSS'} WAVE ${waveNum}`,
      `${bossDef.title} Erupting on ${this.isTriMode ? 'ALL' : 'BOTH'} Lanes!`,
      bossDef.bug.accentColor
    );
  }

  private findValidAiTurfSpot(owner: 2 | 3, unitId: number): { x: number; y: number } | null {
    const unit = UNIT_MAP[unitId];
    const ownerTowers = this.towers.filter((t) => t.owner === owner);
    const candidateSpots: { x: number; y: number }[] = [];

    // 1. Prefer fertile zones first for farms and core plants
    for (const z of this.map.fertileZones) {
      if (z.owner === owner && (unit?.category === 'farm' || unit?.category === 'plant')) {
        candidateSpots.push({ x: z.x, y: z.y });
      }
    }

    if (this.isTriMode) {
      const baseAngle = TRI_SECTOR_ANGLES[owner];
      const wedgeSamples: [number, number][] = [
        [270, 0.24],
        [270, -0.24],
        [370, 0.3],
        [370, -0.3],
        [450, 0.19],
        [450, -0.19],
        [520, 0.36],
        [520, -0.36],
        [590, 0.22],
        [590, -0.22],
        [340, 0.44],
        [340, -0.44],
      ];
      for (const [r, offsetA] of wedgeSamples) {
        const a = baseAngle + offsetA + (Math.random() - 0.5) * 0.08;
        candidateSpots.push({
          x: TRI_CENTER + Math.cos(a) * r,
          y: TRI_CENTER + Math.sin(a) * r,
        });
      }
      for (const spot of candidateSpots) {
        if (isValidTriTurfPosition(this.map.id, owner, spot.x, spot.y, ownerTowers, false, unitId).valid) {
          return spot;
        }
      }
      for (let tries = 0; tries < 36; tries++) {
        const a = baseAngle + (Math.random() - 0.5) * 1.45;
        const r = 195 + Math.random() * 485;
        const rx = TRI_CENTER + Math.cos(a) * r;
        const ry = TRI_CENTER + Math.sin(a) * r;
        if (isValidTriTurfPosition(this.map.id, owner, rx, ry, ownerTowers, false, unitId).valid) {
          return { x: rx, y: ry };
        }
      }
      return null;
    }

    // 2. Strategic lane-side spots scaled to 1680x945 P2 turf (1v1)
    const halfX = this.map.worldWidth / 2;
    const anchors: [number, number][] = [
      [halfX + 195, 360],
      [halfX + 340, 280],
      [halfX + 410, 610],
      [halfX + 240, 600],
      [halfX + 540, 340],
      [halfX + 540, 610],
      [halfX + 145, 195],
      [halfX + 165, 725],
      [halfX + 365, 472],
      [halfX + 485, 190],
      [halfX + 485, 745],
    ];
    for (const [ax, ay] of anchors) {
      candidateSpots.push({ x: ax + (Math.random() - 0.5) * 34, y: ay + (Math.random() - 0.5) * 34 });
    }

    for (const spot of candidateSpots) {
      if (isValidTurfPosition(this.map.id, 2, spot.x, spot.y, ownerTowers, false, unitId).valid) {
        return spot;
      }
    }

    for (let tries = 0; tries < 28; tries++) {
      const rx = halfX + 60 + Math.random() * (halfX - 150);
      const ry = 85 + Math.random() * (this.map.worldHeight - 170);
      if (isValidTurfPosition(this.map.id, 2, rx, ry, ownerTowers, false, unitId).valid) {
        return { x: rx, y: ry };
      }
    }
    return null;
  }

  private updateAiForOwner(owner: 2 | 3, dt: number) {
    const heroDef = owner === 2 ? this.p2Hero : this.p3Hero;
    const deck = owner === 2 ? this.p2Deck : this.p3Deck;
    const cds = owner === 2 ? this.cooldownsP2 : this.cooldownsP3;
    const heroPos = owner === 2 ? this.remoteHeroPos : this.p3HeroPos;
    const targetPos = owner === 2 ? this.remoteHeroTargetPos : this.p3HeroTargetPos;
    const accentHex = owner === 2 ? '#FB7185' : '#38BDF8';
    const trailHex = owner === 2 ? '#FDA4AF' : '#7DD3FC';
    const domeMesh = owner === 2 ? this.remoteTimeStopDomeMesh : this.p3TimeStopDomeMesh;
    const halfX = this.map.worldWidth / 2;

    // Active walking patrol around owner turf between decisions
    if (owner === 2) this.aiPatrolTimer -= dt;
    else this.p3AiPatrolTimer -= dt;
    const patrolLeft = owner === 2 ? this.aiPatrolTimer : this.p3AiPatrolTimer;

    if (patrolLeft <= 0 && Math.hypot(targetPos.x - heroPos.x, targetPos.z - heroPos.z) < 0.6) {
      const nextPatrol = 2.4 + Math.random() * 1.8;
      if (owner === 2) this.aiPatrolTimer = nextPatrol;
      else this.p3AiPatrolTimer = nextPatrol;

      if (this.isTriMode) {
        const a = TRI_SECTOR_ANGLES[owner] + (Math.random() - 0.5) * 1.05;
        const r = 240 + Math.random() * 340;
        targetPos.set(
          this.to3DX(TRI_CENTER + Math.cos(a) * r),
          0,
          this.to3DZ(TRI_CENTER + Math.sin(a) * r)
        );
      } else {
        const patrolX = halfX + 140 + Math.random() * (halfX - 310);
        const patrolY = 175 + Math.random() * (this.map.worldHeight - 350);
        targetPos.set(this.to3DX(patrolX), 0, this.to3DZ(patrolY));
      }
      if (Math.random() < 0.35) {
        if (owner === 2 && this.aiJumpY <= 0.02) this.aiJumpVy = 6.8;
        if (owner === 3 && this.p3JumpY <= 0.02) this.p3JumpVy = 6.8;
      }
    }

    // AI Hero Active Skill Usage
    if (owner === 2) this.aiHeroAbilityCd -= dt;
    else this.p3AiHeroAbilityCd -= dt;
    const abCd = owner === 2 ? this.aiHeroAbilityCd : this.p3AiHeroAbilityCd;
    if (abCd <= 0 && this.matchTime >= 18) {
      const nextCd = heroDef.activeCooldownSec + 6;
      if (owner === 2) {
        this.aiHeroAbilityCd = nextCd;
        this.p2AbilityActiveLeft = heroDef.activeDurationSec;
      } else {
        this.p3AiHeroAbilityCd = nextCd;
        this.p3AbilityActiveLeft = heroDef.activeDurationSec;
      }
      this.spawnBurst(heroPos.x, 1.4, heroPos.z, heroDef.accentColor, 16);
      this.spawnShockwave(heroPos.x, heroPos.z, 3.6, heroDef.primaryColor);
      this.addFloatingText(
        heroPos.x,
        2.5,
        heroPos.z,
        `FOE ${heroDef.activeSkillName.toUpperCase()}!`,
        accentHex,
        true
      );
      if (heroDef.id === 'jm' && domeMesh) {
        domeMesh.visible = true;
      } else if (heroDef.id === 'mikmik') {
        for (const t of this.towers) {
          if (t.owner === owner) {
            const u = UNIT_MAP[t.unitId];
            if (u?.category === 'summoner') {
              this.spawnBugFromUnit(owner, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
            }
          }
        }
      }
    }

    if (owner === 2) {
      this.aiTimer -= dt;
      if (this.aiTimer > 0) return;
      this.aiTimer =
        this.config.difficulty === 'nightmare' ? 1.35 : this.config.difficulty === 'normal' ? 1.85 : 2.35;
    } else {
      this.p3AiTimer -= dt;
      if (this.p3AiTimer > 0) return;
      this.p3AiTimer =
        this.config.difficulty === 'nightmare' ? 1.35 : this.config.difficulty === 'normal' ? 1.85 : 2.35;
    }

    const curDew = owner === 2 ? this.p2Dew : this.p3Dew;
    const enemyTowers = this.towers.filter((t) => t.owner !== owner);
    const ownerTowers = this.towers.filter((t) => t.owner === owner);
    const counts = this.getTowerCounts(owner);

    // Non-campaign skirmish AI fallback random 5k trait purchase
    if (!this.config.seasonStageNumber && curDew >= SUMMONER_TRAIT_COST + 400) {
      const untraited = ownerTowers.find(
        (t) => !t.summonerTrait && UNIT_MAP[t.unitId]?.category === 'summoner'
      );
      if (untraited) {
        const u = UNIT_MAP[untraited.unitId];
        if (u) {
          const traitOptions: SummonerTraitId[] = ['armored', 'disruptor', 'swift'];
          const chosen = traitOptions[Math.floor(Math.random() * traitOptions.length)];
          untraited.summonerTrait = chosen;
          untraited.totalSpent += SUMMONER_TRAIT_COST;
          if (owner === 2) this.p2Dew -= SUMMONER_TRAIT_COST;
          else this.p3Dew -= SUMMONER_TRAIT_COST;
          this.scene.remove(untraited.mesh);
          untraited.mesh = buildTowerMesh(u, owner, untraited.towerLevel, this.assets, chosen);
          untraited.mesh.position.set(this.to3DX(untraited.x), 0, this.to3DZ(untraited.y));
          untraited.mesh.rotation.y = this.getTowerFacingYaw(owner, untraited.x, untraited.y);
          this.scene.add(untraited.mesh);
          this.spawnShockwave(this.to3DX(untraited.x), this.to3DZ(untraited.y), 2.2, SUMMONER_TRAITS[chosen].accentHex);
          return;
        }
      }
    }

    const playerTelemetry = analyzePlayerBoardTelemetry(
      enemyTowers.map((t) => ({ unitId: t.unitId, x: t.x, y: t.y }))
    );

    const plan = pickNextAiAction({
      deck,
      dew: curDew,
      matchTime: this.matchTime,
      cooldowns: cds,
      counts,
      seasonStageNumber: this.config.seasonStageNumber,
      playerTelemetry,
      towers: ownerTowers.map((t) => ({
        id: t.id,
        unitId: t.unitId,
        towerLevel: t.towerLevel,
        hpLevel: t.hpLevel,
        speedLevel: t.speedLevel,
        summonerTrait: t.summonerTrait,
        x: t.x,
        y: t.y,
        category: UNIT_MAP[t.unitId]?.category || 'plant',
      })),
    });
    if (!plan) return;

    if (plan.kind === 'buy_trait') {
      const t = this.towers.find((tw) => tw.id === plan.towerId && tw.owner === owner);
      const u = t ? UNIT_MAP[t.unitId] : null;
      const latestDew = owner === 2 ? this.p2Dew : this.p3Dew;
      if (t && u && !t.summonerTrait && latestDew >= SUMMONER_TRAIT_COST) {
        if (owner === 2) this.p2Dew -= SUMMONER_TRAIT_COST;
        else this.p3Dew -= SUMMONER_TRAIT_COST;
        t.summonerTrait = plan.traitId;
        t.totalSpent += SUMMONER_TRAIT_COST;
        t.squash = 0.45;
        this.scene.remove(t.mesh);
        t.mesh = buildTowerMesh(u, owner, t.towerLevel, this.assets, plan.traitId);
        t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
        t.mesh.rotation.y = this.getTowerFacingYaw(owner, t.x, t.y);
        this.scene.add(t.mesh);
        this.spawnShockwave(
          this.to3DX(t.x),
          this.to3DZ(t.y),
          2.4,
          SUMMONER_TRAITS[plan.traitId].accentHex
        );
        this.addFloatingText(
          this.to3DX(t.x),
          1.7,
          this.to3DZ(t.y),
          `${SUMMONER_TRAITS[plan.traitId].name.toUpperCase()} COUNTER!`,
          SUMMONER_TRAITS[plan.traitId].accentHex,
          true
        );
      }
      return;
    }

    if (plan.kind === 'place') {
      const spot = this.findValidAiTurfSpot(owner, plan.unitId);
      if (spot) {
        targetPos.set(this.to3DX(spot.x) + 0.85, 0, this.to3DZ(spot.y) + 0.35);
        if (owner === 2 && this.aiJumpY <= 0.02) this.aiJumpVy = 6.2;
        if (owner === 3 && this.p3JumpY <= 0.02) this.p3JumpVy = 6.2;
        this.tryPlaceUnit(owner, plan.unitId, spot.x, spot.y);
      }
      return;
    }

    if (plan.kind === 'upgrade' || plan.kind === 'upgrade_hp' || plan.kind === 'upgrade_speed') {
      const t = this.towers.find((tw) => tw.id === plan.towerId && tw.owner === owner);
      if (!t) return;
      const u = UNIT_MAP[t.unitId];
      if (!u) return;
      const latestDew = owner === 2 ? this.p2Dew : this.p3Dew;
      let cost: number | null = null;
      if (plan.kind === 'upgrade_hp') {
        cost = computeSummonerTrackUpgradeCost(u.cost, t.hpLevel);
        if (cost === null || latestDew < cost) return;
        t.hpLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
      } else if (plan.kind === 'upgrade_speed') {
        cost = computeSummonerTrackUpgradeCost(u.cost, t.speedLevel);
        if (cost === null || latestDew < cost) return;
        t.speedLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
      } else {
        cost = computeUpgradeCost(u.cost, t.towerLevel);
        if (cost === null || latestDew < cost) return;
        t.towerLevel += 1;
      }
      targetPos.set(this.to3DX(t.x) + 0.85, 0, this.to3DZ(t.y) + 0.35);
      if (owner === 2) this.p2Dew -= cost;
      else this.p3Dew -= cost;
      t.totalSpent += cost;
      t.squash = 0.4;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(u, owner, t.towerLevel, this.assets, t.summonerTrait);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = this.getTowerFacingYaw(owner, t.x, t.y);
      this.scene.add(t.mesh);
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.8, accentHex);
      this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), trailHex, 10);
    }
  }

  private getTowerAuraBuffs(t: PlacedTower): {
    speedAura: number;
    damageAura: number;
    critAura: number;
    rangeAura: number;
  } {
    let speedAura = 0;
    let damageAura = 0;
    let critAura = 0;
    let rangeAura = 0;
    const tu = UNIT_MAP[t.unitId];
    // Strictly only Defenders ('plant') and Summoners ('summoner') can be buffed!
    if (!tu || (tu.category !== 'plant' && tu.category !== 'summoner')) {
      return { speedAura, damageAura, critAura, rangeAura };
    }
    for (const other of this.towers) {
      if (other.owner !== t.owner || other.id === t.id) continue;
      const ou = UNIT_MAP[other.unitId];
      if (!ou) continue;
      const { powerMult } = computeLevelMultiplier(other.towerLevel);
      const auraRadius = (ou.auraRadius || ou.range || 180) * WORLD_RANGE_SCALE;
      if (Math.hypot(other.x - t.x, other.y - t.y) > auraRadius) continue;
      const lvBoost = 1 + (other.towerLevel - 1) * 0.14;
      if (ou.speedAuraBonus) speedAura = Math.max(speedAura, ou.speedAuraBonus * lvBoost);
      if (ou.damageAuraBonus) damageAura = Math.max(damageAura, ou.damageAuraBonus * lvBoost);
      if (ou.critAuraBonus) critAura = Math.max(critAura, ou.critAuraBonus * (1 + (other.towerLevel - 1) * 0.08));
      if (ou.rangeAuraBonus) rangeAura = Math.max(rangeAura, ou.rangeAuraBonus * (1 + (other.towerLevel - 1) * 0.08));
      void powerMult;
    }
    return { speedAura, damageAura, critAura, rangeAura };
  }

  private updateTowers(dt: number) {
    const admin = this.getAdminSettings();
    const dewMult = admin.dewMultiplier || 1;
    const raizelOverdriveP1 =
      this.p1Alive && this.p1Hero.id === 'raizel' && this.heroAbilityActiveLeft > 0 ? 1.85 : 1;
    const raizelOverdriveP2 =
      this.p2Alive &&
      (this.isOnlineAny || this.config.mode === 'ai' || this.config.mode === 'tri_ai') &&
      this.p2Hero.id === 'raizel' &&
      this.p2AbilityActiveLeft > 0
        ? 1.85
        : 1;
    const raizelOverdriveP3 =
      this.isTriMode &&
      this.p3Alive &&
      this.p3Hero.id === 'raizel' &&
      this.p3AbilityActiveLeft > 0
        ? 1.85
        : 1;

    for (const t of this.towers) {
      const unit = UNIT_MAP[t.unitId];
      if (!unit) continue;
      const ownerAlive = this.isOwnerAlive(t.owner);

      if (t.squash > 0) {
        t.squash = Math.max(0, t.squash - dt * 2.8);
        const baseS = 1 + (t.towerLevel - 1) * 0.065;
        t.mesh.scale.set(
          baseS * (1 + t.squash * 0.28),
          baseS * (1 - t.squash * 0.22),
          baseS * (1 + t.squash * 0.28)
        );
      }

      if (t.barrelRecoil > 0) {
        t.barrelRecoil = Math.max(0, t.barrelRecoil - dt * 4.5);
        const barrel = t.mesh.userData.barrel as THREE.Object3D | undefined;
        const barrel2 = t.mesh.userData.barrel2 as THREE.Object3D | undefined;
        if (unit.id === 10 && barrel && barrel2) {
          if (t.altBarrelToggle) {
            barrel.position.x = -t.barrelRecoil * 0.2;
            barrel2.position.x = 0;
          } else {
            barrel2.position.x = -t.barrelRecoil * 0.2;
            barrel.position.x = 0;
          }
        } else if (
          barrel &&
          unit.id !== 6 &&
          unit.id !== 8 &&
          unit.id !== 13 &&
          unit.id !== 17 &&
          unit.id !== 20 &&
          unit.category !== 'summoner'
        ) {
          barrel.position.x = -t.barrelRecoil * 0.16;
        }
      }

      if (t.actionTimer > 0) {
        t.actionTimer = Math.max(0, t.actionTimer - dt);
      }

      // Per-unit idle & action animations
      const petals = t.mesh.userData.petals as THREE.Object3D | undefined;
      const spinner = t.mesh.userData.spinner as THREE.Object3D | undefined;
      const orb = t.mesh.userData.orb as THREE.Object3D | undefined;
      const lid = t.mesh.userData.lid as THREE.Object3D | undefined;
      const barrel = t.mesh.userData.barrel as THREE.Object3D | undefined;
      const jawTop = t.mesh.userData.jawTop as THREE.Object3D | undefined;
      const jawBot = t.mesh.userData.jawBot as THREE.Object3D | undefined;
      const head = t.mesh.userData.head as THREE.Object3D | undefined;
      const actP = t.actionTimer > 0 ? t.actionTimer / 0.34 : 0;

      if (petals) {
        const spinBoost =
          (unit.id === 4 || unit.id === 19) && t.actionTimer > 0
            ? 5.0
            : unit.id === 5
            ? 4.2
            : unit.category === 'support'
            ? 1.5
            : 1.1;
        petals.rotation.y += dt * spinBoost;
      }
      if (spinner) {
        spinner.rotation.z += dt * (t.actionTimer > 0 ? 4.5 : 1.8);
        spinner.rotation.x += dt * 0.9;
      }
      if (orb) {
        orb.rotation.y += dt * (unit.category === 'farm' ? 2.4 : 2.1);
        orb.position.y += Math.sin(this.matchTime * 4 + unit.id) * 0.0018;
      }

      // Bespoke Defender Action Kinematics + Pre-Fire Windup
      const windUpP =
        unit.category === 'plant' && t.fireTimer > 0 && t.fireTimer <= 0.14
          ? 1 - t.fireTimer / 0.14
          : 0;
      if (unit.category === 'plant') {
        if (unit.id === 6 && barrel) {
          barrel.rotation.z = actP > 0 ? -Math.sin(actP * Math.PI) * 1.45 : windUpP * 0.28;
        } else if ((unit.id === 8 || unit.id === 13 || unit.id === 17) && barrel) {
          if (actP > 0) {
            barrel.rotation.z = actP > 0.55 ? 0.55 : -0.75 * (actP / 0.55);
            barrel.position.y = Math.sin(actP * Math.PI) * 0.16;
          } else {
            barrel.rotation.z = windUpP * 0.34;
            barrel.position.y = windUpP * 0.08;
          }
        } else if ((unit.id === 14 || unit.id === 16) && jawTop && jawBot) {
          const open = actP > 0 ? Math.sin(actP * Math.PI) * 0.58 : windUpP * 0.24;
          jawTop.rotation.z = open;
          jawBot.rotation.z = -open;
        } else if (unit.id === 20 && barrel) {
          barrel.rotation.y = actP > 0 ? Math.sin(actP * Math.PI) * 0.52 : windUpP * 0.18;
        } else if ((unit.id === 9 || unit.id === 12) && lid) {
          lid.rotation.z = 0.28 + (actP > 0 ? Math.sin(actP * Math.PI) * 0.55 : windUpP * 0.22);
        } else if (unit.id === 11 && orb) {
          orb.scale.setScalar(1 + windUpP * 0.34 + actP * 0.18);
        }
      }

      const auraRing = t.mesh.userData.auraRing as THREE.Object3D | undefined;
      if (auraRing) {
        const pulse = 1.28 + Math.sin(this.matchTime * 3.5 + t.x * 0.05) * 0.16;
        auraRing.scale.setScalar(pulse);
        auraRing.rotation.z += dt * 0.9;
      }

      const { powerMult, rateMult, rangeMult } = computeLevelMultiplier(t.towerLevel);
      const tileBonus = computeTileBonus(this.map.id, t.isFertile, unit.category);
      const hasLoadout =
        t.owner === 1 || this.isOnlineAny || this.config.mode === 'ai' || this.config.mode === 'tri_ai';
      const ownerHero = t.owner === 1 ? this.p1Hero : t.owner === 2 ? this.p2Hero : this.p3Hero;
      const ownerPet = t.owner === 1 ? this.p1Pet : t.owner === 2 ? this.p2Pet : this.p3Pet;
      const ownerTrait = t.owner === 1 ? this.p1Trait : t.owner === 2 ? this.p2Trait : this.p3Trait;
      const ownerTraitMult =
        t.owner === 1 ? this.p1TraitMult : t.owner === 2 ? this.p2TraitMult : this.p3TraitMult;

      if (unit.category === 'farm') {
        if (!ownerAlive) continue;
        t.cycleTimer += dt;
        const cycle = unit.cycleSeconds || 5;
        const rem = cycle - t.cycleTimer;
        if (rem <= 0.8 && rem > 0) {
          const wp = 1 - rem / 0.8;
          if (unit.id === 1 && petals) {
            petals.rotation.z = -0.12 + Math.sin(this.matchTime * 38) * 0.12 * wp;
          } else if (unit.id === 41 && head && orb) {
            head.scale.set(1 + wp * 0.14, 1 - wp * 0.08, 1 + wp * 0.14);
            orb.rotation.y += dt * 6.5;
          } else if (unit.id === 2 && orb) {
            orb.rotation.y += dt * 8.5;
          } else if (unit.id === 42 && petals && spinner) {
            petals.rotation.x = THREE.MathUtils.lerp(Math.PI / 2.4, Math.PI / 2, wp);
            spinner.rotation.x = THREE.MathUtils.lerp(Math.PI / 2.4, Math.PI / 2, wp);
          }
        } else if (head && unit.id === 41 && head.scale.x !== 1) {
          head.scale.set(1, 1, 1);
        }

        if (t.cycleTimer >= cycle) {
          t.cycleTimer -= cycle;
          const traitDew = hasLoadout ? (ownerTrait?.dewIncomeBonus || 0) * ownerTraitMult : 0;
          const heroDew = hasLoadout ? ownerHero.dewIncomeBonus || 0 : 0;
          const permDew = t.owner === 1 ? this.p1PermBonuses.dewIncomeBonus : 0;
          const ascTier = t.owner === 1 ? this.p1UnitAscensions[String(t.unitId)] || 0 : 0;
          const ownerPetMult =
            t.owner === 1 ? this.p1PetMult : t.owner === 2 ? this.p2PetMult : this.p3PetMult;
          const petBonus = hasLoadout ? 1 + ownerPet.dewIncomeBonus * ownerPetMult + traitDew + heroDew + permDew : 1;
          const gain = Math.round(
            applyAscensionBonus(
              applyStarScaling(unit.dewPerCycle || 65, t.starLevel),
              ascTier
            ) *
              powerMult *
              tileBonus.dewYieldMult *
              petBonus *
              (t.owner === 1 ? dewMult : 1)
          );
          if (t.owner === 1) {
            this.p1Dew += gain;
            this.p1DewEarned += gain;
            soundEngine.playDewdropChime();
          } else if (t.owner === 2) {
            this.p2Dew += gain;
          } else {
            this.p3Dew += gain;
          }
          t.squash = 0.38;
          const tx3 = this.to3DX(t.x);
          const tz3 = this.to3DZ(t.y);
          if (unit.id === 41) {
            this.spawnShockwave(tx3, tz3, 1.85, '#FBBF24');
            this.spawnBurst(tx3, 0.9, tz3, '#F59E0B', 10);
            this.addFloatingText(tx3, 1.35, tz3, `+${gain}`, '#FBBF24', true);
          } else if (unit.id === 2) {
            this.spawnShockwave(tx3, tz3, 2.3, '#38BDF8');
            this.spawnBurst(tx3, 1.0, tz3, '#BAE6FD', 10);
            this.addFloatingText(tx3, 1.4, tz3, `+${gain}`, '#38BDF8', true);
          } else if (unit.id === 42) {
            this.spawnPooledBeam(tx3, 0.8, tz3, tx3, 6.4, tz3, '#38BDF8', 0.24, 0.32);
            this.spawnShockwave(tx3, tz3, 2.8, '#BAE6FD');
            this.spawnBurst(tx3, 1.1, tz3, '#FDE047', 12);
            this.addFloatingText(tx3, 1.65, tz3, `+${gain}`, '#7DD3FC', true);
          } else {
            this.spawnShockwave(tx3, tz3, 1.65, '#FACC15');
            this.spawnBurst(tx3, 0.95, tz3, '#FDE047', 8);
            this.addFloatingText(tx3, 1.3, tz3, `+${gain}`, '#F59E0B', true);
          }
        }
      } else if (unit.category === 'support') {
        if (ownerAlive && unit.treeHealPerCycle) {
          t.healTimer += dt;
          if (t.healTimer >= 10) {
            t.healTimer -= 10;
            const healAmt = Math.round(unit.treeHealPerCycle * powerMult);
            if (t.owner === 1) this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + healAmt);
            else if (t.owner === 2) this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + healAmt);
            else this.p3Hp = Math.min(this.p3MaxHp, this.p3Hp + healAmt);
            const tPos = this.getTreePos(t.owner);
            const coreY = (t.mesh.userData.coreY as number | undefined) || 1.5;
            this.spawnPooledBeam(
              this.to3DX(t.x),
              coreY,
              this.to3DZ(t.y),
              this.to3DX(tPos.x),
              2.2,
              this.to3DZ(tPos.y),
              '#10B981',
              0.12,
              0.42
            );
            this.spawnShockwave(this.to3DX(tPos.x), this.to3DZ(tPos.y), 2.2, '#10B981');
            this.addFloatingText(this.to3DX(t.x), 1.4, this.to3DZ(t.y), `+${healAmt} TREE`, '#10B981');
          }
        }
        // Enemy slow pulse & harmonic wave (remains active as neutral trap-lane hazard if owner fell!)
        t.cycleTimer -= dt;
        if (t.cycleTimer <= 0) {
          t.cycleTimer = 1.8;
          const auraR = (unit.auraRadius || unit.range || 180) * rangeMult * WORLD_RANGE_SCALE;
          if (unit.enemySlowAura) {
            for (const b of this.bugs) {
              if (b.hp > 0 && b.targetOwner === t.owner && Math.hypot(b.x - t.x, b.y - t.y) <= auraR) {
                b.slowTimer = Math.max(b.slowTimer, 1.9);
                b.slowMult = Math.min(b.slowMult, Math.max(0.45, 1 - unit.enemySlowAura));
              }
            }
          }
          this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), Math.min(3.8, auraR * WORLD_SCALE * 0.55), unit.glowColor);
        }
      } else if (unit.category === 'summoner') {
        if (!ownerAlive) {
          if (lid && lid.rotation.z !== 0) lid.rotation.z = 0;
          if (barrel && barrel.rotation.z !== 0) barrel.rotation.z = 0;
          if (orb && orb.scale.x !== 1) orb.scale.setScalar(1);
          if (head && head.position.y !== 0.18) head.position.y = 0.18;
          continue;
        }
        const trackMult = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
        const auraBuffs = this.getTowerAuraBuffs(t);
        const traitSummon = hasLoadout ? (ownerTrait?.summonRateBonus || 0) * ownerTraitMult : 0;
        const heroSummon = hasLoadout ? ownerHero.summonRateBonus || 0 : 0;
        const permSummon = t.owner === 1 ? this.p1PermBonuses.summonRateBonus : 0;
        const sumRate = trackMult.spawnRateMult * (1 + traitSummon + heroSummon + permSummon + auraBuffs.speedAura);
        t.cycleTimer -= dt * sumRate;

        // Visible 0.55s Pre-Spawn Hatch Ritual on the Summoner Nest!
        if (t.cycleTimer <= 0.55 && t.cycleTimer > 0) {
          const wp = 1 - t.cycleTimer / 0.55;
          const osc = Math.sin(wp * Math.PI);
          if (lid) lid.rotation.z = -osc * 0.85;
          if (barrel) barrel.rotation.z = -osc * 0.42;
          if (petals) petals.rotation.y += dt * 8.5;
          if (orb) orb.scale.setScalar(1 + osc * 0.34);
          if (head && !lid && !barrel) head.position.y = 0.18 + osc * 0.1;
          if (this.getAdminSettings().vfxIntensity !== 'low' && Math.random() < dt * 8.5) {
            this.spawnBurst(this.to3DX(t.x), 0.78, this.to3DZ(t.y), unit.glowColor, 1);
          }
        } else {
          if (lid && lid.rotation.z !== 0) lid.rotation.z = 0;
          if (barrel && barrel.rotation.z !== 0) barrel.rotation.z = 0;
          if (orb && orb.scale.x !== 1) orb.scale.setScalar(1);
          if (head && head.position.y !== 0.18) head.position.y = 0.18;
        }

        if (t.cycleTimer <= 0) {
          t.cycleTimer = unit.spawnInterval || 4.0;
          const buffHpMult = 1 + auraBuffs.damageAura * 0.6 + auraBuffs.critAura * 0.5;
          const buffDmgMult = 1 + auraBuffs.damageAura;
          this.spawnBugFromUnit(
            t.owner,
            unit,
            t.starLevel,
            t.hpLevel,
            t.speedLevel,
            t.summonerTrait,
            buffHpMult,
            buffDmgMult
          );
          t.squash = 0.4;
          const sx3 = this.to3DX(t.x);
          const sz3 = this.to3DZ(t.y);
          this.spawnDualBeam(sx3, 0.35, sz3, sx3, 3.6, sz3, unit.glowColor, 0.16, 0.26);
          this.spawnShockwave(sx3, sz3, 1.6, unit.glowColor);
          this.spawnBurst(sx3, 0.85, sz3, unit.glowColor, 8);
        }
      } else if (unit.category === 'plant') {
        if (ownerAlive && unit.treeHealPerCycle) {
          t.healTimer += dt;
          if (t.healTimer >= 10) {
            t.healTimer -= 10;
            if (t.owner === 1) {
              this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + unit.treeHealPerCycle);
            } else if (t.owner === 2) {
              this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + unit.treeHealPerCycle);
            } else {
              this.p3Hp = Math.min(this.p3MaxHp, this.p3Hp + unit.treeHealPerCycle);
            }
            const tPos = this.getTreePos(t.owner);
            this.spawnPooledBeam(
              this.to3DX(t.x),
              1.4,
              this.to3DZ(t.y),
              this.to3DX(tPos.x),
              2.2,
              this.to3DZ(tPos.y),
              '#10B981',
              0.14,
              0.42
            );
            this.addFloatingText(
              this.to3DX(t.x),
              1.4,
              this.to3DZ(t.y),
              `+${unit.treeHealPerCycle} TREE`,
              '#10B981'
            );
          }
        }

        if (t.disruptedTimer > 0) {
          t.disruptedTimer = Math.max(0, t.disruptedTimer - dt);
          t.fireTimer = Math.max(t.fireTimer, 0.08);
          if (head) head.rotation.z = Math.sin(this.matchTime * 24) * 0.14;
          continue;
        } else if (head && head.rotation.z !== 0) {
          head.rotation.z = 0;
        }

        // Plant Defenders CONTINUE firing even after owner's Mother Tree falls (Trap Lane)!
        const auraBuffs = this.getTowerAuraBuffs(t);
        const ownerPetMult =
          t.owner === 1 ? this.p1PetMult : t.owner === 2 ? this.p2PetMult : this.p3PetMult;
        const petSpd = hasLoadout ? ownerPet.plantSpeedBonus * ownerPetMult : 0;
        const traitSpd = hasLoadout ? (ownerTrait?.plantSpeedBonus || 0) * ownerTraitMult : 0;
        const heroSpd = hasLoadout ? ownerHero.plantSpeedBonus || 0 : 0;
        const ovRate =
          t.owner === 1 ? raizelOverdriveP1 : t.owner === 2 ? raizelOverdriveP2 : raizelOverdriveP3;

        const effectiveRate =
          (unit.fireRate || 1) *
          rateMult *
          tileBonus.attackSpeedMult *
          (1 + auraBuffs.speedAura + petSpd + traitSpd + heroSpd) *
          ovRate;

        t.fireTimer -= dt;
        const traitRange = hasLoadout ? 1 + (ownerTrait?.plantRangeBonus || 0) * ownerTraitMult : 1;
        const range = (unit.range || 185) * rangeMult * traitRange * (1 + auraBuffs.rangeAura) * WORLD_RANGE_SCALE;

        const target = this.pickTargetBug(t, unit, range);
        if (head && target) {
          const desiredLocalYaw = -Math.atan2(target.y - t.y, target.x - t.x) - (t.mesh.rotation.y || 0);
          let diff = desiredLocalYaw - head.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          head.rotation.y += diff * Math.min(1, dt * 14);
          t.aimAngle = head.rotation.y;
        }

        if (t.fireTimer <= 0) {
          if (target) {
            t.fireTimer = 1 / Math.max(0.15, effectiveRate);
            t.barrelRecoil = 1.0;
            t.actionTimer = 0.34;
            t.altBarrelToggle = !t.altBarrelToggle;
            this.firePlantAt(t, unit, target, powerMult, auraBuffs);
          } else {
            t.fireTimer = 0.08;
          }
        }
      }
    }
  }

  private pickTargetBug(t: PlacedTower, unit: UnitDef, range: number): ActiveBug | null {
    let best: ActiveBug | null = null;
    let bestScore = -Infinity;
    for (const b of this.bugs) {
      if (b.hp <= 0 || b.targetOwner !== t.owner) continue;
      if (!canPlantHitLayer(unit.hitsLayers, b.currentLayer)) continue;
      const dist = Math.hypot(b.x - t.x, b.y - t.y);
      if (dist > range) continue;
      let score = 0;
      if (t.priority === 'FIRST') score = b.totalProgress;
      else if (t.priority === 'STRONG') score = b.hp + b.totalProgress * 0.001;
      else if (t.priority === 'CLOSE') score = -dist;
      else score = (b.currentLayer === 'ground' ? 0 : 10000) + b.totalProgress;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  private firePlantAt(
    t: PlacedTower,
    unit: UnitDef,
    target: ActiveBug,
    powerMult: number,
    auraBuffs: { damageAura: number; critAura: number } = { damageAura: 0, critAura: 0 }
  ) {
    const ascTier = t.owner === 1 ? this.p1UnitAscensions[String(t.unitId)] || 0 : 0;
    const permDmgBonus = t.owner === 1 ? this.p1PermBonuses.plantDamageBonus : 0;
    let dmg =
      applyAscensionBonus(applyStarScaling(unit.damage || 24, t.starLevel), ascTier) *
      powerMult *
      (1 + auraBuffs.damageAura + permDmgBonus);
    let isCrit = false;

    if (
      t.owner === 1 ||
      this.isOnlineAny ||
      this.config.mode === 'ai' ||
      this.config.mode === 'tri_ai'
    ) {
      const ownerHero = t.owner === 1 ? this.p1Hero : t.owner === 2 ? this.p2Hero : this.p3Hero;
      const ownerPet = t.owner === 1 ? this.p1Pet : t.owner === 2 ? this.p2Pet : this.p3Pet;
      const ownerTrait = t.owner === 1 ? this.p1Trait : t.owner === 2 ? this.p2Trait : this.p3Trait;
      const ownerPetMult =
        t.owner === 1 ? this.p1PetMult : t.owner === 2 ? this.p2PetMult : this.p3PetMult;
      const ownerTraitMult =
        t.owner === 1 ? this.p1TraitMult : t.owner === 2 ? this.p2TraitMult : this.p3TraitMult;
      const abLeft =
        t.owner === 1
          ? this.heroAbilityActiveLeft
          : t.owner === 2
          ? this.p2AbilityActiveLeft
          : this.p3AbilityActiveLeft;

      const raizelOvDmg = ownerHero.id === 'raizel' && abLeft > 0 ? 1.4 : 1;
      dmg *=
        (1 +
          (ownerTrait?.plantDamageBonus || 0) * ownerTraitMult +
          (ownerHero.plantDamageBonus || 0) +
          (ownerPet.plantDamageBonus || 0) * ownerPetMult) *
        raizelOvDmg;

      if (target.currentLayer === 'airborne') {
        dmg *=
          1 +
          ownerPet.airborneDamageBonus * ownerPetMult +
          (ownerTrait?.airborneDamageBonus || 0) * ownerTraitMult;
      }
      if (target.currentLayer === 'underground') {
        dmg *=
          1 +
          (ownerTrait?.undergroundDamageBonus || 0) * ownerTraitMult +
          (ownerPet.undergroundDamageBonus || 0) * ownerPetMult;
      }

      const critChance =
        (ownerTrait?.critChance || 0) * ownerTraitMult +
        (ownerHero.critChance || 0) +
        (ownerPet.critChance || 0) * ownerPetMult +
        auraBuffs.critAura;
      if (critChance > 0 && Math.random() < critChance) {
        isCrit = true;
        dmg *= ownerTrait?.critMult || 1.7;
      }
    }

    dmg = Math.round(dmg);
    t.squash = 0.36;
    const dx = target.x - t.x;
    const dy = target.y - t.y;
    const head = t.mesh.userData.head as THREE.Object3D | undefined;
    if (head) {
      const worldHeadRot = -Math.atan2(dy, dx);
      head.rotation.y = worldHeadRot - (t.mesh.rotation.y || 0);
    }

    const behavior = unit.behavior || 'projectile';
    const hits = unit.hitsLayers || ['ground'];
    const splashScale =
      t.owner === 1
        ? 1 +
          (this.p1Trait?.splashRadiusBonus || 0) * this.p1TraitMult +
          (this.p1Pet.splashRadiusBonus || 0) * this.p1PetMult
        : 1;

    const muzzle = this.getMuzzleWorldPos(t, unit.id, t.altBarrelToggle);
    const hasMuzzleBlast =
      behavior !== 'seismic_slam' && behavior !== 'root_spikes' && behavior !== 'tectonic_boulder';
    if (hasMuzzleBlast) {
      this.spawnMuzzleFlash(
        muzzle.x3,
        muzzle.y3,
        muzzle.z3,
        muzzle.totalYaw,
        unit.glowColor,
        isCrit,
        behavior === 'gatling' ? 0.8 : unit.id === 11 ? 1.25 : 1.0
      );
      this.spawnBurst(
        muzzle.x3,
        muzzle.y3,
        muzzle.z3,
        isCrit ? '#FEF08A' : unit.glowColor,
        isCrit ? 7 : 3
      );
    } else {
      this.spawnBurst(
        this.to3DX(t.x),
        0.55,
        this.to3DZ(t.y),
        isCrit ? '#FDE047' : unit.glowColor,
        isCrit ? 8 : 4
      );
    }

    if (behavior === 'radial_thorns' || behavior === 'seismic_slam' || behavior === 'sonar_pulse') {
      const rad = (unit.splashRadius || unit.range || 150) * splashScale * WORLD_RANGE_SCALE;
      const tx3 = this.to3DX(t.x);
      const tz3 = this.to3DZ(t.y);
      this.spawnShockwave(tx3, tz3, rad * WORLD_SCALE, behavior === 'radial_thorns' ? '#FB923C' : unit.glowColor);
      if (behavior === 'radial_thorns') {
        // 8 physical barbed crimson-orange thorn lances streaking outward + glow beams
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const reach = Math.min(2.8, rad * WORLD_SCALE * 0.72);
          this.spawnDualBeam(
            tx3,
            0.85,
            tz3,
            tx3 + Math.cos(a) * reach,
            0.45,
            tz3 + Math.sin(a) * reach,
            '#FB923C',
            0.07,
            0.16
          );
          const thornP = this.projectiles.find((pr) => !pr.active);
          if (thornP) {
            thornP.active = true;
            thornP.owner = t.owner;
            thornP.x = t.x;
            thornP.y = t.y;
            thornP.zHeight = 0.85;
            thornP.vx = Math.cos(a) * 520;
            thornP.vy = Math.sin(a) * 520;
            thornP.vz = 0;
            thornP.targetBugId = null;
            thornP.targetX = t.x + Math.cos(a) * rad;
            thornP.targetY = t.y + Math.sin(a) * rad;
            thornP.damage = 0;
            thornP.splashRadius = 0;
            thornP.slowAmount = 0;
            thornP.slowDurationSec = 0;
            thornP.weakAmount = 0;
            thornP.weakDurationSec = 0;
            thornP.burnDps = 0;
            thornP.burnDurationSec = 0;
            thornP.hitsLayers = hits;
            thornP.color = '#FB923C';
            thornP.isCrit = isCrit;
            thornP.kind = 'thorn';
            thornP.life = 0.22;
            thornP.lobDuration = 0.22;
            thornP.lobProgress = 0;
            thornP.lobStartX = t.x;
            thornP.lobStartY = t.y;
            thornP.trailAccum = 0;
            configureCompositeProjectile(thornP.rig, 'thorn', '#FB923C', isCrit, this.assets);
            thornP.rig.group.rotation.set(0, -a, 0);
            thornP.rig.group.position.set(tx3, 0.85, tz3);
            thornP.rig.group.visible = true;
          }
        }
      } else if (behavior === 'sonar_pulse') {
        this.spawnShockwave(tx3, tz3, rad * WORLD_SCALE * 0.65, '#F59E0B');
        this.spawnShockwave(tx3, tz3, rad * WORLD_SCALE * 0.38, '#FEF08A');
        this.spawnBurst(tx3, 0.35, tz3, '#FCD34D', 8);
      }
      if (behavior === 'seismic_slam') this.triggerShake(0.2);
      const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
      const cap = behavior === 'seismic_slam' ? SPLASH_MAX_TARGETS : SPLASH_DEFAULT_MAX_TARGETS;
      const splashHits = selectSplashTargets(splashPool, t.x, t.y, rad, target.id, cap);
      for (const hit of splashHits) {
        const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
        this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
        this.applyUnitDebuffs(hit.bug, unit, powerMult, t.owner);
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    if (
      behavior === 'railgun_laser' ||
      behavior === 'prism_chain' ||
      behavior === 'tesla_fork' ||
      behavior === 'solar_orbital' ||
      behavior === 'yggdrasil_barrage'
    ) {
      const bx3 = this.to3DX(target.x);
      const by3 = target.currentLayer === 'airborne' ? 2.15 : 0.42;
      const bz3 = this.to3DZ(target.y);

      if (behavior === 'solar_orbital' || behavior === 'yggdrasil_barrage') {
        const spl = (unit.splashRadius || 85) * splashScale * WORLD_RANGE_SCALE;
        if (behavior === 'solar_orbital') {
          this.spawnSolarOrbitalStrike(bx3, bz3, unit.glowColor, spl * WORLD_SCALE);
        } else {
          this.spawnBeamPillar(bx3, bz3, unit.glowColor);
          const mLeft = this.getMuzzleWorldPos(t, 20, true);
          const mRight = this.getMuzzleWorldPos(t, 20, false);
          this.spawnDualBeam(mLeft.x3, mLeft.y3, mLeft.z3, bx3, by3, bz3, '#34D399', 0.14, 0.28);
          this.spawnDualBeam(mRight.x3, mRight.y3, mRight.z3, bx3, by3, bz3, '#FDE047', 0.14, 0.28);
        }
        this.spawnShockwave(bx3, bz3, spl * WORLD_SCALE, unit.glowColor);
        this.spawnShockwave(bx3, bz3, spl * WORLD_SCALE * 0.62, unit.color);
        this.triggerShake(0.24);
        const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
        const splashHits = selectSplashTargets(
          splashPool,
          target.x,
          target.y,
          spl,
          target.id,
          SPLASH_MAX_TARGETS
        );
        for (const hit of splashHits) {
          const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
          this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
          this.applyUnitDebuffs(hit.bug, unit, powerMult, t.owner);
        }
      } else {
        this.damageBug(target, dmg, t.owner, isCrit);
        this.applyUnitDebuffs(target, unit, powerMult, t.owner);
        if (behavior === 'tesla_fork') {
          this.spawnLightningFork(muzzle.x3, muzzle.y3, muzzle.z3, bx3, by3, bz3, unit.glowColor);
        } else {
          this.spawnDualBeam(
            muzzle.x3,
            muzzle.y3,
            muzzle.z3,
            bx3,
            by3,
            bz3,
            behavior === 'prism_chain' ? '#F472B6' : unit.glowColor,
            behavior === 'railgun_laser' ? 0.12 : 0.15,
            0.24
          );
          if (behavior === 'railgun_laser') {
            const len = Math.max(0.01, Math.hypot(bx3 - muzzle.x3, bz3 - muzzle.z3));
            const ex = bx3 + ((bx3 - muzzle.x3) / len) * 0.85;
            const ez = bz3 + ((bz3 - muzzle.z3) / len) * 0.85;
            this.spawnBurst(ex, by3 + 0.1, ez, '#FFFFFF', 6);
          }
        }
        this.spawnShockwave(bx3, bz3, 1.3, unit.glowColor);
        this.spawnBurst(bx3, by3, bz3, unit.glowColor, 8);
        if (behavior === 'prism_chain' || behavior === 'tesla_fork') {
          let prevX = bx3;
          let prevY = by3;
          let prevZ = bz3;
          let chains = 0;
          for (const b of this.bugs) {
            if (chains >= 2) break;
            if (
              b.id !== target.id &&
              b.hp > 0 &&
              b.targetOwner === t.owner &&
              canPlantHitLayer(hits, b.currentLayer)
            ) {
              if (Math.hypot(b.x - target.x, b.y - target.y) <= 155 * WORLD_RANGE_SCALE) {
                this.damageBug(b, Math.round(dmg * 0.72), t.owner, isCrit);
                this.applyUnitDebuffs(b, unit, powerMult, t.owner);
                const nx3 = this.to3DX(b.x);
                const ny3 = b.currentLayer === 'airborne' ? 2.15 : 0.42;
                const nz3 = this.to3DZ(b.y);
                if (behavior === 'tesla_fork') {
                  this.spawnLightningFork(prevX, prevY, prevZ, nx3, ny3, nz3, unit.glowColor);
                } else {
                  this.spawnDualBeam(prevX, prevY, prevZ, nx3, ny3, nz3, '#F9A8D4', 0.11, 0.22);
                  this.spawnShockwave(nx3, nz3, 0.95, '#F9A8D4');
                }
                this.spawnBurst(nx3, ny3, nz3, unit.glowColor, 5);
                prevX = nx3;
                prevY = ny3;
                prevZ = nz3;
                chains++;
              }
            }
          }
        }
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    if (
      behavior === 'root_spikes' ||
      behavior === 'void_chomp' ||
      behavior === 'tectonic_boulder' ||
      behavior === 'flame_cone'
    ) {
      const spl = (unit.splashRadius || 56) * splashScale * WORLD_RANGE_SCALE;
      const bx3 = this.to3DX(target.x);
      const by3 = target.currentLayer === 'airborne' ? 2.05 : 0.38;
      const bz3 = this.to3DZ(target.y);
      this.spawnShockwave(bx3, bz3, spl * WORLD_SCALE, unit.glowColor);
      this.spawnBurst(bx3, by3, bz3, unit.color, 12);

      if (behavior === 'root_spikes') {
        this.spawnActionFx('spikes', bx3, 0, bz3, 1, 0);
      } else if (behavior === 'void_chomp') {
        this.spawnActionFx('chomp', bx3, by3 + 0.15, bz3, 1, 0);
        this.spawnShockwave(bx3, bz3, spl * WORLD_SCALE * 0.68, '#E879F9');
      } else if (behavior === 'tectonic_boulder') {
        this.spawnActionFx('boulder', bx3, 0, bz3, 1, 0);
        this.spawnShockwave(bx3, bz3, spl * WORLD_SCALE * 0.6, '#FEF08A');
        this.triggerShake(0.24);
      } else if (behavior === 'flame_cone') {
        const len = Math.max(1, Math.hypot(dx, dy));
        this.spawnActionFx('flame', muzzle.x3, muzzle.y3 * 0.85, muzzle.z3, dx / len, dy / len);
      }

      const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
      const splashHits = selectSplashTargets(
        splashPool,
        target.x,
        target.y,
        spl,
        target.id,
        SPLASH_DEFAULT_MAX_TARGETS
      );
      for (const hit of splashHits) {
        const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
        this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
        this.applyUnitDebuffs(hit.bug, unit, powerMult, t.owner);
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    // Typed Composite Projectiles (direct pea / gatling / dart / lob boulder / flak / goo / acid / spore)
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    const kind: ProjectileVisualKind =
      unit.id === 5
        ? 'dart'
        : behavior === 'gatling'
        ? 'gatling'
        : behavior === 'splash_lob'
        ? 'lob'
        : behavior === 'flak_air'
        ? 'flak'
        : behavior === 'slow_goo'
        ? 'goo'
        : behavior === 'acid_puddle'
        ? 'acid'
        : behavior === 'spore_mortar'
        ? 'spore'
        : 'direct';

    const start2D = this.from3D(muzzle.x3, muzzle.z3);
    p.active = true;
    p.owner = t.owner;
    p.x = start2D.x;
    p.y = start2D.y;
    p.zHeight = muzzle.y3;
    p.targetBugId = target.id;
    p.targetX = target.x;
    p.targetY = target.y;
    p.damage = dmg;
    p.splashRadius = (unit.splashRadius || 0) * splashScale;
    p.slowAmount = unit.slowAmount || 0;
    p.slowDurationSec = unit.slowDurationSec || 2.6;
    p.weakAmount = unit.weakAmount || 0;
    p.weakDurationSec = unit.weakDurationSec || 4.0;
    p.burnDps = unit.burnDps ? Math.round(unit.burnDps * powerMult) : 0;
    p.burnDurationSec = unit.burnDurationSec || 3.8;
    p.hitsLayers = hits;
    p.color = isCrit ? '#FDE047' : unit.glowColor;
    p.isCrit = isCrit;
    p.kind = kind;
    p.life = 1.6;
    p.lobDuration = kind === 'flak' ? 0.34 : 0.42;
    p.lobProgress = 0;
    p.lobStartX = start2D.x;
    p.lobStartY = start2D.y;
    p.trailAccum = 0;

    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = behavior === 'gatling' ? 780 : kind === 'dart' ? 680 : 540;
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.vz = 0;

    configureCompositeProjectile(p.rig, kind, unit.glowColor, isCrit, this.assets);
    p.rig.group.rotation.set(0, muzzle.totalYaw, 0);
    p.rig.group.scale.setScalar(isCrit ? 1.18 : 1.0);
    p.rig.group.position.set(muzzle.x3, muzzle.y3, muzzle.z3);
    p.rig.group.visible = true;
    if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
  }

  private applyUnitDebuffs(
    b: ActiveBug,
    unit: UnitDef,
    powerMult: number,
    attackerOwner: PlayerOwner
  ) {
    if (b.hp <= 0) return;
    if (unit.slowAmount && unit.slowAmount > 0) {
      b.slowTimer = Math.max(b.slowTimer, unit.slowDurationSec || 2.6);
      b.slowMult = Math.min(b.slowMult, Math.max(0.4, 1 - unit.slowAmount));
    }
    if (unit.weakAmount && unit.weakAmount > 0) {
      b.weakTimer = Math.max(b.weakTimer, unit.weakDurationSec || 4.0);
      b.weakMult = Math.max(b.weakMult, unit.weakAmount);
    }
    if (unit.burnDps && unit.burnDps > 0) {
      const scaled = Math.round(unit.burnDps * powerMult);
      b.burnTimer = Math.max(b.burnTimer, unit.burnDurationSec || 3.8);
      b.burnDps = Math.max(b.burnDps, scaled);
      b.burnOwner = attackerOwner;
    }
  }

  private spawnBugFromUnit(
    summonerOwner: PlayerOwner,
    unit: UnitDef,
    starLevel: number,
    hpLevel = 1,
    speedLevel = 1,
    summonerTrait: SummonerTraitId | null = null,
    buffHpMult = 1,
    buffDmgMult = 1
  ) {
    if (!unit.bug) return;
    if (summonerOwner === 1 || unit.bug.isBoss) {
      soundEngine.playSummon(Boolean(unit.bug.isBoss));
    }

    // In 1v1v1 Tri-Duel, every Summoner deploys bugs simultaneously onto BOTH opposing territories!
    const targets: PlayerOwner[] = this.isTriMode
      ? ([1, 2, 3] as PlayerOwner[]).filter((o) => o !== summonerOwner)
      : [summonerOwner === 1 ? 2 : 1];

    for (const targetOwner of targets) {
      const defPaths = this.getDefensePaths(targetOwner);
      const gatePt = unit.bug.layer === 'underground' ? defPaths.underground[0] : defPaths.upper[0];
      const nextPt = unit.bug.layer === 'underground' ? defPaths.underground[1] : defPaths.upper[1];
      const dirYaw = nextPt ? -Math.atan2(nextPt.y - gatePt.y, nextPt.x - gatePt.x) : 0;
      const gx3 = this.to3DX(gatePt.x);
      const gz3 = this.to3DZ(gatePt.y);
      const gy3 = unit.bug.layer === 'airborne' ? 2.15 : 0.72;
      this.spawnRiftPortal(
        gx3,
        gy3,
        gz3,
        unit.bug.layer,
        summonerTrait,
        Boolean(unit.bug.isBoss),
        unit.glowColor,
        dirYaw
      );
      this.spawnShockwave(gx3, gz3, unit.bug.isBoss ? 3.2 : 1.55, unit.glowColor);
      this.spawnBurst(gx3, gy3, gz3, unit.glowColor, unit.bug.isBoss ? 18 : 7);

      if (unit.bug.isBoss) {
        this.triggerShake(0.35);
        this.addFloatingText(gx3, 2.2, gz3, `${unit.bug.name.toUpperCase()}!`, '#F59E0B', true);
      }
      this.spawnCustomBug(
        summonerOwner,
        unit.bug,
        starLevel,
        hpLevel,
        speedLevel,
        unit,
        summonerTrait,
        targetOwner,
        buffHpMult,
        buffDmgMult
      );
    }
  }

  private spawnCustomBug(
    summonerOwner: PlayerOwner,
    bugTpl: BugTemplate,
    starLevel: number,
    hpLevel = 1,
    speedLevel = 1,
    unit: UnitDef | null = null,
    summonerTrait: SummonerTraitId | null = null,
    explicitTargetOwner?: PlayerOwner,
    buffHpMult = 1,
    buffDmgMult = 1
  ) {
    const count = bugTpl.spawnCount || 1;
    const targetOwner: PlayerOwner = explicitTargetOwner ?? (summonerOwner === 1 ? 2 : 1);
    const defPaths = this.getDefensePaths(targetOwner);
    const hasSplit = defPaths.upper !== defPaths.lower;

    for (let i = 0; i < count; i++) {
      let path = defPaths.upper;
      if (bugTpl.layer === 'underground') {
        path = defPaths.underground;
      } else if (hasSplit && (this.nextBugId + i) % 2 === 1) {
        path = defPaths.lower;
      }

      const len = this.computePathLength(path);
      const trackMult = computeSummonerTrackMultipliers(hpLevel, speedLevel);
      const hasLoadout =
        summonerOwner === 1 || this.isOnlineAny || this.config.mode === 'ai' || this.config.mode === 'tri_ai';
      const ownerHero = summonerOwner === 1 ? this.p1Hero : summonerOwner === 2 ? this.p2Hero : this.p3Hero;
      const ownerPet = summonerOwner === 1 ? this.p1Pet : summonerOwner === 2 ? this.p2Pet : this.p3Pet;
      const ownerTrait = summonerOwner === 1 ? this.p1Trait : summonerOwner === 2 ? this.p2Trait : this.p3Trait;
      const ownerTraitMult =
        summonerOwner === 1 ? this.p1TraitMult : summonerOwner === 2 ? this.p2TraitMult : this.p3TraitMult;
      const abLeft =
        summonerOwner === 1
          ? this.heroAbilityActiveLeft
          : summonerOwner === 2
          ? this.p2AbilityActiveLeft
          : this.p3AbilityActiveLeft;

      const ascTier = summonerOwner === 1 && unit ? this.p1UnitAscensions[String(unit.id)] || 0 : 0;
      const permBugSpd = summonerOwner === 1 ? this.p1PermBonuses.bugSpeedBonus : 0;
      const traitBugHp = hasLoadout ? 1 + (ownerTrait?.bugHpBonus || 0) * ownerTraitMult : 1;
      const swarmBoostHp = hasLoadout && ownerHero.id === 'mikmik' && abLeft > 0 ? 1.35 : 1;
      const armorHpMult = summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
      const hp = Math.round(
        applyAscensionBonus(applyStarScaling(bugTpl.hp, starLevel), ascTier) *
          trackMult.hpMult *
          traitBugHp *
          swarmBoostHp *
          armorHpMult *
          buffHpMult
      );

      const ownerPetMult =
        summonerOwner === 1 ? this.p1PetMult : summonerOwner === 2 ? this.p2PetMult : this.p3PetMult;
      const traitBugSpd = hasLoadout ? (ownerTrait?.bugSpeedBonus || 0) * ownerTraitMult : 0;
      const petSpeedMult = hasLoadout ? 1 + ownerPet.bugSpeedBonus * ownerPetMult + traitBugSpd + permBugSpd : 1;
      const swiftMult = summonerTrait === 'swift' ? SWIFT_SPEED_MULT : 1;
      const speed = bugTpl.speed * trackMult.bugSpeedMult * petSpeedMult * swiftMult;
      const treeDamage = Math.round(bugTpl.treeDamage * buffDmgMult);

      const mesh = buildBugMesh(bugTpl, this.assets, summonerTrait);
      const offset = (i - (count - 1) / 2) * 16;
      const sx = path[0].x + offset * 0.5;
      const sy = path[0].y + offset;
      mesh.position.set(this.to3DX(sx), 0, this.to3DZ(sy));
      this.scene.add(mesh);

      const bug: ActiveBug = {
        id: this.nextBugId++,
        owner: summonerOwner,
        targetOwner,
        unit,
        name: bugTpl.name,
        isBoss: Boolean(bugTpl.isBoss),
        shape: bugTpl.shape,
        summonerTrait,
        hp,
        maxHp: hp,
        speed,
        treeDamage,
        bountyDew: bugTpl.bountyDew,
        baseLayer: bugTpl.layer,
        hybridToLayer: bugTpl.hybridToLayer,
        currentLayer: bugTpl.layer,
        path,
        segIndex: 0,
        segProgress: 0,
        totalProgress: 0,
        totalPathLen: len,
        x: sx,
        y: sy,
        weaveSeed: Math.random() * 10,
        hitFlash: 0,
        lastCritFlash: false,
        spawnPop: 1.0,
        erupted: false,
        slowTimer: 0,
        slowMult: 1,
        weakTimer: 0,
        weakMult: 0,
        burnTimer: 0,
        burnDps: 0,
        burnTickAccum: 0,
        burnOwner: summonerOwner,
        trailTimer: 0,
        mesh,
      };
      this.bugs.push(bug);
      if (summonerOwner === 1) this.p1BugsSummoned += 1;
    }
  }

  private computePathLength(pts: { x: number; y: number }[]): number {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    return Math.max(1, total);
  }

  private handlePlayerEliminated(owner: PlayerOwner) {
    if (!this.isOwnerAlive(owner)) return;
    if (owner === 1) this.p1Alive = false;
    else if (owner === 2) this.p2Alive = false;
    else this.p3Alive = false;

    const treeMesh =
      owner === 1 ? this.p1TreeMesh : owner === 2 ? this.p2TreeMesh : this.p3TreeMesh;
    if (treeMesh) {
      const gem = treeMesh.userData.crownGem as THREE.Object3D | undefined;
      if (gem) gem.visible = false;
      treeMesh.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          if (m.position.y >= 1.5) {
            m.material = this.assets.mat.stone;
          }
        }
      });
    }

    const tPos = this.getTreePos(owner);
    const tx3 = this.to3DX(tPos.x);
    const tz3 = this.to3DZ(tPos.y);
    this.spawnShockwave(tx3, tz3, 6.2, '#64748B');
    this.spawnBurst(tx3, 1.8, tz3, '#94A3B8', 24);
    this.triggerShake(0.45);
    this.addFloatingText(tx3, 3.8, tz3, 'FALLEN! TRAP LANE', '#94A3B8', true);
    if (owner === 1) {
      this.selectedTowerId = null;
      this.syncInspectRing();
      this.previewGroup.visible = false;
    }
    this.emitHud();
  }

  private updateBugs(dt: number) {
    const timeStoppedP1Lane = this.p1Alive && this.p1Hero.id === 'jm' && this.heroAbilityActiveLeft > 0;
    const timeStoppedP2Lane =
      this.p2Alive && this.isOnlineAny && this.p2Hero.id === 'jm' && this.p2AbilityActiveLeft > 0;
    const timeStoppedP3Lane =
      this.isTriMode && this.p3Alive && this.isOnlineTri && this.p3Hero.id === 'jm' && this.p3AbilityActiveLeft > 0;

    const mikmikBoostP1Bugs =
      this.p1Alive && this.p1Hero.id === 'mikmik' && this.heroAbilityActiveLeft > 0 ? 1.65 : 1;
    const mikmikBoostP2Bugs =
      this.p2Alive && this.isOnlineAny && this.p2Hero.id === 'mikmik' && this.p2AbilityActiveLeft > 0 ? 1.65 : 1;
    const mikmikBoostP3Bugs =
      this.isTriMode && this.p3Alive && this.isOnlineTri && this.p3Hero.id === 'mikmik' && this.p3AbilityActiveLeft > 0 ? 1.65 : 1;

    for (const b of this.bugs) {
      if (b.hp <= 0) continue;

      if (b.slowTimer > 0) {
        b.slowTimer -= dt;
        if (b.slowTimer <= 0) b.slowMult = 1;
      }

      if (b.weakTimer > 0) {
        b.weakTimer -= dt;
        if (b.weakTimer <= 0) b.weakMult = 0;
      }

      if (b.burnTimer > 0) {
        b.burnTimer -= dt;
        b.burnTickAccum += dt;
        if (b.burnTickAccum >= 0.5) {
          b.burnTickAccum -= 0.5;
          const tickDmg = Math.max(1, Math.round(b.burnDps * 0.5));
          const by3 = b.currentLayer === 'airborne' ? 2.15 : 0.48;
          this.damageBug(b, tickDmg, b.burnOwner, false);
          if (this.getAdminSettings().vfxIntensity !== 'low') {
            this.spawnBurst(this.to3DX(b.x), by3, this.to3DZ(b.y), '#FB923C', 2);
          }
        }
        if (b.hp <= 0) continue;
        if (b.burnTimer <= 0) {
          b.burnDps = 0;
          b.burnTickAccum = 0;
        }
      }

      // JM Time Stop freezes enemy bugs on target's defense lane!
      const isFrozen =
        (timeStoppedP1Lane && b.targetOwner === 1) ||
        (timeStoppedP2Lane && b.targetOwner === 2) ||
        (timeStoppedP3Lane && b.targetOwner === 3);
      const swarmMult =
        b.owner === 1 ? mikmikBoostP1Bugs : b.owner === 2 ? mikmikBoostP2Bugs : mikmikBoostP3Bugs;
      let stepDist = isFrozen ? 0 : b.speed * b.slowMult * swarmMult * dt;

      while (stepDist > 0 && b.segIndex < b.path.length - 1) {
        const a = b.path[b.segIndex];
        const c = b.path[b.segIndex + 1];
        const segLen = Math.max(1, Math.hypot(c.x - a.x, c.y - a.y));
        const remaining = segLen * (1 - b.segProgress);
        if (stepDist >= remaining) {
          stepDist -= remaining;
          b.totalProgress += remaining;
          b.segIndex += 1;
          b.segProgress = 0;
        } else {
          b.segProgress += stepDist / segLen;
          b.totalProgress += stepDist;
          stepDist = 0;
        }
      }

      if (b.segIndex >= b.path.length - 1) {
        const tPos = this.getTreePos(b.targetOwner);
        if (!this.isOwnerAlive(b.targetOwner)) {
          this.spawnBurst(this.to3DX(tPos.x), 1.1, this.to3DZ(tPos.y), '#64748B', 6);
          this.addFloatingText(this.to3DX(tPos.x), 2.5, this.to3DZ(tPos.y), 'RUIN TRAP', '#94A3B8');
          b.hp = 0;
          continue;
        }
        if (b.targetOwner === 1) {
          this.p1Hp = Math.max(0, this.p1Hp - b.treeDamage);
          this.p1TreeFlash = 0.25;
          this.triggerShake(0.32);
          soundEngine.playTreeDamage();
          if (this.isTriMode && this.p1Hp <= 0) this.handlePlayerEliminated(1);
        } else if (b.targetOwner === 2) {
          this.p2Hp = Math.max(0, this.p2Hp - b.treeDamage);
          this.p2TreeFlash = 0.25;
          if (this.isTriMode && this.p2Hp <= 0) this.handlePlayerEliminated(2);
        } else {
          this.p3Hp = Math.max(0, this.p3Hp - b.treeDamage);
          this.p3TreeFlash = 0.25;
          if (this.isTriMode && this.p3Hp <= 0) this.handlePlayerEliminated(3);
        }
        this.addFloatingText(this.to3DX(tPos.x), 3.0, this.to3DZ(tPos.y), `-${b.treeDamage}`, '#EF4444', true);
        this.spawnBurst(this.to3DX(tPos.x), 1.4, this.to3DZ(tPos.y), '#EF4444', 14);
        b.hp = 0;
        continue;
      }

      const a = b.path[b.segIndex];
      const c = b.path[b.segIndex + 1];
      b.x = a.x + (c.x - a.x) * b.segProgress;
      b.y = a.y + (c.y - a.y) * b.segProgress;

      const progress01 = b.totalProgress / b.totalPathLen;
      const nextLayer = computeEffectiveBugLayer(b.baseLayer, b.hybridToLayer, progress01);
      if (nextLayer !== b.currentLayer) {
        b.currentLayer = nextLayer;
        if (!b.erupted && nextLayer === 'airborne') {
          b.erupted = true;
          soundEngine.playErupt();
          this.spawnBurst(this.to3DX(b.x), 0.45, this.to3DZ(b.y), '#14B8A6', 14);
          this.spawnShockwave(this.to3DX(b.x), this.to3DZ(b.y), 1.8, '#5EEAD4');
          const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
          const wingGroup = b.mesh.userData.wingGroup as THREE.Group | undefined;
          if (subGroup) subGroup.visible = false;
          if (wingGroup) wingGroup.visible = true;
        }
      }

      const weave =
        b.shape === 'firefly' && !isFrozen ? Math.sin(this.matchTime * 5 + b.weaveSeed) * 0.45 : 0;
      const chillJit =
        b.slowTimer > 0 && !isFrozen ? Math.sin(this.matchTime * 22 + b.weaveSeed) * 0.04 : 0;
      b.mesh.position.set(this.to3DX(b.x) + chillJit, 0, this.to3DZ(b.y) + weave);

      if (b.summonerTrait === 'swift' && !isFrozen) {
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.085;
          const trailY = b.currentLayer === 'airborne' ? 2.15 : 0.35;
          this.spawnBurst(this.to3DX(b.x), trailY, this.to3DZ(b.y), '#38BDF8', 1);
        }
      } else if (b.burnTimer > 0 && !isFrozen && this.getAdminSettings().vfxIntensity !== 'low') {
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.16;
          const trailY = b.currentLayer === 'airborne' ? 2.15 : 0.42;
          this.spawnBurst(this.to3DX(b.x), trailY, this.to3DZ(b.y), '#FB923C', 1);
        }
      } else if (b.slowTimer > 0 && !isFrozen && this.getAdminSettings().vfxIntensity !== 'low') {
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.28;
          const trailY = b.currentLayer === 'airborne' ? 2.1 : 0.35;
          this.spawnBurst(this.to3DX(b.x), trailY, this.to3DZ(b.y), '#7DD3FC', 1);
        }
      }

      const body = b.mesh.userData.body as THREE.Group | undefined;
      if (body) {
        const heading = -Math.atan2(c.y - a.y, c.x - a.x);
        body.rotation.y = heading;
        if (b.currentLayer === 'airborne') {
          body.position.y = 2.15 + Math.sin(this.matchTime * 7 + b.weaveSeed) * 0.14;
        } else if (b.currentLayer === 'underground') {
          body.position.y = -0.22;
        } else {
          body.position.y = isFrozen ? 0 : Math.abs(Math.sin(this.matchTime * 11 + b.weaveSeed)) * 0.08;
        }
      }

      // Per-shape bug procedural animations (segments, pillbug roll, lantern glow, scythes/tail, wings)
      const segments = b.mesh.userData.segments as THREE.Mesh[] | undefined;
      if (segments && !isFrozen) {
        for (let si = 0; si < segments.length; si++) {
          const seg = segments[si];
          const baseY = (seg.userData.baseY as number | undefined) ?? seg.position.y;
          seg.position.y = baseY + Math.sin(this.matchTime * 9 - si * 0.9 + b.weaveSeed) * 0.07;
          seg.position.z = Math.cos(this.matchTime * 7 - si * 0.8 + b.weaveSeed) * 0.06;
        }
      }

      const rollShell = b.mesh.userData.rollShell as THREE.Object3D | undefined;
      if (rollShell && !isFrozen) {
        rollShell.rotation.z -= dt * 11 * b.slowMult;
      }

      const lantern = b.mesh.userData.lantern as THREE.Object3D | undefined;
      if (lantern) {
        const pulse = 1 + Math.sin(this.matchTime * 8 + b.weaveSeed) * 0.14;
        lantern.scale.setScalar(pulse);
      }

      const blades = b.mesh.userData.blades as THREE.Object3D | undefined;
      if (blades && !isFrozen) {
        blades.rotation.z = Math.sin(this.matchTime * 6 + b.weaveSeed) * 0.22;
      }

      const wings = b.mesh.userData.wings as THREE.Mesh[] | undefined;
      if (wings && b.currentLayer === 'airborne' && !isFrozen) {
        const flap = Math.sin(this.matchTime * 28 + b.weaveSeed) * 0.55;
        wings[0].rotation.x = flap;
        wings[1].rotation.x = -flap;
      }

      const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
      if (subGroup && b.currentLayer === 'underground' && !isFrozen) {
        subGroup.rotation.y += dt * 4.5;
      }

      if (b.spawnPop > 0) {
        b.spawnPop = Math.max(0, b.spawnPop - dt * 3.6);
      }
      const pPop = 1 - b.spawnPop;
      const popScale =
        b.spawnPop <= 0
          ? 1
          : pPop < 0.65
          ? THREE.MathUtils.lerp(0.28, 1.12, pPop / 0.65)
          : THREE.MathUtils.lerp(1.12, 1.0, (pPop - 0.65) / 0.35);

      const hitFlashMesh = b.mesh.userData.hitFlashMesh as THREE.Mesh | undefined;
      let hitScale = 1;
      if (b.hitFlash > 0) {
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        hitScale = 1 + (b.hitFlash / 0.14) * 0.22;
        if (hitFlashMesh) {
          hitFlashMesh.visible = true;
          hitFlashMesh.material = b.lastCritFlash
            ? this.vfxMats.hitFlashGoldMat
            : this.vfxMats.hitFlashWhiteMat;
        }
      } else if (hitFlashMesh && hitFlashMesh.visible) {
        hitFlashMesh.visible = false;
      }

      const targetBugScale = popScale * hitScale;
      if (Math.abs(b.mesh.scale.x - targetBugScale) > 0.002) {
        b.mesh.scale.setScalar(targetBugScale);
      }
    }
  }

  private updateProjectiles(dt: number) {
    const intensity = this.getAdminSettings().vfxIntensity;
    const trailCadence = intensity === 'low' ? 0.08 : intensity === 'overdrive' ? 0.022 : 0.038;

    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.rig.group.visible = false;
        continue;
      }

      p.trailAccum += dt;
      if (p.trailAccum >= trailCadence) {
        p.trailAccum = 0;
        if (intensity !== 'low' || p.isCrit) {
          this.spawnBurst(
            this.to3DX(p.x),
            p.zHeight,
            this.to3DZ(p.y),
            p.isCrit ? '#FEF08A' : p.color,
            1
          );
        }
      }

      if (p.kind === 'lob' || p.kind === 'acid' || p.kind === 'spore') {
        p.lobProgress = Math.min(1, p.lobProgress + dt / p.lobDuration);
        p.x = p.lobStartX + (p.targetX - p.lobStartX) * p.lobProgress;
        p.y = p.lobStartY + (p.targetY - p.lobStartY) * p.lobProgress;
        const arc = Math.sin(p.lobProgress * Math.PI) * 2.6;
        p.zHeight = 0.5 + arc;
        p.rig.group.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
        p.rig.group.rotation.x += dt * 10;
        p.rig.group.rotation.z += dt * 8;
        p.rig.halo.rotation.y += dt * 7;
        if (p.lobProgress >= 1) {
          this.detonateProjectile(p);
        }
        continue;
      }

      if (p.kind === 'flak') {
        p.lobProgress = Math.min(1, p.lobProgress + dt / p.lobDuration);
        p.x = p.lobStartX + (p.targetX - p.lobStartX) * p.lobProgress;
        p.y = p.lobStartY + (p.targetY - p.lobStartY) * p.lobProgress;
        p.zHeight = THREE.MathUtils.lerp(0.85, 2.2, p.lobProgress);
        p.rig.group.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
        p.rig.group.rotation.x += dt * 12;
        p.rig.group.rotation.y += dt * 12;
        if (p.lobProgress >= 1) {
          this.detonateProjectile(p);
        }
        continue;
      }

      const target =
        p.damage > 0 && p.targetBugId
          ? this.bugs.find((b) => b.id === p.targetBugId && b.hp > 0)
          : null;
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        const speed = p.kind === 'gatling' ? 780 : p.kind === 'dart' ? 680 : 580;
        if (dist < 22) {
          if (p.splashRadius > 0) {
            const rad = p.splashRadius * WORLD_RANGE_SCALE;
            this.spawnShockwave(this.to3DX(target.x), this.to3DZ(target.y), rad * WORLD_SCALE, p.color);
            const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === p.owner);
            const splashHits = selectSplashTargets(
              splashPool,
              target.x,
              target.y,
              rad,
              target.id,
              SPLASH_DEFAULT_MAX_TARGETS
            );
            for (const hit of splashHits) {
              const hitDmg = computeSplashHitDamage(p.damage, hit.isPrimary, hit.bug.summonerTrait);
              this.damageBug(hit.bug, hitDmg, p.owner, p.isCrit && hit.isPrimary);
              this.applyProjectileDebuffs(hit.bug, p);
            }
          } else {
            this.damageBug(target, p.damage, p.owner, p.isCrit);
            this.applyProjectileDebuffs(target, p);
          }
          this.spawnBurst(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y), p.color, p.isCrit ? 10 : 6);
          p.active = false;
          p.rig.group.visible = false;
          continue;
        }
        p.vx = (dx / dist) * speed;
        p.vy = (dy / dist) * speed;
        const targetH = target.currentLayer === 'airborne' ? 2.1 : 0.45;
        p.zHeight = THREE.MathUtils.lerp(p.zHeight, targetH, dt * 8);
        p.rig.group.rotation.y = -Math.atan2(p.vy, p.vx);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rig.group.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
      if (p.kind === 'dart' || p.kind === 'thorn') {
        p.rig.core.rotation.x += dt * 18;
      } else if (p.kind === 'goo') {
        p.rig.halo.rotation.z += dt * 10;
        p.rig.finA.rotation.y += dt * 9;
      }
    }
  }

  private applyProjectileDebuffs(b: ActiveBug, p: ActiveProjectile) {
    if (b.hp <= 0) return;
    if (p.slowAmount > 0) {
      b.slowTimer = Math.max(b.slowTimer, p.slowDurationSec || 2.6);
      b.slowMult = Math.min(b.slowMult, Math.max(0.4, 1 - p.slowAmount));
    }
    if (p.weakAmount > 0) {
      b.weakTimer = Math.max(b.weakTimer, p.weakDurationSec || 4.0);
      b.weakMult = Math.max(b.weakMult, p.weakAmount);
    }
    if (p.burnDps > 0) {
      b.burnTimer = Math.max(b.burnTimer, p.burnDurationSec || 3.8);
      b.burnDps = Math.max(b.burnDps, p.burnDps);
      b.burnOwner = p.owner;
    }
  }

  private detonateProjectile(p: ActiveProjectile) {
    p.active = false;
    p.rig.group.visible = false;
    const rad = Math.max(36, p.splashRadius) * WORLD_RANGE_SCALE;
    const px3 = this.to3DX(p.x);
    const pz3 = this.to3DZ(p.y);
    const burstY = p.kind === 'flak' ? 2.15 : 0.45;
    this.spawnShockwave(px3, pz3, rad * WORLD_SCALE, p.color);
    this.spawnBurst(px3, burstY, pz3, p.color, p.isCrit ? 14 : 10);

    if (p.kind === 'flak') {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + 0.25;
        const reach = Math.min(2.2, rad * WORLD_SCALE * 0.65);
        this.spawnDualBeam(
          px3,
          burstY,
          pz3,
          px3 + Math.cos(a) * reach,
          burstY + ((i % 2) * 0.45 - 0.2),
          pz3 + Math.sin(a) * reach,
          '#FDE047',
          0.075,
          0.16
        );
      }
    } else if (p.kind === 'acid') {
      this.spawnShockwave(px3, pz3, rad * WORLD_SCALE * 0.6, '#F5D0FE');
    }

    const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === p.owner);
    const splashHits = selectSplashTargets(
      splashPool,
      p.x,
      p.y,
      rad,
      p.targetBugId,
      SPLASH_DEFAULT_MAX_TARGETS
    );
    for (const hit of splashHits) {
      const hitDmg = computeSplashHitDamage(p.damage, hit.isPrimary, hit.bug.summonerTrait);
      this.damageBug(hit.bug, hitDmg, p.owner, p.isCrit && hit.isPrimary);
      this.applyProjectileDebuffs(hit.bug, p);
    }

    if (p.kind === 'acid') {
      if (this.puddles.length >= 10) {
        const oldest = this.puddles.shift();
        if (oldest) this.scene.remove(oldest.mesh);
      }
      const m = new THREE.Mesh(
        this.assets.geo.disc1,
        getToyMaterial('#D946EF', { emissive: 0.55 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(px3, 0.04, pz3);
      m.scale.setScalar(rad * WORLD_SCALE);
      this.scene.add(m);
      this.puddles.push({
        x: p.x,
        y: p.y,
        radius: rad,
        damagePerSec: Math.round(p.damage * 0.45),
        hitsLayers: p.hitsLayers,
        owner: p.owner,
        life: 3.2,
        tickTimer: 0.2,
        mesh: m,
      });
    }
  }

  private updatePuddles(dt: number) {
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pd = this.puddles[i];
      pd.life -= dt;
      pd.tickTimer -= dt;
      const baseScale = pd.radius * WORLD_SCALE;
      pd.mesh.scale.setScalar(baseScale * (0.94 + Math.sin(this.matchTime * 10 + i) * 0.06));
      if (pd.tickTimer <= 0) {
        pd.tickTimer = 0.5;
        if (this.getAdminSettings().vfxIntensity !== 'low') {
          this.spawnBurst(this.to3DX(pd.x), 0.16, this.to3DZ(pd.y), '#F0ABFC', 3);
        }
        const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === pd.owner);
        const splashHits = selectSplashTargets(
          splashPool,
          pd.x,
          pd.y,
          pd.radius,
          null,
          SPLASH_MAX_TARGETS
        );
        for (const hit of splashHits) {
          const tickDmg = computeSplashHitDamage(
            Math.round(pd.damagePerSec * 0.5),
            true,
            hit.bug.summonerTrait
          );
          this.damageBug(hit.bug, tickDmg, pd.owner);
          hit.bug.burnTimer = Math.max(hit.bug.burnTimer, 2.5);
          hit.bug.burnDps = Math.max(hit.bug.burnDps, Math.max(18, Math.round(pd.damagePerSec * 0.25)));
          hit.bug.burnOwner = pd.owner;
        }
      }
      if (pd.life <= 0) {
        this.scene.remove(pd.mesh);
        this.puddles.splice(i, 1);
      }
    }
  }

  private damageBug(b: ActiveBug, dmg: number, attackerOwner: PlayerOwner, isCrit = false) {
    if (b.hp <= 0) return;
    const weakMult = b.weakTimer > 0 && b.weakMult > 0 ? 1 + b.weakMult : 1;
    const frozenByTimeStop =
      (b.targetOwner === 1 && this.p1Alive && this.p1Hero.id === 'jm' && this.heroAbilityActiveLeft > 0) ||
      (b.targetOwner === 2 && this.isOnlineAny && this.p2Alive && this.p2Hero.id === 'jm' && this.p2AbilityActiveLeft > 0) ||
      (b.targetOwner === 3 && this.isOnlineTri && this.p3Alive && this.p3Hero.id === 'jm' && this.p3AbilityActiveLeft > 0);
    const timeStopVuln = frozenByTimeStop ? 1.15 : 1;
    const finalDmg = Math.max(1, Math.round(dmg * weakMult * timeStopVuln));
    b.hp -= finalDmg;
    b.hitFlash = 0.14;
    b.lastCritFlash = isCrit;
    if (attackerOwner === 1) this.p1DamageDealt += finalDmg;

    const bx3 = this.to3DX(b.x);
    const by3 = b.currentLayer === 'airborne' ? 2.15 : 0.48;
    const bz3 = this.to3DZ(b.y);
    if (b.summonerTrait === 'armored' && this.getAdminSettings().vfxIntensity !== 'low') {
      this.spawnBurst(bx3, by3 + 0.15, bz3, '#E2E8F0', 3);
    }
    if (isCrit) {
      this.spawnBurst(bx3, by3 + 0.2, bz3, '#FEF08A', 6);
      this.spawnShockwave(bx3, bz3, 1.05, '#FDE047');
      if (b.hp > 0) soundEngine.playCritHit();
    }

    if (isCrit || finalDmg >= 180) {
      this.addFloatingText(
        bx3,
        b.currentLayer === 'airborne' ? 2.6 : 0.9,
        bz3,
        isCrit ? `${finalDmg}!` : `${finalDmg}`,
        isCrit ? '#FDE047' : '#FFFFFF',
        isCrit
      );
    }

    if (b.hp <= 0) {
      const bountyMult =
        attackerOwner === 1
          ? 1 + (this.p1Trait?.bountyDewBonus || 0) * this.p1TraitMult
          : attackerOwner === 2 && this.isOnlineAny
          ? 1 + (this.p2Trait?.bountyDewBonus || 0) * this.p2TraitMult
          : attackerOwner === 3 && this.isOnlineTri
          ? 1 + (this.p3Trait?.bountyDewBonus || 0) * this.p3TraitMult
          : 1;
      const bounty = Math.round(b.bountyDew * bountyMult);
      if (attackerOwner === 1) {
        this.p1Dew += bounty;
        this.p1DewEarned += bounty;
        this.p1Kills += 1;
        if (this.p1Alive && this.p1Trait?.vampiricHealEvery15Kills && this.p1Kills % 12 === 0) {
          const heal = Math.round(this.p1Trait.vampiricHealEvery15Kills * this.p1TraitMult);
          this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + heal);
          this.addFloatingText(bx3, 1.4, bz3, `+${heal} HP`, '#10B981');
        }
      } else if (attackerOwner === 2) {
        this.p2Dew += bounty;
        if (this.isOnlineAny && this.p2Alive) {
          this.p2Kills += 1;
          if (this.p2Trait?.vampiricHealEvery15Kills && this.p2Kills % 12 === 0) {
            const heal = Math.round(this.p2Trait.vampiricHealEvery15Kills * this.p2TraitMult);
            this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + heal);
          }
        }
      } else {
        this.p3Dew += bounty;
        if (this.isOnlineTri && this.p3Alive) {
          this.p3Kills += 1;
          if (this.p3Trait?.vampiricHealEvery15Kills && this.p3Kills % 12 === 0) {
            const heal = Math.round(this.p3Trait.vampiricHealEvery15Kills * this.p3TraitMult);
            this.p3Hp = Math.min(this.p3MaxHp, this.p3Hp + heal);
          }
        }
      }

      if (b.summonerTrait === 'disruptor') {
        this.spawnShockwave(bx3, bz3, DISRUPTOR_RADIUS * WORLD_SCALE, '#C084FC');
        this.spawnBurst(bx3, 0.65, bz3, '#C084FC', 12);
        soundEngine.playDisruptorBurst();
        let stunnedAny = false;
        for (const tw of this.towers) {
          if (tw.owner !== b.targetOwner) continue;
          const u = UNIT_MAP[tw.unitId];
          if (!u || u.category !== 'plant') continue;
          if (Math.hypot(tw.x - b.x, tw.y - b.y) <= DISRUPTOR_RADIUS) {
            tw.disruptedTimer = Math.max(tw.disruptedTimer, DISRUPTOR_DURATION_SEC);
            stunnedAny = true;
          }
        }
        if (stunnedAny) {
          this.addFloatingText(bx3, 1.55, bz3, 'DISRUPT 2s!', '#C084FC', true);
        }
      }

      if (b.isBoss) {
        this.hitstopTimer = 0.06;
        this.triggerShake(0.45);
        this.activeBossName = null;
        this.syncMusicToMatch();
        this.spawnShockwave(bx3, bz3, 4.2, '#FDE047');
        this.spawnShockwave(bx3, bz3, 2.4, '#F59E0B');
      }

      soundEngine.playBugPop(b.isBoss, isCrit);
      const popY = b.currentLayer === 'airborne' ? 2.1 : 0.45;
      const shellColor = b.isBoss ? '#FDE047' : b.unit?.color || '#86EFAC';
      this.spawnBurst(bx3, popY, bz3, shellColor, b.isBoss ? 24 : 9);
      if (b.isBoss || bounty >= 35) {
        this.addFloatingText(bx3, 1.35, bz3, `+${bounty} DEW`, '#FDE047', b.isBoss);
      }
    }
  }

  private cleanupDeadBugs() {
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      if (this.bugs[i].hp <= 0) {
        this.scene.remove(this.bugs[i].mesh);
        this.bugs.splice(i, 1);
      }
    }
  }

  private updateVfx(dt: number) {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= 9.5 * dt;
      pt.x3 += pt.vx * dt;
      pt.y3 = Math.max(0.06, pt.y3 + pt.vy * dt);
      pt.z3 += pt.vz * dt;
      pt.mesh.position.set(pt.x3, pt.y3, pt.z3);
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 7;
      const ratio = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(pt.scale * ratio);
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.35 + p * sw.maxRadius3);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.78;
    }

    for (const bm of this.beams) {
      if (!bm.active) continue;
      bm.life -= dt;
      if (bm.life <= 0) {
        bm.active = false;
        bm.mesh.visible = false;
      } else {
        const r = bm.life / bm.maxLife;
        bm.mat.opacity = r * 0.92;
        bm.mesh.scale.x = bm.baseRadius * (0.4 + r * 0.6);
        bm.mesh.scale.y = bm.baseRadius * (0.4 + r * 0.6);
      }
    }

    for (const fx of this.actionFx) {
      if (!fx.active) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.active = false;
        fx.group.visible = false;
        continue;
      }
      const p = 1 - fx.life / fx.maxLife;
      if (fx.kind === 'spikes') {
        const h = Math.sin(p * Math.PI);
        fx.group.scale.set(1, 0.25 + h * 1.15, 1);
      } else if (fx.kind === 'chomp') {
        const topJaw = fx.group.userData.topJaw as THREE.Object3D | undefined;
        const botJaw = fx.group.userData.botJaw as THREE.Object3D | undefined;
        const gap = Math.max(0.05, 1 - p * 1.35);
        if (topJaw) topJaw.position.y = gap * 0.35;
        if (botJaw) botJaw.position.y = -gap * 0.35;
        fx.group.scale.setScalar(1.05 - p * 0.25);
      } else if (fx.kind === 'boulder') {
        fx.group.position.y = THREE.MathUtils.lerp(3.6, 0.38, Math.min(1, p * 1.25));
        fx.group.rotation.x += dt * 9;
        fx.group.rotation.z += dt * 7;
      } else if (fx.kind === 'flame') {
        const s = 0.65 + p * 0.95;
        fx.group.scale.set(s * 1.25, s * 0.9, s * 0.9);
      }
    }

    for (const mf of this.muzzleFlashes) {
      if (!mf.active) continue;
      mf.life -= dt;
      if (mf.life <= 0) {
        mf.active = false;
        mf.group.visible = false;
        continue;
      }
      const p = 1 - mf.life / mf.maxLife;
      const expand = mf.baseScale * (0.65 + p * 0.85);
      mf.group.scale.setScalar(expand);
      const fade = 1 - p;
      mf.coneMat.opacity = fade * 0.85;
      mf.ringMat.opacity = fade * 0.9;
      mf.starMat.opacity = fade;
      mf.star.rotation.x += dt * 16;
    }

    for (const rp of this.riftPortals) {
      if (!rp.active) continue;
      rp.life -= dt;
      if (rp.life <= 0) {
        rp.active = false;
        rp.group.visible = false;
        continue;
      }
      const p = 1 - rp.life / rp.maxLife;
      let env = 1;
      if (p < 0.22) {
        env = THREE.MathUtils.lerp(0.15, 1.15, p / 0.22);
      } else if (p < 0.36) {
        env = THREE.MathUtils.lerp(1.15, 1.0, (p - 0.22) / 0.14);
      } else if (p > 0.72) {
        env = Math.max(0.01, (1 - p) / 0.28);
      }
      rp.group.scale.setScalar(rp.targetScale * env);
      rp.outerRing.rotation.z += dt * 5.2;
      rp.innerRing.rotation.z -= dt * 7.8;
      rp.shardsGroup.rotation.z += dt * 4.4;
      const op = p > 0.72 ? (1 - p) / 0.28 : 1;
      rp.outerMat.opacity = 0.92 * op;
      rp.innerMat.opacity = 0.9 * op;
      rp.vortexMat.opacity = 0.78 * op;
      rp.haloMat.opacity = 0.55 * op;
      rp.shardMat.opacity = 0.9 * op;
    }

    // Sync Pooled 3D Elemental Bug Status Auras (Slow, Weak, Burn)
    let auraIdx = 0;
    const maxAuras = this.bugStatusAuras.length;
    for (const b of this.bugs) {
      if (auraIdx >= maxAuras) break;
      if (b.hp <= 0) continue;
      const hasSlow = b.slowTimer > 0;
      const hasWeak = b.weakTimer > 0;
      const hasBurn = b.burnTimer > 0;
      if (!hasSlow && !hasWeak && !hasBurn) continue;

      const rig = this.bugStatusAuras[auraIdx++];
      const baseY = b.currentLayer === 'airborne' ? 1.82 : b.currentLayer === 'underground' ? -0.1 : 0.04;
      const bugScale = (b.mesh.userData.baseScale as number | undefined) || 1;
      rig.group.position.set(this.to3DX(b.x), baseY, this.to3DZ(b.y));
      rig.group.scale.setScalar(bugScale);
      rig.slowRing.visible = hasSlow;
      rig.slowShards.visible = hasSlow;
      rig.weakRunes.visible = hasWeak;
      rig.burnOrbs.visible = hasBurn;
      if (hasSlow) {
        rig.slowRing.rotation.z -= dt * 2.2;
        rig.slowShards.rotation.y += dt * 3.1;
      }
      if (hasWeak) {
        rig.weakRunes.rotation.y -= dt * 3.6;
      }
      if (hasBurn) {
        rig.burnOrbs.rotation.y += dt * 5.2;
        const fPulse = 0.9 + Math.sin(this.matchTime * 18 + auraIdx) * 0.16;
        rig.burnOrbs.scale.set(1, fPulse, 1);
      }
      rig.group.visible = true;
    }
    for (let i = auraIdx; i < maxAuras; i++) {
      this.bugStatusAuras[i].group.visible = false;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y3 += dt * 1.1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (const m of this.ambientMotes) {
      if (this.map.id === 'frost_glacier') {
        m.mesh.position.y -= dt * (0.85 + m.speed * 0.25);
        if (m.mesh.position.y < 0.6) m.mesh.position.y = 7.4;
        m.mesh.position.x = m.baseX + Math.sin(this.matchTime * m.speed + m.phase) * 0.75;
        m.mesh.rotation.y += dt * 1.1;
      } else if (this.map.id === 'magma_forge') {
        m.mesh.position.y += dt * (0.65 + m.speed * 0.22);
        if (m.mesh.position.y > 7.2) m.mesh.position.y = 0.55;
        m.mesh.position.x = m.baseX + Math.sin(this.matchTime * 1.5 + m.phase) * 0.45;
        m.mesh.rotation.y += dt * 1.8;
      } else {
        m.mesh.position.y = m.baseY + Math.sin(this.matchTime * m.speed + m.phase) * 0.24;
        m.mesh.rotation.y += dt * 1.6;
      }
    }

    for (let i = 0; i < this.fertileRings.length; i++) {
      this.fertileRings[i].rotation.z += dt * (i % 2 === 0 ? 0.55 : -0.55);
    }
  }

  private getMuzzleWorldPos(
    t: PlacedTower,
    unitId: number,
    altBarrelToggle: boolean
  ): { x3: number; y3: number; z3: number; totalYaw: number } {
    const scale = 1 + (t.towerLevel - 1) * 0.065;
    const local = getUnitMuzzleLocalOffset(unitId, altBarrelToggle);
    const head = t.mesh.userData.head as THREE.Object3D | undefined;
    const totalYaw = (t.mesh.rotation.y || 0) + (head ? head.rotation.y : 0);
    const cosY = Math.cos(totalYaw);
    const sinY = Math.sin(totalYaw);
    return {
      x3: this.to3DX(t.x) + (local.x * cosY + local.z * sinY) * scale,
      y3: local.y * scale,
      z3: this.to3DZ(t.y) + (-local.x * sinY + local.z * cosY) * scale,
      totalYaw,
    };
  }

  private spawnMuzzleFlash(
    x3: number,
    y3: number,
    z3: number,
    yaw: number,
    color: string,
    isCrit: boolean,
    scale = 1
  ) {
    const mf = this.muzzleFlashes.find((m) => !m.active);
    if (!mf) return;
    mf.active = true;
    mf.maxLife = isCrit ? 0.19 : 0.14;
    mf.life = mf.maxLife;
    mf.baseScale = scale * (isCrit ? 1.42 : 1.0);
    mf.coneMat.color.set(color);
    mf.ringMat.color.set(isCrit ? '#FEF08A' : color);
    mf.starMat.color.set('#FFFFFF');
    mf.coneMat.opacity = 0.88;
    mf.ringMat.opacity = 0.92;
    mf.starMat.opacity = 1;
    mf.group.position.set(x3, y3, z3);
    mf.group.rotation.set(0, yaw, 0);
    mf.group.scale.setScalar(mf.baseScale * 0.65);
    mf.group.visible = true;
  }

  private spawnRiftPortal(
    x3: number,
    y3: number,
    z3: number,
    layer: MovementLayer,
    trait: SummonerTraitId | null,
    isBoss: boolean,
    unitGlow: string,
    dirYaw: number
  ) {
    let rp = this.riftPortals.find((r) => !r.active);
    if (!rp) {
      // Reuse the oldest non-boss portal so boss rifts always trigger
      rp = this.riftPortals.find((r) => !r.isBoss) || this.riftPortals[0];
    }
    if (!rp) return;
    const colors = getRiftColors(layer, trait, isBoss, unitGlow);
    rp.active = true;
    rp.isBoss = isBoss;
    rp.maxLife = isBoss ? 1.35 : 0.82;
    rp.life = rp.maxLife;
    rp.targetScale = isBoss ? 2.1 : 1.05;
    rp.outerMat.color.set(colors.outer);
    rp.innerMat.color.set(colors.inner);
    rp.vortexMat.color.set(colors.vortex);
    rp.haloMat.color.set(colors.outer);
    rp.shardMat.color.set(colors.inner);
    rp.groundHalo.position.y = -Math.max(0.15, (y3 - 0.08) / rp.targetScale);
    rp.group.position.set(x3, y3, z3);
    // Align portal disc perpendicular to lane entrance direction
    rp.group.rotation.set(0, dirYaw + Math.PI / 2, 0);
    rp.group.scale.setScalar(0.2);
    rp.group.visible = true;
  }

  private positionCylinderBetween(
    mesh: THREE.Mesh,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    thickness: number
  ) {
    this._vA.set(x1, y1, z1);
    this._vB.set(x2, y2, z2);
    this._vMid.addVectors(this._vA, this._vB).multiplyScalar(0.5);
    const dist = Math.max(0.05, this._vA.distanceTo(this._vB));
    mesh.position.copy(this._vMid);
    mesh.lookAt(this._vB);
    mesh.scale.set(thickness, thickness, dist);
  }

  private spawnPooledBeam(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color: string,
    radius = 0.12,
    duration = 0.22
  ) {
    const bm = this.beams.find((b) => !b.active);
    if (!bm) return;
    bm.active = true;
    bm.life = duration;
    bm.maxLife = duration;
    bm.baseRadius = radius;
    bm.mat.color.set(color);
    bm.mat.opacity = 0.92;
    this.positionCylinderBetween(bm.mesh, x1, y1, z1, x2, y2, z2, radius);
    bm.mesh.visible = true;
  }

  private spawnDualBeam(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    outerColor: string,
    outerRadius = 0.14,
    duration = 0.24
  ) {
    this.spawnPooledBeam(x1, y1, z1, x2, y2, z2, outerColor, outerRadius, duration);
    this.spawnPooledBeam(x1, y1, z1, x2, y2, z2, '#FFFFFF', outerRadius * 0.44, duration * 0.85);
  }

  private spawnSolarOrbitalStrike(x3: number, z3: number, color: string, splashRadius3: number) {
    this.spawnDualBeam(x3, 0.05, z3, x3, 15.0, z3, color, 0.42, 0.34);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.4;
      const ox = x3 + Math.cos(a) * Math.min(1.6, splashRadius3 * 0.55);
      const oz = z3 + Math.sin(a) * Math.min(1.6, splashRadius3 * 0.55);
      this.spawnDualBeam(ox, 0.08, oz, x3 + Math.cos(a) * 0.25, 11.5, z3 + Math.sin(a) * 0.25, '#FEF08A', 0.14, 0.28);
    }
    this.spawnShockwave(x3, z3, Math.max(1.5, splashRadius3 * 0.42), '#FFFFFF');
    this.spawnBurst(x3, 0.9, z3, color, 18);
  }

  private spawnLightningFork(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color: string
  ) {
    const m1x = THREE.MathUtils.lerp(x1, x2, 0.34) + (Math.random() - 0.5) * 0.45;
    const m1y = THREE.MathUtils.lerp(y1, y2, 0.34) + (Math.random() - 0.5) * 0.35;
    const m1z = THREE.MathUtils.lerp(z1, z2, 0.34) + (Math.random() - 0.5) * 0.45;
    const m2x = THREE.MathUtils.lerp(x1, x2, 0.68) + (Math.random() - 0.5) * 0.45;
    const m2y = THREE.MathUtils.lerp(y1, y2, 0.68) + (Math.random() - 0.5) * 0.35;
    const m2z = THREE.MathUtils.lerp(z1, z2, 0.68) + (Math.random() - 0.5) * 0.45;
    this.spawnDualBeam(x1, y1, z1, m1x, m1y, m1z, color, 0.11, 0.19);
    this.spawnDualBeam(m1x, m1y, m1z, m2x, m2y, m2z, color, 0.1, 0.19);
    this.spawnDualBeam(m2x, m2y, m2z, x2, y2, z2, color, 0.11, 0.19);
  }

  private spawnActionFx(
    kind: ActiveActionFx['kind'],
    x3: number,
    y3: number,
    z3: number,
    dirX: number,
    dirZ: number
  ) {
    const fx = this.actionFx.find((item) => !item.active && item.kind === kind);
    if (!fx) return;
    fx.active = true;
    fx.life = fx.maxLife;
    fx.x3 = x3;
    fx.y3 = y3;
    fx.z3 = z3;
    fx.dirX = dirX;
    fx.dirZ = dirZ;
    fx.group.position.set(x3, kind === 'boulder' ? 3.6 : y3, z3);
    fx.group.rotation.set(0, kind === 'flame' ? -Math.atan2(dirZ, dirX) : 0, 0);
    fx.group.scale.setScalar(1);
    fx.group.visible = true;
  }

  private updateSupportTethers(rawDt: number) {
    this.tetherTimer -= rawDt;
    if (this.tetherTimer > 0) return;
    this.tetherTimer = 0.08;

    const intensity = this.getAdminSettings().vfxIntensity;
    const maxPlantLinks = intensity === 'low' ? 6 : intensity === 'overdrive' ? 16 : 12;
    const maxSlowLinks = intensity === 'low' ? 3 : 6;
    const pulseThick = 0.065 + Math.sin(this.matchTime * 6) * 0.014;

    let used = 0;
    const poolLen = this.supportTethers.length;

    for (const sup of this.towers) {
      if (used >= poolLen) break;
      const su = UNIT_MAP[sup.unitId];
      if (!su || su.category !== 'support') continue;

      const { rangeMult } = computeLevelMultiplier(sup.towerLevel);
      const auraR = (su.auraRadius || su.range || 180) * rangeMult * WORLD_RANGE_SCALE;
      const auraR2 = auraR * auraR;
      const sx3 = this.to3DX(sup.x);
      const sz3 = this.to3DZ(sup.y);
      const sy3 = (sup.mesh.userData.coreY as number | undefined) || 1.48;
      const beamHex = sup.unitId === 43 ? '#4ADE80' : sup.unitId === 44 ? '#FBBF24' : '#818CF8';

      // Link directly to every allied Defender and Summoner inside Support aura radius
      let allyLinks = 0;
      for (const ally of this.towers) {
        if (used >= poolLen || allyLinks >= maxPlantLinks) break;
        if (ally.owner !== sup.owner || ally.id === sup.id) continue;
        const au = UNIT_MAP[ally.unitId];
        if (!au || (au.category !== 'plant' && au.category !== 'summoner')) continue;
        const dx = ally.x - sup.x;
        const dy = ally.y - sup.y;
        if (dx * dx + dy * dy <= auraR2) {
          const slot = this.supportTethers[used++];
          slot.mat.color.set(beamHex);
          slot.mat.opacity = 0.68;
          this.positionCylinderBetween(
            slot.mesh,
            sx3,
            sy3,
            sz3,
            this.to3DX(ally.x),
            0.78,
            this.to3DZ(ally.y),
            pulseThick
          );
          slot.mesh.visible = true;
          allyLinks++;
        }
      }

      // Chrono Bluebell Spire (#45): also snap frost-violet slow tethers onto nearby enemy bugs
      if (su.enemySlowAura) {
        let slowLinks = 0;
        for (const b of this.bugs) {
          if (used >= poolLen || slowLinks >= maxSlowLinks) break;
          if (b.hp <= 0 || b.targetOwner !== sup.owner) continue;
          const dx = b.x - sup.x;
          const dy = b.y - sup.y;
          if (dx * dx + dy * dy <= auraR2) {
            const slot = this.supportTethers[used++];
            slot.mat.color.set('#C084FC');
            slot.mat.opacity = 0.72;
            const by3 = b.currentLayer === 'airborne' ? 2.15 : 0.42;
            this.positionCylinderBetween(
              slot.mesh,
              sx3,
              sy3,
              sz3,
              this.to3DX(b.x),
              by3,
              this.to3DZ(b.y),
              0.055
            );
            slot.mesh.visible = true;
            slowLinks++;
          }
        }
      }
    }

    for (let i = used; i < poolLen; i++) {
      this.supportTethers[i].mesh.visible = false;
    }
  }

  private spawnBurst(x3: number, y3: number, z3: number, color: string, count: number) {
    const intensity = this.getAdminSettings().vfxIntensity;
    const mult = intensity === 'low' ? 0.5 : intensity === 'overdrive' ? 1.5 : 1;
    const total = Math.max(1, Math.round(count * mult));
    const mat = getToyMaterial(color, { emissive: 0.75 });
    let spawned = 0;
    for (const pt of this.particles) {
      if (pt.active) continue;
      pt.active = true;
      pt.x3 = x3;
      pt.y3 = y3;
      pt.z3 = z3;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      pt.vx = Math.cos(a) * spd;
      pt.vy = 2.0 + Math.random() * 4.0;
      pt.vz = Math.sin(a) * spd;
      pt.maxLife = 0.36 + Math.random() * 0.25;
      pt.life = pt.maxLife;
      pt.scale = 0.14 + Math.random() * 0.12;
      pt.mesh.material = mat;
      pt.mesh.position.set(x3, y3, z3);
      pt.mesh.visible = true;
      spawned++;
      if (spawned >= total) break;
    }
  }

  private spawnShockwave(x3: number, z3: number, maxRadius3: number, color: string) {
    const sw = this.shockwaves.find((s) => !s.active);
    if (!sw) return;
    sw.active = true;
    sw.maxLife = 0.45;
    sw.life = sw.maxLife;
    sw.maxRadius3 = maxRadius3;
    (sw.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8;
    sw.mesh.position.set(x3, 0.08, z3);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;
  }

  private spawnBeamPillar(x3: number, z3: number, color: string) {
    this.spawnPooledBeam(x3, 0.05, z3, x3, 14.5, z3, color, 0.34, 0.28);
    this.spawnPooledBeam(x3, 0.05, z3, x3, 14.5, z3, '#FFFFFF', 0.14, 0.24);
    this.spawnBurst(x3, 0.8, z3, color, 16);
  }

  private addFloatingText(
    x3: number,
    y3: number,
    z3: number,
    text: string,
    color: string,
    big = false
  ) {
    this.floatingTexts.push({ x3, y3, z3, text, color, life: 1.0, maxLife: 1.0, big });
  }

  private triggerShake(trauma: number) {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D();
  }

  private drawBadgePill(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    label: string,
    bgColor: string,
    borderColor: string,
    textColor: string
  ) {
    ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
    const textW = ctx.measureText(label).width;
    const pw = textW + 8;
    const ph = 13;
    const x = cx - pw / 2;
    const y = cy - ph / 2;
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
  }

  private renderOverlay2D() {
    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Overhead Buff Icon Pills above Buffed Defenders & Summoners ONLY
    for (const t of this.towers) {
      const u = UNIT_MAP[t.unitId];
      if (!u || (u.category !== 'plant' && u.category !== 'summoner')) continue;
      const buffs = this.getTowerAuraBuffs(t);
      const badges: { label: string; bg: string; border: string; text: string }[] = [];
      if (buffs.speedAura > 0) {
        badges.push({
          label: u.category === 'summoner' ? '⚡SUM' : '⚡SPD',
          bg: 'rgba(6, 78, 59, 0.9)',
          border: '#34D399',
          text: '#A7F3D0',
        });
      }
      if (buffs.damageAura > 0) {
        badges.push({
          label: u.category === 'summoner' ? '⚔SWM' : '⚔DMG',
          bg: 'rgba(120, 53, 15, 0.9)',
          border: '#FBBF24',
          text: '#FEF08A',
        });
      }
      if (buffs.critAura > 0) {
        badges.push({
          label: '✦CRT',
          bg: 'rgba(124, 45, 18, 0.9)',
          border: '#FB923C',
          text: '#FED7AA',
        });
      }
      if (buffs.rangeAura > 0 && u.category === 'plant') {
        badges.push({
          label: '◎RNG',
          bg: 'rgba(49, 46, 129, 0.9)',
          border: '#818CF8',
          text: '#C7D2FE',
        });
      }
      if (badges.length === 0) continue;

      this._projVec.set(this.to3DX(t.x), 2.15, this.to3DZ(t.y)).project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;

      const spacing = 36;
      const startX = sx - ((badges.length - 1) * spacing) / 2;
      for (let i = 0; i < badges.length; i++) {
        const b = badges[i];
        this.drawBadgePill(ctx, startX + i * spacing, sy, b.label, b.bg, b.border, b.text);
      }
    }

    // 2. Bug HP bars + Overhead Slow / Weak / Burn status logos
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;
      const hasSlow = b.slowTimer > 0;
      const hasWeak = b.weakTimer > 0;
      const hasBurn = b.burnTimer > 0;
      const showHp = b.hp < b.maxHp || b.isBoss;
      if (!showHp && !hasSlow && !hasWeak && !hasBurn) continue;

      const baseY = b.currentLayer === 'airborne' ? 2.85 : 1.1;
      this._projVec.set(this.to3DX(b.x), baseY, this.to3DZ(b.y)).project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;

      if (showHp) {
        const bw = b.isBoss ? 72 : 34;
        const bh = b.isBoss ? 7 : 4.5;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(sx - bw / 2 - 1, sy - 1, bw + 2, bh + 2);
        ctx.fillStyle = b.owner === 1 ? '#10B981' : b.owner === 2 ? '#EF4444' : '#38BDF8';
        ctx.fillRect(sx - bw / 2, sy, bw * Math.max(0, b.hp / b.maxHp), bh);
      }

      if (b.isBoss) {
        ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FDE047';
        ctx.fillText(b.name, sx, sy - 6);
      }

      const statusList: { label: string; bg: string; border: string; text: string }[] = [];
      if (hasSlow) {
        statusList.push({
          label: '❄SLW',
          bg: 'rgba(12, 74, 110, 0.92)',
          border: '#38BDF8',
          text: '#BAE6FD',
        });
      }
      if (hasWeak) {
        statusList.push({
          label: '◈WEK',
          bg: 'rgba(88, 28, 135, 0.92)',
          border: '#C084FC',
          text: '#E9D5FF',
        });
      }
      if (hasBurn) {
        statusList.push({
          label: '🔥BRN',
          bg: 'rgba(124, 45, 18, 0.92)',
          border: '#FB923C',
          text: '#FED7AA',
        });
      }
      if (statusList.length > 0) {
        const logoY = sy - (b.isBoss ? 19 : showHp ? 10 : 2);
        const step = 36;
        const startX = sx - ((statusList.length - 1) * step) / 2;
        for (let i = 0; i < statusList.length; i++) {
          const st = statusList[i];
          this.drawBadgePill(ctx, startX + i * step, logoY, st.label, st.bg, st.border, st.text);
        }
      }
    }

    // 3. Floating Damage / Dew / Crit Numbers
    for (const ft of this.floatingTexts) {
      this._projVec.set(ft.x3, ft.y3, ft.z3).project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `${ft.big ? '800 14px' : '700 11px'} "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }

  private syncInspectRing() {
    if (!this.selectedTowerId) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = false;
      return;
    }
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    const unit = t ? UNIT_MAP[t.unitId] : null;
    const baseR = unit?.auraRadius || unit?.range || 0;
    if (!t || !unit || (unit.category !== 'plant' && unit.category !== 'support') || !baseR) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = false;
      return;
    }
    const { rangeMult } = computeLevelMultiplier(t.towerLevel);
    const traitRange =
      unit.category === 'plant' ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
    const auraRangeBonus = unit.category === 'plant' ? this.getTowerAuraBuffs(t).rangeAura : 0;
    const r3 = baseR * rangeMult * traitRange * (1 + auraRangeBonus) * WORLD_RANGE_SCALE * WORLD_SCALE;
    this.inspectRangeFill.position.set(this.to3DX(t.x), 0.05, this.to3DZ(t.y));
    this.inspectRangeFill.scale.setScalar(r3);
    this.inspectRangeFill.visible = true;
    this.inspectRangeBorder.position.set(this.to3DX(t.x), 0.06, this.to3DZ(t.y));
    this.inspectRangeBorder.scale.setScalar(r3);
    this.inspectRangeBorder.visible = true;
  }

  private getTowerCounts(owner: PlayerOwner): TowerCounts {
    let farm = 0;
    let summoner = 0;
    let plant = 0;
    let support = 0;
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      const cat: UnitCategory = UNIT_MAP[t.unitId]?.category || 'plant';
      if (cat === 'farm') farm++;
      else if (cat === 'summoner') summoner++;
      else if (cat === 'support') support++;
      else plant++;
    }
    return { total: farm + summoner + plant + support, farm, summoner, plant, support };
  }

  private getOwnerSummonerPassiveDew(owner: PlayerOwner): number {
    let total = 0;
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      const u = UNIT_MAP[t.unitId];
      if (u && u.category === 'summoner') {
        total += getSummonerPassiveDewRate(u.rarity);
      }
    }
    return total;
  }

  private getUnitCounts(owner: PlayerOwner): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const t of this.towers) {
      if (t.owner === owner) counts[t.unitId] = (counts[t.unitId] || 0) + 1;
    }
    return counts;
  }

  private buildInspectedSnapshot(): InspectedTowerSnapshot | null {
    if (!this.selectedTowerId) return null;
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    const unit = t ? UNIT_MAP[t.unitId] : null;
    if (!t || !unit) return null;

    this._projVec.set(this.to3DX(t.x), 1.3, this.to3DZ(t.y)).project(this.camera);
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    const sx = (this._projVec.x * 0.5 + 0.5) * w;
    const sy = (-this._projVec.y * 0.5 + 0.5) * h;

    const { powerMult, rateMult } = computeLevelMultiplier(t.towerLevel);
    const nextLevels = t.towerLevel < 5 ? computeLevelMultiplier(t.towerLevel + 1) : null;
    const nextMult = nextLevels ? nextLevels.powerMult : null;

    const counts = this.getTowerCounts(t.owner);
    const categoryCount = counts[unit.category];
    const categoryMax = getMaxTowersForCategory(unit.category, this.matchTime, this.isSandbox);

    let currentStatLabel = '';
    let nextStatLabel: string | null = null;
    let statName = 'DMG';
    let statBefore = '0';
    let statAfter: string | null = null;
    let rateLabel = 'CD';
    let rateBefore = '1.0s';
    let rateAfter: string | null = null;
    let hpUpgradeCost: number | null | undefined;
    let speedUpgradeCost: number | null | undefined;
    let hpStatBefore: string | undefined;
    let hpStatAfter: string | null | undefined;
    let speedStatBefore: string | undefined;
    let speedStatAfter: string | null | undefined;

    if (unit.category === 'farm') {
      const cur = Math.round(applyStarScaling(unit.dewPerCycle || 65, t.starLevel) * powerMult);
      statName = 'DEW';
      statBefore = `+${cur}`;
      rateLabel = 'CYCLE';
      rateBefore = `${(unit.cycleSeconds || 5).toFixed(1)}s`;
      currentStatLabel = `+${cur} Dew / ${unit.cycleSeconds}s`;
      if (nextMult) {
        const nxt = Math.round(applyStarScaling(unit.dewPerCycle || 65, t.starLevel) * nextMult);
        statAfter = `+${nxt}`;
        nextStatLabel = `+${nxt} Dew`;
        rateAfter = rateBefore;
      }
    } else if (unit.category === 'support') {
      const lvBoost = 1 + (t.towerLevel - 1) * 0.14;
      const curVal = unit.speedAuraBonus
        ? `+${Math.round(unit.speedAuraBonus * lvBoost * 100)}% Spd`
        : unit.damageAuraBonus
        ? `+${Math.round(unit.damageAuraBonus * lvBoost * 100)}% DMG`
        : `+${Math.round((unit.rangeAuraBonus || 0.2) * (1 + (t.towerLevel - 1) * 0.08) * 100)}% Rng`;
      statName = 'AURA';
      statBefore = curVal;
      rateLabel = 'FIXED RNG';
      rateBefore = `${Math.round(unit.auraRadius || 180)}`;
      currentStatLabel = `${curVal} Aura`;
      if (nextLevels) {
        const nxBoost = 1 + t.towerLevel * 0.14;
        const nxVal = unit.speedAuraBonus
          ? `+${Math.round(unit.speedAuraBonus * nxBoost * 100)}% Spd`
          : unit.damageAuraBonus
          ? `+${Math.round(unit.damageAuraBonus * nxBoost * 100)}% DMG`
          : `+${Math.round((unit.rangeAuraBonus || 0.2) * (1 + t.towerLevel * 0.08) * 100)}% Rng`;
        statAfter = nxVal;
        rateAfter = rateBefore;
        nextStatLabel = nxVal;
      }
    } else if (unit.category === 'summoner' && unit.bug) {
      const trackMult = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
      const armorMult = t.summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
      const swiftMult = t.summonerTrait === 'swift' ? SWIFT_SPEED_MULT : 1;
      const curHp = Math.round(
        applyStarScaling(unit.bug.hp, t.starLevel) * trackMult.hpMult * armorMult
      );
      const curInt = (unit.spawnInterval || 4) / trackMult.spawnRateMult;
      const curSpd = Math.round(unit.bug.speed * trackMult.bugSpeedMult * swiftMult);
      statName = 'BUG HP';
      statBefore = `${curHp}`;
      rateLabel = 'SPAWN';
      rateBefore = `${curInt.toFixed(1)}s`;
      currentStatLabel = `${curHp} HP · ${curSpd} Spd / ${curInt.toFixed(1)}s`;

      hpUpgradeCost = this.isSandbox
        ? t.hpLevel >= 5
          ? null
          : 0
        : computeSummonerTrackUpgradeCost(unit.cost, t.hpLevel);
      speedUpgradeCost = this.isSandbox
        ? t.speedLevel >= 5
          ? null
          : 0
        : computeSummonerTrackUpgradeCost(unit.cost, t.speedLevel);
      hpStatBefore = `${curHp} HP`;
      hpStatAfter =
        t.hpLevel < 5
          ? `${Math.round(
              applyStarScaling(unit.bug.hp, t.starLevel) *
                computeSummonerTrackMultipliers(t.hpLevel + 1, t.speedLevel).hpMult *
                armorMult
            )} HP`
          : null;
      speedStatBefore = `${curInt.toFixed(1)}s (${curSpd})`;
      if (t.speedLevel < 5) {
        const nxTrack = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel + 1);
        const nxInt = (unit.spawnInterval || 4) / nxTrack.spawnRateMult;
        const nxSpd = Math.round(unit.bug.speed * nxTrack.bugSpeedMult * swiftMult);
        speedStatAfter = `${nxInt.toFixed(1)}s (${nxSpd})`;
      } else {
        speedStatAfter = null;
      }
      statAfter = hpStatAfter || null;
      rateAfter = t.speedLevel < 5 ? speedStatAfter : null;
      nextStatLabel = hpStatAfter || speedStatAfter || null;
    } else {
      const cur = Math.round(applyStarScaling(unit.damage || 24, t.starLevel) * powerMult);
      const curCd = 1 / Math.max(0.15, (unit.fireRate || 1) * rateMult);
      statName = 'DMG';
      statBefore = `${cur}`;
      rateLabel = 'CD';
      rateBefore = `${curCd.toFixed(2)}s`;
      currentStatLabel = `${cur} DMG · ${(unit.fireRate || 1).toFixed(1)}/s`;
      if (nextMult && nextLevels) {
        const nxt = Math.round(applyStarScaling(unit.damage || 24, t.starLevel) * nextMult);
        const nxtCd = 1 / Math.max(0.15, (unit.fireRate || 1) * nextLevels.rateMult);
        statAfter = `${nxt}`;
        rateAfter = `${nxtCd.toFixed(2)}s`;
        nextStatLabel = `${nxt} DMG`;
      }
    }

    return {
      id: t.id,
      owner: t.owner,
      unitId: t.unitId,
      level: t.towerLevel,
      hpLevel: unit.category === 'summoner' ? t.hpLevel : undefined,
      speedLevel: unit.category === 'summoner' ? t.speedLevel : undefined,
      summonerTrait: unit.category === 'summoner' ? t.summonerTrait : undefined,
      starLevel: t.starLevel,
      priority: t.priority,
      totalSpent: t.totalSpent,
      upgradeCost:
        unit.category === 'summoner'
          ? null
          : this.isSandbox
          ? t.towerLevel >= 5
            ? null
            : 0
          : computeUpgradeCost(unit.cost, t.towerLevel),
      hpUpgradeCost,
      speedUpgradeCost,
      sellRefund: this.isSandbox ? 0 : computeSellRefund(t.totalSpent),
      isFertile: t.isFertile,
      currentStatLabel,
      nextStatLabel,
      statName,
      statBefore,
      statAfter,
      rateLabel,
      rateBefore,
      rateAfter,
      hpStatBefore,
      hpStatAfter,
      speedStatBefore,
      speedStatAfter,
      categoryCount,
      categoryMax,
      autoUpgrade: this.autoUpgradeIds.has(t.id),
      screenX: sx,
      screenY: sy,
    };
  }

  private buildHudSnapshot(): HudSnapshot {
    let activeP1Bugs = 0;
    let activeP2Bugs = 0;
    let activeP3Bugs = 0;
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;
      if (b.owner === 1) activeP1Bugs++;
      else if (b.owner === 2) activeP2Bugs++;
      else activeP3Bugs++;
    }
    const p1Towers: PlacedTowerSummary[] = this.towers
      .filter((t) => this.isSandbox || t.owner === 1)
      .map((t) => {
        const u = UNIT_MAP[t.unitId];
        const lvMult = computeLevelMultiplier(t.towerLevel);
        let statLabel = '';
        if (u?.category === 'farm') {
          const yieldAmt = Math.round(
            applyStarScaling(u.dewPerCycle || 65, t.starLevel) * lvMult.powerMult
          );
          statLabel = `+${yieldAmt} Dew/${u.cycleSeconds || 5}s`;
        } else if (u?.category === 'support') {
          const lvBoost = 1 + (t.towerLevel - 1) * 0.14;
          statLabel = u.speedAuraBonus
            ? `+${Math.round(u.speedAuraBonus * lvBoost * 100)}% Spd Aura`
            : `+${Math.round((u.damageAuraBonus || 0.26) * lvBoost * 100)}% DMG Aura`;
        } else if (u?.category === 'summoner' && u.bug) {
          const tm = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
          const armorMult = t.summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
          const bHp = Math.round(applyStarScaling(u.bug.hp, t.starLevel) * tm.hpMult * armorMult);
          const intv = (u.spawnInterval || 4) / tm.spawnRateMult;
          statLabel = `${bHp} HP / ${intv.toFixed(1)}s`;
        } else if (u) {
          const dmg = Math.round(applyStarScaling(u.damage || 24, t.starLevel) * lvMult.powerMult);
          statLabel = `${dmg} DMG`;
        }
        return {
          id: t.id,
          owner: t.owner,
          unitId: t.unitId,
          level: t.towerLevel,
          hpLevel: u?.category === 'summoner' ? t.hpLevel : undefined,
          speedLevel: u?.category === 'summoner' ? t.speedLevel : undefined,
          summonerTrait: u?.category === 'summoner' ? t.summonerTrait : undefined,
          priority: t.priority,
          upgradeCost:
            u && u.category !== 'summoner'
              ? this.isSandbox
                ? t.towerLevel >= 5
                  ? null
                  : 0
                : computeUpgradeCost(u.cost, t.towerLevel)
              : null,
          hpUpgradeCost:
            u?.category === 'summoner'
              ? this.isSandbox
                ? t.hpLevel >= 5
                  ? null
                  : 0
                : computeSummonerTrackUpgradeCost(u.cost, t.hpLevel)
              : undefined,
          speedUpgradeCost:
            u?.category === 'summoner'
              ? this.isSandbox
                ? t.speedLevel >= 5
                  ? null
                  : 0
                : computeSummonerTrackUpgradeCost(u.cost, t.speedLevel)
              : undefined,
          sellRefund: this.isSandbox ? 0 : computeSellRefund(t.totalSpent),
          isFertile: t.isFertile,
          autoUpgrade: this.autoUpgradeIds.has(t.id),
          statLabel,
        };
      });

    const phase = getGamePhaseInfo(this.matchTime);
    const p1TowerCounts = this.getTowerCounts(1);
    const summonerIncomeBonus = this.getOwnerSummonerPassiveDew(1);
    return {
      isTriMode: this.isTriMode,
      p1Alive: this.p1Alive,
      p2Alive: this.p2Alive,
      p3Alive: this.p3Alive,
      p1Hp: Math.round(this.p1Hp),
      p1MaxHp: this.p1MaxHp,
      p2Hp: Math.round(this.p2Hp),
      p2MaxHp: this.p2MaxHp,
      p3Hp: Math.round(this.p3Hp),
      p3MaxHp: this.p3MaxHp,
      p1Dew: Math.floor(this.p1Dew),
      p2Dew: Math.floor(this.p2Dew),
      p3Dew: Math.floor(this.p3Dew),
      p1Name: this.config.p1Name || this.p1Hero.name,
      p2Name: this.config.p2Name || this.p2Hero.name,
      p3Name: this.config.p3Name || this.p3Hero.name,
      matchTime: this.matchTime,
      phase: phase.phase,
      passiveDewPerSec: phase.passiveDewPerSec + summonerIncomeBonus,
      summonerIncomeBonus,
      activeP1Bugs,
      activeP2Bugs,
      activeP3Bugs,
      cooldownsP1: { ...this.cooldownsP1 },
      cooldownsP2: { ...this.cooldownsP2 },
      p1TowerCounts,
      p2TowerCounts: this.getTowerCounts(2),
      p3TowerCounts: this.isTriMode ? this.getTowerCounts(3) : undefined,
      p1Towers,
      autoUpgradeIds: Array.from(this.autoUpgradeIds),
      maxSummonerCap: getMaxSummonerCap(this.matchTime),
      nextSummonerUnlockInSec: getNextSummonerIncreaseCountdownSec(this.matchTime),
      p1UnitCounts: this.getUnitCounts(1),
      p2UnitCounts: this.getUnitCounts(2),
      inspectedTower: this.buildInspectedSnapshot(),
      ghostPlacement: this.ghostState,
      nearbyTowerId: this.nearbyTowerId,
      winner: this.winner,
      p1DamageDealt: this.p1DamageDealt,
      p1BugsSummoned: this.p1BugsSummoned,
      p1DewEarned: Math.round(this.p1DewEarned),
      heroId: this.p1Hero.id,
      heroAbilityCd: this.heroAbilityCd,
      heroAbilityMaxCd: this.p1Hero.activeCooldownSec,
      heroAbilityActiveLeft: this.heroAbilityActiveLeft,
      nextBossInSec:
        this.config.seasonStageNumber === 6
          ? Math.max(0, Math.ceil(this.nextBossAtSec - this.matchTime))
          : getBossCountdownSec(this.matchTime),
      bossWaveCount: this.bossWaveCount,
      activeBossName: this.activeBossName,
      cutscene: {
        active: Boolean(this.cutsceneKind),
        kind: this.cutsceneKind,
        title: this.cutsceneTitle,
        subtitle: this.cutsceneSubtitle,
        accentColor: this.cutsceneAccent,
      },
    };
  }

  private emitHud() {
    this.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) clearTimeout(this.softTimerId);
    this.clearAllHeldInputs();
    if (this.onContextLost) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    }
    if (this.onContextRestored) {
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
    this.previewGhostValidMat.dispose();
    this.previewGhostInvalidMat.dispose();
    this.vfxMats.dispose();
    for (const pr of this.projectiles) pr.rig.haloMat.dispose();
    for (const mf of this.muzzleFlashes) {
      mf.coneMat.dispose();
      mf.ringMat.dispose();
      mf.starMat.dispose();
    }
    for (const rp of this.riftPortals) {
      rp.outerMat.dispose();
      rp.innerMat.dispose();
      rp.vortexMat.dispose();
      rp.haloMat.dispose();
      rp.shardMat.dispose();
    }
    for (const sa of this.bugStatusAuras) {
      (sa.slowRing.material as THREE.Material).dispose();
    }
    for (const bm of this.beams) bm.mat.dispose();
    for (const st of this.supportTethers) st.mat.dispose();
    this.assets.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
