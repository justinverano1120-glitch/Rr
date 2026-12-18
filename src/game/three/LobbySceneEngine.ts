import * as THREE from 'three';
import { HERO_MAP, PET_MAP } from '../../data/roster';
import { LiveWorldPlayer, SpeechBubbleState } from '../../services/worldSyncClient';
import { DuelPadId, DuelPadState, HeroId, MapId, OnlinePresence } from '../../types/game';
import {
  clampLobbyPosition,
  computeNpcCameraFocusPose,
  computeOnlinePlayerHubSpot,
  DUEL_PADS,
  findNearestLobbyNpc,
  findStandingDuelPad,
  getLobbyGroundY,
  getLobbyWorldColliders,
  LOBBY_DISTRICT_ARCHES,
  LOBBY_HALF_D,
  LOBBY_HALF_W,
  LOBBY_NPC_MAP,
  LOBBY_NPCS,
  LobbyNpcId,
} from '../lobbyNpcs';
import {
  computeCenteredOrbitCamera,
  resolveCircleObstacles,
  stepMomentumVelocity,
  WorldCollider,
} from './spatialPhysics';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import {
  buildBotanicalGreenhouse,
  buildCastleGatePortal,
  buildCherryBlossomTree,
  buildDeckGazebo,
  buildDistrictArch,
  buildDuelPadMesh,
  buildGiantSunflower,
  buildGoldenFountain,
  buildHeroMesh,
  buildLobbyNpcMesh,
  buildMultiplayerPergola,
  buildPetMesh,
  buildShadowyBugSwarmMesh,
  buildVoxelVillager,
  buildWatermillForge,
  buildWindmillTower,
  getToyMaterial,
  setSoftwareMaterialMode,
} from './models';
import { buildStarRingPortal, StarRingPortalHandle } from './starPortalBuilder';
import { soundEngine } from '../../audio/soundEngine';

const _desiredCam = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _rayNdc = new THREE.Vector2();
const _proj = new THREE.Vector3();

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  fill: string,
  stroke: string,
  textColor = '#FFFFFF',
  font = '800 10px "Plus Jakarta Sans", sans-serif',
  h = 20
) {
  ctx.font = font;
  const w = Math.max(46, ctx.measureText(text).width + 18);
  const x = cx - w / 2;
  const y = cy - h / 2;
  const r = Math.min(9, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.fillText(text, cx, cy + 0.5);
}

interface RemoteHubAvatar {
  presence: OnlinePresence;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  ring: THREE.Mesh;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  walkCycle: number;
}

interface AmbientVillager {
  mesh: THREE.Group;
  originX: number;
  originZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

export class LobbySceneEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private dioramaGroup = new THREE.Group();
  private playersGroup = new THREE.Group();
  private heroMesh: THREE.Group | null = null;
  private petMesh: THREE.Group | null = null;
  private waterwheelGroup: THREE.Object3D | null = null;
  private gazeboCardsGroup: THREE.Object3D | null = null;
  private windmillBladesGroup: THREE.Object3D | null = null;
  private fountainJetsGroup: THREE.Object3D | null = null;
  private castlePortalGroup: THREE.Group | null = null;
  private koiPairs: { group: THREE.Group; cx: number; cz: number; rx: number; rz: number; phase: number }[] = [];
  private villagers: AmbientVillager[] = [];
  private shadowSwarmGroup: THREE.Group | null = null;
  private introCutsceneScene: 1 | 2 | 3 | null = null;
  private introCutsceneStartedAt = 0;
  private introCutsceneDurationSec = 10;

  private npcGroups: Partial<Record<LobbyNpcId, THREE.Group>> = {};
  private npcHitProxies: THREE.Object3D[] = [];
  private padGroups: Partial<Record<DuelPadId, THREE.Group>> = {};
  private padHitProxies: THREE.Object3D[] = [];
  private duelPadStates: Partial<Record<DuelPadId, DuelPadState | null>> = {};
  private currentStandingPadId: DuelPadId | null = null;
  private remoteAvatars = new Map<string, RemoteHubAvatar>();
  private liveWorldRigs = new Map<
    string,
    {
      group: THREE.Group;
      heroMesh: THREE.Group;
      petMesh: THREE.Group;
      heroId: string;
      petId: string;
      displayName: string;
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
      walkCycle: number;
    }
  >();
  private speechBubbles: Record<string, SpeechBubbleState> = {};
  private localSessionId = '';
  private playerHitProxies: THREE.Object3D[] = [];
  private motes: { mesh: THREE.Mesh; bx: number; by: number; bz: number; phase: number }[] = [];
  private summonPortal: StarRingPortalHandle | null = null;
  private summonPortalHitProxy: THREE.Mesh | null = null;
  private portalImmunityTimer = 1.4;
  private portalEntered = false;
  private portalShimmerPlayed = false;
  private portalX = 0;
  private portalZ = 37.5;
  private onEnterSummonPortal?: () => void;

  private currentHeroId: HeroId = 'jm';
  private currentPetId = 'dewdrop_slime';
  private currentMapId: MapId = 'sunlit_meadow';
  private pendingPlayers: OnlinePresence[] = [];

  // Sprout Knight spawns on sunny South Overlook Terrace looking across the Plaza, with Colossal Star-Ring Portal right behind
  private heroX = 0;
  private heroY = getLobbyGroundY(0, 19.5);
  private heroZ = 19.5;
  private heroVx = 0;
  private heroVz = 0;
  private heroVy = 0;
  private heroYaw = Math.PI;
  private walkCycle = 0;
  private petX = 1.2;
  private petZ = 20.3;
  private lobbyColliders: WorldCollider[] = getLobbyWorldColliders();

  private heldKeys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private movementPaused = false;

  // Hero-centered Roblox orbit camera + smooth zoom + NPC / Cutscene tracking
  private orbitYaw = 0.0;
  private targetYaw = 0.0;
  private orbitPitch = 0.34;
  private targetPitch = 0.34;
  private orbitDist = 14.5;
  private targetDist = 14.5;
  private shiftLockActive = false;
  private camPos = new THREE.Vector3(0, 6.75, 33.17);
  private camLook = new THREE.Vector3(0, 2.07, 19.5);
  private focusedNpcId: LobbyNpcId | null = null;
  private dialogueStepIndex = 0;
  private lastProximityNpcId: LobbyNpcId | null = null;
  private dismissedNpcId: LobbyNpcId | null = null;

  private onNpcFocusChange?: (npcId: LobbyNpcId | null) => void;
  private onRemotePlayerClick?: (uid: string) => void;
  private onPadChange?: (padId: DuelPadId | null) => void;
  private onPadClick?: (padId: DuelPadId) => void;

  private raycaster = new THREE.Raycaster();
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartCamDist = 13.5;
  private pointerDown = false;
  private activePointerId: number | null = null;
  private pointerMoved = false;
  private downX = 0;
  private downY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private elapsed = 0;
  private lastTs = 0;
  private rafId = 0;
  private softTimerId: number | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    heroId: HeroId,
    petId: string,
    mapId: MapId,
    onNpcFocusChange?: (npcId: LobbyNpcId | null) => void,
    onRemotePlayerClick?: (uid: string) => void,
    onPadChange?: (padId: DuelPadId | null) => void,
    onPadClick?: (padId: DuelPadId) => void,
    onEnterSummonPortal?: () => void
  ) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.currentHeroId = heroId;
    this.currentPetId = petId;
    this.currentMapId = mapId;
    this.onNpcFocusChange = onNpcFocusChange;
    this.onRemotePlayerClick = onRemotePlayerClick;
    this.onPadChange = onPadChange;
    this.onPadClick = onPadClick;
    this.onEnterSummonPortal = onEnterSummonPortal;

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
    this.renderer.toneMappingExposure = 1.12;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;

    this.scene = new THREE.Scene();
    this.envTex = createEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 260);
    this.assets = createSharedThreeAssets(
      this.isSoftwareGl,
      this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    );

    this.setupLights();
    this.scene.add(this.dioramaGroup);
    this.scene.add(this.playersGroup);
    this.rebuildDiorama();

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindPointer();
    this.resize();
    this.startLoop();
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x166534, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.45);
    key.position.set(36, 56, 38);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -64;
      key.shadow.camera.right = 64;
      key.shadow.camera.top = 56;
      key.shadow.camera.bottom = -56;
      key.shadow.camera.far = 160;
      key.shadow.bias = -0.0005;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(-34, 22, -32);
    this.scene.add(rim);
  }

  public setSelection(heroId: HeroId, petId: string, mapId: MapId) {
    const heroChanged = heroId !== this.currentHeroId;
    const petChanged = petId !== this.currentPetId;
    const mapChanged = mapId !== this.currentMapId;
    this.currentHeroId = heroId;
    this.currentPetId = petId;
    this.currentMapId = mapId;
    if (mapChanged) {
      this.rebuildDiorama();
      return;
    }
    if (heroChanged) this.rebuildHero();
    if (petChanged) this.rebuildPet();
  }

  public setOnlinePlayers(players: OnlinePresence[]) {
    this.pendingPlayers = players;
    const activeIds = new Set(players.map((p) => p.uid));

    for (const [uid, avatar] of this.remoteAvatars.entries()) {
      if (!activeIds.has(uid)) {
        this.playersGroup.remove(avatar.group);
        this.remoteAvatars.delete(uid);
      }
    }

    players.forEach((p, idx) => {
      const existing = this.remoteAvatars.get(p.uid);
      if (existing) {
        const heroChanged = existing.presence.heroId !== p.heroId;
        existing.presence = p;
        if (heroChanged) {
          this.playersGroup.remove(existing.group);
          this.remoteAvatars.delete(p.uid);
        } else {
          return;
        }
      }

      const spot = computeOnlinePlayerHubSpot(p.uid, idx);
      const grp = new THREE.Group();
      const mesh = buildHeroMesh(HERO_MAP[p.heroId] || HERO_MAP.jm, this.assets);
      mesh.scale.setScalar(1.22);
      grp.add(mesh);

      const ring = new THREE.Mesh(
        this.assets.geo.ringThin,
        getToyMaterial(p.status === 'in_match' ? '#F59E0B' : '#38BDF8', { emissive: 0.8 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.scale.setScalar(0.92);
      grp.add(ring);

      const hitProxy = new THREE.Mesh(
        this.assets.geo.brick1,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitProxy.position.set(0, 1.15, 0);
      hitProxy.scale.set(1.5, 2.3, 1.5);
      hitProxy.userData.remoteUid = p.uid;
      grp.add(hitProxy);

      grp.position.set(spot.x, getLobbyGroundY(spot.x, spot.z), spot.z);
      grp.userData.heroMesh = mesh;
      this.playersGroup.add(grp);

      this.remoteAvatars.set(p.uid, {
        presence: p,
        group: grp,
        hitProxy,
        ring,
        baseX: spot.x,
        baseZ: spot.z,
        x: spot.x,
        z: spot.z,
        yaw: spot.phase,
        phase: spot.phase,
        walkCycle: spot.phase,
      });
    });

    this.playerHitProxies = Array.from(this.remoteAvatars.values()).map((a) => a.hitProxy);
  }

  public setLiveWorldPlayers(players: LiveWorldPlayer[], selfId: string) {
    this.localSessionId = selfId;
    const keep = new Set<string>();
    for (const p of players) {
      if (p.id === selfId) continue;
      keep.add(p.id);
      const existing = this.liveWorldRigs.get(p.id);
      if (existing) {
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.targetZ = p.z;
        existing.targetYaw = p.yaw;
        existing.moving = p.moving;
        existing.jumping = p.jumping;
        existing.displayName = p.displayName;
        if (existing.heroId !== p.heroId) {
          existing.heroId = p.heroId;
          existing.group.remove(existing.heroMesh);
          existing.heroMesh = buildHeroMesh(HERO_MAP[p.heroId] || HERO_MAP.jm, this.assets);
          existing.heroMesh.scale.setScalar(1.22);
          existing.group.add(existing.heroMesh);
        }
        if (existing.petId !== p.petId) {
          existing.petId = p.petId;
          this.playersGroup.remove(existing.petMesh);
          existing.petMesh = buildPetMesh(PET_MAP[p.petId] || PET_MAP.dewdrop_slime, this.assets);
          this.playersGroup.add(existing.petMesh);
        }
      } else {
        const group = new THREE.Group();
        const heroMesh = buildHeroMesh(HERO_MAP[p.heroId] || HERO_MAP.jm, this.assets);
        heroMesh.scale.setScalar(1.22);
        const petMesh = buildPetMesh(PET_MAP[p.petId] || PET_MAP.dewdrop_slime, this.assets);
        const ring = new THREE.Mesh(
          this.assets.geo.ringThin,
          getToyMaterial('#22C55E', { emissive: 0.7 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        ring.scale.setScalar(0.92);
        group.add(heroMesh, ring);
        group.position.set(p.x, getLobbyGroundY(p.x, p.z) + p.y, p.z);
        petMesh.position.set(p.x - 1.1, getLobbyGroundY(p.x, p.z), p.z + 0.6);
        this.playersGroup.add(group, petMesh);
        this.liveWorldRigs.set(p.id, {
          group,
          heroMesh,
          petMesh,
          heroId: p.heroId,
          petId: p.petId,
          displayName: p.displayName,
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
          walkCycle: 0,
        });
      }
    }

    for (const [id, rig] of this.liveWorldRigs.entries()) {
      if (!keep.has(id)) {
        this.playersGroup.remove(rig.group);
        this.playersGroup.remove(rig.petMesh);
        this.liveWorldRigs.delete(id);
      }
    }
  }

  public setSpeechBubbles(bubbles: Record<string, SpeechBubbleState>, selfId: string) {
    this.speechBubbles = bubbles;
    this.localSessionId = selfId;
  }

  public setDuelPadStates(states: Partial<Record<DuelPadId, DuelPadState | null>>) {
    this.duelPadStates = states;
  }

  public setMovementPaused(paused: boolean) {
    this.movementPaused = paused;
    if (paused) {
      this.clearAllHeldInputs();
    }
  }

  public warpToPosition(x: number, z: number, yaw = Math.PI, snapCameraBehind = false) {
    this.clearAllHeldInputs();
    this.focusedNpcId = null;
    this.dialogueStepIndex = 0;
    const resolved = resolveCircleObstacles(
      x,
      z,
      0.72,
      this.lobbyColliders,
      { minX: -LOBBY_HALF_W, maxX: LOBBY_HALF_W, minZ: -LOBBY_HALF_D, maxZ: LOBBY_HALF_D }
    );
    this.heroX = resolved.x;
    this.heroZ = resolved.z;
    this.heroVx = 0;
    this.heroVz = 0;
    this.heroY = getLobbyGroundY(resolved.x, resolved.z);
    this.heroVy = 0;
    this.heroYaw = yaw;
    if (snapCameraBehind) {
      this.targetYaw = yaw + Math.PI;
    }
    this.petX = this.heroX + 1.2;
    this.petZ = this.heroZ + 0.6;
  }

  public warpToDistrict(npcId: LobbyNpcId | 'center') {
    if (npcId === 'center') {
      this.warpToPosition(0, 5.2, Math.PI, true);
      return;
    }
    const npc = LOBBY_NPC_MAP[npcId];
    if (!npc) return;
    const faceNpcYaw = Math.atan2(npc.x - npc.warpX, npc.z - npc.warpZ);
    this.warpToPosition(npc.warpX, npc.warpZ, faceNpcYaw, true);
  }

  public warpToSummonPortal() {
    this.warpToPosition(this.portalX, this.portalZ - 6.8, 0, true);
  }

  public zoomCamera(delta: number) {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + delta, 6.0, 26.0);
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number) {
    if (this.focusedNpcId || this.introCutsceneScene) return;
    this.targetYaw += deltaYaw;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + deltaPitch, 0.16, 1.05);
  }

  public setShiftLockActive(active: boolean) {
    this.shiftLockActive = active;
  }

  public getHeroPose(): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    orbitYaw: number;
    orbitDist: number;
    moving: boolean;
    jumping: boolean;
  } {
    const gy = getLobbyGroundY(this.heroX, this.heroZ);
    return {
      x: this.heroX,
      y: Math.max(0, this.heroY - gy),
      z: this.heroZ,
      yaw: this.heroYaw,
      orbitYaw: this.orbitYaw,
      orbitDist: this.orbitDist,
      moving: Math.hypot(this.heroVx, this.heroVz) > 0.35,
      jumping: this.heroY > gy + 0.08,
    };
  }

  public setKeyHeld(code: string, held: boolean) {
    if (held) this.heldKeys.add(code);
    else this.heldKeys.delete(code);
  }

  public clearAllHeldInputs() {
    this.heldKeys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.heroVx = 0;
    this.heroVz = 0;
    this.pointerDown = false;
    this.activePointerId = null;
    this.activePointers.clear();
  }

  public setTouchMoveVector(x: number, y: number) {
    if (this.focusedNpcId !== null || this.movementPaused) {
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      return;
    }
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
  }

  public triggerJump() {
    if (this.focusedNpcId !== null || this.movementPaused) return;
    const groundY = getLobbyGroundY(this.heroX, this.heroZ);
    if (this.heroY <= groundY + 0.08) {
      this.heroVy = 7.4;
    }
  }

  public setIntroCutsceneScene(sceneNum: 1 | 2 | 3 | null, durationSec = 10) {
    this.introCutsceneScene = sceneNum;
    this.introCutsceneStartedAt = this.elapsed;
    this.introCutsceneDurationSec = Math.max(4, durationSec);
    if (this.shadowSwarmGroup) {
      this.shadowSwarmGroup.visible = sceneNum === 2;
    }
    if (sceneNum !== null) {
      this.clearAllHeldInputs();
      this.focusedNpcId = null;
    }
  }

  public setDialogueStep(stepIndex: number) {
    this.dialogueStepIndex = Math.max(0, stepIndex);
  }

  public focusNpc(npcId: LobbyNpcId | null, fromDismiss = false, forceTeleport = false) {
    this.clearAllHeldInputs();
    if (npcId === null && fromDismiss) {
      const near = findNearestLobbyNpc(this.heroX, this.heroZ);
      this.dismissedNpcId = near ? near.id : this.focusedNpcId;
      this.dialogueStepIndex = 0;
    } else if (npcId !== null) {
      this.dismissedNpcId = null;
      this.dialogueStepIndex = 0;
      const npc = LOBBY_NPC_MAP[npcId];
      if (npc) {
        const sideSign = npc.x >= 0 ? -1 : 1;
        const standYaw = npc.facingYaw + sideSign * 0.78;
        const dx = this.heroX - npc.x;
        const dz = this.heroZ - npc.z;
        const d = Math.hypot(dx, dz);
        if (forceTeleport || d < 1.55 || d > 4.6) {
          const safe = resolveCircleObstacles(
            npc.x + Math.sin(standYaw) * 2.35,
            npc.z + Math.cos(standYaw) * 2.35,
            0.72,
            this.lobbyColliders,
            { minX: -LOBBY_HALF_W, maxX: LOBBY_HALF_W, minZ: -LOBBY_HALF_D, maxZ: LOBBY_HALF_D }
          );
          this.heroX = safe.x;
          this.heroZ = safe.z;
          this.heroY = getLobbyGroundY(safe.x, safe.z);
          this.heroVy = 0;
        } else {
          this.heroY = getLobbyGroundY(this.heroX, this.heroZ);
        }
        this.heroYaw = Math.atan2(npc.x - this.heroX, npc.z - this.heroZ);
      }
    }
    this.focusedNpcId = npcId;
  }

  private rebuildDiorama() {
    while (this.dioramaGroup.children.length > 0) {
      this.dioramaGroup.remove(this.dioramaGroup.children[0]);
    }
    this.motes = [];
    this.npcGroups = {};
    this.npcHitProxies = [];
    this.padGroups = {};
    this.padHitProxies = [];
    this.koiPairs = [];
    this.villagers = [];
    this.waterwheelGroup = null;
    this.gazeboCardsGroup = null;
    this.windmillBladesGroup = null;
    this.fountainJetsGroup = null;
    this.castlePortalGroup = null;
    this.shadowSwarmGroup = null;

    const isCavern = this.currentMapId === 'twilight_cavern';
    const isForge = this.currentMapId === 'magma_forge';
    const isFrost = this.currentMapId === 'frost_glacier';
    const isAstral = this.currentMapId === 'astral_sanctuary';

    // Crisp vivid Roblox blue daytime sky for Sanctuary World Hub Plaza
    const skyColor = isCavern
      ? 0x14331a
      : isForge
      ? 0x1f1412
      : isFrost
      ? 0xcbe7fb
      : isAstral
      ? 0x160c2b
      : 0x6ec6ff;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.Fog(skyColor, 95, 240);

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

    // 1. Vast Coastal Sanctuary Town Grass Island (144 x 112 baseplate) + Cliffs + Surrounding Ocean
    const topPlate = new THREE.Mesh(this.assets.geo.brick1, turfMat);
    topPlate.scale.set(144, 0.9, 112);
    topPlate.position.set(0, -0.45, -2);
    topPlate.receiveShadow = true;
    this.dioramaGroup.add(topPlate);

    const cliffMid = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
    cliffMid.scale.set(138, 2.8, 106);
    cliffMid.position.set(0, -2.1, -2);
    this.dioramaGroup.add(cliffMid);

    const cliffDeep = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
    cliffDeep.scale.set(126, 3.6, 94);
    cliffDeep.position.set(0, -4.8, -2);
    this.dioramaGroup.add(cliffDeep);

    const seaMat = getToyMaterial(
      isCavern
        ? '#1E1B4B'
        : isForge
        ? '#EA580C'
        : isFrost
        ? '#0284C7'
        : isAstral
        ? '#2E1065'
        : '#0EA5E9',
      {
        emissive: isForge ? 0.45 : isCavern || isAstral ? 0.25 : 0.08,
        roughness: 0.16,
        clearcoat: 0.88,
      }
    );
    const seaPlane = new THREE.Mesh(this.assets.geo.box1, seaMat);
    seaPlane.scale.set(420, 0.4, 360);
    seaPlane.position.set(0, -3.6, -2);
    this.dioramaGroup.add(seaPlane);

    // Distant Archipelago Islands around the coastal horizon
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.22;
      const dist = 98 + (i % 3) * 16;
      const ix = Math.cos(a) * dist;
      const iz = Math.sin(a) * (dist * 0.78) - 2;
      const isl = new THREE.Group();
      const top = new THREE.Mesh(this.assets.geo.brick1, turfMat);
      top.scale.set(14 + (i % 3) * 4, 1.4, 11 + (i % 2) * 3);
      const base = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      base.scale.set(11, 3.4, 8.5);
      base.position.y = -2.0;
      const peak = new THREE.Mesh(
        this.assets.geo.brick1,
        getToyMaterial(isFrost ? '#BAE6FD' : isForge ? '#F97316' : '#22C55E', { roughness: 0.48 })
      );
      peak.scale.set(4.5, 4.2 + (i % 3) * 1.4, 4.5);
      peak.position.y = 2.4;
      isl.add(top, base, peak);
      isl.position.set(ix, -1.5, iz);
      this.dioramaGroup.add(isl);
    }

    // Stepped Voxel Cliffs & Hilltop Groves framing outer horizon edges
    const hillGreen = getToyMaterial('#22C55E', { roughness: 0.45 });
    const hillLight = getToyMaterial('#4ADE80', { roughness: 0.42 });
    const hillPlacements: [number, number, number, number, number][] = [
      [-61, -34, 15, 5.4, 18],
      [-58, 18, 12, 4.2, 20],
      [61, -32, 15, 6.2, 20],
      [58, 20, 12, 4.4, 20],
      [-32, -48, 22, 4.6, 10],
      [32, -48, 22, 5.0, 10],
    ];
    for (let i = 0; i < hillPlacements.length; i++) {
      const [hx, hz, sx, sy, sz] = hillPlacements[i];
      const baseCliff = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      baseCliff.position.set(hx, sy * 0.35, hz);
      baseCliff.scale.set(sx, sy * 0.7, sz);
      baseCliff.receiveShadow = true;
      const grassCap = new THREE.Mesh(this.assets.geo.brick1, i % 2 === 0 ? hillGreen : hillLight);
      grassCap.position.set(hx, sy * 0.8, hz);
      grassCap.scale.set(sx * 0.84, sy * 0.38, sz * 0.84);
      grassCap.receiveShadow = true;
      this.dioramaGroup.add(baseCliff, grassCap);
    }

    // Fluffy blocky Robloxian white clouds across the bright horizon sky
    const cloudMat = getToyMaterial('#FFFFFF', { emissive: 0.15, roughness: 0.35 });
    for (const [cx, cy, cz, cw] of [
      [-48, 28.0, -56, 12.5],
      [-14, 32.0, -64, 15.0],
      [22, 29.0, -58, 13.8],
      [52, 31.5, -48, 11.2],
    ]) {
      const c1 = new THREE.Mesh(this.assets.geo.brick1, cloudMat);
      c1.position.set(cx, cy, cz);
      c1.scale.set(cw, 2.2, 4.6);
      const c2 = new THREE.Mesh(this.assets.geo.brick1, cloudMat);
      c2.position.set(cx + cw * 0.15, cy + 1.4, cz);
      c2.scale.set(cw * 0.6, 1.7, 3.6);
      this.dioramaGroup.add(c1, c2);
    }

    // 2. Zoned Terraced Sanctuary Plazas, Stepped Ramps & Color-Coded Inlaid Avenues
    const stoneTrim = getToyMaterial('#CBD5E1', { roughness: 0.45 });
    const slatePlazaMat = getToyMaterial('#334155', { roughness: 0.5 });
    const sandstoneRingMat = getToyMaterial('#E2E8F0', { roughness: 0.42 });

    // Central Duel Amphitheater Concentric Rings (Outer Travertine -> Sandstone -> Inner Slate Court)
    const centerPlaza = new THREE.Mesh(this.assets.geo.cyl1, pathMat);
    centerPlaza.scale.set(22.0, 0.14, 18.0);
    centerPlaza.position.set(0, 0.04, 1.0);
    centerPlaza.receiveShadow = true;
    this.dioramaGroup.add(centerPlaza);

    const amphOuter = new THREE.Mesh(this.assets.geo.cyl1, sandstoneRingMat);
    amphOuter.scale.set(17.2, 0.12, 15.2);
    amphOuter.position.set(0, 0.055, 1.0);
    amphOuter.receiveShadow = true;
    const amphInner = new THREE.Mesh(this.assets.geo.cyl1, slatePlazaMat);
    amphInner.scale.set(11.6, 0.12, 10.2);
    amphInner.position.set(0, 0.065, 1.5);
    amphInner.receiveShadow = true;
    const amphGoldRing = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.goldTrim);
    amphGoldRing.rotation.x = -Math.PI / 2;
    amphGoldRing.position.set(0, 0.13, 1.5);
    amphGoldRing.scale.set(5.4, 4.7, 1);
    this.dioramaGroup.add(amphOuter, amphInner, amphGoldRing);

    // Raised Circular Dais for Scout Willow at (0, -5.4) matching getLobbyGroundY
    const willowDais = new THREE.Mesh(this.assets.geo.cyl1, sandstoneRingMat);
    willowDais.scale.set(4.5, 0.22, 4.5);
    willowDais.position.set(0, 0.13, -5.4);
    willowDais.receiveShadow = true;
    const willowTrim = new THREE.Mesh(this.assets.geo.torus1, this.assets.mat.goldTrim);
    willowTrim.rotation.x = Math.PI / 2;
    willowTrim.position.set(0, 0.24, -5.4);
    willowTrim.scale.set(4.5, 4.5, 0.5);
    this.dioramaGroup.add(willowDais, willowTrim);

    // Primary Stone Boulevards
    const pathNorthSouth = new THREE.Mesh(this.assets.geo.brick1, pathMat);
    pathNorthSouth.scale.set(7.8, 0.12, 58.0);
    pathNorthSouth.position.set(0, 0.04, -7.5);
    pathNorthSouth.receiveShadow = true;
    this.dioramaGroup.add(pathNorthSouth);

    const pathEastWest = new THREE.Mesh(this.assets.geo.brick1, pathMat);
    pathEastWest.scale.set(66.0, 0.12, 6.2);
    pathEastWest.position.set(0, 0.035, 2.0);
    pathEastWest.receiveShadow = true;
    this.dioramaGroup.add(pathEastWest);

    const pathNorthCross = new THREE.Mesh(this.assets.geo.brick1, pathMat);
    pathNorthCross.scale.set(62.0, 0.12, 5.4);
    pathNorthCross.position.set(0, 0.035, -20.5);
    pathNorthCross.receiveShadow = true;
    this.dioramaGroup.add(pathNorthCross);

    // Raised West & East Wing Terraces (|x| >= 20.4, top at y = 0.26 matching getLobbyGroundY)
    for (const sideSign of [-1, 1]) {
      const wingTerrace = new THREE.Mesh(this.assets.geo.brick1, turfMat);
      wingTerrace.scale.set(27.0, 0.24, 54.0);
      wingTerrace.position.set(sideSign * 33.9, 0.14, -6.5);
      wingTerrace.receiveShadow = true;
      const wingCurb = new THREE.Mesh(this.assets.geo.brick1, stoneTrim);
      wingCurb.scale.set(0.55, 0.28, 54.2);
      wingCurb.position.set(sideSign * 20.45, 0.13, -6.5);
      this.dioramaGroup.add(wingTerrace, wingCurb);

      // Gentle stepped ramps connecting crossways onto wing terraces at x = ±19.0..20.4
      for (const rz of [2.0, -20.5]) {
        const rampStep = new THREE.Mesh(this.assets.geo.brick1, pathMat);
        rampStep.scale.set(1.6, 0.18, 6.2);
        rampStep.position.set(sideSign * 19.7, 0.08, rz);
        rampStep.receiveShadow = true;
        this.dioramaGroup.add(rampStep);
      }
    }

    // Raised District Forecourts atop West/East Wing Terraces (y top = 0.27)
    for (const [px, pz, rx, rz] of [
      [-28.5, -18.5, 11.8, 9.8],
      [29.5, -18.5, 11.8, 9.8],
      [-29.0, 2.0, 12.2, 10.6],
      [29.5, 2.0, 12.2, 10.6],
    ]) {
      const court = new THREE.Mesh(this.assets.geo.cyl1, sandstoneRingMat);
      court.scale.set(rx, 0.12, rz);
      court.position.set(px, 0.21, pz);
      court.receiveShadow = true;
      this.dioramaGroup.add(court);
    }

    // Raised North Campaign Bastion Terrace (z <= -26.5, top y = 0.46) + 6 Stepped Stone Stairs
    const northBastionDeck = new THREE.Mesh(this.assets.geo.brick1, sandstoneRingMat);
    northBastionDeck.scale.set(31.0, 0.42, 12.5);
    northBastionDeck.position.set(0, 0.25, -32.75);
    northBastionDeck.receiveShadow = true;
    this.dioramaGroup.add(northBastionDeck);

    for (let s = 0; s < 6; s++) {
      const frac = (s + 0.5) / 6;
      const stepZ = -22.0 - frac * 4.5;
      const stepTopY = 0.06 + frac * 0.4;
      const tread = new THREE.Mesh(this.assets.geo.brick1, stoneTrim);
      tread.scale.set(9.4, stepTopY, 0.85);
      tread.position.set(0, stepTopY * 0.5, stepZ);
      tread.receiveShadow = true;
      this.dioramaGroup.add(tread);
    }
    // Flanking Emerald Bastion Brazier Pillars
    const emeraldGlow = getToyMaterial('#10B981', { emissive: 0.9, roughness: 0.18 });
    for (const bx of [-5.2, 5.2]) {
      const base = new THREE.Mesh(this.assets.geo.cyl1, slatePlazaMat);
      base.scale.set(0.95, 1.4, 0.95);
      base.position.set(bx, 1.12, -26.6);
      const orb = new THREE.Mesh(this.assets.geo.octa1, emeraldGlow);
      orb.scale.set(0.45, 0.58, 0.45);
      orb.position.set(bx, 2.15, -26.6);
      this.dioramaGroup.add(base, orb);
    }

    // Color-Coded Inlaid Avenue Runner Strips guiding Players from Central Plaza to all 6 Districts
    const inlaidAvenues: { x: number; y: number; z: number; sx: number; sz: number; color: string }[] = [
      // North Bastion Emerald Runner (Commander Sprout)
      { x: 0, y: 0.145, z: -15.5, sx: 1.35, sz: 12.2, color: LOBBY_NPC_MAP.ai_campaign.districtColor },
      { x: 1.9, y: 0.48, z: -29.2, sx: 1.15, sz: 5.2, color: LOBBY_NPC_MAP.ai_campaign.districtColor },
      // West Forge Sky-Blue Runner (Tink Sprocket)
      { x: -10.5, y: 0.135, z: 2.0, sx: 5.4, sz: 1.25, color: LOBBY_NPC_MAP.gear.districtColor },
      { x: -23.0, y: 0.285, z: 2.0, sx: 6.4, sz: 1.25, color: LOBBY_NPC_MAP.gear.districtColor },
      // East Fountain Gold Runner (Pip Seedweaver)
      { x: 10.5, y: 0.135, z: 2.0, sx: 5.4, sz: 1.25, color: LOBBY_NPC_MAP.gacha.districtColor },
      { x: 23.0, y: 0.285, z: 2.0, sx: 6.4, sz: 1.25, color: LOBBY_NPC_MAP.gacha.districtColor },
      // NW Deck Pavilion Jade Runner (Captain Bramble)
      { x: -11.5, y: 0.12, z: -20.5, sx: 16.5, sz: 1.15, color: LOBBY_NPC_MAP.deck.districtColor },
      { x: -23.2, y: 0.285, z: -18.5, sx: 4.2, sz: 1.15, color: LOBBY_NPC_MAP.deck.districtColor },
      // NE Conservatory Cyan Runner (Architect Moss)
      { x: 11.5, y: 0.12, z: -20.5, sx: 16.5, sz: 1.15, color: LOBBY_NPC_MAP.sandbox_guide.districtColor },
      { x: 23.5, y: 0.285, z: -18.5, sx: 4.5, sz: 1.15, color: LOBBY_NPC_MAP.sandbox_guide.districtColor },
      // South Duel Promenade Amber Runner (Scout Willow)
      { x: 0, y: 0.145, z: 9.2, sx: 1.35, sz: 8.6, color: LOBBY_NPC_MAP.multiplayer_hub.districtColor },
    ];
    for (const strip of inlaidAvenues) {
      const stripMat = getToyMaterial(strip.color, { emissive: 0.42, roughness: 0.24 });
      const mesh = new THREE.Mesh(this.assets.geo.brick1, stripMat);
      mesh.scale.set(strip.sx, 0.04, strip.sz);
      mesh.position.set(strip.x, strip.y, strip.z);
      this.dioramaGroup.add(mesh);
    }

    // 3. Raised South Arrival Overlook Terrace (top y = 0.52) + Balustrade + 7 Stepped Stone Stairs
    const terraceDeck = new THREE.Mesh(this.assets.geo.brick1, sandstoneRingMat);
    terraceDeck.scale.set(27.0, 0.46, 12.2);
    terraceDeck.position.set(0, 0.29, 24.1);
    terraceDeck.receiveShadow = true;
    this.dioramaGroup.add(terraceDeck);

    // 7 Wide Stepped Stone Stairs from z = 13.5 (y = 0.06) up to z = 18.0 (y = 0.52)
    for (let s = 0; s < 7; s++) {
      const frac = (s + 0.5) / 7;
      const stepZ = 13.5 + frac * 4.5;
      const stepTopY = 0.06 + frac * 0.46;
      const tread = new THREE.Mesh(this.assets.geo.brick1, stoneTrim);
      tread.scale.set(8.6, stepTopY, 0.72);
      tread.position.set(0, stepTopY * 0.5, stepZ);
      tread.receiveShadow = true;
      this.dioramaGroup.add(tread);
    }

    // Balustrade railings sitting atop South Terrace (y = 0.52), leaving center stairs clear (|x| <= 3.4)
    for (const bx of [-10.0, -6.8, -3.6, 3.6, 6.8, 10.0]) {
      const post = new THREE.Mesh(this.assets.geo.brick1, stoneTrim);
      post.scale.set(0.48, 1.15, 0.48);
      post.position.set(bx, 1.08, 18.05);
      const cap = new THREE.Mesh(
        this.assets.geo.sphere1,
        Math.abs(bx) < 4 ? getToyMaterial('#FDE047', { emissive: 0.8 }) : stoneTrim
      );
      cap.scale.setScalar(0.26);
      cap.position.set(bx, 1.78, 18.05);
      this.dioramaGroup.add(post, cap);
    }
    for (const railX of [-6.8, 6.8]) {
      const rail = new THREE.Mesh(this.assets.geo.brick1, stoneTrim);
      rail.scale.set(6.4, 0.24, 0.28);
      rail.position.set(railX, 1.42, 18.05);
      this.dioramaGroup.add(rail);
    }

    // 4. Twin Long Cyan Koi & Lily-Pad Canals + True Curved Arched Wooden Bridges at z = 2.0
    const waterMat = getToyMaterial('#38BDF8', { emissive: 0.32, roughness: 0.14, clearcoat: 0.92 });
    const lilyMat = getToyMaterial('#4ADE80', { roughness: 0.35 });
    const lotusMat = getToyMaterial('#F472B6', { emissive: 0.2 });
    const bridgeLampMat = getToyMaterial('#FDE047', { emissive: 0.9 });
    for (const sideSign of [-1, 1]) {
      const canalX = sideSign * 16.0;

      // North & South open water basins + under-bridge channel
      const canalNorth = new THREE.Mesh(this.assets.geo.brick1, waterMat);
      canalNorth.scale.set(6.4, 0.12, 13.9);
      canalNorth.position.set(canalX, 0.01, -8.55);
      const canalSouth = new THREE.Mesh(this.assets.geo.brick1, waterMat);
      canalSouth.scale.set(6.4, 0.12, 12.9);
      canalSouth.position.set(canalX, 0.01, 12.05);
      const canalMid = new THREE.Mesh(this.assets.geo.brick1, waterMat);
      canalMid.scale.set(6.4, 0.1, 7.2);
      canalMid.position.set(canalX, 0.005, 2.0);
      this.dioramaGroup.add(canalNorth, canalSouth, canalMid);

      // Stone canal edge curbs framing water edges cleanly
      for (const cxOff of [-3.3, 3.3]) {
        const curbN = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
        curbN.scale.set(0.36, 0.28, 14.1);
        curbN.position.set(canalX + cxOff, 0.14, -8.55);
        const curbS = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
        curbS.scale.set(0.36, 0.28, 13.1);
        curbS.position.set(canalX + cxOff, 0.14, 12.05);
        this.dioramaGroup.add(curbN, curbS);
      }

      // True Curved Arched Timber Bridge matching getLobbyGroundY(x, 2.0)
      const bridge = new THREE.Group();
      bridge.position.set(canalX, 0, 2.0);
      const plankSegs = 9;
      for (let p = 0; p < plankSegs; p++) {
        const u = (p + 0.5) / plankSegs; // 0..1
        const dx = (u - 0.5) * 7.2;
        const archY = getLobbyGroundY(canalX + dx, 2.0);
        const nextY = getLobbyGroundY(canalX + dx + 0.35, 2.0);
        const slope = Math.atan2(nextY - archY, 0.35);
        const plank = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.wood);
        plank.scale.set(0.86, 0.2, 6.8);
        plank.position.set(dx, archY - 0.1, 0);
        plank.rotation.z = slope;
        plank.receiveShadow = true;
        bridge.add(plank);
      }
      // Curved Arch Side Beams + Posts + Lanterns
      for (const rz of [-3.32, 3.32]) {
        const railCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-3.55, 0.92, rz),
          new THREE.Vector3(-1.8, 1.24, rz),
          new THREE.Vector3(0, 1.38, rz),
          new THREE.Vector3(1.8, 1.24, rz),
          new THREE.Vector3(3.55, 0.92, rz),
        ]);
        const railGeo = new THREE.TubeGeometry(railCurve, 18, 0.1, 8, false);
        const railMesh = new THREE.Mesh(railGeo, this.assets.mat.darkWood);
        bridge.add(railMesh);

        for (const px of [-3.4, 0, 3.4]) {
          const py = getLobbyGroundY(canalX + px, 2.0);
          const post = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.darkWood);
          post.scale.set(0.24, 0.92, 0.24);
          post.position.set(px, py + 0.42, rz);
          const orb = new THREE.Mesh(this.assets.geo.sphere1, bridgeLampMat);
          orb.scale.setScalar(0.18);
          orb.position.set(px, py + 0.98, rz);
          bridge.add(post, orb);
        }
      }
      this.dioramaGroup.add(bridge);

      // Lily pads & pink lotus blossoms along north & south basins
      for (const [lx, lz] of [
        [canalX - 1.5, -10.5],
        [canalX + 1.4, -5.2],
        [canalX - 1.4, 9.5],
        [canalX + 1.5, 14.5],
      ]) {
        const pad = new THREE.Mesh(this.assets.geo.cyl1, lilyMat);
        pad.scale.set(1.1, 0.08, 1.1);
        pad.position.set(lx, 0.09, lz);
        const flower = new THREE.Mesh(this.assets.geo.octa1, lotusMat);
        flower.scale.set(0.38, 0.32, 0.38);
        flower.position.set(lx, 0.22, lz);
        this.dioramaGroup.add(pad, flower);
      }

      // Swimming animated voxel Koi Fish in both North and South canal basins
      for (const [kzCenter, kPhaseOffset] of [
        [-8.5, 0],
        [12.0, 2.1],
      ]) {
        const koi = new THREE.Group();
        const kBody = new THREE.Mesh(
          this.assets.geo.brick1,
          getToyMaterial('#F97316', { emissive: 0.25 })
        );
        kBody.scale.set(0.26, 0.14, 0.62);
        const kTail = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#F8FAFC'));
        kTail.scale.set(0.14, 0.12, 0.25);
        kTail.position.z = -0.38;
        koi.add(kBody, kTail);
        koi.position.set(canalX, 0.12, kzCenter);
        this.dioramaGroup.add(koi);
        this.koiPairs.push({
          group: koi,
          cx: canalX,
          cz: kzCenter,
          rx: 1.8,
          rz: 4.0,
          phase: (sideSign > 0 ? 0.5 : 3.2) + kPhaseOffset,
        });
      }
    }

    // 5. P1 RED & P2 BLUE Stand-In Runic Duel Pads
    for (const padDef of DUEL_PADS) {
      const padMesh = buildDuelPadMesh(padDef.id, padDef.color, padDef.halfSize, this.assets);
      padMesh.position.set(padDef.x, getLobbyGroundY(padDef.x, padDef.z), padDef.z);
      this.dioramaGroup.add(padMesh);
      this.padGroups[padDef.id] = padMesh;
      const hitProxy = padMesh.userData.hitProxy as THREE.Object3D | undefined;
      if (hitProxy) this.padHitProxies.push(hitProxy);
    }

    // 6. Northern Castle Rampart Curtain Wall + Stone Merlons + Flanking Towers
    const castleWallMat = getToyMaterial('#D5DCE4', { roughness: 0.55 });
    const castleTrimMat = getToyMaterial('#94A3B8', { roughness: 0.5 });
    const castleRoofMat = getToyMaterial('#2563EB', { roughness: 0.35 });
    const bannerRed = getToyMaterial('#DC2626', { roughness: 0.4 });
    for (const [wx, wz, ww] of [
      [-31.6, -37.6, 48.8],
      [31.6, -37.6, 48.8],
    ]) {
      const wall = new THREE.Mesh(this.assets.geo.brick1, castleWallMat);
      wall.position.set(wx, 2.8, wz);
      wall.scale.set(ww, 5.6, 2.2);
      wall.castShadow = true;
      this.dioramaGroup.add(wall);
      const count = Math.floor(ww / 2.8);
      for (let m = 0; m < count; m++) {
        const merlon = new THREE.Mesh(this.assets.geo.brick1, castleTrimMat);
        merlon.scale.set(1.25, 0.9, 2.35);
        merlon.position.set(wx - ww / 2 + 1.4 + m * 2.8, 6.05, wz);
        this.dioramaGroup.add(merlon);
      }
    }
    for (const tx of [-55.0, -24.0, -7.8, 7.8, 24.0, 55.0]) {
      const tower = new THREE.Mesh(this.assets.geo.brick1, castleWallMat);
      tower.position.set(tx, 4.1, -37.6);
      tower.scale.set(3.2, 8.2, 3.2);
      const cap = new THREE.Mesh(this.assets.geo.brick1, castleTrimMat);
      cap.position.set(tx, 8.4, -37.6);
      cap.scale.set(3.6, 0.6, 3.6);
      const cone = new THREE.Mesh(this.assets.geo.cone1, castleRoofMat);
      cone.position.set(tx, 9.8, -37.6);
      cone.scale.set(3.6, 2.8, 3.6);
      this.dioramaGroup.add(tower, cap, cone);
    }
    for (const bx of [-34.0, -16.0, 16.0, 34.0]) {
      const banner = new THREE.Mesh(this.assets.geo.brick1, bannerRed);
      banner.position.set(bx, 3.8, -36.3);
      banner.scale.set(1.1, 3.0, 0.15);
      this.dioramaGroup.add(banner);
    }

    // 6B. District Gateway Arches Framing Every Hub Entrance
    for (const arch of LOBBY_DISTRICT_ARCHES) {
      const archMesh = buildDistrictArch(arch.color, arch.span, this.assets);
      archMesh.position.set(arch.x, getLobbyGroundY(arch.x, arch.z) - 0.04, arch.z);
      archMesh.rotation.y = arch.rotY;
      this.dioramaGroup.add(archMesh);
    }

    // Windmill Tower on north-right ridge behind Sandbox Conservatory
    const windmill = buildWindmillTower(this.assets);
    windmill.position.set(42.0, getLobbyGroundY(42.0, -33.0) + 0.1, -33.0);
    windmill.rotation.y = -0.35;
    windmill.scale.setScalar(1.25);
    this.dioramaGroup.add(windmill);
    this.windmillBladesGroup = (windmill.userData.blades as THREE.Object3D) || null;

    // 7. THE 6 LARGE SPACED INTERACTIVE SANCTUARY WORLD LANDMARKS + SCULPTED NPC GUIDES
    const watermill = buildWatermillForge(this.assets);
    watermill.position.set(-31.5, getLobbyGroundY(-31.5, 2.0), 2.0);
    watermill.rotation.y = 0.65;
    watermill.scale.setScalar(1.25);
    this.dioramaGroup.add(watermill);
    this.waterwheelGroup = (watermill.userData.waterwheel as THREE.Object3D) || null;

    const gazebo = buildDeckGazebo(this.assets);
    gazebo.position.set(-28.5, getLobbyGroundY(-28.5, -20.5), -20.5);
    gazebo.scale.setScalar(1.22);
    this.dioramaGroup.add(gazebo);
    this.gazeboCardsGroup = (gazebo.userData.floatingCards as THREE.Object3D) || null;

    const pergola = buildMultiplayerPergola(this.assets);
    pergola.position.set(0, getLobbyGroundY(0, -9.8), -9.8);
    pergola.scale.setScalar(1.22);
    this.dioramaGroup.add(pergola);

    const castleGate = buildCastleGatePortal(this.assets);
    castleGate.position.set(0, getLobbyGroundY(0, -36.5), -36.5);
    castleGate.scale.setScalar(1.28);
    this.dioramaGroup.add(castleGate);
    this.castlePortalGroup = castleGate;

    const greenhouse = buildBotanicalGreenhouse(this.assets);
    greenhouse.position.set(29.5, getLobbyGroundY(29.5, -20.5), -20.5);
    greenhouse.rotation.y = -0.35;
    greenhouse.scale.setScalar(1.22);
    this.dioramaGroup.add(greenhouse);

    const fountain = buildGoldenFountain(this.assets);
    fountain.position.set(31.5, getLobbyGroundY(31.5, 2.0), 2.0);
    fountain.scale.setScalar(1.28);
    this.dioramaGroup.add(fountain);
    this.fountainJetsGroup = (fountain.userData.waterJets as THREE.Object3D) || null;

    // Shadowy Bug Swarm beyond northern castle gates (revealed during Cutscene Scene 2)
    this.shadowSwarmGroup = buildShadowyBugSwarmMesh(this.assets);
    this.shadowSwarmGroup.position.set(0, 0.45, -41.0);
    this.shadowSwarmGroup.visible = false;
    this.dioramaGroup.add(this.shadowSwarmGroup);

    // 6 Sculpted Non-Box Interactive NPC Stations stationed on Open Pedestals
    for (const npc of LOBBY_NPCS) {
      const npcMesh = buildLobbyNpcMesh(npc, this.assets);
      npcMesh.position.set(npc.x, getLobbyGroundY(npc.x, npc.z), npc.z);
      npcMesh.rotation.y = npc.facingYaw;
      this.dioramaGroup.add(npcMesh);
      this.npcGroups[npc.id] = npcMesh;
      const hitProxy = npcMesh.userData.hitProxy as THREE.Object3D | undefined;
      if (hitProxy) this.npcHitProxies.push(hitProxy);
    }

    // 7b. Colossal Floating Star-Ring Galaxy Portal behind the spawn overlook
    this.buildColossalSummonPortal();

    // 8. Cherry Blossom Tree, Giant Sunflowers, Blocky Oak Trees, Benches & Lamp Posts
    const cherryTree = buildCherryBlossomTree(this.assets);
    cherryTree.position.set(-38.0, getLobbyGroundY(-38.0, -26.5), -26.5);
    cherryTree.scale.setScalar(1.22);
    this.dioramaGroup.add(cherryTree);

    for (const [sx, sz, rot] of [
      [-23.5, 11.5, 0.3],
      [-23.5, -8.5, 0.15],
      [23.5, -8.5, -0.2],
      [23.5, 11.5, -0.25],
      [-11.5, 22.0, 0.2],
      [11.5, 22.0, -0.2],
    ]) {
      const sf = buildGiantSunflower(this.assets);
      sf.position.set(sx, getLobbyGroundY(sx, sz), sz);
      sf.rotation.y = rot;
      sf.scale.setScalar(1.0);
      this.dioramaGroup.add(sf);
    }

    // Blocky Oak Trees framing open park lawns
    const oakLeafA = getToyMaterial('#16A34A', { roughness: 0.42, clearcoat: 0.25 });
    const oakLeafB = getToyMaterial('#22C55E', { roughness: 0.38, clearcoat: 0.25 });
    for (const [tx, tz, sc] of [
      [-48.0, -12.0, 1.45],
      [-46.0, 18.0, 1.35],
      [48.0, -8.0, 1.45],
      [46.0, 18.0, 1.35],
      [-20.0, -29.0, 1.28],
      [20.0, -29.0, 1.28],
    ]) {
      const ty = getLobbyGroundY(tx, tz);
      const trunk = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.darkWood);
      trunk.scale.set(0.75 * sc, 2.1 * sc, 0.75 * sc);
      trunk.position.set(tx, ty + 1.05 * sc, tz);
      const trunkOut = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.outlineInk);
      trunkOut.scale.set(0.75 * sc + 0.1, 2.1 * sc + 0.1, 0.75 * sc + 0.1);
      trunkOut.position.copy(trunk.position);
      const c1 = new THREE.Mesh(this.assets.geo.box1, oakLeafA);
      c1.scale.set(2.5 * sc, 1.6 * sc, 2.5 * sc);
      c1.position.set(tx, ty + 2.75 * sc, tz);
      c1.castShadow = true;
      const c1Out = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.outlineInk);
      c1Out.scale.set(2.5 * sc + 0.14, 1.6 * sc + 0.14, 2.5 * sc + 0.14);
      c1Out.position.copy(c1.position);
      const c2 = new THREE.Mesh(this.assets.geo.box1, oakLeafB);
      c2.scale.set(1.6 * sc, 1.15 * sc, 1.6 * sc);
      c2.position.set(tx, ty + 3.8 * sc, tz);
      const c2Out = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.outlineInk);
      c2Out.scale.set(1.6 * sc + 0.12, 1.15 * sc + 0.12, 1.6 * sc + 0.12);
      c2Out.position.copy(c2.position);
      this.dioramaGroup.add(trunk, trunkOut, c1, c1Out, c2, c2Out);
    }

    // Wooden Park Benches & Warm Glow Lamp Posts along boulevards
    const lanternMat = getToyMaterial('#FDE047', { emissive: 0.9 });
    const ironMat = getToyMaterial('#334155', { roughness: 0.4, metalness: 0.5 });
    for (const [lx, lz] of [
      [-9.5, 9.5],
      [9.5, 9.5],
      [-8.5, -14.5],
      [8.5, -14.5],
      [-24.0, 6.2],
      [24.0, 6.2],
      [-6.2, -25.0],
      [6.2, -25.0],
    ]) {
      const ly = getLobbyGroundY(lx, lz);
      const post = new THREE.Mesh(this.assets.geo.brick1, ironMat);
      post.scale.set(0.24, 2.5, 0.24);
      post.position.set(lx, ly + 1.25, lz);
      const lamp = new THREE.Mesh(this.assets.geo.brick1, lanternMat);
      lamp.scale.set(0.42, 0.48, 0.42);
      lamp.position.set(lx, ly + 2.7, lz);
      this.dioramaGroup.add(post, lamp);
    }
    for (const [bx, bz, rot] of [
      [-10.2, 11.2, 0.55],
      [10.2, 11.2, -0.55],
      [-24.0, -7.2, 0.45],
      [24.0, -7.2, -0.45],
    ]) {
      const by = getLobbyGroundY(bx, bz);
      const seat = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.wood);
      seat.scale.set(1.9, 0.25, 0.72);
      seat.position.set(bx, by + 0.36, bz);
      seat.rotation.y = rot;
      this.dioramaGroup.add(seat);
    }

    // 9. Roaming Sanctuary Villagers populating the town avenues
    const villagerConfigs: [string, string, number, number, number, number, number][] = [
      ['#3B82F6', '#78350F', -9.2, -2.5, 2.2, 1.5, 0.45],
      ['#10B981', '#1E293B', 8.5, -3.5, 2.0, 1.4, 0.42],
      ['#F43F5E', '#92400E', 24.5, 1.8, 2.2, 1.6, 0.48],
      ['#EAB308', '#451A03', -24.5, 1.8, 2.2, 1.6, 0.46],
      ['#6366F1', '#1E293B', -3.0, -19.5, 2.5, 1.8, 0.44],
      ['#14B8A6', '#451A03', 3.5, 13.5, 2.2, 1.2, 0.4],
    ];
    for (let i = 0; i < villagerConfigs.length; i++) {
      const [sh, hr, ox, oz, rx, rz, spd] = villagerConfigs[i];
      const vMesh = buildVoxelVillager(sh, hr, this.assets);
      vMesh.position.set(ox, getLobbyGroundY(ox, oz), oz);
      this.dioramaGroup.add(vMesh);
      this.villagers.push({
        mesh: vMesh,
        originX: ox,
        originZ: oz,
        radiusX: rx,
        radiusZ: rz,
        speed: spd,
        phase: i * 1.4,
      });
    }

    // Golden Pollen Sparkle Motes spread across the open town
    const moteMat = getToyMaterial('#FEF08A', { emissive: 0.9 });
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(this.assets.geo.octa1, moteMat);
      const bx = Math.cos(i * 1.45) * 44.0;
      const by = 1.6 + (i % 5) * 0.85;
      const bz = Math.sin(i * 1.75) * 32.0 - 4.0;
      m.position.set(bx, by, bz);
      m.scale.setScalar(0.11 + (i % 3) * 0.03);
      this.dioramaGroup.add(m);
      this.motes.push({ mesh: m, bx, by, bz, phase: i * 0.65 });
    }

    this.rebuildHero();
    this.rebuildPet();
    if (this.pendingPlayers.length > 0) {
      this.setOnlinePlayers(this.pendingPlayers);
    }
  }

  private rebuildHero() {
    if (this.heroMesh) {
      this.dioramaGroup.remove(this.heroMesh);
    }
    const hero = HERO_MAP[this.currentHeroId] || HERO_MAP.jm;
    this.heroMesh = buildHeroMesh(hero, this.assets);
    this.heroMesh.position.set(this.heroX, this.heroY, this.heroZ);
    this.heroMesh.rotation.y = this.heroYaw;
    this.heroMesh.scale.setScalar(1.25);
    this.dioramaGroup.add(this.heroMesh);
  }

  private rebuildPet() {
    if (this.petMesh) {
      this.dioramaGroup.remove(this.petMesh);
    }
    const pet = PET_MAP[this.currentPetId];
    if (!pet) return;
    this.petMesh = buildPetMesh(pet, this.assets);
    this.petMesh.position.set(this.petX, getLobbyGroundY(this.petX, this.petZ), this.petZ);
    this.petMesh.scale.setScalar(1.15);
    this.dioramaGroup.add(this.petMesh);
  }

  private buildColossalSummonPortal() {
    const py = getLobbyGroundY(this.portalX, this.portalZ);
    const marbleMat = getToyMaterial('#F8FAFC', { roughness: 0.36 });
    const goldMat = this.assets.mat.goldTrim;
    const runeGlowMat = getToyMaterial('#38BDF8', { emissive: 1.0, roughness: 0.2 });

    // Grand celestial carpet runway leading from Spawn (z = 19.5) straight into the Portal (z = 37.5)
    const runner = new THREE.Mesh(this.assets.geo.brick1, marbleMat);
    runner.scale.set(6.2, 0.14, 15.6);
    runner.position.set(0, py + 0.03, 28.8);
    runner.receiveShadow = true;
    const runnerGold = new THREE.Mesh(this.assets.geo.brick1, goldMat);
    runnerGold.scale.set(6.55, 0.1, 15.8);
    runnerGold.position.set(0, 0.02 + py, 28.8);
    const runnerCore = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#1E1B4B', { roughness: 0.42 }));
    runnerCore.scale.set(4.1, 0.16, 15.2);
    runnerCore.position.set(0, py + 0.04, 28.8);
    runnerCore.receiveShadow = true;
    this.dioramaGroup.add(runner, runnerGold, runnerCore);

    // Flanking glowing starlight obelisk guideposts
    for (const lz of [25.0, 29.8]) {
      for (const sx of [-3.9, 3.9]) {
        const base = new THREE.Mesh(this.assets.geo.brick1, marbleMat);
        base.scale.set(0.65, 1.55, 0.65);
        base.position.set(sx, py + 0.77, lz);
        base.castShadow = true;
        const cap = new THREE.Mesh(this.assets.geo.brick1, goldMat);
        cap.scale.set(0.82, 0.18, 0.82);
        cap.position.set(sx, py + 1.62, lz);
        const orb = new THREE.Mesh(this.assets.geo.octa1, runeGlowMat);
        orb.scale.set(0.28, 0.44, 0.28);
        orb.position.set(sx, py + 2.15, lz);
        this.dioramaGroup.add(base, cap, orb);
      }
    }

    // Colossal Floating Star-Ring Galaxy Portal (~12.4m wide x ~14.2m tall!)
    this.summonPortal = buildStarRingPortal(this.assets, {
      scale: 1.42,
      isSoftwareGl: this.isSoftwareGl,
      accentHex: '#38BDF8',
      secondaryHex: '#A855F7',
    });
    this.summonPortal.group.position.set(this.portalX, py, this.portalZ);
    this.dioramaGroup.add(this.summonPortal.group);

    // Solid side pylons so players walk cleanly into the swirling center core
    this.lobbyColliders.push(
      { kind: 'circle', x: -5.45, z: this.portalZ, radius: 1.35, label: 'summon_portal_l' },
      { kind: 'circle', x: 5.45, z: this.portalZ, radius: 1.35, label: 'summon_portal_r' }
    );

    // Generous click proxy so clicking the colossal arch warps straight into the Citadel
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 12.0, 3.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(this.portalX, py + 6.0, this.portalZ);
    this.summonPortalHitProxy = proxy;
    this.dioramaGroup.add(proxy);
  }

  private bindPointer() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartCamDist = this.targetDist;
        this.pointerDown = false;
        this.activePointerId = null;
        return;
      }
      if (this.activePointerId !== null && this.activePointerId !== e.pointerId) return;
      this.pointerDown = true;
      this.activePointerId = e.pointerId;
      this.pointerMoved = false;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        dom.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    });
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('blur', this.onBlur);
    dom.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.focusedNpcId && !this.introCutsceneScene) {
      this.zoomCamera(e.deltaY * 0.012);
    }
  };

  private onBlur = () => {
    this.clearAllHeldInputs();
  };

  private onCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointerId === e.pointerId) {
      this.pointerDown = false;
      this.activePointerId = null;
    }
  };

  private onMove = (e: PointerEvent) => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2 && !this.focusedNpcId) {
        const pts = Array.from(this.activePointers.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchStartDist > 12) {
          const ratio = this.pinchStartDist / Math.max(12, d);
          this.targetDist = THREE.MathUtils.clamp(this.pinchStartCamDist * ratio, 6.0, 26.0);
        }
        return;
      }
    }
    if (!this.pointerDown || this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) >= 6) {
      this.pointerMoved = true;
    }
    if (this.pointerMoved && !this.focusedNpcId) {
      this.targetYaw -= dx * 0.0072;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0045, 0.16, 1.05);
    }
  };

  private onUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (!this.pointerDown || this.activePointerId !== e.pointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;
    try {
      this.renderer.domElement.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    if (!this.pointerMoved) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _rayNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_rayNdc, this.camera);

      const npcHits = this.raycaster.intersectObjects(this.npcHitProxies, false);
      if (npcHits.length > 0) {
        const hitNpcId = npcHits[0].object.userData.npcId as LobbyNpcId | undefined;
        if (hitNpcId) {
          this.focusNpc(hitNpcId);
          this.onNpcFocusChange?.(hitNpcId);
          return;
        }
      }

      if (this.summonPortalHitProxy) {
        const pHits = this.raycaster.intersectObject(this.summonPortalHitProxy, false);
        if (pHits.length > 0 && !this.portalEntered) {
          this.portalEntered = true;
          soundEngine.playPortalShimmer();
          this.onEnterSummonPortal?.();
          return;
        }
      }

      if (this.padHitProxies.length > 0) {
        const padHits = this.raycaster.intersectObjects(this.padHitProxies, false);
        if (padHits.length > 0) {
          const hitPadId = padHits[0].object.userData.duelPadId as DuelPadId | undefined;
          const padDef = DUEL_PADS.find((p) => p.id === hitPadId);
          if (hitPadId && padDef) {
            this.warpToPosition(padDef.x, padDef.z, Math.PI);
            this.onPadClick?.(hitPadId);
            return;
          }
        }
      }

      if (this.playerHitProxies.length > 0) {
        const pHits = this.raycaster.intersectObjects(this.playerHitProxies, false);
        if (pHits.length > 0) {
          const remoteUid = pHits[0].object.userData.remoteUid as string | undefined;
          if (remoteUid) {
            this.onRemotePlayerClick?.(remoteUid);
          }
        }
      }
    }
  };

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;
    this.renderer.render(this.scene, this.camera);
    this.drawNameplateOverlay();
  }

  private drawNameplateOverlay() {
    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.focusedNpcId || this.introCutsceneScene !== null) return;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Draw live multiplayer player nameplates
    for (const avatar of this.remoteAvatars.values()) {
      _proj.set(avatar.x, 2.35, avatar.z).project(this.camera);
      if (_proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < 24 || sy > h - 24) continue;

      const label = avatar.presence.displayName;
      const tag = avatar.presence.status === 'in_match' ? 'IN MATCH' : 'CHALLENGE';
      drawRoundedPill(
        ctx,
        sx,
        sy - 6,
        `${label} · ${tag}`,
        'rgba(15, 23, 42, 0.88)',
        avatar.presence.status === 'in_match' ? '#F59E0B' : '#38BDF8',
        '#F8FAFC',
        '800 10px "Plus Jakarta Sans", sans-serif',
        20
      );
    }

    const drawComicBubble = (text: string, sx: number, sy: number) => {
      const clean = text.length > 52 ? text.slice(0, 50) + '…' : text;
      ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = ctx.measureText(clean).width;
      const pw = Math.min(230, tw + 18);
      const ph = 24;
      const bx = sx - pw / 2;
      const by = sy - ph;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, pw, ph, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy);
      ctx.lineTo(sx + 5, sy);
      ctx.lineTo(sx, sy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillText(clean, sx, by + ph / 2 + 0.5);
    };

    // Draw live WebSocket-synced players nameplates & speech bubbles
    for (const [id, rig] of this.liveWorldRigs.entries()) {
      const gy = getLobbyGroundY(rig.x, rig.z);
      _proj.set(rig.x, gy + rig.y + 2.45, rig.z).project(this.camera);
      if (_proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < 24 || sy > h - 24) continue;
      drawRoundedPill(
        ctx,
        sx,
        sy - 4,
        rig.displayName,
        'rgba(15, 23, 42, 0.88)',
        '#22C55E',
        '#F8FAFC',
        '800 10px "Plus Jakarta Sans", sans-serif',
        18
      );
      const b = this.speechBubbles[id];
      if (b) drawComicBubble(b.text, sx, sy - 20);
    }

    // Draw local player speech bubble above head
    const myBubble = this.speechBubbles[this.localSessionId];
    if (myBubble) {
      _proj.set(this.heroX, this.heroY + 2.65, this.heroZ).project(this.camera);
      if (_proj.z <= 1) {
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        drawComicBubble(myBubble.text, sx, sy - 8);
      }
    }

    // Floating rounded pill Landmark Signposts & Sculpted NPC Nameplates
    const landmarkYOffset: Record<LobbyNpcId, { x: number; y: number; z: number; bg: string }> = {
      gear: { x: -31.5, y: 6.4, z: 2.0, bg: 'rgba(120, 53, 15, 0.92)' },
      deck: { x: -28.5, y: 6.9, z: -20.5, bg: 'rgba(15, 23, 42, 0.9)' },
      multiplayer_hub: { x: 0.0, y: 4.5, z: -9.8, bg: 'rgba(15, 23, 42, 0.9)' },
      ai_campaign: { x: 0.0, y: 9.0, z: -36.5, bg: 'rgba(15, 23, 42, 0.92)' },
      sandbox_guide: { x: 29.5, y: 6.4, z: -20.5, bg: 'rgba(12, 74, 110, 0.92)' },
      gacha: { x: 31.5, y: 6.8, z: 2.0, bg: 'rgba(20, 83, 45, 0.9)' },
    };

    for (const npc of LOBBY_NPCS) {
      const cfg = landmarkYOffset[npc.id];
      const baseGy = getLobbyGroundY(cfg.x, cfg.z);
      _proj.set(cfg.x, baseGy + cfg.y, cfg.z).project(this.camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx >= 38 && sx <= w - 38 && sy >= 54 && sy <= h - 76) {
          drawRoundedPill(
            ctx,
            sx,
            sy,
            `${npc.districtName.toUpperCase()} · ${npc.buttonLabel.toUpperCase()}`,
            cfg.bg,
            npc.districtColor,
            '#FFFFFF',
            '900 10px "Plus Jakarta Sans", sans-serif',
            20
          );
        }
      }

      // Crisp overhead nameplate above each sculpted NPC when within visual proximity
      const distToNpc = Math.hypot(this.heroX - npc.x, this.heroZ - npc.z);
      if (distToNpc <= 22) {
        const npcGy = getLobbyGroundY(npc.x, npc.z);
        _proj.set(npc.x, npcGy + 3.15, npc.z).project(this.camera);
        if (_proj.z >= -1 && _proj.z <= 1) {
          const sx = (_proj.x * 0.5 + 0.5) * w;
          const sy = (-_proj.y * 0.5 + 0.5) * h;
          if (sx >= 40 && sx <= w - 40 && sy >= 46 && sy <= h - 76) {
            drawRoundedPill(
              ctx,
              sx,
              sy,
              npc.name,
              'rgba(15, 23, 42, 0.88)',
              npc.districtColor,
              '#F8FAFC',
              '800 9.5px "Plus Jakarta Sans", sans-serif',
              18
            );
          }
        }
      }
    }

    // Colossal Star-Ring Portal floating emblem behind spawn
    if (this.summonPortal) {
      const py0 = getLobbyGroundY(this.portalX, this.portalZ);
      _proj.set(this.portalX, py0 + 15.2, this.portalZ).project(this.camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx >= 48 && sx <= w - 48 && sy >= 54 && sy <= h - 76) {
          drawRoundedPill(
            ctx,
            sx,
            sy,
            '✦ SUMMON CITADEL — WALK IN ✦',
            'rgba(15, 23, 42, 0.92)',
            '#38BDF8',
            '#FEF08A',
            '900 11px "Plus Jakarta Sans", sans-serif',
            22
          );
        }
      }
    }

    // Crisp Duel Stand-In Pad badges (P1 BOX - STEP IN / P2 BOX - STEP IN)
    for (const pad of DUEL_PADS) {
      const padGy = getLobbyGroundY(pad.x, pad.z);
      _proj.set(pad.x, padGy + 1.25, pad.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1 || _proj.x < -1.03 || _proj.x > 1.03) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < 28 || sx > w - 28 || sy < 30 || sy > h - 55) continue;

      const occ = this.duelPadStates[pad.id];
      const standing = this.currentStandingPadId === pad.id;
      const text = occ
        ? `${pad.id === 'pad_1' ? 'P1' : 'P2'}: ${occ.displayName.slice(0, 10)}`
        : standing
        ? `${pad.id === 'pad_1' ? 'P1 BOX' : 'P2 BOX'} · READY`
        : pad.shortLabel;
      const fill =
        pad.id === 'pad_1'
          ? 'rgba(185, 28, 28, 0.92)'
          : 'rgba(29, 78, 216, 0.92)';
      drawRoundedPill(
        ctx,
        sx,
        sy,
        text,
        fill,
        standing || occ ? '#FDE047' : '#FFFFFF',
        '#FFFFFF',
        '800 9.5px "Plus Jakarta Sans", sans-serif',
        18
      );
    }
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.elapsed += dt;

      // 1. Update playable Hero momentum locomotion + solid wall-sliding collisions
      let inX = 0;
      let inZ = 0;
      const canMove = this.focusedNpcId === null && !this.movementPaused;
      if (canMove) {
        inX = this.touchMove.x;
        inZ = this.touchMove.y;
        if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inX -= 1;
        if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inX += 1;
        if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inZ -= 1;
        if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inZ += 1;
      }

      const vel = canMove
        ? stepMomentumVelocity(
            this.heroVx,
            this.heroVz,
            inX,
            inZ,
            this.orbitYaw,
            28,
            22,
            12.0,
            dt
          )
        : { vx: 0, vz: 0, speed: 0, moving: false, targetYaw: null };

      this.heroVx = vel.vx;
      this.heroVz = vel.vz;
      let moving = false;

      if (vel.speed > 0.08) {
        const nextPos = resolveCircleObstacles(
          this.heroX + this.heroVx * dt,
          this.heroZ + this.heroVz * dt,
          0.72,
          this.lobbyColliders,
          { minX: -LOBBY_HALF_W, maxX: LOBBY_HALF_W, minZ: -LOBBY_HALF_D, maxZ: LOBBY_HALF_D }
        );
        const movedDist = Math.hypot(nextPos.x - this.heroX, nextPos.z - this.heroZ);
        if (nextPos.hit && movedDist < 0.01) {
          this.heroVx *= 0.4;
          this.heroVz *= 0.4;
        }
        this.heroX = nextPos.x;
        this.heroZ = nextPos.z;
        moving = movedDist > 0.002;
        this.walkCycle += movedDist * 2.4;

        if (this.shiftLockActive && !this.focusedNpcId && !this.movementPaused) {
          const desiredYaw = this.orbitYaw + Math.PI;
          let diff = desiredYaw - this.heroYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.heroYaw += diff * Math.min(1, dt * 18);
        } else if (vel.targetYaw !== null) {
          let diff = vel.targetYaw - this.heroYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.heroYaw += diff * Math.min(1, dt * 14);
        }
      } else if (this.shiftLockActive && !this.focusedNpcId && !this.movementPaused) {
        const desiredYaw = this.orbitYaw + Math.PI;
        let diff = desiredYaw - this.heroYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heroYaw += diff * Math.min(1, dt * 18);
      }

      const groundY = getLobbyGroundY(this.heroX, this.heroZ);
      if (this.heroY > groundY + 0.02 || this.heroVy > 0) {
        this.heroVy -= 20 * dt;
        this.heroY += this.heroVy * dt;
        if (this.heroY <= groundY) {
          this.heroY = groundY;
          this.heroVy = 0;
        }
      } else {
        this.heroY = groundY;
      }

      // Check Duel Stand-In Pad occupation while walking
      const standingPad = findStandingDuelPad(this.heroX, this.heroZ);
      const nextPadId = standingPad ? standingPad.id : null;
      if (nextPadId !== this.currentStandingPadId) {
        this.currentStandingPadId = nextPadId;
        this.onPadChange?.(nextPadId);
      }

      // Animate Duel Stand-In Box pulse
      for (const pad of DUEL_PADS) {
        const pGroup = this.padGroups[pad.id];
        if (!pGroup) continue;
        const floor = pGroup.userData.floor as THREE.Mesh | undefined;
        const occupied = Boolean(this.duelPadStates[pad.id]) || this.currentStandingPadId === pad.id;
        if (floor && floor.material instanceof THREE.MeshBasicMaterial) {
          floor.material.opacity = occupied
            ? 0.48 + Math.sin(this.elapsed * 5.2) * 0.14
            : 0.2 + Math.sin(this.elapsed * 2.5) * 0.05;
        }
      }

      // Check NPC proximity while walking
      const nearNpc = findNearestLobbyNpc(this.heroX, this.heroZ);
      if (this.dismissedNpcId && nearNpc?.id !== this.dismissedNpcId) {
        this.dismissedNpcId = null;
      }
      const nextProxId = nearNpc ? nearNpc.id : null;
      if (nextProxId !== this.lastProximityNpcId) {
        this.lastProximityNpcId = nextProxId;
        if (nextProxId && nextProxId !== this.dismissedNpcId && !this.focusedNpcId && !this.movementPaused) {
          this.focusNpc(nextProxId);
          this.onNpcFocusChange?.(nextProxId);
        }
      }

      // 2. Hero-Centered Roblox Orbit Camera vs NPC Cutscene vs 3-Scene Unskippable Season 1 AI Story Cutscene
      this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetYaw, 15, dt);
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetPitch, 15, dt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.targetDist, 14, dt);
      const isPortrait = this.camera.aspect < 1;
      const sceneAge = Math.max(0, this.elapsed - this.introCutsceneStartedAt);

      const panDur = Math.max(4.5, this.introCutsceneDurationSec);
      if (this.introCutsceneScene === 1) {
        const pan = Math.min(1, sceneAge / panDur);
        _desiredCam.set(
          THREE.MathUtils.lerp(4.0, 24.0, pan),
          THREE.MathUtils.lerp(13.5, 9.2, pan),
          THREE.MathUtils.lerp(24.0, 17.5, pan)
        );
        _desiredLook.set(
          THREE.MathUtils.lerp(8.0, 31.5, pan),
          2.6,
          THREE.MathUtils.lerp(2.0, 2.0, pan)
        );
      } else if (this.introCutsceneScene === 2) {
        const pan = Math.min(1, sceneAge / panDur);
        _desiredCam.set(
          THREE.MathUtils.lerp(-14.0, 4.5, pan),
          THREE.MathUtils.lerp(14.5, 10.5, pan),
          THREE.MathUtils.lerp(-18.0, -25.0, pan)
        );
        _desiredLook.set(0, 3.2, -39.5);
      } else if (this.introCutsceneScene === 3) {
        const pan = Math.min(1, sceneAge / panDur);
        _desiredCam.set(
          THREE.MathUtils.lerp(8.0, this.heroX + 3.4, pan),
          THREE.MathUtils.lerp(10.0, 4.4, pan),
          THREE.MathUtils.lerp(-12.0, this.heroZ + 7.2, pan)
        );
        _desiredLook.set(
          THREE.MathUtils.lerp(0, this.heroX, pan),
          1.75,
          THREE.MathUtils.lerp(-35.0, this.heroZ - 4.0, pan)
        );
      } else if (this.focusedNpcId && LOBBY_NPC_MAP[this.focusedNpcId]) {
        const pose = computeNpcCameraFocusPose(
          LOBBY_NPC_MAP[this.focusedNpcId],
          isPortrait,
          this.dialogueStepIndex
        );
        _desiredCam.set(pose.camPos.x, pose.camPos.y, pose.camPos.z);
        _desiredLook.set(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
      } else {
        const effectiveDist = this.orbitDist + (isPortrait ? 2.4 : 0);
        const pose = computeCenteredOrbitCamera(
          this.heroX,
          1.55 + this.heroY,
          this.heroZ,
          this.orbitYaw,
          this.orbitPitch,
          effectiveDist,
          0.9
        );
        _desiredCam.set(pose.camX, pose.camY, pose.camZ);
        _desiredLook.set(pose.lookX, pose.lookY, pose.lookZ);
      }

      const camDamp = this.introCutsceneScene ? 4.5 : this.focusedNpcId ? 11 : 16;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _desiredCam.x, camDamp, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _desiredCam.y, camDamp, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _desiredCam.z, camDamp, dt);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _desiredLook.x, camDamp + 4, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _desiredLook.y, camDamp + 4, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _desiredLook.z, camDamp + 4, dt);

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);

      // 3. Hero gait & limb animation
      if (this.heroMesh) {
        this.heroMesh.position.set(this.heroX, this.heroY, this.heroZ);
        this.heroMesh.rotation.y = this.heroYaw;
        const body = this.heroMesh.userData.body as THREE.Object3D | undefined;
        const leftLeg = this.heroMesh.userData.leftLeg as THREE.Object3D | undefined;
        const rightLeg = this.heroMesh.userData.rightLeg as THREE.Object3D | undefined;
        const leftArm = this.heroMesh.userData.leftArm as THREE.Object3D | undefined;
        const rightArm = this.heroMesh.userData.rightArm as THREE.Object3D | undefined;
        const swing = moving ? Math.sin(this.walkCycle) * 0.65 : 0;

        if (body) {
          body.position.y = moving
            ? Math.abs(Math.sin(this.walkCycle)) * 0.06
            : Math.sin(this.elapsed * 2.4) * 0.03;
        }
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = moving ? -swing * 0.85 : Math.sin(this.elapsed * 2.2) * 0.06;
        if (rightArm) rightArm.rotation.x = moving ? swing * 0.75 : -0.35 + Math.sin(this.elapsed * 2.2) * 0.08;
      }

      // 4. Pet trailing companion
      if (this.petMesh) {
        const targetPetX = this.heroX - Math.cos(this.heroYaw) * 1.1;
        const targetPetZ = this.heroZ + Math.sin(this.heroYaw) * 1.0 + 0.4;
        this.petX = THREE.MathUtils.damp(this.petX, targetPetX, 4.5, dt);
        this.petZ = THREE.MathUtils.damp(this.petZ, targetPetZ, 4.5, dt);
        this.petMesh.position.set(this.petX, getLobbyGroundY(this.petX, this.petZ), this.petZ);
        this.petMesh.rotation.y = this.heroYaw;
        const pBody = this.petMesh.userData.body as THREE.Object3D | undefined;
        if (pBody) {
          pBody.position.y = Math.abs(Math.sin(this.elapsed * 3.8)) * 0.2;
          pBody.rotation.y = Math.sin(this.elapsed * 1.4) * 0.35;
        }
      }

      // 5. Remote Online Players roaming gently around the Hub Plaza
      for (const avatar of this.remoteAvatars.values()) {
        const targetX = avatar.baseX + Math.cos(this.elapsed * 0.38 + avatar.phase) * 1.9;
        const targetZ = avatar.baseZ + Math.sin(this.elapsed * 0.45 + avatar.phase) * 1.4;
        const dx = targetX - avatar.x;
        const dz = targetZ - avatar.z;
        const d = Math.hypot(dx, dz);
        avatar.x += dx * Math.min(1, dt * 1.4);
        avatar.z += dz * Math.min(1, dt * 1.4);
        if (d > 0.03) {
          avatar.yaw = Math.atan2(dx, dz);
          avatar.walkCycle += d * dt * 16;
        }
        avatar.group.position.set(avatar.x, getLobbyGroundY(avatar.x, avatar.z), avatar.z);
        const hMesh = avatar.group.userData.heroMesh as THREE.Object3D | undefined;
        if (hMesh) {
          hMesh.rotation.y = avatar.yaw;
          const sw = Math.sin(avatar.walkCycle) * 0.45;
          const ll = hMesh.userData.leftLeg as THREE.Object3D | undefined;
          const rl = hMesh.userData.rightLeg as THREE.Object3D | undefined;
          if (ll) ll.rotation.x = sw;
          if (rl) rl.rotation.x = -sw;
        }
      }

      // 5b. Live WebSocket-synced players (every move mirrored smoothly!)
      for (const rig of this.liveWorldRigs.values()) {
        const alpha = 1 - Math.exp(-11 * dt);
        rig.x += (rig.targetX - rig.x) * alpha;
        rig.y += (rig.targetY - rig.y) * alpha;
        rig.z += (rig.targetZ - rig.z) * alpha;
        let diff = rig.targetYaw - rig.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rig.yaw += diff * alpha;
        const gy = getLobbyGroundY(rig.x, rig.z);
        rig.group.position.set(rig.x, gy + rig.y, rig.z);
        rig.group.rotation.y = rig.yaw;
        rig.petMesh.position.set(
          rig.x - Math.sin(rig.yaw + 0.75) * 1.25,
          gy + rig.y + Math.abs(Math.sin(this.elapsed * 3.8 + rig.walkCycle)) * 0.16,
          rig.z - Math.cos(rig.yaw + 0.75) * 1.25
        );
        rig.petMesh.rotation.y = rig.yaw;
        rig.walkCycle += dt * (rig.moving ? 11 : 1.5);
        const sw = rig.moving ? Math.sin(rig.walkCycle) * 0.5 : 0;
        const ll = rig.heroMesh.userData.leftLeg as THREE.Object3D | undefined;
        const rl = rig.heroMesh.userData.rightLeg as THREE.Object3D | undefined;
        if (ll) ll.rotation.x = sw;
        if (rl) rl.rotation.x = -sw;
      }

      // 6. Sculpted NPC Cutscene Gestures, Head Tracking & Floating Talk Beacons + Architectural Landmarks + Koi + Villagers
      for (const npc of LOBBY_NPCS) {
        const grp = this.npcGroups[npc.id];
        if (!grp) continue;
        const isFocused = this.focusedNpcId === npc.id;
        const distToHero = Math.hypot(this.heroX - npc.x, this.heroZ - npc.z);
        const targetNpcYaw = isFocused
          ? Math.atan2(this.heroX - npc.x, this.heroZ - npc.z)
          : npc.facingYaw;
        let yawDiff = targetNpcYaw - grp.rotation.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        grp.rotation.y += yawDiff * Math.min(1, dt * 7.5);

        const beacon = grp.userData.beacon as THREE.Object3D | undefined;
        const rightArm = grp.userData.rightArm as THREE.Object3D | undefined;
        const leftArm = grp.userData.leftArm as THREE.Object3D | undefined;
        const head = grp.userData.head as THREE.Object3D | undefined;
        const torso = grp.userData.torso as THREE.Object3D | undefined;
        const propOrbit = grp.userData.propOrbit as THREE.Object3D | undefined;
        const ring = grp.userData.ring as THREE.Object3D | undefined;
        const spotDisc = grp.userData.spotDisc as THREE.Mesh | undefined;

        if (beacon) {
          beacon.position.y = 2.72 + Math.sin(this.elapsed * 2.8 + npc.x) * 0.14;
          beacon.rotation.y += dt * (isFocused ? 4.2 : 1.8);
          beacon.scale.setScalar(isFocused ? 0.34 : 0.24);
        }
        if (head) {
          if (isFocused) {
            head.rotation.y = Math.sin(this.elapsed * 2.1) * 0.14;
            head.rotation.x = Math.sin(this.elapsed * 3.6) * 0.08 - 0.04;
          } else if (distToHero < 9.0) {
            const lookDelta = Math.atan2(this.heroX - npc.x, this.heroZ - npc.z) - grp.rotation.y;
            head.rotation.y = THREE.MathUtils.clamp(Math.sin(lookDelta) * 0.5, -0.45, 0.45);
            head.rotation.x = 0.02;
          } else {
            head.rotation.y = Math.sin(this.elapsed * 1.1 + npc.z) * 0.12;
            head.rotation.x = Math.sin(this.elapsed * 1.7 + npc.x) * 0.04;
          }
        }
        if (torso) {
          torso.rotation.x = isFocused
            ? 0.08 + Math.sin(this.elapsed * 3.2) * 0.03
            : Math.sin(this.elapsed * 2.0 + npc.x) * 0.02;
        }
        if (rightArm) {
          if (isFocused && this.dialogueStepIndex === 0) {
            // Cheerful welcome wave
            rightArm.rotation.x = -1.25 + Math.sin(this.elapsed * 5.8) * 0.22;
            rightArm.rotation.z = -0.35 + Math.sin(this.elapsed * 5.8) * 0.26;
          } else if (isFocused) {
            // Emphatic prop presentation on follow-up dialogue steps
            rightArm.rotation.x = -0.88 + Math.sin(this.elapsed * 4.4) * 0.16;
            rightArm.rotation.z = -0.12;
          } else {
            rightArm.rotation.x = -0.22 + Math.sin(this.elapsed * 2.1 + npc.z) * 0.1;
            rightArm.rotation.z = -0.06;
          }
        }
        if (leftArm) {
          leftArm.rotation.x = isFocused
            ? -0.42 + Math.cos(this.elapsed * 4.2) * 0.16
            : Math.sin(this.elapsed * 2.1 + npc.x) * 0.08;
          leftArm.rotation.z = isFocused ? 0.18 : 0.06;
        }
        if (propOrbit) {
          propOrbit.rotation.y += dt * (isFocused ? 2.6 : 1.0);
        }
        if (ring) {
          ring.scale.setScalar(isFocused ? 1.56 + Math.sin(this.elapsed * 5) * 0.07 : 1.38);
        }
        if (spotDisc && spotDisc.material instanceof THREE.MeshBasicMaterial) {
          spotDisc.material.opacity = isFocused ? 0.42 : 0.18;
        }
      }

      if (this.waterwheelGroup) {
        this.waterwheelGroup.rotation.x += dt * 1.4;
      }
      if (this.gazeboCardsGroup) {
        this.gazeboCardsGroup.position.y = 1.45 + Math.sin(this.elapsed * 2.2) * 0.14;
        this.gazeboCardsGroup.rotation.y = Math.sin(this.elapsed * 0.9) * 0.25;
      }
      if (this.windmillBladesGroup) {
        this.windmillBladesGroup.rotation.z += dt * 0.85;
      }
      if (this.fountainJetsGroup) {
        this.fountainJetsGroup.position.y = Math.sin(this.elapsed * 6.5) * 0.08;
      }
      if (this.castlePortalGroup) {
        const pRing = this.castlePortalGroup.userData.portalRing as THREE.Object3D | undefined;
        const pCore = this.castlePortalGroup.userData.portalCore as THREE.Object3D | undefined;
        if (pRing) pRing.rotation.z += dt * 1.4;
        if (pCore) pCore.rotation.y += dt * 2.6;
      }
      if (this.shadowSwarmGroup && this.shadowSwarmGroup.visible) {
        this.shadowSwarmGroup.position.z = -41.5 + Math.sin(this.elapsed * 1.8) * 1.2;
        this.shadowSwarmGroup.position.y = 0.45 + Math.abs(Math.sin(this.elapsed * 4.5)) * 0.14;
      }
      for (const koi of this.koiPairs) {
        const a = this.elapsed * 0.9 + koi.phase;
        const kx = koi.cx + Math.cos(a) * koi.rx;
        const kz = koi.cz + Math.sin(a) * koi.rz;
        koi.group.position.set(kx, 0.12, kz);
        koi.group.rotation.y = Math.atan2(-Math.sin(a) * koi.rx, Math.cos(a) * koi.rz);
      }
      for (const v of this.villagers) {
        const t = this.elapsed * v.speed + v.phase;
        const vx = v.originX + Math.cos(t) * v.radiusX;
        const vz = v.originZ + Math.sin(t) * v.radiusZ;
        const dx = -Math.sin(t) * v.radiusX;
        const dz = Math.cos(t) * v.radiusZ;
        v.mesh.position.set(vx, getLobbyGroundY(vx, vz), vz);
        v.mesh.rotation.y = Math.atan2(dx, dz);
        const ll = v.mesh.userData.leftLeg as THREE.Object3D | undefined;
        const rl = v.mesh.userData.rightLeg as THREE.Object3D | undefined;
        const sw = Math.sin(this.elapsed * 6.5 + v.phase) * 0.42;
        if (ll) ll.rotation.x = sw;
        if (rl) rl.rotation.x = -sw;
      }
      for (const m of this.motes) {
        m.mesh.position.y = m.by + Math.sin(this.elapsed * 1.6 + m.phase) * 0.25;
        m.mesh.rotation.y += dt * 1.5;
      }

      // Animate Colossal Star-Ring Galaxy Portal & automatic walk-in entry
      if (this.portalImmunityTimer > 0) {
        this.portalImmunityTimer = Math.max(0, this.portalImmunityTimer - dt);
      }
      if (this.summonPortal) {
        const dPortal = Math.hypot(this.heroX - this.portalX, this.heroZ - this.portalZ);
        const auraBoost = Math.max(0, Math.min(1, (11.5 - dPortal) / 8.0));
        this.summonPortal.update(this.elapsed, dt, auraBoost);

        if (dPortal < 8.4 && !this.portalShimmerPlayed && this.portalImmunityTimer <= 0) {
          this.portalShimmerPlayed = true;
          soundEngine.playPortalShimmer();
        } else if (dPortal > 11.2) {
          this.portalShimmerPlayed = false;
        }

        if (
          !this.portalEntered &&
          !this.movementPaused &&
          this.portalImmunityTimer <= 0 &&
          Math.abs(this.heroX - this.portalX) < 3.6 &&
          this.heroZ >= this.portalZ - 3.0
        ) {
          this.portalEntered = true;
          soundEngine.playPortalShimmer();
          this.onEnterSummonPortal?.();
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.drawNameplateOverlay();
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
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
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('blur', this.onBlur);
    this.summonPortal?.dispose();
    this.assets.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
