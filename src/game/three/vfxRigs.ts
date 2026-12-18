import * as THREE from 'three';
import { MovementLayer, SummonerTraitId } from '../../types/game';
import { SharedThreeAssets } from './materials';
import { getToyMaterial } from './models';

export type ProjectileVisualKind =
  | 'direct'
  | 'gatling'
  | 'dart'
  | 'lob'
  | 'flak'
  | 'goo'
  | 'acid'
  | 'spore'
  | 'thorn'
  | 'starbolt';

export interface CompositeProjectileRig {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  finA: THREE.Mesh;
  finB: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
}

export interface MuzzleFlashRig {
  active: boolean;
  life: number;
  maxLife: number;
  baseScale: number;
  group: THREE.Group;
  cone: THREE.Mesh;
  ring: THREE.Mesh;
  star: THREE.Mesh;
  coneMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  starMat: THREE.MeshBasicMaterial;
}

export interface RiftPortalRig {
  active: boolean;
  life: number;
  maxLife: number;
  targetScale: number;
  isBoss: boolean;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  vortexDisc: THREE.Mesh;
  groundHalo: THREE.Mesh;
  shardsGroup: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  vortexMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  shardMat: THREE.MeshBasicMaterial;
}

export interface BugStatusAuraRig {
  group: THREE.Group;
  slowRing: THREE.Mesh;
  slowShards: THREE.Group;
  weakRunes: THREE.Group;
  burnOrbs: THREE.Group;
}

export interface HitFlashShell {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface SharedVfxMaterials {
  whiteCoreMat: THREE.MeshBasicMaterial;
  goldCoreMat: THREE.MeshBasicMaterial;
  hitFlashWhiteMat: THREE.MeshBasicMaterial;
  hitFlashGoldMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedVfxMaterials(): SharedVfxMaterials {
  const whiteCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const goldCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const hitFlashWhiteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const hitFlashGoldMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  return {
    whiteCoreMat,
    goldCoreMat,
    hitFlashWhiteMat,
    hitFlashGoldMat,
    dispose: () => {
      whiteCoreMat.dispose();
      goldCoreMat.dispose();
      hitFlashWhiteMat.dispose();
      hitFlashGoldMat.dispose();
    },
  };
}

/**
 * Exact world-space local barrel/mouth offset for each Defender unit (before yaw rotation).
 * Positive X points forward toward the target in unit local space.
 */
export function getUnitMuzzleLocalOffset(
  unitId: number,
  altBarrelToggle: boolean
): { x: number; y: number; z: number } {
  switch (unitId) {
    case 3: // Peashooter Sprout
      return { x: 0.62, y: 0.74, z: 0 };
    case 4: // Thorn Bramble
      return { x: 0.25, y: 0.96, z: 0 };
    case 5: // Clover Dart-Shooter
      return { x: 0.54, y: 0.94, z: 0 };
    case 6: // Pebble Moss-Catapult
      return { x: 0.14, y: 1.18, z: 0 };
    case 7: // Dandelion Flak Cannon
      return { x: 0.44, y: 1.26, z: 0 };
    case 8: // Root-Thumper Bamboo
      return { x: 0.42, y: 0.54, z: 0 };
    case 9: // Dew-Drop Pitcher
      return { x: 0.26, y: 1.04, z: 0 };
    case 10: // Twin-Pod Pea Turret
      return { x: 0.64, y: altBarrelToggle ? 0.8 : 0.74, z: altBarrelToggle ? 0.15 : -0.15 };
    case 11: // Crystal Cactus Sniper
      return { x: 0.78, y: 0.86, z: 0 };
    case 12: // Acidic Pitcher Vat
      return { x: 0.2, y: 1.06, z: 0 };
    case 13: // Bramble Mortar Oak
      return { x: 0.48, y: 0.58, z: 0 };
    case 14: // Snapdragon Inferno
      return { x: 0.52, y: 0.94, z: 0 };
    case 15: // Lotus Prism Tower
      return { x: 0.14, y: 1.16, z: 0 };
    case 16: // Venus Void-Snapper
      return { x: 0.54, y: 0.92, z: 0 };
    case 17: // Tectonic Bonsai
      return { x: 0.3, y: 1.48, z: 0 };
    case 18: // Orchid Tesla Coil
      return { x: 0.08, y: 1.42, z: 0 };
    case 19: // Solar Helios Sunflower
      return { x: 0.1, y: 1.84, z: 0 };
    case 20: // World-Tree Yggdrasil Sapling
      return { x: 0.56, y: 0.82, z: altBarrelToggle ? 0.42 : -0.42 };
    default:
      return { x: 0.42, y: 0.85, z: 0 };
  }
}

export function createCompositeProjectileRig(assets: SharedThreeAssets): CompositeProjectileRig {
  const group = new THREE.Group();
  const core = new THREE.Mesh(assets.geo.sphere1, getToyMaterial('#86EFAC', { emissive: 0.95 }));
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x86efac,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(assets.geo.sphere1, haloMat);
  const finA = new THREE.Mesh(assets.geo.box1, getToyMaterial('#FFFFFF', { emissive: 0.8 }));
  const finB = new THREE.Mesh(assets.geo.box1, getToyMaterial('#FFFFFF', { emissive: 0.8 }));
  group.add(core, halo, finA, finB);
  group.visible = false;
  return { group, core, halo, finA, finB, haloMat };
}

export function configureCompositeProjectile(
  rig: CompositeProjectileRig,
  kind: ProjectileVisualKind,
  colorHex: string,
  isCrit: boolean,
  assets: SharedThreeAssets
) {
  const coreHex = isCrit ? '#FEF08A' : colorHex;
  const accentHex = isCrit
    ? '#FFFFFF'
    : kind === 'acid'
    ? '#F5D0FE'
    : kind === 'goo'
    ? '#E0F2FE'
    : kind === 'lob'
    ? '#BEF264'
    : kind === 'thorn'
    ? '#FB923C'
    : kind === 'flak'
    ? '#FDE047'
    : '#FFFFFF';

  const coreMat = getToyMaterial(coreHex, { emissive: isCrit ? 1.15 : 0.92, roughness: 0.14 });
  const finMat = getToyMaterial(accentHex, { emissive: 0.85, roughness: 0.16 });
  rig.core.material = coreMat;
  rig.finA.material = finMat;
  rig.finB.material = finMat;
  rig.haloMat.color.set(coreHex);
  rig.haloMat.opacity = isCrit ? 0.56 : 0.4;

  rig.core.rotation.set(0, 0, 0);
  rig.halo.rotation.set(0, 0, 0);
  rig.finA.rotation.set(0, 0, 0);
  rig.finB.rotation.set(0, 0, 0);
  rig.core.position.set(0, 0, 0);
  rig.halo.position.set(0, 0, 0);
  rig.finA.position.set(0, 0, 0);
  rig.finB.position.set(0, 0, 0);

  if (kind === 'dart') {
    // Sleek 4-fin wind shuriken dart (aligned along +X forward)
    rig.core.geometry = assets.geo.cone1;
    rig.core.rotation.set(0, 0, -Math.PI / 2);
    rig.core.scale.set(0.22, 0.58, 0.22);

    rig.halo.geometry = assets.geo.octa1;
    rig.halo.scale.set(0.46, 0.22, 0.22);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.box1;
    rig.finA.position.set(-0.14, 0, 0);
    rig.finA.scale.set(0.28, 0.05, 0.42);

    rig.finB.visible = true;
    rig.finB.geometry = assets.geo.box1;
    rig.finB.position.set(-0.14, 0, 0);
    rig.finB.scale.set(0.28, 0.42, 0.05);
  } else if (kind === 'thorn') {
    // Razor barbed crimson-orange thorn lance
    rig.core.geometry = assets.geo.cone1;
    rig.core.rotation.set(0, 0, -Math.PI / 2);
    rig.core.scale.set(0.2, 0.62, 0.2);

    rig.halo.geometry = assets.geo.cone1;
    rig.halo.rotation.set(0, 0, -Math.PI / 2);
    rig.halo.scale.set(0.32, 0.72, 0.32);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.octa1;
    rig.finA.position.set(-0.16, 0, 0);
    rig.finA.scale.set(0.24, 0.24, 0.24);
    rig.finB.visible = false;
  } else if (kind === 'lob') {
    // Mossy boulder monolith studded with glowing lime crystal cluster
    rig.core.geometry = assets.geo.brick1;
    rig.core.scale.set(0.4, 0.36, 0.38);

    rig.halo.geometry = assets.geo.octa1;
    rig.halo.scale.set(0.48, 0.48, 0.48);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.octa1;
    rig.finA.position.set(0.14, 0.14, 0.1);
    rig.finA.scale.set(0.2, 0.24, 0.2);

    rig.finB.visible = true;
    rig.finB.geometry = assets.geo.octa1;
    rig.finB.position.set(-0.14, -0.1, -0.12);
    rig.finB.scale.set(0.18, 0.2, 0.18);
  } else if (kind === 'flak') {
    // Spiky puffball artillery shell with cross-spinning flak vanes
    rig.core.geometry = assets.geo.icosa1;
    rig.core.scale.setScalar(0.34);

    rig.halo.geometry = assets.geo.torus1;
    rig.halo.scale.setScalar(0.44);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.cone1;
    rig.finA.position.set(0, 0.22, 0);
    rig.finA.scale.set(0.14, 0.28, 0.14);

    rig.finB.visible = true;
    rig.finB.geometry = assets.geo.cone1;
    rig.finB.position.set(0, -0.22, 0);
    rig.finB.rotation.set(Math.PI, 0, 0);
    rig.finB.scale.set(0.14, 0.28, 0.14);
  } else if (kind === 'goo') {
    // Swirling azure hydro-orb inside orbiting droplet ring
    rig.core.geometry = assets.geo.sphere1;
    rig.core.scale.set(0.34, 0.28, 0.34);

    rig.halo.geometry = assets.geo.torus1;
    rig.halo.rotation.set(Math.PI / 2, 0, 0);
    rig.halo.scale.setScalar(0.46);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.sphere1;
    rig.finA.position.set(0.22, 0.06, 0);
    rig.finA.scale.setScalar(0.14);

    rig.finB.visible = true;
    rig.finB.geometry = assets.geo.sphere1;
    rig.finB.position.set(-0.22, -0.06, 0);
    rig.finB.scale.setScalar(0.14);
  } else if (kind === 'acid') {
    // Bubbling magenta alchemy flask inside tilted containment rings
    rig.core.geometry = assets.geo.icosa1;
    rig.core.scale.set(0.36, 0.42, 0.36);

    rig.halo.geometry = assets.geo.torus1;
    rig.halo.rotation.set(Math.PI / 3, 0.3, 0);
    rig.halo.scale.setScalar(0.5);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.sphere1;
    rig.finA.position.set(0, 0.24, 0);
    rig.finA.scale.setScalar(0.16);

    rig.finB.visible = true;
    rig.finB.geometry = assets.geo.torus1;
    rig.finB.rotation.set(-Math.PI / 3, -0.3, 0);
    rig.finB.scale.setScalar(0.44);
  } else if (kind === 'gatling') {
    // High-speed plasma bolt with glowing wake cone
    rig.core.geometry = assets.geo.sphere1;
    rig.core.scale.set(0.34, 0.22, 0.22);

    rig.halo.geometry = assets.geo.sphere1;
    rig.halo.scale.set(0.48, 0.3, 0.3);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.cone1;
    rig.finA.rotation.set(0, 0, Math.PI / 2);
    rig.finA.position.set(-0.24, 0, 0);
    rig.finA.scale.set(0.18, 0.42, 0.18);
    rig.finB.visible = false;
  } else {
    // Sculpted pea plasma seed + outer glow + trailing speed cone
    rig.core.geometry = assets.geo.sphere1;
    rig.core.scale.setScalar(0.3);

    rig.halo.geometry = assets.geo.sphere1;
    rig.halo.scale.setScalar(0.44);

    rig.finA.visible = true;
    rig.finA.geometry = assets.geo.cone1;
    rig.finA.rotation.set(0, 0, Math.PI / 2);
    rig.finA.position.set(-0.2, 0, 0);
    rig.finA.scale.set(0.2, 0.36, 0.2);

    rig.finB.visible = isCrit;
    if (isCrit) {
      rig.finB.geometry = assets.geo.octa1;
      rig.finB.scale.set(0.5, 0.2, 0.5);
    }
  }
}

export function createMuzzleFlashRig(assets: SharedThreeAssets): MuzzleFlashRig {
  const group = new THREE.Group();
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });

  // Forward muzzle blast cone pointing along +X
  const cone = new THREE.Mesh(assets.geo.cone1, coneMat);
  cone.rotation.z = -Math.PI / 2;
  cone.position.set(0.28, 0, 0);
  cone.scale.set(0.36, 0.64, 0.36);

  // Expanding blast ring perpendicular to +X barrel axis
  const ring = new THREE.Mesh(assets.geo.ringThin, ringMat);
  ring.rotation.y = Math.PI / 2;
  ring.scale.setScalar(0.42);

  // Bright diamond starburst core
  const star = new THREE.Mesh(assets.geo.octa1, starMat);
  star.scale.set(0.32, 0.44, 0.44);

  group.add(cone, ring, star);
  group.visible = false;

  return {
    active: false,
    life: 0,
    maxLife: 0.16,
    baseScale: 1,
    group,
    cone,
    ring,
    star,
    coneMat,
    ringMat,
    starMat,
  };
}

export function createRiftPortalRig(assets: SharedThreeAssets): RiftPortalRig {
  const group = new THREE.Group();

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const vortexMat = new THREE.MeshBasicMaterial({
    color: 0x1e1b4b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const outerRing = new THREE.Mesh(assets.geo.torus1, outerMat);
  outerRing.scale.setScalar(1.45);

  const innerRing = new THREE.Mesh(assets.geo.torus1, innerMat);
  innerRing.scale.setScalar(0.95);

  const vortexDisc = new THREE.Mesh(assets.geo.disc1, vortexMat);
  vortexDisc.scale.setScalar(0.68);

  const groundHalo = new THREE.Mesh(assets.geo.ringThin, haloMat);
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = -0.68;
  groundHalo.scale.setScalar(1.35);

  const shardsGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const shard = new THREE.Mesh(assets.geo.octa1, shardMat);
    shard.position.set(Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.06);
    shard.scale.set(0.14, 0.24, 0.14);
    shardsGroup.add(shard);
  }

  group.add(outerRing, innerRing, vortexDisc, groundHalo, shardsGroup);
  group.visible = false;

  return {
    active: false,
    life: 0,
    maxLife: 0.85,
    targetScale: 1,
    isBoss: false,
    group,
    outerRing,
    innerRing,
    vortexDisc,
    groundHalo,
    shardsGroup,
    outerMat,
    innerMat,
    vortexMat,
    haloMat,
    shardMat,
  };
}

export function getRiftColors(
  layer: MovementLayer,
  trait: SummonerTraitId | null,
  isBoss: boolean,
  unitGlow: string
): { outer: string; inner: string; vortex: string } {
  if (isBoss) {
    return { outer: '#F59E0B', inner: '#FEF08A', vortex: '#450A0A' };
  }
  if (trait === 'disruptor') {
    return { outer: '#A855F7', inner: '#F0ABFC', vortex: '#2E1065' };
  }
  if (trait === 'swift') {
    return { outer: '#38BDF8', inner: '#E0F2FE', vortex: '#082F49' };
  }
  if (trait === 'armored') {
    return { outer: '#94A3B8', inner: '#F8FAFC', vortex: '#1E293B' };
  }
  if (layer === 'airborne') {
    return { outer: '#38BDF8', inner: '#BAE6FD', vortex: '#0C4A6E' };
  }
  if (layer === 'underground') {
    return { outer: '#D97706', inner: '#FDE68A', vortex: '#27140B' };
  }
  return { outer: unitGlow || '#EF4444', inner: '#FED7AA', vortex: '#3B0712' };
}

export function createBugStatusAuraRig(assets: SharedThreeAssets): BugStatusAuraRig {
  const group = new THREE.Group();

  const slowMat = getToyMaterial('#38BDF8', { emissive: 0.9, roughness: 0.14 });
  const slowRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slowRing = new THREE.Mesh(assets.geo.ringThin, slowRingMat);
  slowRing.rotation.x = -Math.PI / 2;
  slowRing.position.y = 0.06;
  slowRing.scale.setScalar(0.75);

  const slowShards = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const shard = new THREE.Mesh(assets.geo.octa1, slowMat);
    shard.position.set(Math.cos(a) * 0.56, 0.34, Math.sin(a) * 0.56);
    shard.scale.set(0.11, 0.22, 0.11);
    slowShards.add(shard);
  }

  const weakMat = getToyMaterial('#C084FC', { emissive: 0.95, roughness: 0.16 });
  const weakRunes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const rune = new THREE.Mesh(assets.geo.octa1, weakMat);
    rune.position.set(Math.cos(a) * 0.48, 0.84, Math.sin(a) * 0.48);
    rune.scale.set(0.12, 0.16, 0.12);
    weakRunes.add(rune);
  }

  const burnMat = getToyMaterial('#FB923C', { emissive: 1.0, roughness: 0.12 });
  const burnOrbs = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const flame = new THREE.Mesh(assets.geo.cone1, burnMat);
    flame.position.set(Math.cos(a) * 0.32, 0.52 + (i % 2) * 0.14, Math.sin(a) * 0.32);
    flame.scale.set(0.14, 0.3, 0.14);
    burnOrbs.add(flame);
  }

  group.add(slowRing, slowShards, weakRunes, burnOrbs);
  group.visible = false;
  return { group, slowRing, slowShards, weakRunes, burnOrbs };
}
