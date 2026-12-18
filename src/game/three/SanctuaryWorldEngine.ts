import * as THREE from 'three';
import { soundEngine } from '../../audio/soundEngine';
import { HERO_MAP, HEROES, PET_MAP, PETS, RARITY_COLORS } from '../../data/roster';
import {
  CITADEL_ISLANDS,
  clampToCitadelWalkable,
  getSanctuaryGroundY,
  SANCTUARY_COLLIDERS,
  SANCTUARY_PORTAL_POS,
  SANCTUARY_SHRINE_MAP,
  SANCTUARY_SHRINES,
  SANCTUARY_SPAWN_POS,
  SanctuaryShrineDef,
  SanctuaryShrineId,
} from '../sanctuaryShrines';
import { LiveWorldPlayer, SpeechBubbleState } from '../../services/worldSyncClient';
import { HeroId, Rarity } from '../../types/game';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import { buildHeroMesh, buildPetMesh, getToyMaterial, setSoftwareMaterialMode } from './models';
import {
  computeCenteredOrbitCamera,
  resolveCircleObstacles,
  stepMomentumVelocity,
  WorldBounds,
} from './spatialPhysics';
import { buildStarRingPortal, StarRingPortalHandle } from './starPortalBuilder';

export type SanctuaryStageMode = SanctuaryShrineId;
export type SanctuaryPodPhase = 'ready' | 'charging' | 'revealed';

const WORLD_BOUNDS: WorldBounds = {
  minX: -34,
  maxX: 34,
  minZ: -36,
  maxZ: 30,
};

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _rayNdc = new THREE.Vector2();

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    float h = normalize(vWorldPos).y;
    // Dreamy twilight-blue zenith -> sunlit periwinkle -> warm golden-peach horizon
    vec3 nadir = vec3(0.18, 0.22, 0.42);
    vec3 horizon = vec3(0.99, 0.80, 0.68);
    vec3 midSky = vec3(0.45, 0.62, 0.94);
    vec3 zenith = vec3(0.12, 0.16, 0.38);

    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.32, h));
    col = mix(col, zenith, smoothstep(0.28, 0.88, h));
    if (h < 0.0) {
      col = mix(horizon, nadir, smoothstep(0.0, -0.55, h));
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface ShrineRig {
  def: SanctuaryShrineDef;
  group: THREE.Group;
  propGroup: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  npcGroup: THREE.Group;
  ringMesh: THREE.Mesh;
}

interface RemoteRig {
  id: string;
  group: THREE.Group;
  heroMesh: THREE.Group;
  petMesh: THREE.Group;
  heroId: string;
  petId: string;
  name: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  moving: boolean;
  jumping: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkPhase: number;
}

export class SanctuaryWorldEngine {
  private container: HTMLElement;
  private labelsCanvas: HTMLCanvasElement;
  private labelsCtx: CanvasRenderingContext2D | null;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private worldGroup = new THREE.Group();
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];

  private shrineRigs = new Map<SanctuaryShrineId, ShrineRig>();
  private shrineHitProxies: THREE.Object3D[] = [];
  private heroPedestalMeshes: { heroId: HeroId; mesh: THREE.Group; baseRot: number }[] = [];
  private spireRings: THREE.Mesh[] = [];
  private returnPortal: StarRingPortalHandle | null = null;
  private returnPortalHitProxy: THREE.Mesh | null = null;
  private moatRingMat: THREE.MeshStandardMaterial | null = null;

  private floatingLanterns: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  private cloudDrifters: { mesh: THREE.Group; baseX: number; baseY: number; baseZ: number; spd: number; phase: number }[] = [];
  private distantIslets: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  private petalMesh: THREE.InstancedMesh | null = null;
  private petalSeeds: { x: number; y: number; z: number; spd: number; sway: number; phase: number; rot: number }[] = [];
  private starPoints: THREE.Points | null = null;
  private _dummy = new THREE.Object3D();

  private playerGroup = new THREE.Group();
  private playerHeroMesh: THREE.Group;
  private playerPetMesh: THREE.Group;
  private localHeroId: HeroId;
  private localPetId: string;
  private localName = 'Warden';
  private localSessionId = '';

  // Identical Hub Plaza movement & camera physics
  private pos = new THREE.Vector3(SANCTUARY_SPAWN_POS.x, 0, SANCTUARY_SPAWN_POS.z);
  private velX = 0;
  private velZ = 0;
  private velY = 0;
  private grounded = true;
  private facingYaw = SANCTUARY_SPAWN_POS.yaw;
  private walkPhase = 0;
  private moveInput = { x: 0, y: 0 };
  private keys = new Set<string>();

  private orbitYaw = 0;
  private targetOrbitYaw = 0;
  private orbitPitch = 0.34;
  private targetOrbitPitch = 0.34;
  private orbitDist = 14.5;
  private targetOrbitDist = 14.5;
  private shiftLockActive = false;

  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartCamDist = 14.5;
  private dragging = false;
  private activePointerId: number | null = null;
  private pointerMoved = false;
  private downX = 0;
  private downY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private focusedShrine: SanctuaryShrineId | null = null;
  private podPhase: SanctuaryPodPhase = 'ready';
  private burstRarity: Rarity = 'Common';
  private burstShrine: SanctuaryShrineId = 'units';
  private previewHeroId: HeroId = 'jm';
  private nearbyShrine: SanctuaryShrineId | null = null;
  private nearPortal = false;
  private portalImmunityTimer = 1.4;
  private portalTriggered = false;
  private portalShimmerPlayed = false;
  private suspended = false;
  private chatFocused = false;

  private remoteRigs = new Map<string, RemoteRig>();
  private bubbles: Record<string, SpeechBubbleState> = {};
  private raycaster = new THREE.Raycaster();

  private onNearbyChange?: (shrine: SanctuaryShrineId | null, atPortal: boolean) => void;
  private onReturnPortal?: () => void;
  private onShrineClick?: (shrineId: SanctuaryShrineId) => void;

  private elapsed = 0;
  private lastTs = 0;
  private rafId = 0;
  private softTimerId: number | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    initialMode: SanctuaryStageMode,
    initialHeroId: HeroId,
    initialPetId = 'dewdrop_slime',
    onNearbyChange?: (shrine: SanctuaryShrineId | null, atPortal: boolean) => void,
    onReturnPortal?: () => void,
    onShrineClick?: (shrineId: SanctuaryShrineId) => void
  ) {
    this.container = container;
    this.localHeroId = initialHeroId;
    this.previewHeroId = initialHeroId;
    this.localPetId = initialPetId;
    this.burstShrine = initialMode;
    this.onNearbyChange = onNearbyChange;
    this.onReturnPortal = onReturnPortal;
    this.onShrineClick = onShrineClick;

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
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    setSoftwareMaterialMode(this.isSoftwareGl);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2D overlay canvas for crisp Shrine titles, player nameplates & Roblox-style speech bubbles
    this.labelsCanvas = document.createElement('canvas');
    this.labelsCanvas.style.position = 'absolute';
    this.labelsCanvas.style.inset = '0';
    this.labelsCanvas.style.width = '100%';
    this.labelsCanvas.style.height = '100%';
    this.labelsCanvas.style.pointerEvents = 'none';
    this.labelsCanvas.style.zIndex = '5';
    container.appendChild(this.labelsCanvas);
    this.labelsCtx = this.labelsCanvas.getContext('2d');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc7b8f5);
    this.scene.fog = new THREE.FogExp2(0xe6c8d8, 0.0095);
    this.envTex = createEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.2, 260);
    this.assets = createSharedThreeAssets(
      this.isSoftwareGl,
      this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    );

    this.buildSkyDomeAndStars();
    this.setupLights();
    this.scene.add(this.worldGroup);
    this.buildSkyIslandCitadel();

    // Local Player Avatar + Pet
    const heroDef = HERO_MAP[this.localHeroId] || HERO_MAP.jm;
    const petDef = PET_MAP[this.localPetId] || PET_MAP.dewdrop_slime;
    this.playerHeroMesh = buildHeroMesh(heroDef, this.assets);
    this.playerPetMesh = buildPetMesh(petDef, this.assets);
    this.playerGroup.add(this.playerHeroMesh);
    this.playerGroup.position.copy(this.pos);
    this.playerGroup.rotation.y = this.facingYaw;
    this.scene.add(this.playerGroup);
    this.playerPetMesh.position.set(this.pos.x + 1.15, this.pos.y, this.pos.z + 0.9);
    this.scene.add(this.playerPetMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindInputs();
    this.resize();
    this.updateCamera(1);
    this.renderer.render(this.scene, this.camera);
    this.startLoop();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private buildSkyDomeAndStars() {
    const skyMat = this.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    const skyDome = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(165, 24, 16)), skyMat);
    this.scene.add(skyDome);

    // Subtle twinkling zenith starfield
    const count = this.isSoftwareGl ? 70 : 180;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = ((i * 2.39996) % (Math.PI * 2));
      const phi = 0.22 + ((i * 0.713) % 1.02);
      const r = 132 + (i % 5) * 4;
      arr[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      arr[i * 3 + 1] = Math.cos(phi) * r + 14;
      arr[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = this.trackMat(
      new THREE.PointsMaterial({
        color: 0xfef9c3,
        size: 0.9,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.starPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starPoints);
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x4f46e5, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9c2, 1.85);
    sun.position.set(22, 34, 18);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -36;
      sun.shadow.camera.right = 36;
      sun.shadow.camera.top = 36;
      sun.shadow.camera.bottom = -36;
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rim.position.set(-20, 14, -22);
    this.scene.add(rim);
  }

  private createFloatingIslandSlab(
    x: number,
    y: number,
    z: number,
    radius: number,
    topColor: string,
    trimColor: string,
    undersideDepth = 7.5
  ) {
    const marbleMat = getToyMaterial(topColor, { roughness: 0.36, clearcoat: 0.25 });
    const trimMat = getToyMaterial(trimColor, { roughness: 0.28, metalness: 0.35 });
    const cliffMat = getToyMaterial('#64748B', { roughness: 0.82 });
    const deepCliffMat = getToyMaterial('#334155', { roughness: 0.88 });
    const mossMat = getToyMaterial('#34D399', { roughness: 0.72 });

    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Top polished walkable deck
    const deck = new THREE.Mesh(this.assets.geo.cyl1, marbleMat);
    deck.scale.set(radius, 0.65, radius);
    deck.position.y = -0.32;
    deck.receiveShadow = true;
    g.add(deck);

    // Luminous rim band
    const rim = new THREE.Mesh(this.assets.geo.torus1, trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.setScalar(radius * 0.99);
    rim.position.y = -0.06;
    g.add(rim);

    // Emerald moss fringe ring right under the marble lip
    const moss = new THREE.Mesh(this.assets.geo.cyl1, mossMat);
    moss.scale.set(radius * 1.01, 0.45, radius * 1.01);
    moss.position.y = -0.68;
    g.add(moss);

    // Tapered floating rock underside cone
    const underGeo = this.trackGeo(new THREE.ConeGeometry(radius * 0.98, undersideDepth, 12));
    const under = new THREE.Mesh(underGeo, cliffMat);
    under.rotation.x = Math.PI;
    under.position.y = -0.88 - undersideDepth / 2;
    g.add(under);

    // Secondary darker crystal/slate keel tip
    const keelGeo = this.trackGeo(new THREE.ConeGeometry(radius * 0.48, undersideDepth * 0.6, 8));
    const keel = new THREE.Mesh(keelGeo, deepCliffMat);
    keel.rotation.x = Math.PI;
    keel.position.y = -undersideDepth * 0.9 - undersideDepth * 0.25;
    g.add(keel);

    this.worldGroup.add(g);
    return g;
  }

  private buildSkyBridge(
    x1: number,
    z1: number,
    y1: number,
    x2: number,
    z2: number,
    y2: number,
    width: number,
    archHeight = 0.26,
    accentHex = '#FDE047'
  ) {
    const marbleMat = getToyMaterial('#F8FAFC', { roughness: 0.36 });
    const goldMat = this.assets.mat.goldTrim;
    const glowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentHex),
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 0.95,
        roughness: 0.2,
      })
    );

    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const segs = 7;

    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const py = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * archHeight;
      const segLen = (len / segs) + 0.24;

      const plank = new THREE.Mesh(this.assets.geo.brick1, marbleMat);
      plank.scale.set(width, 0.26, segLen);
      plank.position.set(px, py - 0.13, pz);
      plank.rotation.y = angle;
      plank.receiveShadow = true;
      this.worldGroup.add(plank);

      // Gold side curb rails
      for (const side of [-1, 1]) {
        const nx = Math.cos(angle) * side * (width / 2 - 0.16);
        const nz = -Math.sin(angle) * side * (width / 2 - 0.16);
        const curb = new THREE.Mesh(this.assets.geo.brick1, goldMat);
        curb.scale.set(0.24, 0.36, segLen);
        curb.position.set(px + nx, py + 0.08, pz + nz);
        curb.rotation.y = angle;
        this.worldGroup.add(curb);

        if (i % 2 === 1) {
          const post = new THREE.Mesh(this.assets.geo.brick1, marbleMat);
          post.scale.set(0.26, 1.05, 0.26);
          post.position.set(px + nx, py + 0.58, pz + nz);
          const orb = new THREE.Mesh(this.assets.geo.octa1, glowMat);
          orb.scale.setScalar(0.18);
          orb.position.set(px + nx, py + 1.24, pz + nz);
          this.worldGroup.add(post, orb);
        }
      }
    }
  }

  private buildBlossomTree(x: number, y: number, z: number, scale = 1.0, pinkHex = '#FBCFE8') {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#78350F', { roughness: 0.85 }));
    trunk.scale.set(0.46, 2.3, 0.46);
    trunk.position.y = 1.15;
    trunk.castShadow = true;
    const crown = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial(pinkHex, { roughness: 0.65 }));
    crown.scale.set(2.3, 1.35, 2.3);
    crown.position.y = 2.85;
    crown.castShadow = true;
    const topCrown = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#F472B6', { roughness: 0.62 }));
    topCrown.scale.set(1.45, 0.85, 1.45);
    topCrown.position.set(0.35, 3.55, -0.25);
    g.add(trunk, crown, topCrown);
    this.worldGroup.add(g);
  }

  private buildSkyIslandCitadel() {
    const goldMat = this.assets.mat.goldTrim;
    const marbleMat = getToyMaterial('#F8FAFC', { roughness: 0.34, clearcoat: 0.3 });

    // 1. Central Main Island (Unit Summon Spire)
    this.createFloatingIslandSlab(
      CITADEL_ISLANDS.center.x,
      0,
      CITADEL_ISLANDS.center.z,
      CITADEL_ISLANDS.center.radius,
      '#F8FAFC',
      '#FDE047',
      9.8
    );

    // Concentric golden marble mandala rings on the central deck
    for (const [r, hex] of [
      [11.8, '#E0E7FF'],
      [8.6, '#FEF3C7'],
      [5.6, '#DCFCE7'],
    ] as [number, string][]) {
      const disc = new THREE.Mesh(this.assets.geo.cyl1, getToyMaterial(hex, { roughness: 0.34 }));
      disc.scale.set(r, 0.06, r);
      disc.position.set(0, 0.015 + (12 - r) * 0.002, 0);
      disc.receiveShadow = true;
      this.worldGroup.add(disc);
    }

    // Shallow luminous sky-moat ring surrounding the central spire dais
    this.moatRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#38BDF8'),
        emissive: new THREE.Color('#0EA5E9'),
        emissiveIntensity: 0.48,
        roughness: 0.14,
        metalness: 0.35,
      })
    );
    const moatRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(4.1, 5.2, 48)),
      this.moatRingMat
    );
    moatRing.rotation.x = -Math.PI / 2;
    moatRing.position.set(0, 0.045, 0);
    this.worldGroup.add(moatRing);

    // Blossom trees framing the Central Island outer corners
    for (const [tx, tz] of [
      [-9.8, -8.8],
      [9.8, -8.8],
      [-9.8, 8.8],
      [9.8, 8.8],
    ]) {
      this.buildBlossomTree(tx, 0, tz, 1.05, tx < 0 ? '#FBCFE8' : '#E0E7FF');
    }

    // 2. West Satellite Island (Trait Observatory)
    this.createFloatingIslandSlab(
      CITADEL_ISLANDS.west.x,
      0,
      CITADEL_ISLANDS.west.z,
      CITADEL_ISLANDS.west.radius,
      '#F3E8FF',
      '#A855F7',
      7.2
    );
    this.buildBlossomTree(-28.4, 0, -4.6, 0.9, '#DDD6FE');
    this.buildBlossomTree(-28.4, 0, 4.6, 0.9, '#DDD6FE');

    // 3. East Satellite Island (Pet Egg Hatchery)
    this.createFloatingIslandSlab(
      CITADEL_ISLANDS.east.x,
      0,
      CITADEL_ISLANDS.east.z,
      CITADEL_ISLANDS.east.radius,
      '#CCFBF1',
      '#14B8A6',
      7.2
    );
    this.buildBlossomTree(28.4, 0, -4.6, 0.9, '#A7F3D0');
    this.buildBlossomTree(28.4, 0, 4.6, 0.9, '#A7F3D0');

    // 4. North Satellite Island (Elevated Astral Hero Hall)
    this.createFloatingIslandSlab(
      CITADEL_ISLANDS.north.x,
      CITADEL_ISLANDS.north.y,
      CITADEL_ISLANDS.north.z,
      CITADEL_ISLANDS.north.radius,
      '#FEF9C3',
      '#F59E0B',
      8.2
    );
    // Sunlit curved marble colonnade behind the 3 Hero pedestals
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + ((i / 6) * Math.PI * 0.8 + Math.PI * 0.1);
      const cx = Math.cos(a) * 7.6;
      const cz = CITADEL_ISLANDS.north.z + Math.sin(a) * 7.6;
      const col = new THREE.Mesh(this.assets.geo.cyl1, marbleMat);
      col.scale.set(0.38, 5.2, 0.38);
      col.position.set(cx, CITADEL_ISLANDS.north.y + 2.6, cz);
      col.castShadow = true;
      const cap = new THREE.Mesh(this.assets.geo.brick1, goldMat);
      cap.scale.set(0.95, 0.24, 0.95);
      cap.position.set(cx, CITADEL_ISLANDS.north.y + 5.3, cz);
      this.worldGroup.add(col, cap);
    }

    // 5. South Return Gate Island + Star-Ring Return Portal
    this.createFloatingIslandSlab(
      CITADEL_ISLANDS.southGate.x,
      0,
      CITADEL_ISLANDS.southGate.z,
      CITADEL_ISLANDS.southGate.radius,
      '#E0F2FE',
      '#38BDF8',
      5.4
    );
    this.returnPortal = buildStarRingPortal(this.assets, {
      scale: 0.92,
      isSoftwareGl: this.isSoftwareGl,
      accentHex: '#2DD4BF',
      secondaryHex: '#38BDF8',
    });
    this.returnPortal.group.position.set(SANCTUARY_PORTAL_POS.x, 0, SANCTUARY_PORTAL_POS.z);
    this.returnPortal.group.rotation.y = 0;
    this.worldGroup.add(this.returnPortal.group);

    this.returnPortalHitProxy = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7.2, 8.2, 2.4)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    this.returnPortalHitProxy.position.set(SANCTUARY_PORTAL_POS.x, 4.0, SANCTUARY_PORTAL_POS.z);
    this.worldGroup.add(this.returnPortalHitProxy);

    // 6. Arched Sky-Bridges connecting Central Island to all 3 Satellites + Return Gate
    this.buildSkyBridge(-13.4, 0, 0, -16.2, 0, 0, 4.4, 0.28, '#A855F7');
    this.buildSkyBridge(13.4, 0, 0, 16.2, 0, 0, 4.4, 0.28, '#14B8A6');
    this.buildSkyBridge(0, -12.6, 0, 0, -16.4, CITADEL_ISLANDS.north.y, 4.9, 0.14, '#F59E0B');
    this.buildSkyBridge(0, 12.6, 0, 0, 18.2, 0, 4.6, 0.18, '#38BDF8');

    // 7. Build all 4 Grand Summon Shrines & Keeper NPCs
    for (const def of SANCTUARY_SHRINES) {
      this.buildShrine(def);
    }

    // 8. Distant Floating Mineral Islets with Cascading Waterfall Ribbons
    const waterMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
      })
    );
    const isletPositions: [number, number, number, number][] = [
      [-40, 2, -26, 4.2],
      [42, 4, -22, 4.8],
      [-36, -3, 28, 3.6],
      [38, -2, 26, 3.9],
      [0, 5, -48, 5.6],
      [-52, 6, 4, 4.4],
      [52, 1, -2, 4.1],
    ];
    isletPositions.forEach(([ix, iy, iz, ir], idx) => {
      const ig = new THREE.Group();
      ig.position.set(ix, iy, iz);
      const top = new THREE.Mesh(this.assets.geo.cyl1, getToyMaterial('#6EE7B7', { roughness: 0.72 }));
      top.scale.set(ir, 0.85, ir);
      const bodyGeo = this.trackGeo(new THREE.ConeGeometry(ir * 0.96, ir * 2.2, 7));
      const body = new THREE.Mesh(bodyGeo, getToyMaterial('#64748B', { roughness: 0.88 }));
      body.rotation.x = Math.PI;
      body.position.y = -0.42 - ir * 1.1;
      ig.add(top, body);

      // Waterfall ribbon tumbling down into the clouds
      const wfGeo = this.trackGeo(new THREE.PlaneGeometry(ir * 0.42, 26));
      const wf = new THREE.Mesh(wfGeo, waterMat);
      wf.position.set(0, -12.6, ir * 0.96);
      ig.add(wf);

      this.worldGroup.add(ig);
      this.distantIslets.push({ mesh: ig, baseY: iy, phase: idx * 1.1 });
    });

    // 9. Low Drifting Volumetric-Style Cloud Banks encircling the Citadel abyss
    const cloudMat = getToyMaterial('#FFFFFF', { roughness: 0.92, emissive: 0.14 });
    const cloudCount = this.isSoftwareGl ? 10 : 18;
    for (let i = 0; i < cloudCount; i++) {
      const a = (i / cloudCount) * Math.PI * 2;
      const dist = 28 + (i % 3) * 14;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      const cy = -9.5 - (i % 4) * 2.6;
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(this.assets.geo.brick1, cloudMat);
      p1.scale.set(9.5, 2.2, 5.8);
      const p2 = new THREE.Mesh(this.assets.geo.brick1, cloudMat);
      p2.scale.set(6.2, 2.8, 4.8);
      p2.position.set(2.4, 1.0, 0.8);
      cg.add(p1, p2);
      this.worldGroup.add(cg);
      this.cloudDrifters.push({ mesh: cg, baseX: cx, baseY: cy, baseZ: cz, spd: 0.18 + (i % 3) * 0.08, phase: i * 0.7 });
    }

    // 10. Floating Warm Starlight Lanterns over the plaza and bridges
    const lanternGlowMat = getToyMaterial('#FDE68A', { emissive: 0.95, roughness: 0.2 });
    const lanternPts: [number, number, number][] = [
      [-6.8, 4.2, 6.8],
      [6.8, 4.2, 6.8],
      [-6.8, 4.2, -6.8],
      [6.8, 4.2, -6.8],
      [-14.8, 3.8, 0],
      [14.8, 3.8, 0],
      [0, 4.8, -14.8],
      [0, 3.8, 15.6],
    ];
    lanternPts.forEach(([lx, ly, lz], i) => {
      const lg = new THREE.Group();
      lg.position.set(lx, ly, lz);
      const core = new THREE.Mesh(this.assets.geo.brick1, lanternGlowMat);
      core.scale.set(0.45, 0.6, 0.45);
      const cap = new THREE.Mesh(this.assets.geo.brick1, goldMat);
      cap.scale.set(0.6, 0.12, 0.6);
      cap.position.y = 0.36;
      const base = new THREE.Mesh(this.assets.geo.brick1, goldMat);
      base.scale.set(0.54, 0.12, 0.54);
      base.position.y = -0.36;
      lg.add(core, cap, base);
      this.worldGroup.add(lg);
      this.floatingLanterns.push({ mesh: lg, baseY: ly, phase: i * 0.95 });
    });

    // 11. GPU-Instanced Drifting Celestial Blossom Petals
    const petalCount = this.isSoftwareGl ? 36 : 96;
    this.petalMesh = new THREE.InstancedMesh(
      this.trackGeo(new THREE.BoxGeometry(0.18, 0.03, 0.14)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfbcfe8, transparent: true, opacity: 0.9 })),
      petalCount
    );
    this.petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.petalSeeds = [];
    for (let i = 0; i < petalCount; i++) {
      this.petalSeeds.push({
        x: ((i * 13.7) % 56) - 28,
        y: (i * 0.77) % 9.5 + 0.8,
        z: ((i * 11.3) % 52) - 28,
        spd: 0.42 + (i % 5) * 0.14,
        sway: 0.55 + (i % 4) * 0.22,
        phase: i * 0.9,
        rot: i * 1.1,
      });
    }
    this.worldGroup.add(this.petalMesh);
  }

  private buildShrine(def: SanctuaryShrineDef) {
    const group = new THREE.Group();
    group.position.set(def.shrineX, def.terraceY, def.shrineZ);

    const accentMat = getToyMaterial(def.accentHex, { roughness: 0.22, clearcoat: 0.88 });
    const bodyMat = getToyMaterial(def.bodyColor, { roughness: 0.26, clearcoat: 0.82 });
    const trimMat = getToyMaterial(def.trimColor, { emissive: 0.45, roughness: 0.2 });
    const stoneMat = getToyMaterial('#F1F5F9', { roughness: 0.36 });

    // Stepped Shrine dais
    const ped1 = new THREE.Mesh(this.assets.geo.cyl1, stoneMat);
    ped1.scale.set(2.55, 0.34, 2.55);
    ped1.position.y = 0.17;
    ped1.receiveShadow = true;
    const ped2 = new THREE.Mesh(this.assets.geo.cyl1, accentMat);
    ped2.scale.set(1.9, 0.24, 1.9);
    ped2.position.y = 0.44;
    group.add(ped1, ped2);

    // Glowing floor halo ring
    const ringMesh = new THREE.Mesh(this.assets.geo.torus1, accentMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.scale.setScalar(2.75);
    ringMesh.position.y = 0.08;
    group.add(ringMesh);

    // Tall translucent Sky Beam
    const beamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: def.accentHex,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beamHeight = def.id === 'units' ? 14.5 : 8.5;
    const beam = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.65, 1.45, beamHeight, 16, 1, true)),
      beamMat
    );
    beam.position.y = beamHeight / 2;
    group.add(beam);

    const propGroup = new THREE.Group();
    propGroup.position.y = def.id === 'units' ? 2.15 : 1.75;

    if (def.id === 'units') {
      // Towering Central Unit Summon Spire with counter-rotating astrolabe rings!
      this.spireRings = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const ob = new THREE.Mesh(this.assets.geo.brick1, stoneMat);
        ob.scale.set(0.45, 2.8, 0.45);
        ob.position.set(Math.cos(a) * 2.1, 1.4, Math.sin(a) * 2.1);
        ob.castShadow = true;
        const gCap = new THREE.Mesh(this.assets.geo.octa1, trimMat);
        gCap.scale.setScalar(0.32);
        gCap.position.set(Math.cos(a) * 2.1, 3.05, Math.sin(a) * 2.1);
        group.add(ob, gCap);
      }
      const core = new THREE.Mesh(this.assets.geo.octa1, accentMat);
      core.scale.set(0.95, 1.65, 0.95);
      const innerPod = new THREE.Mesh(this.assets.geo.brick1, bodyMat);
      innerPod.scale.set(0.82, 0.72, 0.82);
      innerPod.position.y = -0.35;
      const crown = new THREE.Mesh(this.assets.geo.octa1, trimMat);
      crown.scale.set(0.45, 0.85, 0.45);
      crown.position.y = 2.05;
      propGroup.add(core, innerPod, crown);

      for (let ri = 0; ri < 2; ri++) {
        const sRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(ri === 0 ? 1.85 : 2.35, 0.1, 10, 42)),
          ri === 0 ? this.assets.mat.goldTrim : accentMat
        );
        sRing.position.y = 2.15;
        group.add(sRing);
        this.spireRings.push(sRing);
      }
    } else if (def.id === 'traits') {
      // Ancient Trait Observatory floating rune core + orbital shards
      const rune = new THREE.Mesh(this.assets.geo.octa1, accentMat);
      rune.scale.set(0.82, 1.38, 0.82);
      const halo1 = new THREE.Mesh(this.assets.geo.torus1, trimMat);
      halo1.rotation.x = Math.PI / 2.2;
      halo1.scale.setScalar(1.25);
      const halo2 = new THREE.Mesh(this.assets.geo.torus1, this.assets.mat.goldTrim);
      halo2.rotation.y = Math.PI / 3;
      halo2.scale.setScalar(1.0);
      propGroup.add(rune, halo1, halo2);
      for (let oi = 0; oi < 4; oi++) {
        const oa = (oi / 4) * Math.PI * 2;
        const orb = new THREE.Mesh(
          this.assets.geo.octa1,
          getToyMaterial(oi % 2 === 0 ? '#FDE047' : '#38BDF8', { emissive: 0.9 })
        );
        orb.scale.set(0.24, 0.42, 0.24);
        orb.position.set(Math.cos(oa) * 1.45, Math.sin(oa) * 0.24, Math.sin(oa) * 1.45);
        propGroup.add(orb);
      }
    } else if (def.id === 'pets') {
      // ALL 12 Elemental Pet Eggs orbiting a gleaming Mythic Centerpiece Egg!
      const nest = new THREE.Mesh(this.assets.geo.torus1, this.assets.mat.goldTrim);
      nest.rotation.x = Math.PI / 2;
      nest.scale.setScalar(1.48);
      nest.position.y = -0.7;
      propGroup.add(nest);

      const makeEgg = (shellHex: string, accentHex: string, s: number) => {
        const eg = new THREE.Group();
        eg.scale.setScalar(s);
        const sMat = getToyMaterial(shellHex, { roughness: 0.14, clearcoat: 0.95 });
        const bMat = getToyMaterial(accentHex, { emissive: 0.55, roughness: 0.18 });
        const base = new THREE.Mesh(this.assets.geo.cyl1, sMat);
        base.scale.set(0.45, 0.52, 0.45);
        const band = new THREE.Mesh(this.assets.geo.torus1, bMat);
        band.rotation.x = Math.PI / 2;
        band.scale.setScalar(0.45);
        const top = new THREE.Mesh(this.assets.geo.octa1, sMat);
        top.scale.set(0.36, 0.42, 0.36);
        top.position.y = 0.42;
        eg.add(base, band, top);
        return eg;
      };

      const centerEgg = makeEgg('#FEF9C3', '#F59E0B', 1.25);
      centerEgg.position.y = 0.15;
      propGroup.add(centerEgg);

      PETS.slice(0, 12).forEach((pet, idx) => {
        const a = (idx / Math.min(12, PETS.length)) * Math.PI * 2;
        const r = 1.95;
        const egg = makeEgg(pet.eggColor, pet.eggAccent, 0.56);
        egg.position.set(Math.cos(a) * r, -0.35 + (idx % 2) * 0.25, Math.sin(a) * r);
        propGroup.add(egg);
      });
    } else {
      // Astral Hero Hall: Live rotating full-3D pedestals for ALL 3 Heroes (JM, Raizel, Mikmik)!
      this.heroPedestalMeshes = [];
      const heroSlots: { heroId: HeroId; lx: number; lz: number; scale: number }[] = [
        { heroId: 'jm', lx: 0, lz: 0, scale: 1.48 },
        { heroId: 'raizel', lx: -3.2, lz: -1.2, scale: 1.26 },
        { heroId: 'mikmik', lx: 3.2, lz: -1.2, scale: 1.26 },
      ];
      for (const slot of heroSlots) {
        const heroDef = HERO_MAP[slot.heroId] || HEROES[0];
        if (slot.lx !== 0) {
          const sp = new THREE.Mesh(this.assets.geo.cyl1, stoneMat);
          sp.scale.set(1.22, 0.32, 1.22);
          sp.position.set(slot.lx, 0.16, slot.lz);
          const sRing = new THREE.Mesh(this.assets.geo.torus1, getToyMaterial(heroDef.accentColor, { emissive: 0.55 }));
          sRing.rotation.x = Math.PI / 2;
          sRing.scale.setScalar(1.26);
          sRing.position.set(slot.lx, 0.34, slot.lz);
          group.add(sp, sRing);
        }
        const hMesh = buildHeroMesh(heroDef, this.assets);
        hMesh.scale.setScalar(slot.scale);
        hMesh.position.set(slot.lx, slot.lx === 0 ? 0.58 : 0.34, slot.lz);
        group.add(hMesh);
        this.heroPedestalMeshes.push({ heroId: slot.heroId, mesh: hMesh, baseRot: slot.lx * 0.2 });
      }
      propGroup.position.y = 0.5;
    }

    group.add(propGroup);
    this.worldGroup.add(group);

    // Click proxy for shrine opening
    const proxy = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(2.8, 2.8, 5.4, 8)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    proxy.position.set(def.shrineX, def.terraceY + 2.6, def.shrineZ);
    proxy.userData.shrineId = def.id;
    this.worldGroup.add(proxy);
    this.shrineHitProxies.push(proxy);

    // Sculpted Shrine Keeper NPC standing beside the shrine
    const npcGroup = this.buildNpcFigure(def);
    npcGroup.position.set(def.npcX, def.terraceY, def.npcZ);
    npcGroup.rotation.y = def.npcYaw;
    this.worldGroup.add(npcGroup);

    this.shrineRigs.set(def.id, {
      def,
      group,
      propGroup,
      beamMat,
      npcGroup,
      ringMesh,
    });
  }

  private buildNpcFigure(def: SanctuaryShrineDef): THREE.Group {
    const g = new THREE.Group();
    const robeMat = getToyMaterial(def.bodyColor, { roughness: 0.38 });
    const trimMat = getToyMaterial(def.trimColor, { roughness: 0.3 });
    const skinMat = getToyMaterial('#FDE68A', { roughness: 0.5 });

    const legs = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#1E293B'));
    legs.scale.set(0.56, 0.55, 0.38);
    legs.position.y = 0.28;
    const torso = new THREE.Mesh(this.assets.geo.brick1, robeMat);
    torso.scale.set(0.7, 0.72, 0.44);
    torso.position.y = 0.9;
    torso.castShadow = true;
    const sash = new THREE.Mesh(this.assets.geo.brick1, trimMat);
    sash.scale.set(0.74, 0.16, 0.48);
    sash.position.y = 0.68;
    const head = new THREE.Mesh(this.assets.geo.brick1, skinMat);
    head.scale.set(0.54, 0.54, 0.54);
    head.position.y = 1.54;
    head.castShadow = true;
    const hat = new THREE.Mesh(this.assets.geo.brick1, trimMat);
    hat.scale.set(0.68, 0.22, 0.68);
    hat.position.y = 1.9;
    const marker = new THREE.Mesh(this.assets.geo.octa1, trimMat);
    marker.scale.set(0.16, 0.26, 0.16);
    marker.position.y = 2.42;
    g.userData.marker = marker;
    g.add(legs, torso, sash, head, hat, marker);
    return g;
  }

  public setLocalProfile(sessionId: string, name: string, heroId: HeroId, petId: string) {
    this.localSessionId = sessionId;
    this.localName = name || 'Warden';
    if (heroId !== this.localHeroId) {
      this.localHeroId = heroId;
      this.playerGroup.remove(this.playerHeroMesh);
      this.playerHeroMesh = buildHeroMesh(HERO_MAP[heroId] || HERO_MAP.jm, this.assets);
      this.playerGroup.add(this.playerHeroMesh);
    }
    if (petId !== this.localPetId) {
      this.localPetId = petId;
      this.scene.remove(this.playerPetMesh);
      this.playerPetMesh = buildPetMesh(PET_MAP[petId] || PET_MAP.dewdrop_slime, this.assets);
      this.scene.add(this.playerPetMesh);
    }
  }

  public setState(
    mode: SanctuaryStageMode,
    podPhase: SanctuaryPodPhase,
    heroId: HeroId,
    rarity: Rarity = 'Common'
  ) {
    this.burstShrine = mode;
    this.podPhase = podPhase;
    this.burstRarity = rarity;
    this.previewHeroId = heroId;
  }

  public focusShrine(shrineId: SanctuaryShrineId | null) {
    this.focusedShrine = shrineId;
  }

  public warpToShrine(shrineId: SanctuaryShrineId) {
    const def = SANCTUARY_SHRINE_MAP[shrineId];
    if (!def) return;
    this.pos.set(def.warpX, getSanctuaryGroundY(def.warpX, def.warpZ), def.warpZ);
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.facingYaw = def.warpYaw;
    this.targetOrbitYaw = def.warpYaw + Math.PI;
    this.orbitYaw = this.targetOrbitYaw;
  }

  public setMoveInput(x: number, y: number) {
    this.moveInput.x = x;
    this.moveInput.y = y;
  }

  public jump() {
    if (this.grounded && !this.suspended && !this.chatFocused) {
      this.velY = 8.4;
      this.grounded = false;
    }
  }

  public setSuspended(flag: boolean) {
    this.suspended = flag;
    if (flag) {
      this.keys.clear();
      this.moveInput.x = 0;
      this.moveInput.y = 0;
    }
  }

  public setChatFocused(flag: boolean) {
    this.chatFocused = flag;
    if (flag) {
      this.keys.clear();
      this.moveInput.x = 0;
      this.moveInput.y = 0;
    }
  }

  public zoomCamera(delta: number) {
    this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist + delta, 6.0, 26.0);
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number) {
    if (this.focusedShrine) return;
    this.targetOrbitYaw += deltaYaw;
    this.targetOrbitPitch = THREE.MathUtils.clamp(this.targetOrbitPitch + deltaPitch, 0.16, 1.05);
  }

  public setShiftLockActive(active: boolean) {
    this.shiftLockActive = active;
  }

  public getHeroPose() {
    return {
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      yaw: this.facingYaw,
      moving: Math.hypot(this.velX, this.velZ) > 0.25,
      jumping: !this.grounded,
    };
  }

  public setLiveWorldPlayers(players: LiveWorldPlayer[]) {
    const keepIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.localSessionId) continue;
      keepIds.add(p.id);
      const existing = this.remoteRigs.get(p.id);
      if (existing) {
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.targetZ = p.z;
        existing.targetYaw = p.yaw;
        existing.moving = p.moving;
        existing.jumping = p.jumping;
        existing.name = p.displayName;
        if (existing.heroId !== p.heroId) {
          existing.heroId = p.heroId;
          existing.group.remove(existing.heroMesh);
          existing.heroMesh = buildHeroMesh(HERO_MAP[p.heroId as HeroId] || HERO_MAP.jm, this.assets);
          existing.group.add(existing.heroMesh);
        }
        if (existing.petId !== p.petId) {
          existing.petId = p.petId;
          this.scene.remove(existing.petMesh);
          existing.petMesh = buildPetMesh(PET_MAP[p.petId] || PET_MAP.dewdrop_slime, this.assets);
          this.scene.add(existing.petMesh);
        }
      } else {
        const group = new THREE.Group();
        const heroMesh = buildHeroMesh(HERO_MAP[p.heroId as HeroId] || HERO_MAP.jm, this.assets);
        const petMesh = buildPetMesh(PET_MAP[p.petId] || PET_MAP.dewdrop_slime, this.assets);
        group.add(heroMesh);
        group.position.set(p.x, p.y, p.z);
        petMesh.position.set(p.x + 1.0, p.y, p.z + 0.8);
        this.scene.add(group, petMesh);
        this.remoteRigs.set(p.id, {
          id: p.id,
          group,
          heroMesh,
          petMesh,
          heroId: p.heroId,
          petId: p.petId,
          name: p.displayName,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          moving: p.moving,
          jumping: p.jumping,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          walkPhase: 0,
        });
      }
    }

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(rig.group);
        this.scene.remove(rig.petMesh);
        this.remoteRigs.delete(id);
      }
    }
  }

  public setSpeechBubbles(record: Record<string, SpeechBubbleState>) {
    this.bubbles = record;
  }

  private bindInputs() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartCamDist = this.targetOrbitDist;
        this.dragging = false;
        this.activePointerId = null;
        return;
      }
      if (this.activePointerId !== null && this.activePointerId !== e.pointerId) return;
      this.dragging = true;
      this.activePointerId = e.pointerId;
      this.pointerMoved = false;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      dom.setPointerCapture?.(e.pointerId);
    });
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    dom.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomCamera(e.deltaY * 0.012);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.pinchStartDist > 0) {
        const delta = (this.pinchStartDist - dist) * 0.045;
        this.targetOrbitDist = THREE.MathUtils.clamp(this.pinchStartCamDist + delta, 6.0, 26.0);
      }
      return;
    }
    if (!this.dragging || this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) {
      this.pointerMoved = true;
    }
    this.targetOrbitYaw -= dx * 0.008;
    this.targetOrbitPitch = THREE.MathUtils.clamp(this.targetOrbitPitch + dy * 0.005, 0.16, 1.05);
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointerId !== e.pointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    try {
      this.renderer.domElement.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }

    if (!this.pointerMoved && !this.suspended && !this.chatFocused) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _rayNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_rayNdc, this.camera);

      if (this.returnPortalHitProxy && !this.portalTriggered) {
        const rpHits = this.raycaster.intersectObject(this.returnPortalHitProxy, false);
        if (rpHits.length > 0) {
          this.portalTriggered = true;
          soundEngine.playPortalShimmer();
          this.onReturnPortal?.();
          return;
        }
      }
      if (this.shrineHitProxies.length > 0) {
        const sHits = this.raycaster.intersectObjects(this.shrineHitProxies, false);
        if (sHits.length > 0) {
          const id = sHits[0].object.userData.shrineId as SanctuaryShrineId | undefined;
          if (id) {
            this.onShrineClick?.(id);
          }
        }
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    if (this.suspended || this.chatFocused) return;
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === ' ') {
      e.preventDefault();
      this.jump();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.labelsCanvas.width = Math.round(w * dpr);
    this.labelsCanvas.height = Math.round(h * dpr);
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.elapsed += dt;

      this.stepSimulation(dt);
      this.updateAnimations(dt);
      this.updateCamera(dt);

      this.renderer.render(this.scene, this.camera);
      this.drawOverlayLabels();
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
  }

  private stepSimulation(dt: number) {
    let inX = this.moveInput.x;
    let inY = this.moveInput.y;
    if (!this.suspended && !this.chatFocused) {
      if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) inY -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) inY += 1;
    }

    // Exact Hub Plaza velocity feel
    const mv = stepMomentumVelocity(
      this.velX,
      this.velZ,
      inX,
      inY,
      this.orbitYaw,
      26,
      14,
      7.4,
      dt
    );
    this.velX = mv.vx;
    this.velZ = mv.vz;

    if (this.shiftLockActive && !this.suspended && !this.chatFocused && !this.focusedShrine) {
      const desiredYaw = this.orbitYaw + Math.PI;
      let diff = desiredYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 18);
    } else if (mv.targetYaw !== null) {
      let diff = mv.targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 12);
    }

    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const res = resolveCircleObstacles(
      prevX + this.velX * dt,
      prevZ + this.velZ * dt,
      0.56,
      SANCTUARY_COLLIDERS,
      WORLD_BOUNDS
    );
    const clamped = clampToCitadelWalkable(res.x, res.z, prevX, prevZ);
    this.pos.x = clamped.x;
    this.pos.z = clamped.z;

    const floorY = getSanctuaryGroundY(this.pos.x, this.pos.z);
    if (!this.grounded || this.pos.y > floorY + 0.02 || this.velY > 0) {
      this.velY -= 24 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= floorY) {
        this.pos.y = floorY;
        this.velY = 0;
        this.grounded = true;
      }
    } else {
      this.pos.y = THREE.MathUtils.damp(this.pos.y, floorY, 16, dt);
    }

    this.playerGroup.position.copy(this.pos);
    this.playerGroup.rotation.y = this.facingYaw;

    // Smooth pet follow
    const pGoalX = this.pos.x - Math.sin(this.facingYaw + 0.75) * 1.35;
    const pGoalZ = this.pos.z - Math.cos(this.facingYaw + 0.75) * 1.35;
    this.playerPetMesh.position.x = THREE.MathUtils.damp(this.playerPetMesh.position.x, pGoalX, 6, dt);
    this.playerPetMesh.position.z = THREE.MathUtils.damp(this.playerPetMesh.position.z, pGoalZ, 6, dt);
    this.playerPetMesh.position.y = this.pos.y + Math.sin(this.elapsed * 3.8) * 0.12;
    this.playerPetMesh.rotation.y = this.facingYaw;

    // Proximity checks for Shrines & automatic walk-in Return Portal
    let closestShrine: SanctuaryShrineId | null = null;
    let bestDist = Infinity;
    for (const def of SANCTUARY_SHRINES) {
      const dNpc = Math.hypot(this.pos.x - def.npcX, this.pos.z - def.npcZ);
      const dShrine = Math.hypot(this.pos.x - def.shrineX, this.pos.z - def.shrineZ);
      const d = Math.min(dNpc, dShrine);
      if (d <= def.interactRadius && d < bestDist) {
        bestDist = d;
        closestShrine = def.id;
      }
    }

    const portalDist = Math.hypot(this.pos.x - SANCTUARY_PORTAL_POS.x, this.pos.z - SANCTUARY_PORTAL_POS.z);
    const atPortal = portalDist <= 4.2;

    if (closestShrine !== this.nearbyShrine || atPortal !== this.nearPortal) {
      this.nearbyShrine = closestShrine;
      this.nearPortal = atPortal;
      this.onNearbyChange?.(closestShrine, atPortal);
    }

    if (this.portalImmunityTimer > 0) {
      this.portalImmunityTimer = Math.max(0, this.portalImmunityTimer - dt);
    }
    if (this.returnPortal) {
      const boost = Math.max(0, Math.min(1, (8.5 - portalDist) / 5.5));
      this.returnPortal.update(this.elapsed, dt, boost);
      if (portalDist < 6.4 && !this.portalShimmerPlayed && this.portalImmunityTimer <= 0) {
        this.portalShimmerPlayed = true;
        soundEngine.playPortalShimmer();
      } else if (portalDist > 8.2) {
        this.portalShimmerPlayed = false;
      }
      if (
        !this.portalTriggered &&
        !this.suspended &&
        this.portalImmunityTimer <= 0 &&
        Math.abs(this.pos.x - SANCTUARY_PORTAL_POS.x) < 2.8 &&
        this.pos.z >= SANCTUARY_PORTAL_POS.z - 2.3
      ) {
        this.portalTriggered = true;
        soundEngine.playPortalShimmer();
        this.onReturnPortal?.();
      }
    }
  }

  private updateAnimations(dt: number) {
    // Local hero limbs
    const spd = Math.hypot(this.velX, this.velZ);
    this.walkPhase += dt * (spd > 0.35 ? 10 : 1.5);
    const lLeg = this.playerHeroMesh.userData.leftLeg as THREE.Object3D | undefined;
    const rLeg = this.playerHeroMesh.userData.rightLeg as THREE.Object3D | undefined;
    const lArm = this.playerHeroMesh.userData.leftArm as THREE.Object3D | undefined;
    const rArm = this.playerHeroMesh.userData.rightArm as THREE.Object3D | undefined;
    const swing = spd > 0.35 ? Math.sin(this.walkPhase) * 0.52 : 0;
    if (lLeg) lLeg.rotation.x = swing;
    if (rLeg) rLeg.rotation.x = -swing;
    if (lArm) lArm.rotation.x = -swing * 0.85;
    if (rArm) rArm.rotation.x = swing * 0.85;

    // Shrines
    for (const [id, rig] of this.shrineRigs.entries()) {
      const activeBurst = id === this.burstShrine && this.podPhase !== 'ready';
      const spin = activeBurst ? (this.podPhase === 'charging' ? 6.5 : 2.2) : 0.82;
      if (id !== 'heroes') {
        rig.propGroup.rotation.y += dt * spin;
        rig.propGroup.position.y =
          (id === 'units' ? 2.15 : 1.75) +
          Math.sin(this.elapsed * (activeBurst ? 10 : 2.0) + rig.def.shrineX) * (activeBurst ? 0.12 : 0.18);
      }
      rig.ringMesh.rotation.z += dt * 0.65;
      rig.beamMat.color.set(
        activeBurst && this.podPhase === 'revealed'
          ? RARITY_COLORS[this.burstRarity]?.beam || rig.def.accentHex
          : rig.def.accentHex
      );
      rig.beamMat.opacity = activeBurst ? 0.34 : this.nearbyShrine === id ? 0.28 : 0.15;
      const marker = rig.npcGroup.userData.marker as THREE.Object3D | undefined;
      if (marker) {
        marker.position.y = 2.42 + Math.sin(this.elapsed * 3.2 + rig.def.npcX) * 0.12;
        marker.rotation.y += dt * 2.2;
      }
    }

    // Central Unit Spire astrolabe rings
    if (this.spireRings[0]) {
      this.spireRings[0].rotation.y += dt * 0.85;
      this.spireRings[0].rotation.x = Math.sin(this.elapsed * 0.65) * 0.45;
    }
    if (this.spireRings[1]) {
      this.spireRings[1].rotation.y -= dt * 0.55;
      this.spireRings[1].rotation.z = Math.cos(this.elapsed * 0.5) * 0.55;
    }

    // All 3 Hero Hall pedestals gently rotate & highlight the previewed champion
    for (const hp of this.heroPedestalMeshes) {
      const isFocused = hp.heroId === this.previewHeroId;
      hp.mesh.rotation.y = this.elapsed * (isFocused ? 1.15 : 0.5) + hp.baseRot;
    }

    // Subtle moat shimmer
    if (this.moatRingMat) {
      this.moatRingMat.emissiveIntensity = 0.42 + Math.sin(this.elapsed * 2.2) * 0.16;
    }

    // Distant islets gentle levitation
    for (const d of this.distantIslets) {
      d.mesh.position.y = d.baseY + Math.sin(this.elapsed * 0.55 + d.phase) * 0.65;
    }

    // Drifting clouds beneath islands
    for (const c of this.cloudDrifters) {
      c.mesh.position.x = c.baseX + Math.sin(this.elapsed * c.spd + c.phase) * 3.5;
      c.mesh.position.y = c.baseY + Math.cos(this.elapsed * 0.3 + c.phase) * 0.5;
    }

    // Floating Starlight Lanterns
    for (const fl of this.floatingLanterns) {
      fl.mesh.position.y = fl.baseY + Math.sin(this.elapsed * 1.45 + fl.phase) * 0.24;
      fl.mesh.rotation.y += dt * 0.35;
    }

    // Zenith stars slow rotate
    if (this.starPoints) {
      this.starPoints.rotation.y += dt * 0.015;
    }

    // Instanced drifting blossom petals
    if (this.petalMesh) {
      for (let i = 0; i < this.petalSeeds.length; i++) {
        const s = this.petalSeeds[i];
        s.y -= s.spd * dt;
        if (s.y < 0.25) s.y = 9.8;
        this._dummy.position.set(
          s.x + Math.sin(this.elapsed * s.sway + s.phase) * 1.25,
          s.y,
          s.z + Math.cos(this.elapsed * s.sway * 0.8 + s.phase) * 1.0
        );
        this._dummy.rotation.set(
          this.elapsed * 1.2 + s.rot,
          this.elapsed * 0.9 + s.phase,
          this.elapsed * 0.7 + s.rot
        );
        this._dummy.scale.setScalar(1.0);
        this._dummy.updateMatrix();
        this.petalMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.petalMesh.instanceMatrix.needsUpdate = true;
    }

    // Remote live players smooth lerp
    for (const rig of this.remoteRigs.values()) {
      const a = 1 - Math.exp(-10 * dt);
      rig.x += (rig.targetX - rig.x) * a;
      rig.y += (rig.targetY - rig.y) * a;
      rig.z += (rig.targetZ - rig.z) * a;
      let diff = rig.targetYaw - rig.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.yaw += diff * a;
      rig.group.position.set(rig.x, rig.y, rig.z);
      rig.group.rotation.y = rig.yaw;
      rig.petMesh.position.set(
        rig.x - Math.sin(rig.yaw + 0.75) * 1.25,
        rig.y + Math.sin(this.elapsed * 3.6 + rig.walkPhase) * 0.12,
        rig.z - Math.cos(rig.yaw + 0.75) * 1.25
      );
      rig.petMesh.rotation.y = rig.yaw;
      rig.walkPhase += dt * (rig.moving ? 10 : 1.2);
      const rSwing = rig.moving ? Math.sin(rig.walkPhase) * 0.5 : 0;
      const rl = rig.heroMesh.userData.leftLeg as THREE.Object3D | undefined;
      const rr = rig.heroMesh.userData.rightLeg as THREE.Object3D | undefined;
      if (rl) rl.rotation.x = rSwing;
      if (rr) rr.rotation.x = -rSwing;
    }
  }

  private updateCamera(dt: number) {
    if (this.focusedShrine) {
      const def = SANCTUARY_SHRINE_MAP[this.focusedShrine];
      const lookX = def.shrineX * 0.7 + def.npcX * 0.3;
      const lookY = def.terraceY + 1.65;
      const lookZ = def.shrineZ * 0.7 + def.npcZ * 0.3;
      const ang = Math.atan2(this.pos.x - def.shrineX, this.pos.z - def.shrineZ);
      _camPos.set(
        lookX + Math.sin(ang) * 7.2,
        lookY + 1.45,
        lookZ + Math.cos(ang) * 7.2
      );
      _camLook.set(lookX, lookY, lookZ);
      this.camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
      this.camera.lookAt(_camLook);
      return;
    }

    // Exact Hub Plaza damping & orbit feel
    this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetOrbitYaw, 15, dt);
    this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetOrbitPitch, 15, dt);
    this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.targetOrbitDist, 14, dt);
    const pose = computeCenteredOrbitCamera(
      this.pos.x,
      this.pos.y + 1.45,
      this.pos.z,
      this.orbitYaw,
      this.orbitPitch,
      this.orbitDist,
      1.15
    );
    this.camera.position.set(pose.camX, pose.camY, pose.camZ);
    this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
  }

  private drawOverlayLabels() {
    const ctx = this.labelsCtx;
    if (!ctx) return;
    const w = this.labelsCanvas.width;
    const h = this.labelsCanvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.clearRect(0, 0, w, h);

    const project = (wx: number, wy: number, wz: number) => {
      _proj.set(wx, wy, wz).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) return null;
      return {
        x: (_proj.x * 0.5 + 0.5) * w,
        y: (-_proj.y * 0.5 + 0.5) * h,
      };
    };

    const drawPill = (text: string, x: number, y: number, bg: string, border: string, fg = '#fff') => {
      ctx.font = `900 ${Math.round(10.5 * dpr)}px system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = tw + 14 * dpr;
      const ph = 19 * dpr;
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, 8 * dpr);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5 * dpr);
    };

    const drawBubble = (text: string, x: number, y: number) => {
      ctx.font = `700 ${Math.round(11 * dpr)}px system-ui, sans-serif`;
      const clean = text.length > 48 ? text.slice(0, 46) + '…' : text;
      const tw = ctx.measureText(clean).width;
      const pw = Math.min(220 * dpr, tw + 16 * dpr);
      const ph = 24 * dpr;
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.roundRect(x - pw / 2, y - ph, pw, ph, 9 * dpr);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, x, y - ph / 2);
    };

    // Shrine & NPC labels
    for (const def of SANCTUARY_SHRINES) {
      const p = project(def.shrineX, def.terraceY + (def.id === 'units' ? 5.2 : 3.9), def.shrineZ);
      if (p) {
        drawPill(def.shrineTitle, p.x, p.y, 'rgba(15,23,42,0.9)', def.accentHex, '#fff');
      }
      const pn = project(def.npcX, def.terraceY + 2.85, def.npcZ);
      if (pn) {
        drawPill(def.npcName, pn.x, pn.y, 'rgba(15,23,42,0.72)', 'rgba(255,255,255,0.35)', '#fef3c7');
      }
    }

    // South Return Portal badge
    const pp = project(SANCTUARY_PORTAL_POS.x, 9.8, SANCTUARY_PORTAL_POS.z);
    if (pp) {
      drawPill('✦ RETURN TO HUB PLAZA ✦', pp.x, pp.y, 'rgba(15,23,42,0.9)', '#2dd4bf', '#ccfbf1');
    }

    // Local Player nameplate / speech bubble
    const lp = project(this.pos.x, this.pos.y + 2.4, this.pos.z);
    if (lp) {
      const myBubble = this.bubbles[this.localSessionId];
      if (myBubble) {
        drawBubble(myBubble.text, lp.x, lp.y - 12 * dpr);
      } else if (this.localName) {
        drawPill(this.localName, lp.x, lp.y, 'rgba(15,23,42,0.65)', '#4ade80', '#bbf7d0');
      }
    }

    // Remote Players nameplates & speech bubbles
    for (const rig of this.remoteRigs.values()) {
      const rp = project(rig.x, rig.y + 2.45, rig.z);
      if (!rp) continue;
      drawPill(rig.name, rp.x, rp.y, 'rgba(15,23,42,0.8)', '#38bdf8', '#fff');
      const b = this.bubbles[rig.id];
      if (b) drawBubble(b.text, rp.x, rp.y - 14 * dpr);
    }
  }

  private scheduleNext(cb: () => void) {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.destroyed) return;
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.softTimerId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.softTimerId = window.setTimeout(cb, 80);
          }
        };
        this.softTimerId = window.setTimeout(poll, 5);
      } else {
        this.softTimerId = window.setTimeout(cb, 80);
      }
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) clearTimeout(this.softTimerId);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.returnPortal?.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.assets.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelsCanvas.remove();
  }
}
