import * as THREE from 'three';
import { BugTemplate, HeroDef, MapId, PetDef, PlayerOwner, SummonerTraitId, UnitDef } from '../../types/game';
import { SharedThreeAssets } from './materials';

const colorMatCache = new Map<string, THREE.Material>();
let softwareMatMode = false;

export function setSoftwareMaterialMode(enabled: boolean) {
  if (softwareMatMode !== enabled) {
    softwareMatMode = enabled;
    colorMatCache.clear();
  }
}

export function getToyMaterial(
  hex: string,
  opts?: { emissive?: number; metalness?: number; roughness?: number; clearcoat?: number }
): THREE.Material {
  const key = `${softwareMatMode ? 'sw' : 'hw'}_${hex}_${opts?.emissive ?? 0}_${opts?.metalness ?? 0.06}_${opts?.roughness ?? 0.28}_${opts?.clearcoat ?? 0.68}`;
  let m = colorMatCache.get(key);
  if (!m) {
    if (softwareMatMode) {
      m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        emissive: opts?.emissive ? new THREE.Color(hex) : new THREE.Color(0x000000),
        emissiveIntensity: opts?.emissive ?? 0,
        roughness: opts?.roughness ?? 0.28,
        metalness: opts?.metalness ?? 0.06,
      });
    } else {
      m = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        emissive: opts?.emissive ? new THREE.Color(hex) : new THREE.Color(0x000000),
        emissiveIntensity: opts?.emissive ?? 0,
        roughness: opts?.roughness ?? 0.28,
        metalness: opts?.metalness ?? 0.06,
        clearcoat: opts?.clearcoat ?? 0.68,
        clearcoatRoughness: 0.14,
      });
    }
    colorMatCache.set(key, m);
  }
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addOutlinedPart(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot?: [number, number, number],
  pad = 0.055
): THREE.Mesh {
  const mesh = addPart(parent, geometry, material, pos, scale, rot);
  const outline = new THREE.Mesh(geometry, assets.mat.outlineInk);
  outline.position.set(pos[0], pos[1], pos[2]);
  outline.scale.set(scale[0] + pad, scale[1] + pad, scale[2] + pad);
  if (rot) outline.rotation.set(rot[0], rot[1], rot[2]);
  outline.castShadow = false;
  outline.receiveShadow = false;
  parent.add(outline);
  return mesh;
}

function addBrickStuds(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  material: THREE.Material,
  positions: [number, number, number][],
  studScale = 0.26
) {
  for (const [x, y, z] of positions) {
    addPart(parent, assets.geo.stud1, material, [x, y, z], [studScale, studScale, studScale]);
  }
}

function addTowerEyes(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  eyeMat: THREE.Material,
  xOffset: number,
  yOffset: number,
  zSpread = 0.1,
  style: 'dark_slit' | 'recessed_glow' = 'recessed_glow',
  angryBrows = false
) {
  const darkInkMat = getToyMaterial('#090D16', { roughness: 0.45, clearcoat: 0 });
  if (style === 'recessed_glow') {
    // Deep recessed black square face cavity + glowing twin tall slit eyes (Refs 1, 2, 4)
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset - 0.02, yOffset, 0], [0.06, 0.28, zSpread * 3.1]);
    addPart(parent, assets.geo.box1, eyeMat, [xOffset + 0.02, yOffset, zSpread * 0.85], [0.04, 0.16, 0.07]);
    addPart(parent, assets.geo.box1, eyeMat, [xOffset + 0.02, yOffset, -zSpread * 0.85], [0.04, 0.16, 0.07]);
  } else {
    // Crisp tall black vertical ink slit eyes directly on head block (Refs 1, 3, 4)
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset, yOffset, zSpread * 0.85], [0.05, 0.15, 0.06]);
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset, yOffset, -zSpread * 0.85], [0.05, 0.15, 0.06]);
  }
  if (angryBrows) {
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset + 0.01, yOffset + 0.1, zSpread * 0.9], [0.05, 0.04, 0.1], [-0.36, 0, 0]);
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset + 0.01, yOffset + 0.1, -zSpread * 0.9], [0.05, 0.04, 0.1], [0.36, 0, 0]);
  }
}

/**
 * Playable Roblox / LEGO Blocky Hero Characters: JM, Raizel, and Mikmik!
 */
export function buildHeroMesh(hero: HeroDef, assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const primaryMat = getToyMaterial(hero.primaryColor, { roughness: 0.24, clearcoat: 0.85 });
  const secondaryMat = getToyMaterial(hero.secondaryColor, { roughness: 0.45, metalness: 0.22, clearcoat: 0.4 });
  const accentMat = getToyMaterial(hero.accentColor, { emissive: 0.42, roughness: 0.2, metalness: 0.45 });
  const visorMat = getToyMaterial(hero.visorColor, { emissive: 0.85, roughness: 0.12 });
  const skinMat = getToyMaterial('#FDE68A', { roughness: 0.35, clearcoat: 0.55 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.02, 0);
  shadow.scale.setScalar(0.65);
  root.add(shadow);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.58, 0);
  addOutlinedPart(leftLegPivot, assets, assets.geo.brick1, secondaryMat, [0, -0.27, 0], [0.28, 0.54, 0.3]);
  addOutlinedPart(leftLegPivot, assets, assets.geo.brick1, primaryMat, [0, -0.5, 0.03], [0.3, 0.14, 0.36]);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.58, 0);
  addOutlinedPart(rightLegPivot, assets, assets.geo.brick1, secondaryMat, [0, -0.27, 0], [0.28, 0.54, 0.3]);
  addOutlinedPart(rightLegPivot, assets, assets.geo.brick1, primaryMat, [0, -0.5, 0.03], [0.3, 0.14, 0.36]);
  body.add(rightLegPivot);

  addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0, 0.94, 0], [0.68, 0.68, 0.38]);
  addPart(body, assets.geo.brick1, secondaryMat, [0, 0.96, 0.19], [0.42, 0.42, 0.08]);
  addPart(body, assets.geo.octa1, accentMat, [0, 0.96, 0.25], [0.22, 0.24, 0.1]);
  addOutlinedPart(body, assets, assets.geo.brick1, accentMat, [-0.42, 1.22, 0], [0.24, 0.18, 0.4]);
  addOutlinedPart(body, assets, assets.geo.brick1, accentMat, [0.42, 1.22, 0], [0.24, 0.18, 0.4]);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, 1.18, 0);
  addOutlinedPart(leftArmPivot, assets, assets.geo.brick1, primaryMat, [0, -0.24, 0], [0.22, 0.52, 0.26]);
  addOutlinedPart(leftArmPivot, assets, assets.geo.brick1, skinMat, [0, -0.52, 0], [0.2, 0.16, 0.22]);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.46, 1.18, 0);
  addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, primaryMat, [0, -0.24, 0], [0.22, 0.52, 0.26]);
  addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, skinMat, [0, -0.52, 0], [0.2, 0.16, 0.22]);
  body.add(rightArmPivot);

  if (hero.id === 'jm') {
    addPart(rightArmPivot, assets.geo.brick1, secondaryMat, [0, -0.5, 0.14], [0.1, 0.1, 0.28]);
    addPart(rightArmPivot, assets.geo.brick1, accentMat, [0, -0.5, 0.3], [0.3, 0.1, 0.08]);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, visorMat, [0, -0.42, 0.72], [0.09, 0.2, 0.84], undefined, 0.045);
    addOutlinedPart(rightArmPivot, assets, assets.geo.cone1, visorMat, [0, -0.42, 1.2], [0.18, 0.24, 0.12], [Math.PI / 2, 0, 0], 0.045);
    addPart(body, assets.geo.brick1, accentMat, [0, 0.65, 0], [0.72, 0.12, 0.42]);
  } else if (hero.weaponStyle === 'chrono_staff') {
    addOutlinedPart(rightArmPivot, assets, assets.geo.cyl1, secondaryMat, [0, -0.52, 0.28], [0.08, 1.35, 0.08], [Math.PI / 2.2, 0, 0], 0.04);
    addPart(rightArmPivot, assets.geo.torus1, accentMat, [0, -0.28, 0.85], [0.34, 0.34, 0.34], [0, Math.PI / 2, 0]);
    addPart(rightArmPivot, assets.geo.octa1, visorMat, [0, -0.28, 0.85], [0.18, 0.24, 0.18]);
  } else if (hero.weaponStyle === 'crimson_blade') {
    addPart(rightArmPivot, assets.geo.brick1, secondaryMat, [0, -0.52, 0.18], [0.1, 0.1, 0.34]);
    addPart(rightArmPivot, assets.geo.brick1, accentMat, [0, -0.52, 0.38], [0.26, 0.12, 0.08]);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, visorMat, [0, -0.44, 0.82], [0.09, 0.18, 0.92], undefined, 0.045);
  } else {
    addOutlinedPart(rightArmPivot, assets, assets.geo.cyl1, secondaryMat, [0, -0.52, 0.26], [0.09, 1.2, 0.09], [Math.PI / 2.2, 0, 0], 0.04);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, accentMat, [0, -0.32, 0.78], [0.3, 0.3, 0.3], undefined, 0.045);
    addPart(rightArmPivot, assets.geo.cone1, visorMat, [0, -0.1, 0.78], [0.26, 0.3, 0.26]);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  addOutlinedPart(headGroup, assets, assets.geo.brick1, skinMat, [0, 0, 0], [0.54, 0.5, 0.52]);

  if (hero.id === 'jm') {
    const darkEye = getToyMaterial('#090D16', { roughness: 0.2 });
    addPart(headGroup, assets.geo.brick1, darkEye, [-0.11, 0.04, 0.27], [0.07, 0.12, 0.04]);
    addPart(headGroup, assets.geo.brick1, darkEye, [0.11, 0.04, 0.27], [0.07, 0.12, 0.04]);
    addPart(headGroup, assets.geo.brick1, darkEye, [0, -0.09, 0.27], [0.16, 0.04, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [0, 0.25, 0], [0.62, 0.2, 0.6]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [-0.26, 0.03, 0.05], [0.1, 0.42, 0.5], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [0.26, 0.03, 0.05], [0.1, 0.42, 0.5], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.38, 0.02], [0.22, 0.16, 0.36], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, visorMat, [-0.36, 0.44, 0], [0.14, 0.38, 0.14], [0, 0, 0.48], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, visorMat, [0.36, 0.44, 0], [0.14, 0.38, 0.14], [0, 0, -0.48], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0, 0.9, -0.24], [0.56, 0.78, 0.08], [0.12, 0, 0], 0.045);
  } else if (hero.id === 'raizel') {
    addPart(headGroup, assets.geo.brick1, secondaryMat, [0, 0.04, 0.24], [0.46, 0.18, 0.08]);
    addPart(headGroup, assets.geo.brick1, visorMat, [-0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addPart(headGroup, assets.geo.brick1, visorMat, [0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.24, -0.02], [0.62, 0.22, 0.58]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, visorMat, [-0.36, 0.22, -0.04], [0.14, 0.34, 0.32], [0, 0, 0.35], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, visorMat, [0.36, 0.22, -0.04], [0.14, 0.34, 0.32], [0, 0, -0.35], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [-0.46, 1.05, -0.34], [0.65, 0.22, 0.12], [0, 0.3, 0.4], 0.045);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0.46, 1.05, -0.34], [0.65, 0.22, 0.12], [0, -0.3, -0.4], 0.045);
  } else {
    addPart(headGroup, assets.geo.brick1, secondaryMat, [0, 0.04, 0.24], [0.46, 0.18, 0.08]);
    addPart(headGroup, assets.geo.brick1, visorMat, [-0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addPart(headGroup, assets.geo.brick1, visorMat, [0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.26, 0], [0.6, 0.2, 0.58]);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, accentMat, [-0.2, 0.44, 0.08], [0.14, 0.34, 0.14], [0.2, 0, 0.25], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, accentMat, [0.2, 0.44, 0.08], [0.14, 0.34, 0.14], [0.2, 0, -0.25], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, secondaryMat, [0, 0.96, -0.28], [0.46, 0.5, 0.24]);
    addPart(body, assets.geo.cyl1, visorMat, [-0.12, 1.0, -0.38], [0.14, 0.4, 0.14]);
    addPart(body, assets.geo.cyl1, visorMat, [0.12, 1.0, -0.38], [0.14, 0.4, 0.14]);
  }
  body.add(headGroup);

  root.userData.leftLeg = leftLegPivot;
  root.userData.rightLeg = rightLegPivot;
  root.userData.leftArm = leftArmPivot;
  root.userData.rightArm = rightArmPivot;
  root.userData.head = headGroup;
  return root;
}

/**
 * Blocky LEGO Companion Pet Mesh (Sprout Cube yellow cube + twin green sprout leaves)
 */
export function buildPetMesh(pet: PetDef, assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const mainMat = getToyMaterial(pet.color, { emissive: 0.18, roughness: 0.22, clearcoat: 0.85 });
  const accMat = getToyMaterial(pet.accentColor, { emissive: 0.25, roughness: 0.22 });
  const eyeMat = getToyMaterial('#090D16', { roughness: 0.15 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.setScalar(0.38);
  root.add(shadow);

  if (pet.id === 'dewdrop_slime') {
    addOutlinedPart(body, assets, assets.geo.brick1, mainMat, [0, 0.36, 0], [0.54, 0.5, 0.54]);
    addOutlinedPart(body, assets, assets.geo.cyl1, accMat, [0, 0.72, 0], [0.08, 0.24, 0.08], undefined, 0.03);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [-0.14, 0.82, 0], [0.24, 0.08, 0.16], [0, 0, 0.42], 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.14, 0.82, 0], [0.24, 0.08, 0.16], [0, 0, -0.42], 0.035);
    addPart(body, assets.geo.brick1, eyeMat, [-0.12, 0.39, 0.28], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0.12, 0.39, 0.28], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0, 0.28, 0.28], [0.12, 0.04, 0.04]);
  } else {
    addOutlinedPart(body, assets, assets.geo.brick1, mainMat, [0, 0.34, 0], [0.48, 0.42, 0.48]);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0, 0.58, 0], [0.3, 0.14, 0.3]);
    addBrickStuds(body, assets, accMat, [[0, 0.68, 0]], 0.22);
    addPart(body, assets.geo.brick1, eyeMat, [-0.11, 0.36, 0.24], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0.11, 0.36, 0.24], [0.07, 0.12, 0.04]);
  }
  return root;
}

/**
 * 4K LEGO Blocky Mother Tree for all 5 Biomes
 */
export function buildMotherTreeMesh(
  owner: PlayerOwner,
  mapId: MapId,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const leafHex =
    owner === 1
      ? mapId === 'twilight_cavern'
        ? '#10B981'
        : mapId === 'magma_forge'
        ? '#F59E0B'
        : mapId === 'frost_glacier'
        ? '#38BDF8'
        : mapId === 'astral_sanctuary'
        ? '#C084FC'
        : '#22C55E'
      : owner === 2
      ? mapId === 'twilight_cavern'
        ? '#7C3AED'
        : mapId === 'magma_forge'
        ? '#EF4444'
        : mapId === 'frost_glacier'
        ? '#6366F1'
        : mapId === 'astral_sanctuary'
        ? '#F43F5E'
        : '#E11D48'
      : mapId === 'twilight_cavern'
      ? '#38BDF8'
      : mapId === 'magma_forge'
      ? '#FB923C'
      : mapId === 'frost_glacier'
      ? '#BAE6FD'
      : mapId === 'astral_sanctuary'
      ? '#2DD4BF'
      : '#0EA5E9';
  const accentHex =
    mapId === 'astral_sanctuary'
      ? '#FDE047'
      : mapId === 'frost_glacier'
      ? '#BAE6FD'
      : owner === 1
      ? '#FBBF24'
      : owner === 2
      ? '#F43F5E'
      : '#38BDF8';
  const leafMat = getToyMaterial(leafHex, { emissive: 0.12, roughness: 0.34, clearcoat: 0.35 });
  const leafLightMat = getToyMaterial(
    owner === 1
      ? mapId === 'frost_glacier'
        ? '#BAE6FD'
        : mapId === 'astral_sanctuary'
        ? '#F0ABFC'
        : '#4ADE80'
      : owner === 2
      ? '#FB7185'
      : '#7DD3FC',
    { emissive: 0.16, roughness: 0.32, clearcoat: 0.35 }
  );
  const gemMat = getToyMaterial(accentHex, { emissive: 0.62, roughness: 0.16, metalness: 0.35 });

  addOutlinedPart(root, assets, assets.geo.brick1, assets.mat.stone, [0, 0.12, 0], [2.6, 0.24, 2.6], undefined, 0.08);
  addPart(
    root,
    assets.geo.ringThin,
    owner === 1
      ? assets.mat.p1BaseRing
      : owner === 2
      ? assets.mat.p2BaseRing
      : assets.mat.p3BaseRing,
    [0, 0.25, 0],
    [1.68, 1.68, 1],
    [-Math.PI / 2, 0, 0]
  );

  addOutlinedPart(root, assets, assets.geo.brick1, assets.mat.darkWood, [0, 1.05, 0], [0.82, 1.9, 0.82], undefined, 0.08);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    addOutlinedPart(
      root,
      assets,
      assets.geo.brick1,
      assets.mat.darkWood,
      [Math.cos(a) * 0.66, 0.34, Math.sin(a) * 0.66],
      [0.44, 0.44, 0.68],
      [0, -a, 0],
      0.06
    );
  }

  const canopyGroup = new THREE.Group();
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafMat, [0, 2.2, 0], [2.35, 0.92, 2.35], undefined, 0.09);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafLightMat, [-0.75, 2.65, 0.55], [1.2, 0.75, 1.2], undefined, 0.08);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafLightMat, [0.75, 2.65, -0.55], [1.2, 0.75, 1.2], undefined, 0.08);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafMat, [0, 3.15, 0], [1.45, 0.72, 1.45], undefined, 0.08);

  addBrickStuds(
    canopyGroup,
    assets,
    leafLightMat,
    [
      [-0.4, 3.55, -0.4],
      [0.4, 3.55, -0.4],
      [-0.4, 3.55, 0.4],
      [0.4, 3.55, 0.4],
      [-0.9, 2.7, 0.9],
      [0.9, 2.7, -0.9],
    ],
    0.42
  );

  const gem = addOutlinedPart(canopyGroup, assets, assets.geo.octa1, gemMat, [0, 4.1, 0], [0.42, 0.64, 0.42], undefined, 0.06);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, gemMat, [-0.95, 2.35, 0.85], [0.24, 0.24, 0.24], undefined, 0.04);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, gemMat, [0.95, 2.35, -0.85], [0.24, 0.24, 0.24], undefined, 0.04);

  root.add(canopyGroup);
  root.userData.canopy = canopyGroup;
  root.userData.crownGem = gem;
  return root;
}

/**
 * Distinct Garden TD Outlined Blocky Models for ALL 45 Units
 */
export function buildTowerMesh(
  unit: UnitDef,
  owner: PlayerOwner,
  level: number,
  assets: SharedThreeAssets,
  summonerTrait: SummonerTraitId | null = null
): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = getToyMaterial(unit.color, { emissive: 0.14, roughness: 0.28, clearcoat: 0.5 });
  const glowMat = getToyMaterial(unit.glowColor, { emissive: 0.68, roughness: 0.16, clearcoat: 0.7 });
  const stemMat = getToyMaterial('#22A63C', { roughness: 0.4, clearcoat: 0.3 });
  const darkLeafMat = getToyMaterial('#15803D', { roughness: 0.42, clearcoat: 0.28 });
  const mintLeafMat = getToyMaterial('#34D399', { roughness: 0.34, clearcoat: 0.45 });
  const barkMat = getToyMaterial('#8D645B', { roughness: 0.62, clearcoat: 0.15 });
  const darkOakMat = getToyMaterial('#451A03', { roughness: 0.7, clearcoat: 0.12 });
  const totemWoodMat = getToyMaterial('#C88D48', { roughness: 0.54, clearcoat: 0.22 });
  const cobblePurpleMat = getToyMaterial('#7A698E', { roughness: 0.58, clearcoat: 0.18 });
  const obsidianMat = getToyMaterial('#1E1B4B', { roughness: 0.36, metalness: 0.25, clearcoat: 0.6 });
  const hiveMat = getToyMaterial('#78350F', { roughness: 0.65, clearcoat: 0.2 });
  const inkMat = getToyMaterial('#090D16', { roughness: 0.45, clearcoat: 0 });
  const eyeMat = getToyMaterial('#FEF08A', { emissive: 1.05, roughness: 0.08 });

  addPart(
    root,
    assets.geo.ringThin,
    owner === 1
      ? assets.mat.p1BaseRing
      : owner === 2
      ? assets.mat.p2BaseRing
      : assets.mat.p3BaseRing,
    [0, 0.03, 0],
    [0.68, 0.68, 1],
    [-Math.PI / 2, 0, 0]
  );
  const plinthMat =
    unit.category === 'summoner'
      ? unit.id === 37 || unit.id === 40 || unit.id === 35
        ? obsidianMat
        : unit.id === 34 || unit.id === 32
        ? darkLeafMat
        : unit.id === 39
        ? assets.mat.stone
        : hiveMat
      : unit.category === 'support'
      ? cobblePurpleMat
      : unit.id === 42
      ? obsidianMat
      : unit.id === 2 || unit.id === 6 || unit.id === 17
      ? assets.mat.stone
      : darkLeafMat;
  addOutlinedPart(root, assets, assets.geo.box1, plinthMat, [0, 0.09, 0], [0.88, 0.16, 0.88], undefined, 0.045);
  addBrickStuds(
    root,
    assets,
    plinthMat,
    [
      [-0.26, 0.19, -0.26],
      [0.26, 0.19, -0.26],
      [-0.26, 0.19, 0.26],
      [0.26, 0.19, 0.26],
    ],
    0.2
  );

  const head = new THREE.Group();
  head.position.set(0, 0.18, 0);
  root.add(head);
  root.userData.head = head;

  if (unit.category === 'farm') {
    if (unit.id === 1) {
      // #1 Sunpetal Sprout Farm: Tilted chunky stem, ground leaf plates, brown seed face + 8 brick petals + diamond nectar seed
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.03, 0.36, 0], [0.16, 0.68, 0.16], [0, 0, -0.09], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.22, 0.07, 0.16], [0.46, 0.08, 0.22], [0, 0.38, 0.08], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.22, 0.07, -0.16], [0.46, 0.08, 0.22], [0, -0.38, -0.08], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.12, 0.56, 0.24], [0.14, 0.09, 0.3], [-0.45, 0.2, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.12, 0.56, -0.24], [0.14, 0.09, 0.3], [0.45, -0.2, 0], 0.035);

      const seedCenter = getToyMaterial('#783F1D', { roughness: 0.52, clearcoat: 0.2 });
      addOutlinedPart(head, assets, assets.geo.box1, seedCenter, [0.04, 0.86, 0], [0.18, 0.44, 0.44], [0, 0, -0.12], 0.045);
      addTowerEyes(head, assets, eyeMat, 0.14, 0.88, 0.1, 'dark_slit', true);

      const petals = new THREE.Group();
      petals.position.set(-0.02, 0.86, 0);
      petals.rotation.z = -0.12;
      const petalYellow = getToyMaterial('#FACC15', { emissive: 0.18, roughness: 0.28 });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addOutlinedPart(
          petals,
          assets,
          assets.geo.box1,
          petalYellow,
          [0, Math.sin(a) * 0.34, Math.cos(a) * 0.34],
          [0.08, 0.2, 0.22],
          [a, 0.16, 0],
          0.038
        );
      }
      head.add(petals);
      root.userData.petals = petals;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0.04, 1.42, 0], [0.22, 0.28, 0.22], undefined, 0.04);
    } else if (unit.id === 41) {
      // #41 Honeycomb Apiary Farm: Oak crate + tiered amber brick beehive + honey cone roof + spout + 2 orbiting worker bees
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.wood, [0, 0.14, 0], [0.76, 0.2, 0.76]);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.42, 0], [0.64, 0.26, 0.64]);
      addOutlinedPart(head, assets, assets.geo.cyl1, glowMat, [0, 0.62, 0], [0.54, 0.2, 0.54]);
      addOutlinedPart(head, assets, assets.geo.cone1, assets.mat.goldTrim, [0, 0.9, 0], [0.62, 0.36, 0.62]);
      addOutlinedPart(head, assets, assets.geo.cyl1, assets.mat.goldTrim, [0.32, 0.36, 0], [0.12, 0.22, 0.12], [0, 0, -Math.PI / 3], 0.03);
      addTowerEyes(head, assets, eyeMat, 0.31, 0.44, 0.1, 'recessed_glow');

      const beePivot = new THREE.Group();
      beePivot.position.set(0, 0.88, 0);
      const beeDark = getToyMaterial('#1E293B', { roughness: 0.4 });
      for (const side of [-1, 1]) {
        const bx = side * 0.46;
        const bz = side * 0.16;
        addOutlinedPart(beePivot, assets, assets.geo.box1, glowMat, [bx, side * 0.08, bz], [0.14, 0.12, 0.16], undefined, 0.025);
        addPart(beePivot, assets.geo.box1, beeDark, [bx, side * 0.08, bz - side * 0.04], [0.15, 0.12, 0.05]);
        addPart(beePivot, assets.geo.box1, assets.mat.wingTranslucent, [bx, side * 0.08 + 0.09, bz], [0.22, 0.02, 0.1]);
      }
      head.add(beePivot);
      root.userData.orb = beePivot;
    } else if (unit.id === 42) {
      // #42 Astral Hydro-Pod: Obsidian pedestal, twin hydro pillars, floating icosahedron core, dual tilted magenta+cyan gyro rings
      addOutlinedPart(head, assets, assets.geo.brick1, obsidianMat, [0, 0.14, 0], [0.84, 0.2, 0.84]);
      addTowerEyes(head, assets, getToyMaterial('#38BDF8', { emissive: 1.0 }), 0.42, 0.15, 0.12, 'recessed_glow');
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [-0.32, 0.48, 0], [0.14, 0.66, 0.14], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0.32, 0.48, 0], [0.14, 0.66, 0.14], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [-0.32, 0.82, 0], [0.2, 0.08, 0.2], undefined, 0.03);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [0.32, 0.82, 0], [0.2, 0.08, 0.2], undefined, 0.03);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.icosa1, glowMat, [0, 0.82, 0], [0.42, 0.42, 0.42], undefined, 0.04);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 0.82, 0], [0.68, 0.68, 0.68], [Math.PI / 2.4, 0.35, 0]);
      root.userData.spinner = addPart(head, assets.geo.torus1, assets.mat.astralTrim, [0, 0.82, 0], [0.56, 0.56, 0.56], [Math.PI / 2.4, -0.45, 0]);
    } else {
      // #2 Dewdrop Crystal Greenhouse: Stone planter + translucent sky-blue conservatory glass dome + white corner mullions + inner floating cyan crystal + roof halo
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.stone, [0, 0.13, 0], [0.84, 0.22, 0.84]);
      addTowerEyes(head, assets, getToyMaterial('#BAE6FD', { emissive: 0.95 }), 0.42, 0.14, 0.12, 'recessed_glow');
      addPart(head, assets.geo.brick1, assets.mat.glassDome, [0, 0.5, 0], [0.72, 0.54, 0.72]);
      for (const mx of [-0.34, 0.34]) {
        for (const mz of [-0.34, 0.34]) {
          addOutlinedPart(head, assets, assets.geo.box1, assets.mat.whiteFence, [mx, 0.5, mz], [0.08, 0.56, 0.08], undefined, 0.02);
        }
      }
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.whiteFence, [0, 0.79, 0], [0.76, 0.08, 0.76], undefined, 0.025);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 0.5, 0], [0.3, 0.44, 0.3], undefined, 0.035);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 0.94, 0], [0.54, 0.54, 0.54], [Math.PI / 2, 0, 0]);
    }
  } else if (unit.category === 'support') {
    const ringMat =
      unit.id === 43
        ? getToyMaterial('#4ADE80', { emissive: 0.7 })
        : unit.id === 44
        ? getToyMaterial('#FBBF24', { emissive: 0.7 })
        : getToyMaterial('#6366F1', { emissive: 0.75 });
    const auraRing = new THREE.Mesh(assets.geo.ringThin, ringMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.set(0, 0.05, 0);
    auraRing.scale.setScalar(1.42);
    root.add(auraRing);
    root.userData.auraRing = auraRing;

    if (unit.id === 43) {
      // #43 Sonic Clover Totem: Purple cobble plinth + carved wooden totem + slit eyes + twig arms w/ green leaf cubes + neon-magenta crystal core
      addOutlinedPart(head, assets, assets.geo.box1, cobblePurpleMat, [0, 0.16, 0], [0.76, 0.3, 0.76], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 0.62, 0], [0.46, 0.74, 0.46], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 0.32, 0.36], [0.16, 0.46, 0.22], [-0.45, 0, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 0.32, -0.36], [0.16, 0.46, 0.22], [0.45, 0, 0], 0.04);
      addTowerEyes(head, assets, eyeMat, 0.24, 0.56, 0.11, 'dark_slit');
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0.04, 0.72, 0.36], [0.1, 0.1, 0.36], [0.45, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.04, 0.86, 0.52], [0.22, 0.2, 0.22], [0.2, 0.3, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0.04, 0.66, -0.36], [0.1, 0.1, 0.36], [-0.45, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.04, 0.8, -0.52], [0.22, 0.2, 0.22], [-0.2, -0.3, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 1.12, 0.26], [0.16, 0.44, 0.16], [0.38, 0, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 1.12, -0.26], [0.16, 0.44, 0.16], [-0.38, 0, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 1.46, 0.22], [0.16, 0.32, 0.16], [-0.28, 0, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 1.46, -0.22], [0.16, 0.32, 0.16], [0.28, 0, 0], 0.04);
      const coreMat = getToyMaterial('#E879F9', { emissive: 0.98 });
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, coreMat, [0, 1.24, 0], [0.26, 0.34, 0.26], undefined, 0.04);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.astralTrim, [0, 1.24, 0], [0.56, 0.56, 0.56], [0, Math.PI / 2, 0]);
      root.userData.coreY = 1.42;
    } else if (unit.id === 44) {
      // #44 Amber Sun-Fern Beacon: Sunlit-oak rune plinth + layered gold fern-frond armor + outstretched golden leaf-wings + solar prism orb
      const oakMat = getToyMaterial('#B45309', { roughness: 0.48 });
      addOutlinedPart(head, assets, assets.geo.box1, oakMat, [0, 0.16, 0], [0.8, 0.28, 0.8], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, totemWoodMat, [0, 0.62, 0], [0.48, 0.72, 0.48], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [0, 0.88, 0], [0.58, 0.16, 0.58], undefined, 0.04);
      addTowerEyes(head, assets, eyeMat, 0.25, 0.58, 0.11, 'recessed_glow', true);
      for (const side of [-1, 1]) {
        addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 0.78, side * 0.48], [0.22, 0.12, 0.54], [side * 0.45, 0, 0], 0.04);
        addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.06, side * 0.36], [0.18, 0.38, 0.18], [side * 0.28, 0, 0], 0.035);
      }
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, eyeMat, [0, 1.32, 0], [0.3, 0.42, 0.3], undefined, 0.045);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.goldTrim, [0, 1.32, 0], [0.64, 0.64, 0.64], [Math.PI / 2, 0.25, 0]);
      root.userData.coreY = 1.5;
    } else {
      // #45 Chrono Bluebell Spire: Indigo & cobble stepped spire + twin hanging bluebell crystal chimes + rotating astral clock halo + hourglass crystal
      addOutlinedPart(head, assets, assets.geo.box1, cobblePurpleMat, [0, 0.16, 0], [0.82, 0.28, 0.82], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.66, 0], [0.44, 0.82, 0.44], undefined, 0.05);
      addTowerEyes(head, assets, getToyMaterial('#7DD3FC', { emissive: 1.0 }), 0.23, 0.62, 0.1, 'recessed_glow');
      for (const side of [-1, 1]) {
        addOutlinedPart(head, assets, assets.geo.box1, obsidianMat, [0, 0.94, side * 0.38], [0.1, 0.1, 0.38], [side * -0.25, 0, 0], 0.035);
        addOutlinedPart(head, assets, assets.geo.cone1, glowMat, [0, 0.78, side * 0.54], [0.24, 0.28, 0.24], undefined, 0.035);
      }
      addOutlinedPart(head, assets, assets.geo.box1, obsidianMat, [0, 1.24, 0.22], [0.14, 0.44, 0.14], [0.35, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, obsidianMat, [0, 1.24, -0.22], [0.14, 0.44, 0.14], [-0.35, 0, 0], 0.035);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, getToyMaterial('#38BDF8', { emissive: 0.95 }), [0, 1.38, 0], [0.26, 0.44, 0.26], undefined, 0.04);
      root.userData.petals = addPart(head, assets.geo.torus1, glowMat, [0, 1.38, 0], [0.62, 0.62, 0.62], [Math.PI / 2, 0, 0]);
      root.userData.spinner = addPart(head, assets.geo.torus1, assets.mat.astralTrim, [0, 1.38, 0], [0.46, 0.46, 0.46], [0, Math.PI / 2, 0]);
      root.userData.coreY = 1.56;
    }
  } else if (unit.category === 'summoner') {
    const barrelGroup = new THREE.Group();
    head.add(barrelGroup);
    root.userData.barrel = barrelGroup;

    if (unit.id === 21) {
      // #21 Worker Ant Hill: Stepped red-clay mound + hollow arched tunnel + sharp crimson spire + tiny antennae
      addOutlinedPart(head, assets, assets.geo.brick1, hiveMat, [0, 0.18, 0], [0.84, 0.32, 0.84], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.brick1, bodyMat, [0, 0.46, 0], [0.62, 0.32, 0.62], undefined, 0.045);
      const lid = addOutlinedPart(head, assets, assets.geo.box1, inkMat, [0.32, 0.24, 0], [0.08, 0.28, 0.28], undefined, 0.02);
      root.userData.lid = lid;
      addPart(head, assets.geo.box1, getToyMaterial('#EF4444', { emissive: 0.9 }), [0.35, 0.26, 0.07], [0.04, 0.09, 0.06]);
      addPart(head, assets.geo.box1, getToyMaterial('#EF4444', { emissive: 0.9 }), [0.35, 0.26, -0.07], [0.04, 0.09, 0.06]);
      addOutlinedPart(head, assets, assets.geo.cone1, bodyMat, [0, 0.84, 0], [0.42, 0.48, 0.42], undefined, 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.1, 1.04, 0.14], [0.07, 0.24, 0.07], [0.3, 0, -0.25], 0.025);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.1, 1.04, -0.14], [0.07, 0.24, 0.07], [-0.3, 0, -0.25], 0.025);
    } else if (unit.id === 22) {
      // #22 Mosquito & Gnat Nest: Tall hollow reed spire + cyan egg sac + spinning wind halo
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.46, 0], [0.44, 0.82, 0.44], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.cone1, bodyMat, [0, 1.0, 0], [0.3, 0.44, 0.3], undefined, 0.04);
      addTowerEyes(head, assets, eyeMat, 0.23, 0.54, 0.1, 'recessed_glow');
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.sphere1, glowMat, [0, 1.28, 0], [0.3, 0.34, 0.3], undefined, 0.035);
      root.userData.petals = addPart(head, assets.geo.torus1, glowMat, [0, 1.04, 0], [0.62, 0.62, 0.62], [Math.PI / 2, 0, 0]);
    } else if (unit.id === 23) {
      // #23 Earthworm Burrow: Ringed mud mound + sunken amber sinkhole + protruding amber crystals
      addOutlinedPart(head, assets, assets.geo.cyl1, hiveMat, [0, 0.22, 0], [0.84, 0.38, 0.84], undefined, 0.045);
      addPart(head, assets.geo.cyl1, inkMat, [0, 0.41, 0], [0.46, 0.08, 0.46]);
      const petals = new THREE.Group();
      petals.position.set(0, 0.44, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        addOutlinedPart(petals, assets, assets.geo.cone1, glowMat, [Math.cos(a) * 0.34, 0.14, Math.sin(a) * 0.34], [0.16, 0.36, 0.16], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], 0.03);
      }
      head.add(petals);
      root.userData.petals = petals;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.brick1, bodyMat, [0, 0.54, 0], [0.28, 0.32, 0.28], undefined, 0.035);
    } else if (unit.id === 24) {
      // #24 Pillbug Roll-Den: Curved steel-gray bunker dome + slate armor ribs + hinged front ramp
      const steelMat = getToyMaterial('#64748B', { metalness: 0.45, roughness: 0.35 });
      addOutlinedPart(head, assets, assets.geo.brick1, steelMat, [0, 0.34, 0], [0.78, 0.52, 0.72], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.brick1, glowMat, [-0.14, 0.62, 0], [0.22, 0.12, 0.76], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.brick1, glowMat, [0.14, 0.62, 0], [0.22, 0.12, 0.76], undefined, 0.035);
      addTowerEyes(head, assets, eyeMat, 0.4, 0.42, 0.11, 'recessed_glow');
      const lid = addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.stone, [0.42, 0.2, 0], [0.1, 0.28, 0.42], [0, 0, 0.35], 0.03);
      root.userData.lid = lid;
    } else if (unit.id === 25) {
      // #25 Firefly Lantern Bush: Blocky berry bush + warm firefly eyes + twin swinging glowing yellow lanterns
      addOutlinedPart(head, assets, assets.geo.brick1, stemMat, [0, 0.34, 0], [0.78, 0.58, 0.78], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.brick1, darkLeafMat, [0, 0.72, 0], [0.56, 0.26, 0.56], undefined, 0.045);
      addTowerEyes(head, assets, eyeMat, 0.4, 0.38, 0.12, 'recessed_glow');
      const lanterns = new THREE.Group();
      lanterns.position.set(0, 0.66, 0);
      addOutlinedPart(lanterns, assets, assets.geo.box1, barkMat, [0.28, 0, 0.36], [0.22, 0.08, 0.24], undefined, 0.025);
      addOutlinedPart(lanterns, assets, assets.geo.box1, glowMat, [0.36, -0.18, 0.44], [0.2, 0.24, 0.2], undefined, 0.035);
      addOutlinedPart(lanterns, assets, assets.geo.box1, barkMat, [0.28, 0, -0.36], [0.22, 0.08, 0.24], undefined, 0.025);
      addOutlinedPart(lanterns, assets, assets.geo.box1, glowMat, [0.36, -0.18, -0.44], [0.2, 0.24, 0.2], undefined, 0.035);
      head.add(lanterns);
      root.userData.orb = lanterns;
    } else if (unit.id === 26) {
      // #26 Rhino Beetle Barracks: Indigo-and-steel gatehouse + twin curved horn-pillars + armored portcullis
      const armorIndigo = getToyMaterial('#312E81', { metalness: 0.45, roughness: 0.3 });
      addOutlinedPart(head, assets, assets.geo.brick1, armorIndigo, [0, 0.38, 0], [0.82, 0.64, 0.82], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.brick1, glowMat, [0, 0.74, 0], [0.68, 0.14, 0.68], undefined, 0.04);
      addTowerEyes(head, assets, getToyMaterial('#A5B4FC', { emissive: 1.0 }), 0.42, 0.52, 0.12, 'recessed_glow');
      const lid = addOutlinedPart(head, assets, assets.geo.box1, assets.mat.stone, [0.43, 0.22, 0], [0.08, 0.3, 0.36], undefined, 0.03);
      root.userData.lid = lid;
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, glowMat, [0.38, 0.78, 0.28], [0.16, 0.52, 0.16], [0, 0, -0.55], 0.035);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, glowMat, [0.38, 0.78, -0.28], [0.16, 0.52, 0.16], [0, 0, -0.55], 0.035);
    } else if (unit.id === 27) {
      // #27 Hornet Hive: Wooden A-frame struts suspending golden-and-charcoal striped hanging honeycomb fortress
      const charMat = getToyMaterial('#1E293B', { roughness: 0.45 });
      addOutlinedPart(head, assets, assets.geo.box1, barkMat, [0, 0.56, 0.38], [0.14, 1.02, 0.14], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, barkMat, [0, 0.56, -0.38], [0.14, 1.02, 0.14], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, barkMat, [0, 1.08, 0], [0.2, 0.14, 0.92], undefined, 0.035);
      const hiveOrb = new THREE.Group();
      hiveOrb.position.set(0, 0.66, 0);
      addOutlinedPart(hiveOrb, assets, assets.geo.cyl1, bodyMat, [0, 0.1, 0], [0.56, 0.24, 0.56], undefined, 0.04);
      addOutlinedPart(hiveOrb, assets, assets.geo.cyl1, charMat, [0, -0.1, 0], [0.5, 0.18, 0.5], undefined, 0.04);
      addOutlinedPart(hiveOrb, assets, assets.geo.cone1, bodyMat, [0, -0.34, 0], [0.38, 0.32, 0.38], [Math.PI, 0, 0], 0.035);
      addTowerEyes(hiveOrb, assets, eyeMat, 0.28, 0.06, 0.1, 'recessed_glow');
      head.add(hiveOrb);
      root.userData.orb = hiveOrb;
    } else if (unit.id === 28) {
      // #28 Star-Nose Mole Tunnel: Timber-shored mine arch + coral star-tentacle spikes + glowing drill lamps
      addOutlinedPart(head, assets, assets.geo.brick1, hiveMat, [0, 0.36, 0], [0.84, 0.6, 0.84], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.wood, [0.36, 0.36, 0.28], [0.14, 0.58, 0.12], undefined, 0.03);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.wood, [0.36, 0.36, -0.28], [0.14, 0.58, 0.12], undefined, 0.03);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.wood, [0.36, 0.64, 0], [0.16, 0.14, 0.72], undefined, 0.03);
      const lid = addOutlinedPart(head, assets, assets.geo.box1, inkMat, [0.35, 0.26, 0], [0.08, 0.34, 0.38], undefined, 0.02);
      root.userData.lid = lid;
      const orb = new THREE.Group();
      orb.position.set(0.42, 0.76, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addOutlinedPart(orb, assets, assets.geo.cone1, bodyMat, [0, Math.sin(a) * 0.2, Math.cos(a) * 0.2], [0.1, 0.24, 0.1], [a, 0, 0], 0.025);
      }
      addOutlinedPart(orb, assets, assets.geo.octa1, glowMat, [0.06, 0, 0], [0.18, 0.18, 0.18], undefined, 0.03);
      head.add(orb);
      root.userData.orb = orb;
    } else if (unit.id === 29) {
      // #29 Termite Soldier Mound: 3 staggered burnt-orange clay chimney vents + fierce eyes + flanking mandibles
      addOutlinedPart(head, assets, assets.geo.brick1, bodyMat, [0, 0.24, 0], [0.84, 0.4, 0.84], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.68, 0], [0.28, 0.64, 0.28], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.cyl1, glowMat, [-0.14, 0.56, 0.26], [0.22, 0.46, 0.22], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.cyl1, glowMat, [-0.14, 0.56, -0.26], [0.22, 0.46, 0.22], undefined, 0.035);
      addTowerEyes(head, assets, eyeMat, 0.42, 0.26, 0.11, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.46, 0.18, 0.22], [0.24, 0.1, 0.1], [0, -0.3, 0], 0.025);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.46, 0.18, -0.22], [0.24, 0.1, 0.1], [0, 0.3, 0], 0.025);
    } else if (unit.id === 30) {
      // #30 Cicada Burrower Pit: Teal-jade crater + mint resonance ribs + vibrating acoustic crystal
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.2, 0], [0.84, 0.34, 0.84], undefined, 0.045);
      addPart(head, assets.geo.cyl1, inkMat, [0, 0.38, 0], [0.48, 0.06, 0.48]);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 0.72, 0], [0.28, 0.48, 0.28], undefined, 0.04);
      root.userData.petals = addPart(head, assets.geo.torus1, glowMat, [0, 0.52, 0], [0.68, 0.68, 0.68], [Math.PI / 2, 0, 0]);
    } else if (unit.id === 31) {
      // #31 Widow Spider Web-Lair: Dark-plum gothic arch + neon-magenta web crossbars + 4 glowing spider eyes
      const plumMat = getToyMaterial('#581C87', { roughness: 0.38 });
      addOutlinedPart(head, assets, assets.geo.box1, plumMat, [0, 0.46, 0.3], [0.28, 0.78, 0.22], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, plumMat, [0, 0.46, -0.3], [0.28, 0.78, 0.22], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, plumMat, [0, 0.86, 0], [0.34, 0.22, 0.84], undefined, 0.045);
      const pinkEye = getToyMaterial('#F472B6', { emissive: 1.0 });
      addPart(head, assets.geo.box1, pinkEye, [0.16, 0.48, 0.1], [0.05, 0.08, 0.06]);
      addPart(head, assets.geo.box1, pinkEye, [0.16, 0.48, -0.1], [0.05, 0.08, 0.06]);
      addPart(head, assets.geo.box1, pinkEye, [0.16, 0.34, 0.07], [0.05, 0.07, 0.05]);
      addPart(head, assets.geo.box1, pinkEye, [0.16, 0.34, -0.07], [0.05, 0.07, 0.05]);
      const web = new THREE.Group();
      web.position.set(0.18, 0.56, 0);
      addPart(web, assets.geo.box1, glowMat, [0, 0, 0], [0.04, 0.54, 0.06], [0.75, 0, 0]);
      addPart(web, assets.geo.box1, glowMat, [0, 0, 0], [0.04, 0.54, 0.06], [-0.75, 0, 0]);
      head.add(web);
      root.userData.petals = web;
    } else if (unit.id === 32) {
      // #32 Emerald Wasp Spire: Jagged jade crystal minaret + twin floating emerald wing-vanes + lime crystal beacon
      addOutlinedPart(head, assets, assets.geo.cone1, bodyMat, [0, 0.54, 0], [0.52, 0.96, 0.52], undefined, 0.045);
      addTowerEyes(head, assets, getToyMaterial('#BEF264', { emissive: 1.0 }), 0.2, 0.48, 0.09, 'recessed_glow');
      const vanes = new THREE.Group();
      vanes.position.set(0, 0.72, 0);
      addOutlinedPart(vanes, assets, assets.geo.box1, glowMat, [-0.06, 0, 0.42], [0.14, 0.52, 0.34], [0.45, 0.2, 0], 0.035);
      addOutlinedPart(vanes, assets, assets.geo.box1, glowMat, [-0.06, 0, -0.42], [0.14, 0.52, 0.34], [-0.45, -0.2, 0], 0.035);
      head.add(vanes);
      root.userData.petals = vanes;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.24, 0], [0.24, 0.38, 0.24], undefined, 0.04);
    } else if (unit.id === 33) {
      // #33 Centipede Trench: Dark crimson trench + bone-white rib spikes + ruby eyes in trench slot
      const crimsonMat = getToyMaterial('#9F1239', { roughness: 0.38 });
      const boneMat = getToyMaterial('#FFE4E6', { emissive: 0.2, roughness: 0.28 });
      addOutlinedPart(head, assets, assets.geo.brick1, crimsonMat, [0, 0.24, 0], [0.86, 0.4, 0.82], undefined, 0.05);
      addTowerEyes(head, assets, getToyMaterial('#FB7185', { emissive: 1.0 }), 0.44, 0.26, 0.12, 'recessed_glow');
      for (const sx of [-0.24, 0, 0.24]) {
        addOutlinedPart(barrelGroup, assets, assets.geo.cone1, boneMat, [sx, 0.6, 0.28], [0.14, 0.42, 0.14], [0.35, 0, 0], 0.03);
        addOutlinedPart(barrelGroup, assets, assets.geo.cone1, boneMat, [sx, 0.6, -0.28], [0.14, 0.42, 0.14], [-0.35, 0, 0], 0.03);
      }
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 0.84, 0], [0.26, 0.3, 0.26], undefined, 0.035);
    } else if (unit.id === 34) {
      // #34 Scythe Mantis Shrine: Jade dojo torii arch + crossed lime scythe blades + warrior eyes
      const jadeMat = getToyMaterial('#3F6212', { roughness: 0.36 });
      addOutlinedPart(head, assets, assets.geo.box1, jadeMat, [0, 0.46, 0.3], [0.22, 0.82, 0.2], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, jadeMat, [0, 0.46, -0.3], [0.22, 0.82, 0.2], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.92, 0], [0.32, 0.18, 0.92], undefined, 0.045);
      addTowerEyes(head, assets, getToyMaterial('#ECFCCB', { emissive: 1.0 }), 0.18, 0.92, 0.12, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.22, 0.54, 0.24], [0.12, 0.56, 0.1], [-0.45, 0, 0.3], 0.03);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.22, 0.54, -0.24], [0.12, 0.56, 0.1], [0.45, 0, 0.3], 0.03);
    } else if (unit.id === 35) {
      // #35 Acidic Grub Pit: Cracked obsidian pit + violet ooze bricks + pulsing spore blisters
      addOutlinedPart(head, assets, assets.geo.cyl1, obsidianMat, [0, 0.2, 0], [0.86, 0.34, 0.86], undefined, 0.045);
      addPart(head, assets.geo.cyl1, bodyMat, [0, 0.38, 0], [0.54, 0.08, 0.54]);
      const blisters = new THREE.Group();
      blisters.position.set(0, 0.44, 0);
      addOutlinedPart(blisters, assets, assets.geo.sphere1, glowMat, [0.1, 0.14, 0.14], [0.28, 0.28, 0.28], undefined, 0.035);
      addOutlinedPart(blisters, assets, assets.geo.sphere1, bodyMat, [-0.14, 0.18, -0.1], [0.34, 0.34, 0.34], undefined, 0.035);
      addOutlinedPart(blisters, assets, assets.geo.sphere1, glowMat, [0.12, 0.1, -0.18], [0.22, 0.22, 0.22], undefined, 0.03);
      head.add(blisters);
      root.userData.orb = blisters;
    } else if (unit.id === 36) {
      // #36 Goliath Cicada Cocoon: Giant turquoise & gold chrysalis pod with glowing seam eyes + crackling golden shell bands
      addOutlinedPart(head, assets, assets.geo.capsule1, bodyMat, [0, 0.62, 0], [0.78, 0.72, 0.78], undefined, 0.05);
      const lid = new THREE.Group();
      addOutlinedPart(lid, assets, assets.geo.torus1, assets.mat.goldTrim, [0, 0.42, 0], [0.54, 0.54, 0.54], [Math.PI / 2, 0, 0], 0.03);
      addOutlinedPart(lid, assets, assets.geo.torus1, assets.mat.goldTrim, [0, 0.78, 0], [0.5, 0.5, 0.5], [Math.PI / 2, 0, 0], 0.03);
      head.add(lid);
      root.userData.lid = lid;
      addTowerEyes(head, assets, getToyMaterial('#5EEAD4', { emissive: 1.0 }), 0.3, 0.6, 0.11, 'recessed_glow');
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, assets.mat.goldTrim, [0, 1.24, 0], [0.24, 0.34, 0.24], undefined, 0.04);
    } else if (unit.id === 37) {
      // #37 Obsidian Scorpion Fortress: Brutalist black-obsidian citadel + amethyst battlements + twin curved purple-tipped tail spires
      addOutlinedPart(head, assets, assets.geo.brick1, obsidianMat, [0, 0.38, 0], [0.84, 0.64, 0.84], undefined, 0.05);
      addTowerEyes(head, assets, getToyMaterial('#F0ABFC', { emissive: 1.0 }), 0.42, 0.42, 0.12, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, bodyMat, [-0.1, 0.92, 0.34], [0.22, 0.58, 0.22], [0, 0, -0.45], 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, bodyMat, [-0.1, 0.92, -0.34], [0.22, 0.58, 0.22], [0, 0, -0.45], 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.octa1, glowMat, [0.14, 1.18, 0.34], [0.18, 0.22, 0.18], undefined, 0.035);
      addOutlinedPart(barrelGroup, assets, assets.geo.octa1, glowMat, [0.14, 1.18, -0.34], [0.18, 0.22, 0.18], undefined, 0.035);
    } else if (unit.id === 38) {
      // #38 Dreadnought Moth Spire: Tall cobalt-sapphire obelisk + giant blue-silver wing banners + crescent crystal halo
      const cobaltMat = getToyMaterial('#1D4ED8', { roughness: 0.28, clearcoat: 0.7 });
      addOutlinedPart(head, assets, assets.geo.brick1, cobaltMat, [0, 0.56, 0], [0.46, 0.96, 0.46], undefined, 0.05);
      addTowerEyes(head, assets, getToyMaterial('#BAE6FD', { emissive: 1.0 }), 0.25, 0.62, 0.1, 'recessed_glow');
      const wingBanners = new THREE.Group();
      wingBanners.position.set(0, 0.72, 0);
      addOutlinedPart(wingBanners, assets, assets.geo.box1, glowMat, [-0.04, 0.04, 0.44], [0.14, 0.58, 0.42], [0.3, 0, 0], 0.04);
      addOutlinedPart(wingBanners, assets, assets.geo.box1, glowMat, [-0.04, 0.04, -0.44], [0.14, 0.58, 0.42], [-0.3, 0, 0], 0.04);
      head.add(wingBanners);
      root.userData.petals = wingBanners;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.3, 0], [0.28, 0.38, 0.28], undefined, 0.04);
    } else if (unit.id === 39) {
      // #39 Monarch Stag-Beetle Citadel: Royal golden-and-bronze keep + twin towering curved stag-antler buttresses + crown gem
      const bronzeMat = getToyMaterial('#92400E', { metalness: 0.5, roughness: 0.3 });
      addOutlinedPart(head, assets, assets.geo.brick1, bronzeMat, [0, 0.42, 0], [0.88, 0.7, 0.88], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.goldTrim, [0, 0.82, 0], [0.76, 0.14, 0.76], undefined, 0.04);
      addTowerEyes(head, assets, eyeMat, 0.45, 0.48, 0.13, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, assets.mat.goldTrim, [0.28, 1.06, 0.36], [0.2, 0.68, 0.2], [0, 0, -0.38], 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, assets.mat.goldTrim, [0.28, 1.06, -0.36], [0.2, 0.68, 0.2], [0, 0, -0.38], 0.04);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, eyeMat, [0, 1.24, 0], [0.3, 0.44, 0.3], undefined, 0.045);
    } else {
      // #40 Abyssal Wyrm Sanctum: Crimson-obsidian rift altar + levitating ruby monolith shards + dark-magenta abyss core
      addOutlinedPart(head, assets, assets.geo.brick1, obsidianMat, [0, 0.26, 0], [0.9, 0.42, 0.9], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.brick1, bodyMat, [0, 0.52, 0], [0.64, 0.2, 0.64], undefined, 0.04);
      addTowerEyes(head, assets, glowMat, 0.45, 0.28, 0.12, 'recessed_glow', true);
      const monoliths = new THREE.Group();
      monoliths.position.set(0, 0.86, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        addOutlinedPart(monoliths, assets, assets.geo.cone1, bodyMat, [Math.cos(a) * 0.44, 0.08, Math.sin(a) * 0.44], [0.16, 0.54, 0.16], undefined, 0.035);
      }
      head.add(monoliths);
      root.userData.petals = monoliths;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.icosa1, glowMat, [0, 0.92, 0], [0.34, 0.34, 0.34], undefined, 0.045);
    }
  } else {
    // === 18 UNIQUE PLANT DEFENDERS ===
    const barrelGroup = new THREE.Group();
    head.add(barrelGroup);
    root.userData.barrel = barrelGroup;

    if (unit.id === 3) {
      // #3 Peashooter Sprout: Classic emerald sprout, 4 leaf feet, flat leafy cap, flared tubular lime snout barrel
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0, 0.24, 0], [0.2, 0.46, 0.2], undefined, 0.04);
      for (const a of [0.55, -0.55, 2.55, -2.55]) {
        addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [Math.cos(a) * 0.24, 0.06, Math.sin(a) * 0.24], [0.28, 0.08, 0.16], [0, -a, 0], 0.03);
      }
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.62, 0], [0.44, 0.42, 0.44], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.04, 0.88, 0], [0.52, 0.1, 0.52], undefined, 0.035);
      addTowerEyes(head, assets, eyeMat, 0.24, 0.66, 0.1, 'dark_slit', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.34, 0.56, 0], [0.2, 0.36, 0.2], [0, 0, Math.PI / 2], 0.038);
      addPart(barrelGroup, assets.geo.cyl1, inkMat, [0.52, 0.56, 0], [0.14, 0.06, 0.14], [0, 0, Math.PI / 2]);
    } else if (unit.id === 4) {
      // #4 Thorn Bramble: Coiled vine stalk, black recessed face, glowing golden slit eyes, 6 thick crimson thorn petals
      const crimsonMat = getToyMaterial('#DC2626', { roughness: 0.32 });
      const orangeSpike = getToyMaterial('#FB923C', { emissive: 0.92, roughness: 0.14 });
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.06, 0.32, 0], [0.2, 0.62, 0.2], [0, 0, 0.14], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, inkMat, [0.04, 0.78, 0], [0.28, 0.42, 0.4], undefined, 0.03);
      addTowerEyes(head, assets, eyeMat, 0.19, 0.78, 0.1, 'recessed_glow');
      const petals = new THREE.Group();
      petals.position.set(0.06, 0.78, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const py = Math.sin(a) * 0.36;
        const pz = Math.cos(a) * 0.36;
        addOutlinedPart(petals, assets, assets.geo.box1, crimsonMat, [0, py, pz], [0.16, 0.24, 0.26], [a, 0, 0], 0.04);
        addPart(petals, assets.geo.cone1, orangeSpike, [0.06, py * 1.28, pz * 1.28], [0.1, 0.2, 0.1], [a, 0, 0]);
      }
      head.add(petals);
      root.userData.petals = petals;
    } else if (unit.id === 5) {
      // #5 Clover Dart-Shooter: Slender mint stalk, turquoise cheek fins, upward-angled blowpipe snout, spinning 4-leaf clover propeller
      addOutlinedPart(head, assets, assets.geo.box1, mintLeafMat, [0, 0.32, 0], [0.18, 0.62, 0.18], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.72, 0], [0.42, 0.38, 0.42], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 0.72, 0.26], [0.22, 0.18, 0.14], [0.25, 0, 0], 0.03);
      addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 0.72, -0.26], [0.22, 0.18, 0.14], [-0.25, 0, 0], 0.03);
      addTowerEyes(head, assets, eyeMat, 0.23, 0.75, 0.09, 'dark_slit', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.34, 0.72, 0], [0.14, 0.42, 0.14], [0, 0, Math.PI / 2.6], 0.035);
      const petals = new THREE.Group();
      petals.position.set(0, 1.06, 0);
      addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, 0, 0], [0.68, 0.07, 0.16], undefined, 0.03);
      addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, 0, 0], [0.16, 0.07, 0.68], undefined, 0.03);
      head.add(petals);
      root.userData.petals = petals;
    } else if (unit.id === 6) {
      // #6 Pebble Moss-Catapult: Squat cobblestone+moss chassis, stacked shoulder pads, hooded mossy face + arched wooden catapult spoon arm
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.stone, [0, 0.26, 0], [0.72, 0.42, 0.68], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.52, 0], [0.6, 0.18, 0.6], undefined, 0.04);
      addTowerEyes(head, assets, eyeMat, 0.37, 0.32, 0.12, 'recessed_glow', true);
      barrelGroup.position.set(-0.08, 0.62, 0);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, assets.mat.darkWood, [0, 0.26, 0], [0.12, 0.58, 0.14], [0, 0, 0.45], 0.035);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, assets.mat.stone, [-0.14, 0.52, 0], [0.3, 0.18, 0.32], undefined, 0.035);
      addOutlinedPart(barrelGroup, assets, assets.geo.octa1, glowMat, [-0.14, 0.64, 0], [0.2, 0.2, 0.2], undefined, 0.03);
    } else if (unit.id === 7) {
      // #7 Dandelion Flak Cannon: Tall ivory & slate-silver artillery stalk, flak sight-ears, upward-tilted mortar bell, fluffy puffball dome
      const slateMat = getToyMaterial('#64748B', { metalness: 0.35, roughness: 0.35 });
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.42, 0], [0.24, 0.78, 0.24], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, slateMat, [0, 0.86, 0], [0.46, 0.34, 0.46], undefined, 0.045);
      addTowerEyes(head, assets, eyeMat, 0.24, 0.84, 0.1, 'dark_slit', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, slateMat, [0.22, 0.96, 0], [0.28, 0.44, 0.28], [0, 0, -0.78], 0.038);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.icosa1, glowMat, [0, 1.28, 0], [0.5, 0.5, 0.5], undefined, 0.045);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.goldTrim, [0, 1.28, 0], [0.66, 0.66, 0.66], [Math.PI / 2, 0, 0]);
    } else if (unit.id === 8) {
      // #8 Root-Thumper Bamboo: Chunky bamboo-and-bark golem with segmented bamboo pillar fists + moss crown + amber slit eyes
      const bambooMat = getToyMaterial('#D97706', { roughness: 0.42 });
      addOutlinedPart(head, assets, assets.geo.box1, barkMat, [0.02, 0.22, 0.22], [0.28, 0.36, 0.26], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, barkMat, [0.02, 0.22, -0.22], [0.28, 0.36, 0.26], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, bambooMat, [0, 0.64, 0], [0.54, 0.58, 0.64], undefined, 0.055);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.02, 0.98, 0], [0.5, 0.16, 0.62], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, glowMat, [-0.04, 1.16, 0], [0.16, 0.24, 0.16], undefined, 0.035);
      addTowerEyes(head, assets, eyeMat, 0.29, 0.7, 0.13, 'recessed_glow');
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, bambooMat, [0.16, 0.54, 0.5], [0.3, 0.54, 0.3], [0, 0, -0.24], 0.045);
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, bambooMat, [0.16, 0.54, -0.5], [0.3, 0.54, 0.3], [0, 0, -0.24], 0.045);
    } else if (unit.id === 9) {
      // #9 Dew-Drop Pitcher: Glazed cerulean water jug body, tilted azure lid hat, glowing sky-blue mouth eyes, sloshing water cube crest
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.42, 0], [0.58, 0.66, 0.58], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0, 0.44, 0.34], [0.18, 0.26, 0.12], undefined, 0.03);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0, 0.44, -0.34], [0.18, 0.26, 0.12], undefined, 0.03);
      addTowerEyes(head, assets, getToyMaterial('#7DD3FC', { emissive: 1.0 }), 0.3, 0.48, 0.11, 'recessed_glow');
      const lid = addOutlinedPart(head, assets, assets.geo.box1, glowMat, [-0.08, 0.84, 0], [0.54, 0.12, 0.54], [0, 0, 0.28], 0.04);
      root.userData.lid = lid;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.crystalTrim, [0.06, 0.92, 0], [0.24, 0.24, 0.24], undefined, 0.03);
    } else if (unit.id === 10) {
      // #10 Twin-Pod Pea Turret: Helmeted emerald-teal armored turret with cheek ammo hoppers & dual alternating barrels
      const turretMetal = getToyMaterial('#065F46', { metalness: 0.35, roughness: 0.32 });
      addOutlinedPart(head, assets, assets.geo.box1, turretMetal, [0, 0.26, 0], [0.36, 0.44, 0.36], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.66, 0], [0.52, 0.46, 0.56], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.cyl1, glowMat, [-0.04, 0.66, 0.36], [0.24, 0.24, 0.24], [Math.PI / 2, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.cyl1, glowMat, [-0.04, 0.66, -0.36], [0.24, 0.24, 0.24], [Math.PI / 2, 0, 0], 0.035);
      addTowerEyes(head, assets, eyeMat, 0.28, 0.72, 0.11, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.38, 0.62, 0.15], [0.14, 0.46, 0.14], [0, 0, Math.PI / 2], 0.035);
      const barrel2 = new THREE.Group();
      head.add(barrel2);
      root.userData.barrel2 = barrel2;
      addOutlinedPart(barrel2, assets, assets.geo.cyl1, glowMat, [0.38, 0.56, -0.15], [0.14, 0.46, 0.14], [0, 0, Math.PI / 2], 0.035);
    } else if (unit.id === 11) {
      // #11 Crystal Cactus Sniper: Tall faceted teal-cyan saguaro prism tower, angular arms, long glowing sniper barrel, hovering diamond prism
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.54, 0], [0.34, 0.96, 0.34], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.06, 0.58, 0.32], [0.18, 0.36, 0.26], [0.25, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.06, 0.48, -0.32], [0.18, 0.36, 0.26], [-0.25, 0, 0], 0.035);
      addTowerEyes(head, assets, getToyMaterial('#A5F3FC', { emissive: 1.0 }), 0.19, 0.76, 0.09, 'recessed_glow');
      addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.42, 0.68, 0], [0.11, 0.68, 0.11], [0, 0, Math.PI / 2], 0.03);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.32, 0], [0.26, 0.42, 0.26], undefined, 0.04);
      root.userData.petals = addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 1.12, 0], [0.46, 0.46, 0.46], [Math.PI / 2, 0, 0]);
    } else if (unit.id === 12) {
      // #12 Acidic Pitcher Vat: Bubbling cauldron-shaped magenta pitcher with iron-bark ribs + neon-pink acid cube inside mouth
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.42, 0], [0.68, 0.64, 0.68], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.torus1, darkOakMat, [0, 0.72, 0], [0.66, 0.66, 0.54], [Math.PI / 2, 0, 0], 0.035);
      addTowerEyes(head, assets, getToyMaterial('#F5D0FE', { emissive: 1.0 }), 0.34, 0.46, 0.12, 'recessed_glow', true);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 0.88, 0], [0.34, 0.34, 0.34], [0.3, 0.4, 0.2], 0.035);
      root.userData.lid = addOutlinedPart(head, assets, assets.geo.box1, darkOakMat, [-0.26, 0.92, 0], [0.48, 0.1, 0.48], [0, 0, 0.45], 0.035);
    } else if (unit.id === 13) {
      // #13 Bramble Mortar Oak: Towering dark-oak armored golem with jagged timber crown + thorny lime knuckle gauntlets
      addOutlinedPart(head, assets, assets.geo.box1, darkOakMat, [0.02, 0.24, 0.22], [0.28, 0.4, 0.28], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, darkOakMat, [0.02, 0.24, -0.22], [0.28, 0.4, 0.28], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, darkOakMat, [0, 0.7, 0], [0.58, 0.66, 0.68], undefined, 0.055);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.08, 0], [0.66, 0.2, 0.72], undefined, 0.045);
      addTowerEyes(head, assets, getToyMaterial('#86EFAC', { emissive: 1.0 }), 0.31, 0.74, 0.13, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, darkOakMat, [0.18, 0.56, 0.52], [0.32, 0.52, 0.28], [0, 0, -0.24], 0.045);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, darkOakMat, [0.18, 0.56, -0.52], [0.32, 0.52, 0.28], [0, 0, -0.24], 0.045);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, glowMat, [0.28, 0.34, 0.52], [0.22, 0.24, 0.22], [Math.PI, 0, 0], 0.03);
      addOutlinedPart(barrelGroup, assets, assets.geo.cone1, glowMat, [0.28, 0.34, -0.52], [0.22, 0.24, 0.22], [Math.PI, 0, 0], 0.03);
    } else if (unit.id === 14) {
      // #14 Snapdragon Inferno: Crimson-orange dragon flower head, hinged upper/lower jaws with yellow fang bricks, horned flame crests
      const emberMat = getToyMaterial('#9A3412', { roughness: 0.48 });
      addOutlinedPart(head, assets, assets.geo.box1, emberMat, [-0.08, 0.34, 0], [0.22, 0.64, 0.22], [0, 0, 0.12], 0.04);
      addTowerEyes(head, assets, eyeMat, 0.18, 0.9, 0.12, 'recessed_glow', true);
      const jawTop = addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.14, 0.88, 0], [0.56, 0.24, 0.52], undefined, 0.045);
      const jawBot = addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0.14, 0.62, 0], [0.52, 0.18, 0.48], undefined, 0.04);
      addPart(jawTop, assets.geo.box1, eyeMat, [0.22, -0.14, 0.16], [0.08, 0.1, 0.08]);
      addPart(jawTop, assets.geo.box1, eyeMat, [0.22, -0.14, -0.16], [0.08, 0.1, 0.08]);
      root.userData.jawTop = jawTop;
      root.userData.jawBot = jawBot;
      const flameCrests = new THREE.Group();
      flameCrests.position.set(-0.12, 0.88, 0);
      for (const s of [-1, 1]) {
        addOutlinedPart(flameCrests, assets, assets.geo.cone1, glowMat, [-0.14, 0.24, s * 0.26], [0.18, 0.46, 0.18], [s * 0.35, 0, 0.65], 0.035);
      }
      head.add(flameCrests);
      root.userData.petals = flameCrests;
    } else if (unit.id === 15) {
      // #15 Lotus Prism Tower: Tiered rose-gold/pink lotus pedestal, 6 fanned petal shields, rotating hot-pink diamond prism
      const roseGoldMat = getToyMaterial('#F472B6', { metalness: 0.32, roughness: 0.25 });
      addOutlinedPart(head, assets, assets.geo.cyl1, roseGoldMat, [0, 0.22, 0], [0.7, 0.34, 0.7], undefined, 0.045);
      addTowerEyes(head, assets, getToyMaterial('#F9A8D4', { emissive: 1.0 }), 0.34, 0.24, 0.11, 'recessed_glow');
      const petals = new THREE.Group();
      petals.position.set(0, 0.56, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addOutlinedPart(petals, assets, assets.geo.box1, bodyMat, [Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34], [0.12, 0.36, 0.22], [0, -a, -0.45], 0.035);
      }
      head.add(petals);
      root.userData.petals = petals;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 0.96, 0], [0.3, 0.46, 0.3], undefined, 0.04);
    } else if (unit.id === 16) {
      // #16 Venus Void-Snapper: Royal-violet cosmic flytrap with huge hinged jaws studded with lavender teeth + twin tendrils
      const darkVoid = getToyMaterial('#3B0764', { roughness: 0.32 });
      addOutlinedPart(head, assets, assets.geo.box1, darkVoid, [-0.08, 0.34, 0], [0.22, 0.64, 0.22], [0, 0, 0.18], 0.04);
      const jawTop = addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.12, 0.88, 0], [0.58, 0.24, 0.62], [0, 0, 0.15], 0.05);
      const jawBot = addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.12, 0.58, 0], [0.58, 0.22, 0.62], [0, 0, -0.15], 0.05);
      for (const tz of [-0.2, 0, 0.2]) {
        addPart(jawTop, assets.geo.cone1, glowMat, [0.24, -0.16, tz], [0.09, 0.16, 0.09], [Math.PI, 0, 0]);
        addPart(jawBot, assets.geo.cone1, glowMat, [0.24, 0.16, tz], [0.09, 0.16, 0.09]);
      }
      addTowerEyes(jawTop, assets, glowMat, 0.28, 0.04, 0.14, 'recessed_glow', true);
      root.userData.jawTop = jawTop;
      root.userData.jawBot = jawBot;
    } else if (unit.id === 17) {
      // #17 Tectonic Bonsai: Golden-amber rocky bonsai golem, sandstone plates, gold crystal tufts, levitating giant cracked boulder
      const sandstoneMat = getToyMaterial('#A16207', { roughness: 0.55 });
      addOutlinedPart(head, assets, assets.geo.box1, sandstoneMat, [0.02, 0.22, 0.22], [0.28, 0.38, 0.28], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, sandstoneMat, [0.02, 0.22, -0.22], [0.28, 0.38, 0.28], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, sandstoneMat, [0, 0.66, 0], [0.56, 0.58, 0.66], undefined, 0.055);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.0, 0], [0.54, 0.16, 0.64], undefined, 0.045);
      addTowerEyes(head, assets, eyeMat, 0.3, 0.72, 0.13, 'recessed_glow', true);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, sandstoneMat, [0.16, 0.56, 0.5], [0.3, 0.48, 0.28], [0, 0, -0.22], 0.045);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, sandstoneMat, [0.16, 0.56, -0.5], [0.3, 0.48, 0.28], [0, 0, -0.22], 0.045);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0.04, 1.44, 0], [0.38, 0.38, 0.38], [0.35, 0.55, 0.2], 0.045);
    } else if (unit.id === 18) {
      // #18 Orchid Tesla Coil: Electric-cyan spire + twin copper-and-neon conductor wings + crackling plasma orb on central rod
      const copperMat = getToyMaterial('#B45309', { metalness: 0.75, roughness: 0.22 });
      addOutlinedPart(head, assets, assets.geo.cyl1, copperMat, [0, 0.54, 0], [0.22, 0.96, 0.22], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.52, 0], [0.42, 0.38, 0.42], undefined, 0.045);
      addTowerEyes(head, assets, glowMat, 0.23, 0.54, 0.1, 'recessed_glow');
      const wings = new THREE.Group();
      wings.position.set(0, 0.78, 0);
      addOutlinedPart(wings, assets, assets.geo.box1, bodyMat, [0, 0.08, 0.36], [0.14, 0.48, 0.28], [0.4, 0, 0], 0.035);
      addOutlinedPart(wings, assets, assets.geo.box1, bodyMat, [0, 0.08, -0.36], [0.14, 0.48, 0.28], [-0.4, 0, 0], 0.035);
      head.add(wings);
      root.userData.petals = wings;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.icosa1, glowMat, [0, 1.24, 0], [0.34, 0.34, 0.34], undefined, 0.045);
    } else if (unit.id === 19) {
      // #19 Solar Helios Sunflower: Colossal golden-amber Mythic Sunflower, armored stem plates, 10 double sun petals, floating sun-crown
      const bronzeMat = getToyMaterial('#9A3412', { metalness: 0.45, roughness: 0.35 });
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.04, 0.48, 0], [0.22, 0.94, 0.22], [0, 0, -0.08], 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [-0.02, 0.44, 0], [0.28, 0.42, 0.28], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.24, 0.08, 0.22], [0.52, 0.1, 0.24], [0, 0.4, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [0.24, 0.08, -0.22], [0.52, 0.1, 0.24], [0, -0.4, 0], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, bronzeMat, [0.04, 1.04, 0], [0.26, 0.54, 0.54], [0, 0, -0.1], 0.05);
      addTowerEyes(head, assets, eyeMat, 0.18, 1.06, 0.12, 'recessed_glow', true);
      const petals = new THREE.Group();
      petals.position.set(0, 1.04, 0);
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, Math.sin(a) * 0.45, Math.cos(a) * 0.45], [0.1, 0.22, 0.26], [a, 0.18, 0], 0.04);
      }
      head.add(petals);
      root.userData.petals = petals;
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, assets.mat.goldTrim, [0, 1.68, 0], [0.34, 0.48, 0.34], undefined, 0.05);
      root.userData.spinner = addPart(head, assets.geo.torus1, glowMat, [0, 1.68, 0], [0.62, 0.62, 0.62], [Math.PI / 2, 0, 0]);
    } else {
      // #20 World-Tree Yggdrasil Sapling: 3 stacked flared canopy plates, golden root buttresses, twin starlight blade arms, floating cosmic crystal
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.42, 0], [0.36, 0.84, 0.36], undefined, 0.05);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [0, 0.16, 0.24], [0.16, 0.26, 0.22], [-0.35, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, assets.mat.goldTrim, [0, 0.16, -0.24], [0.16, 0.26, 0.22], [0.35, 0, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.02, 0.88, 0], [0.46, 0.46, 0.46], undefined, 0.05);
      addTowerEyes(head, assets, eyeMat, 0.27, 0.9, 0.1, 'dark_slit', true);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.18, 0], [0.88, 0.12, 0.92], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 1.35, 0], [0.7, 0.1, 0.72], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.5, 0], [0.5, 0.1, 0.52], undefined, 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.24, 0.62, 0.44], [0.54, 0.16, 0.18], [0, -0.32, 0.18], 0.04);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.24, 0.62, -0.44], [0.54, 0.16, 0.18], [0, 0.32, 0.18], 0.04);
      root.userData.orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.8, 0], [0.28, 0.4, 0.28], undefined, 0.04);
    }
  }

  // Upgrade Lv. 2-5 Golden / Crystal LEGO Crown Bars
  if (level >= 2) {
    const trimMat = level >= 4 ? assets.mat.crystalTrim : assets.mat.goldTrim;
    addPart(root, assets.geo.torus1, trimMat, [0, 0.22, 0], [0.84, 0.84, 0.84], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < Math.min(4, level - 1); i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addOutlinedPart(head, assets, assets.geo.brick1, trimMat, [Math.cos(a) * 0.42, 0.14, Math.sin(a) * 0.42], [0.13, 0.2, 0.13], undefined, 0.03);
    }
  }

  // Distinct Summoner Trait Aura Crest when mutated
  if (unit.category === 'summoner' && summonerTrait) {
    const traitColor =
      summonerTrait === 'armored' ? '#94A3B8' : summonerTrait === 'disruptor' ? '#C084FC' : '#38BDF8';
    const traitMat = getToyMaterial(traitColor, {
      emissive: summonerTrait === 'armored' ? 0.22 : 0.72,
      metalness: summonerTrait === 'armored' ? 0.78 : 0.25,
      roughness: 0.2,
    });
    addPart(root, assets.geo.torus1, traitMat, [0, 0.08, 0], [1.14, 1.14, 1.14], [Math.PI / 2, 0, 0]);
    if (summonerTrait === 'armored') {
      addOutlinedPart(head, assets, assets.geo.brick1, traitMat, [0, 0.36, 0.46], [0.54, 0.28, 0.12], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.brick1, traitMat, [0, 0.36, -0.46], [0.54, 0.28, 0.12], undefined, 0.035);
    } else if (summonerTrait === 'disruptor') {
      addOutlinedPart(head, assets, assets.geo.icosa1, traitMat, [-0.42, 0.84, 0], [0.22, 0.22, 0.22], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.icosa1, traitMat, [0.42, 0.84, 0], [0.22, 0.22, 0.22], undefined, 0.035);
    } else {
      addOutlinedPart(head, assets, assets.geo.cone1, traitMat, [-0.46, 0.86, 0], [0.16, 0.46, 0.28], [0, 0, 0.4], 0.035);
      addOutlinedPart(head, assets, assets.geo.cone1, traitMat, [0.46, 0.86, 0], [0.16, 0.46, 0.28], [0, 0, -0.4], 0.035);
    }
  }

  const s = 1 + (level - 1) * 0.065;
  root.scale.setScalar(s);
  return root;
}

/**
 * Outlined Blocky LEGO Bug & Boss Meshes (All 20 Distinct Shapes)
 */
export function buildBugMesh(
  bug: BugTemplate,
  assets: SharedThreeAssets,
  summonerTrait: SummonerTraitId | null = null
): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const baseScale = Math.max(0.45, bug.size / 14);
  const shellMat = getToyMaterial(bug.color, {
    emissive: bug.isBoss ? 0.28 : 0.08,
    roughness: 0.28,
    metalness: bug.shape === 'beetle' || bug.shape === 'scorpion' || bug.shape === 'stag_boss' ? 0.36 : 0.06,
    clearcoat: 0.65,
  });
  const accMat = getToyMaterial(bug.accentColor, { emissive: 0.48, roughness: 0.18, clearcoat: 0.75 });
  const eyeMat = getToyMaterial('#FEF08A', { emissive: 0.95, roughness: 0.1 });
  const darkMat = getToyMaterial('#090D16', { roughness: 0.45, clearcoat: 0 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.setScalar(0.56 * baseScale);
  root.add(shadow);

  const addSixLegs = (yH = 0.14, zSpread = 0.28, legMat: THREE.Material = accMat) => {
    for (const side of [-1, 1]) {
      for (const lx of [-0.18, 0, 0.18]) {
        addOutlinedPart(
          body,
          assets,
          assets.geo.brick1,
          legMat,
          [lx * baseScale, yH * baseScale, side * zSpread * baseScale],
          [0.1 * baseScale, 0.22 * baseScale, 0.1 * baseScale],
          undefined,
          0.03
        );
      }
    }
  };

  if (bug.shape === 'worm' || bug.shape === 'centipede' || bug.shape === 'grub' || bug.shape === 'wyrm_boss') {
    const segs = bug.shape === 'centipede' || bug.shape === 'wyrm_boss' ? 5 : 4;
    const segList: THREE.Mesh[] = [];
    for (let i = 0; i < segs; i++) {
      const sc = (1 - i * 0.1) * baseScale * (bug.shape === 'grub' ? 0.54 : 0.44);
      const seg = addOutlinedPart(
        body,
        assets,
        assets.geo.brick1,
        i % 2 === 0 ? shellMat : accMat,
        [-i * 0.36 * baseScale, 0.26 * baseScale, 0],
        [sc, sc * (bug.shape === 'grub' ? 1.05 : 0.9), sc],
        undefined,
        0.045
      );
      seg.userData.baseX = seg.position.x;
      seg.userData.baseY = seg.position.y;
      segList.push(seg);
    }
    root.userData.segments = segList;
    addPart(body, assets.geo.box1, eyeMat, [0.22 * baseScale, 0.34 * baseScale, 0.12 * baseScale], [0.06 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.22 * baseScale, 0.34 * baseScale, -0.12 * baseScale], [0.06 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);

    if (bug.shape === 'centipede') {
      for (const s of [-1, 1]) {
        addOutlinedPart(body, assets, assets.geo.cone1, accMat, [0.34 * baseScale, 0.28 * baseScale, s * 0.16 * baseScale], [0.1 * baseScale, 0.28 * baseScale, 0.1 * baseScale], [0, 0, -Math.PI / 2], 0.025);
        for (let i = 0; i < 4; i++) {
          addOutlinedPart(body, assets, assets.geo.box1, accMat, [-i * 0.34 * baseScale, 0.12 * baseScale, s * 0.28 * baseScale], [0.08 * baseScale, 0.14 * baseScale, 0.12 * baseScale], undefined, 0.025);
        }
      }
    } else if (bug.shape === 'grub') {
      const sacs = new THREE.Group();
      addOutlinedPart(sacs, assets, assets.geo.sphere1, accMat, [-0.1 * baseScale, 0.56 * baseScale, 0], [0.26 * baseScale, 0.22 * baseScale, 0.26 * baseScale], undefined, 0.03);
      addOutlinedPart(sacs, assets, assets.geo.sphere1, accMat, [-0.46 * baseScale, 0.52 * baseScale, 0], [0.22 * baseScale, 0.2 * baseScale, 0.22 * baseScale], undefined, 0.03);
      body.add(sacs);
      root.userData.lantern = sacs;
    } else if (bug.shape === 'wyrm_boss') {
      for (let i = 0; i < 4; i++) {
        addOutlinedPart(body, assets, assets.geo.cone1, assets.mat.goldTrim, [-i * 0.36 * baseScale, 0.58 * baseScale, 0], [0.16 * baseScale, 0.3 * baseScale, 0.16 * baseScale], undefined, 0.035);
      }
    }
  } else if (bug.shape === 'ant') {
    // 3-segment crimson ant: abdomen, thorax, coral head + twin antennae + 6 legs
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.24 * baseScale, 0.28 * baseScale, 0], [0.34 * baseScale, 0.32 * baseScale, 0.34 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.04 * baseScale, 0.24 * baseScale, 0], [0.24 * baseScale, 0.22 * baseScale, 0.24 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.28 * baseScale, 0.3 * baseScale, 0], [0.28 * baseScale, 0.28 * baseScale, 0.32 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.43 * baseScale, 0.34 * baseScale, 0.09 * baseScale], [0.05 * baseScale, 0.11 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.43 * baseScale, 0.34 * baseScale, -0.09 * baseScale], [0.05 * baseScale, 0.11 * baseScale, 0.05 * baseScale]);
    addOutlinedPart(body, assets, assets.geo.box1, darkMat, [0.34 * baseScale, 0.48 * baseScale, 0.09 * baseScale], [0.05 * baseScale, 0.18 * baseScale, 0.05 * baseScale], [0.2, 0, -0.35], 0.02);
    addOutlinedPart(body, assets, assets.geo.box1, darkMat, [0.34 * baseScale, 0.48 * baseScale, -0.09 * baseScale], [0.05 * baseScale, 0.18 * baseScale, 0.05 * baseScale], [-0.2, 0, -0.35], 0.02);
    addSixLegs(0.12, 0.24, darkMat);
  } else if (bug.shape === 'mosquito') {
    // Sleek sky-blue needle-nose bug + proboscis cone + bright yellow eyes
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.08 * baseScale, 0.28 * baseScale, 0], [0.56 * baseScale, 0.24 * baseScale, 0.24 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.26 * baseScale, 0.3 * baseScale, 0], [0.24 * baseScale, 0.22 * baseScale, 0.24 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.cone1, eyeMat, [0.52 * baseScale, 0.28 * baseScale, 0], [0.08 * baseScale, 0.38 * baseScale, 0.08 * baseScale], [0, 0, -Math.PI / 2], 0.025);
    addPart(body, assets.geo.box1, eyeMat, [0.37 * baseScale, 0.34 * baseScale, 0.08 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.37 * baseScale, 0.34 * baseScale, -0.08 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
  } else if (bug.shape === 'pillbug') {
    // Rounded-box slate armored ball-bug with silver dorsal plates inside rollShell pivot
    const rollShell = new THREE.Group();
    rollShell.position.set(0, 0.3 * baseScale, 0);
    addOutlinedPart(rollShell, assets, assets.geo.brick1, shellMat, [0, 0, 0], [0.54 * baseScale, 0.48 * baseScale, 0.48 * baseScale], undefined, 0.05);
    addOutlinedPart(rollShell, assets, assets.geo.brick1, accMat, [0, 0.22 * baseScale, 0], [0.34 * baseScale, 0.12 * baseScale, 0.5 * baseScale], undefined, 0.035);
    addOutlinedPart(rollShell, assets, assets.geo.brick1, accMat, [0, -0.22 * baseScale, 0], [0.34 * baseScale, 0.12 * baseScale, 0.5 * baseScale], undefined, 0.035);
    addPart(rollShell, assets.geo.box1, eyeMat, [0.28 * baseScale, 0.04 * baseScale, 0.11 * baseScale], [0.05 * baseScale, 0.11 * baseScale, 0.06 * baseScale]);
    addPart(rollShell, assets.geo.box1, eyeMat, [0.28 * baseScale, 0.04 * baseScale, -0.11 * baseScale], [0.05 * baseScale, 0.11 * baseScale, 0.06 * baseScale]);
    body.add(rollShell);
    root.userData.rollShell = rollShell;
  } else if (bug.shape === 'firefly') {
    // Gold & obsidian body + large glowing lemon-yellow lantern tail cube
    addOutlinedPart(body, assets, assets.geo.brick1, darkMat, [0.08 * baseScale, 0.28 * baseScale, 0], [0.42 * baseScale, 0.3 * baseScale, 0.34 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.34 * baseScale, 0.3 * baseScale, 0], [0.24 * baseScale, 0.24 * baseScale, 0.28 * baseScale], undefined, 0.035);
    addPart(body, assets.geo.box1, eyeMat, [0.47 * baseScale, 0.33 * baseScale, 0.08 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.47 * baseScale, 0.33 * baseScale, -0.08 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
    const lantern = addOutlinedPart(body, assets, assets.geo.brick1, eyeMat, [-0.24 * baseScale, 0.3 * baseScale, 0], [0.32 * baseScale, 0.32 * baseScale, 0.34 * baseScale], undefined, 0.04);
    root.userData.lantern = lantern;
  } else if (bug.shape === 'beetle') {
    // Metallic indigo-black armored tank-bug + massive curved forward horn cone + shoulder studs
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.04 * baseScale, 0.32 * baseScale, 0], [0.64 * baseScale, 0.46 * baseScale, 0.52 * baseScale], undefined, 0.055);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.34 * baseScale, 0.28 * baseScale, 0], [0.28 * baseScale, 0.32 * baseScale, 0.36 * baseScale], undefined, 0.045);
    addOutlinedPart(body, assets, assets.geo.cone1, accMat, [0.58 * baseScale, 0.38 * baseScale, 0], [0.16 * baseScale, 0.46 * baseScale, 0.16 * baseScale], [0, 0, -Math.PI / 3], 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.49 * baseScale, 0.32 * baseScale, 0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.49 * baseScale, 0.32 * baseScale, -0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
    addSixLegs(0.14, 0.32, shellMat);
  } else if (bug.shape === 'hornet') {
    // High-contrast gold & obsidian striped wasp body + sharp rear stinger cone
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.06 * baseScale, 0.28 * baseScale, 0], [0.36 * baseScale, 0.32 * baseScale, 0.34 * baseScale], undefined, 0.045);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [-0.18 * baseScale, 0.28 * baseScale, 0], [0.22 * baseScale, 0.3 * baseScale, 0.32 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.cone1, eyeMat, [-0.42 * baseScale, 0.26 * baseScale, 0], [0.12 * baseScale, 0.32 * baseScale, 0.12 * baseScale], [0, 0, Math.PI / 2], 0.03);
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.34 * baseScale, 0.3 * baseScale, 0], [0.26 * baseScale, 0.26 * baseScale, 0.28 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.33 * baseScale, 0.09 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.33 * baseScale, -0.09 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
  } else if (bug.shape === 'mole') {
    // Bulky chestnut digger with steel miner cap, huge pale-brick claws, and bright pink star-nose snout
    const clawMat = getToyMaterial('#FDE68A', { roughness: 0.35 });
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.04 * baseScale, 0.3 * baseScale, 0], [0.6 * baseScale, 0.44 * baseScale, 0.54 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.brick1, assets.mat.stone, [0.1 * baseScale, 0.56 * baseScale, 0], [0.36 * baseScale, 0.16 * baseScale, 0.42 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.36 * baseScale, 0.3 * baseScale, 0], [0.22 * baseScale, 0.22 * baseScale, 0.26 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, clawMat, [0.24 * baseScale, 0.16 * baseScale, 0.32 * baseScale], [0.28 * baseScale, 0.14 * baseScale, 0.18 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, clawMat, [0.24 * baseScale, 0.16 * baseScale, -0.32 * baseScale], [0.28 * baseScale, 0.14 * baseScale, 0.18 * baseScale], undefined, 0.035);
    addPart(body, assets.geo.box1, eyeMat, [0.32 * baseScale, 0.42 * baseScale, 0.12 * baseScale], [0.05 * baseScale, 0.09 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.32 * baseScale, 0.42 * baseScale, -0.12 * baseScale], [0.05 * baseScale, 0.09 * baseScale, 0.05 * baseScale]);
  } else if (bug.shape === 'termite') {
    // Agile orange & peach squad bug with oversized snapping tan pincer-mandible bricks
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.04 * baseScale, 0.26 * baseScale, 0], [0.48 * baseScale, 0.34 * baseScale, 0.36 * baseScale], undefined, 0.045);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.28 * baseScale, 0.28 * baseScale, 0], [0.26 * baseScale, 0.26 * baseScale, 0.3 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.box1, accMat, [0.48 * baseScale, 0.26 * baseScale, 0.12 * baseScale], [0.24 * baseScale, 0.09 * baseScale, 0.09 * baseScale], [0, -0.28, 0], 0.025);
    addOutlinedPart(body, assets, assets.geo.box1, accMat, [0.48 * baseScale, 0.26 * baseScale, -0.12 * baseScale], [0.24 * baseScale, 0.09 * baseScale, 0.09 * baseScale], [0, 0.28, 0], 0.025);
    addPart(body, assets.geo.box1, eyeMat, [0.42 * baseScale, 0.32 * baseScale, 0.09 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.42 * baseScale, 0.32 * baseScale, -0.09 * baseScale], [0.05 * baseScale, 0.1 * baseScale, 0.05 * baseScale]);
    addSixLegs(0.12, 0.24, accMat);
  } else if (bug.shape === 'cicada') {
    // Sleek teal-jade cicada (plus golden bands for hybrid Goliath Cicada #36!)
    const isHybrid = bug.hybridToLayer === 'airborne';
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0, 0.28 * baseScale, 0], [0.58 * baseScale, 0.38 * baseScale, 0.44 * baseScale], undefined, 0.045);
    if (isHybrid) {
      addOutlinedPart(body, assets, assets.geo.brick1, accMat, [-0.08 * baseScale, 0.32 * baseScale, 0], [0.16 * baseScale, 0.42 * baseScale, 0.48 * baseScale], undefined, 0.035);
      addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.14 * baseScale, 0.32 * baseScale, 0], [0.14 * baseScale, 0.42 * baseScale, 0.48 * baseScale], undefined, 0.035);
    }
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.34 * baseScale, 0.28 * baseScale, 0], [0.26 * baseScale, 0.28 * baseScale, 0.34 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.32 * baseScale, 0.12 * baseScale], [0.06 * baseScale, 0.12 * baseScale, 0.07 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.32 * baseScale, -0.12 * baseScale], [0.06 * baseScale, 0.12 * baseScale, 0.07 * baseScale]);
    addSixLegs(0.14, 0.28, accMat);
  } else if (bug.shape === 'spider') {
    // Pitch-violet spider with glowing magenta hourglass stud + 4 pink eyes + 6 bent purple brick legs
    const pinkEye = getToyMaterial('#F472B6', { emissive: 1.0 });
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.14 * baseScale, 0.32 * baseScale, 0], [0.46 * baseScale, 0.4 * baseScale, 0.46 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.octa1, accMat, [-0.14 * baseScale, 0.54 * baseScale, 0], [0.2 * baseScale, 0.12 * baseScale, 0.2 * baseScale], undefined, 0.03);
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.24 * baseScale, 0.28 * baseScale, 0], [0.28 * baseScale, 0.26 * baseScale, 0.32 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, pinkEye, [0.39 * baseScale, 0.32 * baseScale, 0.09 * baseScale], [0.04 * baseScale, 0.09 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, pinkEye, [0.39 * baseScale, 0.32 * baseScale, -0.09 * baseScale], [0.04 * baseScale, 0.09 * baseScale, 0.05 * baseScale]);
    for (const side of [-1, 1]) {
      for (const lx of [-0.22, 0, 0.2]) {
        addOutlinedPart(body, assets, assets.geo.box1, accMat, [lx * baseScale, 0.2 * baseScale, side * 0.36 * baseScale], [0.09 * baseScale, 0.3 * baseScale, 0.09 * baseScale], [side * 0.35, 0, 0], 0.025);
      }
    }
  } else if (bug.shape === 'wasp') {
    // Sleek emerald-green aerial hunter + razor mint stinger + bright lime eyes
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0.04 * baseScale, 0.28 * baseScale, 0], [0.46 * baseScale, 0.3 * baseScale, 0.28 * baseScale], undefined, 0.045);
    addOutlinedPart(body, assets, assets.geo.cone1, accMat, [-0.36 * baseScale, 0.28 * baseScale, 0], [0.14 * baseScale, 0.36 * baseScale, 0.14 * baseScale], [0, 0, Math.PI / 2], 0.03);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.34 * baseScale, 0.3 * baseScale, 0], [0.22 * baseScale, 0.24 * baseScale, 0.26 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.46 * baseScale, 0.34 * baseScale, 0.08 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.46 * baseScale, 0.34 * baseScale, -0.08 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.05 * baseScale]);
  } else if (bug.shape === 'mantis') {
    // Tall upright chartreuse predator + triangular head + twin oversized lime scythe-blade arms
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [-0.08 * baseScale, 0.34 * baseScale, 0], [0.42 * baseScale, 0.56 * baseScale, 0.34 * baseScale], [0, 0, -0.22], 0.045);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.18 * baseScale, 0.66 * baseScale, 0], [0.28 * baseScale, 0.26 * baseScale, 0.34 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.33 * baseScale, 0.68 * baseScale, 0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.33 * baseScale, 0.68 * baseScale, -0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    const blades = new THREE.Group();
    blades.position.set(0.14 * baseScale, 0.44 * baseScale, 0);
    addOutlinedPart(blades, assets, assets.geo.box1, accMat, [0.24 * baseScale, -0.06 * baseScale, 0.26 * baseScale], [0.42 * baseScale, 0.12 * baseScale, 0.09 * baseScale], [0, 0, -0.4], 0.03);
    addOutlinedPart(blades, assets, assets.geo.box1, accMat, [0.24 * baseScale, -0.06 * baseScale, -0.26 * baseScale], [0.42 * baseScale, 0.12 * baseScale, 0.09 * baseScale], [0, 0, -0.4], 0.03);
    body.add(blades);
    root.userData.blades = blades;
    addSixLegs(0.12, 0.24, shellMat);
  } else if (bug.shape === 'scorpion') {
    // Massive dark-obsidian armored colossus + twin crusher claws + segmented overhead scorpion tail w/ glowing magenta stinger
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0, 0.3 * baseScale, 0], [0.68 * baseScale, 0.42 * baseScale, 0.56 * baseScale], undefined, 0.055);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.42 * baseScale, 0.28 * baseScale, 0.34 * baseScale], [0.38 * baseScale, 0.22 * baseScale, 0.22 * baseScale], [0, -0.25, 0], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.42 * baseScale, 0.28 * baseScale, -0.34 * baseScale], [0.38 * baseScale, 0.22 * baseScale, 0.22 * baseScale], [0, 0.25, 0], 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.35 * baseScale, 0.36 * baseScale, 0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.35 * baseScale, 0.36 * baseScale, -0.11 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    const tail = new THREE.Group();
    tail.position.set(-0.26 * baseScale, 0.48 * baseScale, 0);
    addOutlinedPart(tail, assets, assets.geo.brick1, shellMat, [-0.08 * baseScale, 0.24 * baseScale, 0], [0.18 * baseScale, 0.42 * baseScale, 0.18 * baseScale], [0, 0, -0.3], 0.035);
    addOutlinedPart(tail, assets, assets.geo.brick1, shellMat, [0.08 * baseScale, 0.52 * baseScale, 0], [0.18 * baseScale, 0.34 * baseScale, 0.18 * baseScale], [0, 0, 0.5], 0.035);
    addOutlinedPart(tail, assets, assets.geo.cone1, accMat, [0.28 * baseScale, 0.56 * baseScale, 0], [0.14 * baseScale, 0.28 * baseScale, 0.14 * baseScale], [0, 0, -Math.PI / 2], 0.035);
    body.add(tail);
    root.userData.blades = tail;
    addSixLegs(0.14, 0.34, shellMat);
  } else if (bug.shape === 'moth') {
    // Majestic giant sapphire-and-ice-blue moth with glowing cyan antenna plumes
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0, 0.3 * baseScale, 0], [0.62 * baseScale, 0.36 * baseScale, 0.42 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.34 * baseScale, 0.32 * baseScale, 0], [0.26 * baseScale, 0.28 * baseScale, 0.32 * baseScale], undefined, 0.04);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.34 * baseScale, 0.1 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.48 * baseScale, 0.34 * baseScale, -0.1 * baseScale], [0.05 * baseScale, 0.12 * baseScale, 0.06 * baseScale]);
    addOutlinedPart(body, assets, assets.geo.box1, accMat, [0.44 * baseScale, 0.52 * baseScale, 0.14 * baseScale], [0.08 * baseScale, 0.28 * baseScale, 0.14 * baseScale], [0.3, 0, -0.4], 0.03);
    addOutlinedPart(body, assets, assets.geo.box1, accMat, [0.44 * baseScale, 0.52 * baseScale, -0.14 * baseScale], [0.08 * baseScale, 0.28 * baseScale, 0.14 * baseScale], [-0.3, 0, -0.4], 0.03);
  } else {
    // stag_boss (Monarch Stag Colossus / Titan Goliath Beetle) & fallback heavy beetle
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0, 0.32 * baseScale, 0], [0.66 * baseScale, 0.46 * baseScale, 0.52 * baseScale], undefined, 0.055);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.36 * baseScale, 0.3 * baseScale, 0], [0.3 * baseScale, 0.32 * baseScale, 0.38 * baseScale], undefined, 0.045);
    addPart(body, assets.geo.box1, eyeMat, [0.52 * baseScale, 0.34 * baseScale, 0.11 * baseScale], [0.05 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.52 * baseScale, 0.34 * baseScale, -0.11 * baseScale], [0.05 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addBrickStuds(body, assets, accMat, [[0, 0.56 * baseScale, 0]], 0.26 * baseScale);
    addSixLegs(0.14, 0.32, accMat);
  }

  if (bug.isBoss) {
    addOutlinedPart(body, assets, assets.geo.octa1, assets.mat.goldTrim, [0.34 * baseScale, 0.66 * baseScale, 0], [0.28 * baseScale, 0.4 * baseScale, 0.28 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.cone1, assets.mat.goldTrim, [0.56 * baseScale, 0.36 * baseScale, 0.18 * baseScale], [0.15 * baseScale, 0.52 * baseScale, 0.15 * baseScale], [0, 0, -Math.PI / 2.3], 0.04);
    addOutlinedPart(body, assets, assets.geo.cone1, assets.mat.goldTrim, [0.56 * baseScale, 0.36 * baseScale, -0.18 * baseScale], [0.15 * baseScale, 0.52 * baseScale, 0.15 * baseScale], [0, 0, -Math.PI / 2.3], 0.04);
  }

  if (bug.layer === 'airborne' || bug.hybridToLayer === 'airborne') {
    const wingGroup = new THREE.Group();
    const isMoth = bug.shape === 'moth';
    const wingMat = isMoth ? accMat : bug.shape === 'wasp' ? getToyMaterial('#A7F3D0', { emissive: 0.35 }) : assets.mat.wingTranslucent;
    const wLen = isMoth ? 0.68 * baseScale : 0.44 * baseScale;
    const wSpan = isMoth ? 0.96 * baseScale : 0.72 * baseScale;
    const wingL = addPart(
      wingGroup,
      assets.geo.brick1,
      wingMat,
      [-0.04 * baseScale, 0.5 * baseScale, (isMoth ? 0.54 : 0.42) * baseScale],
      [wLen, 0.05, wSpan]
    );
    const wingR = addPart(
      wingGroup,
      assets.geo.brick1,
      wingMat,
      [-0.04 * baseScale, 0.5 * baseScale, -(isMoth ? 0.54 : 0.42) * baseScale],
      [wLen, 0.05, wSpan]
    );
    wingGroup.visible = bug.layer === 'airborne';
    body.add(wingGroup);
    root.userData.wingGroup = wingGroup;
    root.userData.wings = [wingL, wingR];
  }

  if (bug.layer === 'underground') {
    const subGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addOutlinedPart(subGroup, assets, assets.geo.brick1, assets.mat.soil, [Math.cos(a) * 0.45 * baseScale, 0.28, Math.sin(a) * 0.45 * baseScale], [0.22 * baseScale, 0.26 * baseScale, 0.22 * baseScale], undefined, 0.035);
    }
    root.add(subGroup);
    root.userData.subGroup = subGroup;
  }

  if (summonerTrait === 'armored') {
    const armorMat = getToyMaterial('#CBD5E1', { metalness: 0.84, roughness: 0.24, clearcoat: 0.9 });
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [0, 0.54 * baseScale, 0], [0.64 * baseScale, 0.14 * baseScale, 0.52 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [0.36 * baseScale, 0.28 * baseScale, 0], [0.22 * baseScale, 0.26 * baseScale, 0.46 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [-0.1 * baseScale, 0.3 * baseScale, 0.28 * baseScale], [0.42 * baseScale, 0.24 * baseScale, 0.1 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [-0.1 * baseScale, 0.3 * baseScale, -0.28 * baseScale], [0.42 * baseScale, 0.24 * baseScale, 0.1 * baseScale], undefined, 0.035);
  } else if (summonerTrait === 'disruptor') {
    const sporeMat = getToyMaterial('#C084FC', { emissive: 0.78, roughness: 0.18 });
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.1 * baseScale, 0.54 * baseScale, 0.14 * baseScale], [0.2 * baseScale, 0.2 * baseScale, 0.2 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.1 * baseScale, 0.54 * baseScale, -0.14 * baseScale], [0.2 * baseScale, 0.2 * baseScale, 0.2 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.28 * baseScale, 0.44 * baseScale, 0], [0.22 * baseScale, 0.22 * baseScale, 0.22 * baseScale], undefined, 0.035);
  } else if (summonerTrait === 'swift') {
    const swiftMat = getToyMaterial('#38BDF8', { emissive: 0.82, roughness: 0.15 });
    addOutlinedPart(body, assets, assets.geo.cone1, swiftMat, [-0.16 * baseScale, 0.42 * baseScale, 0.3 * baseScale], [0.12 * baseScale, 0.38 * baseScale, 0.12 * baseScale], [0.25, 0, 1.15], 0.035);
    addOutlinedPart(body, assets, assets.geo.cone1, swiftMat, [-0.16 * baseScale, 0.42 * baseScale, -0.3 * baseScale], [0.12 * baseScale, 0.38 * baseScale, 0.12 * baseScale], [-0.25, 0, 1.15], 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, swiftMat, [-0.36 * baseScale, 0.32 * baseScale, 0], [0.28 * baseScale, 0.12 * baseScale, 0.16 * baseScale], undefined, 0.035);
  }

  // Lightweight stylized hit-flash overlay shell (toggled visible on hit/crit)
  const hitFlashMesh = new THREE.Mesh(
    assets.geo.brick1,
    getToyMaterial('#FFFFFF', { emissive: 1.25, roughness: 0.1 })
  );
  hitFlashMesh.position.set(0, 0.32 * baseScale, 0);
  hitFlashMesh.scale.set(0.76 * baseScale, 0.56 * baseScale, 0.64 * baseScale);
  hitFlashMesh.visible = false;
  hitFlashMesh.castShadow = false;
  hitFlashMesh.receiveShadow = false;
  body.add(hitFlashMesh);
  root.userData.hitFlashMesh = hitFlashMesh;
  root.userData.baseScale = baseScale;

  return root;
}

export interface LobbyNpcVisualConfig {
  id: string;
  shirtColor: string;
  trimColor: string;
  hatColor: string;
  visorColor: string;
  propKind:
    | 'campaign_flag'
    | 'duel_trophy'
    | 'sandbox_cube'
    | 'seed_staff'
    | 'card_board'
    | 'wrench_pack';
}

// Cached sculpted NPC & Shrine geometries so repeated Lobby mounts never leak GPU buffers
let npcSculptCache: {
  pedestalGeo: THREE.LatheGeometry;
  tunicGeo: THREE.LatheGeometry;
  robeGeo: THREE.LatheGeometry;
  wizardHatGeo: THREE.LatheGeometry;
  brimHatGeo: THREE.LatheGeometry;
  chaliceGeo: THREE.LatheGeometry;
  capeGeo: THREE.ExtrudeGeometry;
  flagGeo: THREE.ExtrudeGeometry;
  crookStaffGeo: THREE.TubeGeometry;
  featherGeo: THREE.TubeGeometry;
  smileArcGeo: THREE.TorusGeometry;
  archCurveGeo: THREE.TubeGeometry;
} | null = null;

function getNpcSculptGeos() {
  if (npcSculptCache) return npcSculptCache;

  // Tiered bevelled circular shrine pedestal (y: 0 -> 0.24)
  const pedestalGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(1.22, 0.0),
      new THREE.Vector2(1.18, 0.1),
      new THREE.Vector2(1.04, 0.14),
      new THREE.Vector2(0.98, 0.24),
      new THREE.Vector2(0.0, 0.24),
    ],
    28
  );

  // Tapered hero/scout tunic silhouette (y: 0 -> 0.68)
  const tunicGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.02),
      new THREE.Vector2(0.28, 0.24),
      new THREE.Vector2(0.31, 0.56),
      new THREE.Vector2(0.22, 0.68),
      new THREE.Vector2(0.0, 0.68),
    ],
    20
  );

  // Flowing flared wizard/botanist robe (y: 0 -> 0.86)
  const robeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.42, 0.0),
      new THREE.Vector2(0.34, 0.34),
      new THREE.Vector2(0.28, 0.62),
      new THREE.Vector2(0.3, 0.8),
      new THREE.Vector2(0.21, 0.86),
      new THREE.Vector2(0.0, 0.86),
    ],
    22
  );

  // Curled wizard hat for Pip Seedweaver
  const wizardHatGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.44, 0.05),
      new THREE.Vector2(0.25, 0.1),
      new THREE.Vector2(0.19, 0.32),
      new THREE.Vector2(0.08, 0.58),
      new THREE.Vector2(0.0, 0.7),
    ],
    20
  );

  // Flared wide-brim conservatory/ranger hat
  const brimHatGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.44, 0.02),
      new THREE.Vector2(0.26, 0.08),
      new THREE.Vector2(0.22, 0.28),
      new THREE.Vector2(0.12, 0.36),
      new THREE.Vector2(0.0, 0.38),
    ],
    20
  );

  // Duel Chalice trophy silhouette
  const chaliceGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.13, 0.0),
      new THREE.Vector2(0.05, 0.08),
      new THREE.Vector2(0.04, 0.2),
      new THREE.Vector2(0.15, 0.32),
      new THREE.Vector2(0.17, 0.44),
      new THREE.Vector2(0.0, 0.44),
    ],
    18
  );

  // Bevelled flowing cape silhouette
  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.22, 0.42);
  capeShape.lineTo(0.22, 0.42);
  capeShape.quadraticCurveTo(0.32, 0.0, 0.28, -0.38);
  capeShape.quadraticCurveTo(0.0, -0.46, -0.28, -0.38);
  capeShape.quadraticCurveTo(-0.32, 0.0, -0.22, 0.42);
  const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  capeGeo.center();

  // Wavy campaign pennant flag
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0.2);
  flagShape.bezierCurveTo(0.2, 0.26, 0.34, 0.12, 0.56, 0.18);
  flagShape.lineTo(0.42, 0.02);
  flagShape.lineTo(0.56, -0.14);
  flagShape.bezierCurveTo(0.34, -0.2, 0.2, -0.06, 0, -0.14);
  flagShape.closePath();
  const flagGeo = new THREE.ExtrudeGeometry(flagShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });

  // Curved shepherd Seed Staff
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0, 0.45, 0),
    new THREE.Vector3(0, 0.78, 0.08),
    new THREE.Vector3(0, 0.88, 0.26),
    new THREE.Vector3(0, 0.74, 0.36),
  ]);
  const crookStaffGeo = new THREE.TubeGeometry(staffCurve, 22, 0.036, 8, false);

  // Sweeping ranger cap feather
  const featherCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.18, -0.06),
    new THREE.Vector3(0.18, 0.32, -0.22),
  ]);
  const featherGeo = new THREE.TubeGeometry(featherCurve, 12, 0.035, 6, false);

  // Gentle smiling arc
  const smileArcGeo = new THREE.TorusGeometry(0.065, 0.016, 6, 14, Math.PI * 0.85);

  // Open shrine backdrop arch curve
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.12, 0.2, 0),
    new THREE.Vector3(-1.05, 1.9, 0),
    new THREE.Vector3(-0.62, 2.75, 0),
    new THREE.Vector3(0, 3.05, 0),
    new THREE.Vector3(0.62, 2.75, 0),
    new THREE.Vector3(1.05, 1.9, 0),
    new THREE.Vector3(1.12, 0.2, 0),
  ]);
  const archCurveGeo = new THREE.TubeGeometry(archCurve, 32, 0.11, 10, false);

  npcSculptCache = {
    pedestalGeo,
    tunicGeo,
    robeGeo,
    wizardHatGeo,
    brimHatGeo,
    chaliceGeo,
    capeGeo,
    flagGeo,
    crookStaffGeo,
    featherGeo,
    smileArcGeo,
    archCurveGeo,
  };
  return npcSculptCache;
}

export function buildLobbyNpcMesh(
  npc: LobbyNpcVisualConfig,
  assets: SharedThreeAssets
): THREE.Group {
  const geos = getNpcSculptGeos();
  const root = new THREE.Group();
  const shirtMat = getToyMaterial(npc.shirtColor, { roughness: 0.32, clearcoat: 0.52 });
  const trimMat = getToyMaterial(npc.trimColor, { emissive: 0.42, roughness: 0.2, metalness: 0.35 });
  const hatMat = getToyMaterial(npc.hatColor, { roughness: 0.38, metalness: 0.14 });
  const visorMat = getToyMaterial(npc.visorColor, { emissive: 0.78, roughness: 0.14 });
  const darkMat = getToyMaterial('#1E293B', { roughness: 0.5 });
  const inkMat = getToyMaterial('#0F172A', { roughness: 0.4 });
  const whiteEyeMat = getToyMaterial('#F8FAFC', { roughness: 0.2 });
  const cheekMat = getToyMaterial('#FDA4AF', { roughness: 0.45 });
  const skinMat = getToyMaterial('#FDE68A', { roughness: 0.36, clearcoat: 0.38 });
  const marbleMat = getToyMaterial('#E2E8F0', { roughness: 0.42, clearcoat: 0.3 });

  // 1. Grounded Open Runic Pedestal + Luminous Halo Ring (no obstructive front counter!)
  const ring = new THREE.Mesh(
    assets.geo.ringThin,
    getToyMaterial(npc.trimColor, { emissive: 0.65 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.scale.setScalar(1.52);
  root.add(ring);
  root.userData.ring = ring;

  const pedestal = new THREE.Mesh(geos.pedestalGeo, marbleMat);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  root.add(pedestal);

  const pedRim = new THREE.Mesh(assets.geo.torus1, trimMat);
  pedRim.rotation.x = Math.PI / 2;
  pedRim.position.y = 0.22;
  pedRim.scale.set(1.0, 1.0, 0.55);
  root.add(pedRim);

  // Subtle spotlight floor disc inside pedestal top
  const spotDisc = new THREE.Mesh(
    assets.geo.disc1,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(npc.trimColor),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
  );
  spotDisc.rotation.x = -Math.PI / 2;
  spotDisc.position.y = 0.245;
  spotDisc.scale.setScalar(0.92);
  root.add(spotDisc);
  root.userData.spotDisc = spotDisc;

  // 2. Open Architectural Shrine Archway behind NPC (leaves full 270° front/side view unobstructed)
  const shrineBack = new THREE.Group();
  shrineBack.position.set(0, 0, -1.18);
  const archFrame = new THREE.Mesh(geos.archCurveGeo, darkMat);
  archFrame.castShadow = true;
  shrineBack.add(archFrame);
  for (const sx of [-1.12, 1.12]) {
    addPart(shrineBack, assets.geo.cyl1, marbleMat, [sx, 0.16, 0], [0.34, 0.32, 0.34]);
    addPart(shrineBack, assets.geo.sphere1, trimMat, [sx, 1.9, 0.12], [0.16, 0.16, 0.16]);
  }
  addPart(shrineBack, assets.geo.octa1, trimMat, [0, 3.12, 0.06], [0.26, 0.34, 0.22]);
  root.add(shrineBack);

  // 3. Sculpted Articulated Character Group standing atop Open Pedestal
  const actor = new THREE.Group();
  actor.position.set(0, 0.24, 0.06);
  root.add(actor);
  root.userData.actor = actor;

  const isRobe = npc.propKind === 'seed_staff';

  // Sculpted Capsule Legs & Rounded Boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.48, 0);
  addPart(leftLeg, assets.geo.capsule1, darkMat, [0, -0.22, 0], [0.13, 0.28, 0.13]);
  addPart(leftLeg, assets.geo.sphere1, hatMat, [0, -0.43, 0.04], [0.15, 0.11, 0.2]);
  actor.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.48, 0);
  addPart(rightLeg, assets.geo.capsule1, darkMat, [0, -0.22, 0], [0.13, 0.28, 0.13]);
  addPart(rightLeg, assets.geo.sphere1, hatMat, [0, -0.43, 0.04], [0.15, 0.11, 0.2]);
  actor.add(rightLeg);
  root.userData.leftLeg = leftLeg;
  root.userData.rightLeg = rightLeg;

  // Sculpted Torso Pivot (Tunic or Flowing Robe + Belt + Flowing Cape)
  const torso = new THREE.Group();
  torso.position.set(0, isRobe ? 0.12 : 0.44, 0);
  actor.add(torso);
  root.userData.torso = torso;

  const bodyMesh = new THREE.Mesh(isRobe ? geos.robeGeo : geos.tunicGeo, shirtMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  torso.add(bodyMesh);

  // Decorative collar ring & chest emblem medallion
  const collarY = isRobe ? 0.84 : 0.66;
  addPart(torso, assets.geo.torus1, trimMat, [0, collarY, 0], [0.22, 0.22, 0.16], [Math.PI / 2, 0, 0]);
  addPart(torso, assets.geo.torus1, darkMat, [0, isRobe ? 0.48 : 0.18, 0], [0.3, 0.3, 0.14], [Math.PI / 2, 0, 0]);
  addPart(torso, assets.geo.octa1, visorMat, [0, isRobe ? 0.64 : 0.42, 0.3], [0.12, 0.15, 0.08]);

  // Flowing rear cape for heroic/commander/scout silhouette
  if (npc.propKind === 'campaign_flag' || npc.propKind === 'duel_trophy' || npc.propKind === 'card_board') {
    const cape = new THREE.Mesh(geos.capeGeo, hatMat);
    cape.position.set(0, isRobe ? 0.42 : 0.26, -0.28);
    cape.rotation.x = 0.18;
    cape.castShadow = true;
    torso.add(cape);
  }

  // Sculpted Shoulder Pauldrons & Capsule Arms
  const armPivotY = isRobe ? 0.72 : 0.56;
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, armPivotY, 0);
  addPart(leftArm, assets.geo.sphere1, trimMat, [0, 0.02, 0], [0.14, 0.12, 0.14]);
  addPart(leftArm, assets.geo.capsule1, shirtMat, [-0.03, -0.2, 0], [0.1, 0.26, 0.1]);
  addPart(leftArm, assets.geo.sphere1, skinMat, [-0.04, -0.4, 0.02], [0.11, 0.11, 0.11]);
  torso.add(leftArm);
  root.userData.leftArm = leftArm;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, armPivotY, 0);
  addPart(rightArm, assets.geo.sphere1, trimMat, [0, 0.02, 0], [0.14, 0.12, 0.14]);
  addPart(rightArm, assets.geo.capsule1, shirtMat, [0.03, -0.2, 0], [0.1, 0.26, 0.1]);
  addPart(rightArm, assets.geo.sphere1, skinMat, [0.04, -0.4, 0.02], [0.11, 0.11, 0.11]);
  torso.add(rightArm);
  root.userData.rightArm = rightArm;

  // 4. Sculpted Expressive Rounded Head (Zero Cube Heads!)
  const head = new THREE.Group();
  head.position.set(0, isRobe ? 1.06 : 0.9, 0.02);
  torso.add(head);
  root.userData.head = head;

  // Smooth rounded oval head
  addPart(head, assets.geo.sphere1, skinMat, [0, 0, 0], [0.27, 0.28, 0.25]);
  // Subtle rounded nose & warm cheeks
  addPart(head, assets.geo.sphere1, skinMat, [0, -0.02, 0.25], [0.055, 0.048, 0.05]);
  addPart(head, assets.geo.sphere1, cheekMat, [-0.14, -0.05, 0.19], [0.055, 0.035, 0.03]);
  addPart(head, assets.geo.sphere1, cheekMat, [0.14, -0.05, 0.19], [0.055, 0.035, 0.03]);

  // Expressive Eyes (sclera + dark iris + glowing catchlight) + Brows + Smile
  for (const ex of [-0.095, 0.095]) {
    addPart(head, assets.geo.sphere1, whiteEyeMat, [ex, 0.03, 0.22], [0.058, 0.068, 0.032]);
    addPart(head, assets.geo.sphere1, inkMat, [ex, 0.03, 0.242], [0.036, 0.048, 0.022]);
    addPart(head, assets.geo.sphere1, visorMat, [ex + 0.012, 0.052, 0.254], [0.014, 0.014, 0.01]);
    addPart(
      head,
      assets.geo.capsule1,
      hatMat,
      [ex, 0.115, 0.22],
      [0.018, 0.075, 0.018],
      [0, 0, Math.PI / 2 + (ex < 0 ? -0.15 : 0.15)]
    );
  }
  const smile = new THREE.Mesh(geos.smileArcGeo, inkMat);
  smile.position.set(0, -0.075, 0.235);
  smile.rotation.set(0.1, 0, Math.PI * 1.07);
  head.add(smile);

  // 5. Bespoke Headgear & Signature Sculpted Props per Archetype
  if (npc.propKind === 'campaign_flag') {
    // Commander Sprout: Sculpted knight helm + botanical leaf plume + wavy flag pole
    addPart(head, assets.geo.sphere1, hatMat, [0, 0.08, -0.02], [0.3, 0.24, 0.29]);
    addPart(head, assets.geo.torus1, trimMat, [0, 0.14, 0.02], [0.29, 0.29, 0.12], [Math.PI / 2 - 0.18, 0, 0]);
    addPart(head, assets.geo.cone1, visorMat, [0, 0.42, -0.02], [0.1, 0.28, 0.14], [-0.25, 0, 0]);
    addPart(head, assets.geo.sphere1, visorMat, [-0.1, 0.34, 0], [0.09, 0.06, 0.14], [0, 0, 0.45]);
    addPart(head, assets.geo.sphere1, visorMat, [0.1, 0.34, 0], [0.09, 0.06, 0.14], [0, 0, -0.45]);

    addPart(rightArm, assets.geo.cyl1, darkMat, [0.04, -0.15, 0.22], [0.055, 1.55, 0.055], [0.18, 0, 0]);
    addPart(rightArm, assets.geo.octa1, trimMat, [0.04, 0.68, 0.35], [0.12, 0.16, 0.12]);
    const flagMesh = new THREE.Mesh(geos.flagGeo, trimMat);
    flagMesh.position.set(0.05, 0.42, 0.32);
    flagMesh.castShadow = true;
    rightArm.add(flagMesh);
  } else if (npc.propKind === 'duel_trophy') {
    // Scout Willow: Wide ranger hat with sweeping feather + Duel Chalice
    const rangerHat = new THREE.Mesh(geos.brimHatGeo, hatMat);
    rangerHat.position.set(0, 0.14, -0.02);
    rangerHat.rotation.x = -0.12;
    rangerHat.castShadow = true;
    head.add(rangerHat);
    const feather = new THREE.Mesh(geos.featherGeo, visorMat);
    feather.position.set(0.24, 0.24, -0.04);
    head.add(feather);

    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(0.04, -0.34, 0.28);
    const cup = new THREE.Mesh(geos.chaliceGeo, trimMat);
    cup.castShadow = true;
    trophyGroup.add(cup);
    addPart(trophyGroup, assets.geo.octa1, visorMat, [0, 0.56, 0], [0.13, 0.17, 0.13]);
    rightArm.add(trophyGroup);
    root.userData.propOrbit = trophyGroup;
  } else if (npc.propKind === 'sandbox_cube') {
    // Architect Moss: Botanist brim hat + crystal lens + orbiting gyroscopic prism
    const brimHat = new THREE.Mesh(geos.brimHatGeo, hatMat);
    brimHat.position.set(0, 0.15, 0);
    brimHat.castShadow = true;
    head.add(brimHat);
    addPart(head, assets.geo.torus1, trimMat, [0, 0.21, 0.18], [0.09, 0.09, 0.06]);
    addPart(head, assets.geo.sphere1, visorMat, [0, 0.21, 0.2], [0.06, 0.06, 0.04]);

    const gimbal = new THREE.Group();
    gimbal.position.set(0.06, -0.32, 0.34);
    addPart(gimbal, assets.geo.torus1, trimMat, [0, 0, 0], [0.22, 0.22, 0.16], [0.5, 0.4, 0]);
    addPart(gimbal, assets.geo.torus1, visorMat, [0, 0, 0], [0.16, 0.16, 0.14], [-0.4, 0.8, 0]);
    addPart(gimbal, assets.geo.octa1, visorMat, [0, 0, 0], [0.15, 0.2, 0.15]);
    rightArm.add(gimbal);
    root.userData.propOrbit = gimbal;
  } else if (npc.propKind === 'seed_staff') {
    // Pip Seedweaver: Curled mystic wizard hat + curved shepherd Seed Staff
    const wizHat = new THREE.Mesh(geos.wizardHatGeo, hatMat);
    wizHat.position.set(0, 0.15, -0.02);
    wizHat.rotation.set(-0.14, 0, 0.06);
    wizHat.castShadow = true;
    head.add(wizHat);
    addPart(head, assets.geo.torus1, trimMat, [0, 0.24, -0.02], [0.26, 0.26, 0.12], [Math.PI / 2 - 0.14, 0.06, 0]);

    const crook = new THREE.Mesh(geos.crookStaffGeo, darkMat);
    crook.position.set(0.05, -0.1, 0.22);
    crook.castShadow = true;
    rightArm.add(crook);
    const seedGem = addPart(rightArm, assets.geo.octa1, visorMat, [0.05, 0.52, 0.48], [0.14, 0.19, 0.14]);
    root.userData.propOrbit = seedGem;
  } else if (npc.propKind === 'card_board') {
    // Captain Bramble: Sculpted officer beret + brass monocle + fanned floating card arc
    addPart(head, assets.geo.sphere1, hatMat, [-0.04, 0.21, -0.02], [0.3, 0.14, 0.28], [0, 0, 0.18]);
    addPart(head, assets.geo.sphere1, trimMat, [0.1, 0.28, 0.12], [0.07, 0.07, 0.07]);
    addPart(head, assets.geo.torus1, trimMat, [0.1, 0.03, 0.25], [0.075, 0.075, 0.05]);

    const fan = new THREE.Group();
    fan.position.set(0.06, -0.26, 0.34);
    for (let c = -1; c <= 1; c++) {
      addPart(
        fan,
        assets.geo.brick1,
        c === 0 ? visorMat : trimMat,
        [c * 0.16, Math.abs(c) === 0 ? 0.04 : 0, 0],
        [0.18, 0.26, 0.025],
        [-0.25, 0, -c * 0.32]
      );
    }
    rightArm.add(fan);
    root.userData.propOrbit = fan;
  } else {
    // Tink Sprocket (gear): Aviator brass goggles + spinning cogwheel pack + stylized arc wrench
    addPart(head, assets.geo.sphere1, hatMat, [0, 0.14, -0.04], [0.27, 0.18, 0.26]);
    addPart(head, assets.geo.torus1, trimMat, [-0.09, 0.19, 0.2], [0.08, 0.08, 0.06]);
    addPart(head, assets.geo.torus1, trimMat, [0.09, 0.19, 0.2], [0.08, 0.08, 0.06]);
    addPart(head, assets.geo.sphere1, visorMat, [-0.09, 0.19, 0.21], [0.055, 0.055, 0.03]);
    addPart(head, assets.geo.sphere1, visorMat, [0.09, 0.19, 0.21], [0.055, 0.055, 0.03]);

    // Spinning crystal cogwheel pack on back
    const cog = new THREE.Group();
    cog.position.set(0, 0.38, -0.34);
    addPart(cog, assets.geo.torus1, trimMat, [0, 0, 0], [0.22, 0.22, 0.16]);
    addPart(cog, assets.geo.octa1, visorMat, [0, 0, -0.02], [0.13, 0.13, 0.1]);
    torso.add(cog);
    root.userData.propOrbit = cog;

    // Stylized Wrench
    addPart(rightArm, assets.geo.cyl1, marbleMat, [0.04, -0.36, 0.28], [0.07, 0.56, 0.07], [Math.PI / 2, 0, 0]);
    addPart(rightArm, assets.geo.torus1, trimMat, [0.04, -0.36, 0.56], [0.14, 0.14, 0.1], [Math.PI / 2, 0, 0.5]);
  }

  // Elevated floating Talk Crest Gem above Shrine Arch
  const beacon = new THREE.Mesh(assets.geo.octa1, visorMat);
  beacon.position.set(0, 2.72, 0.06);
  beacon.scale.set(0.24, 0.34, 0.24);
  root.add(beacon);
  root.userData.beacon = beacon;

  const hitProxy = new THREE.Mesh(
    assets.geo.cyl1,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.35, -0.15);
  hitProxy.scale.set(2.3, 2.7, 2.3);
  hitProxy.userData.npcId = npc.id;
  root.add(hitProxy);
  root.userData.hitProxy = hitProxy;

  return root;
}

export function buildDistrictArch(
  accentColor: string,
  span: number,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const stoneMat = getToyMaterial('#CBD5E1', { roughness: 0.48 });
  const darkStone = getToyMaterial('#334155', { roughness: 0.55 });
  const timberMat = assets.mat.darkWood;
  const trimMat = getToyMaterial(accentColor, { emissive: 0.55, roughness: 0.2, metalness: 0.35 });
  const half = span / 2;

  for (const sx of [-half, half]) {
    addPart(root, assets.geo.cyl1, darkStone, [sx, 0.32, 0], [0.95, 0.64, 0.95]);
    addPart(root, assets.geo.cyl1, stoneMat, [sx, 2.1, 0], [0.64, 3.3, 0.64]);
    addPart(root, assets.geo.cyl1, trimMat, [sx, 3.72, 0], [0.88, 0.26, 0.88]);
    // Hanging warm glowing lantern orb
    addPart(root, assets.geo.sphere1, trimMat, [sx * 0.82, 3.18, 0.28], [0.22, 0.26, 0.22]);
  }

  // Sweeping arched timber & stone header beam
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-half, 3.72, 0),
    new THREE.Vector3(-half * 0.55, 4.45, 0),
    new THREE.Vector3(0, 4.75, 0),
    new THREE.Vector3(half * 0.55, 4.45, 0),
    new THREE.Vector3(half, 3.72, 0),
  ]);
  const archGeo = new THREE.TubeGeometry(archCurve, 24, 0.24, 10, false);
  const archMesh = new THREE.Mesh(archGeo, timberMat);
  archMesh.castShadow = true;
  root.add(archMesh);

  addPart(root, assets.geo.octa1, trimMat, [0, 5.15, 0], [0.42, 0.55, 0.32]);
  return root;
}

export function buildDuelPadMesh(
  padId: 'pad_1' | 'pad_2',
  padColor: string,
  halfSize: number,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const colorMat = getToyMaterial(padColor, { emissive: 0.62, roughness: 0.18, clearcoat: 0.85 });
  const stoneMat = getToyMaterial('#1E293B', { roughness: 0.48 });
  const floorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(padColor),
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Circular sculpted duel crest platform (fits seamlessly inside halfSize)
  const floor = new THREE.Mesh(assets.geo.disc1, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.setScalar(halfSize * 0.98);
  floor.position.set(0, 0.03, 0);
  root.add(floor);
  root.userData.floor = floor;

  addPart(root, assets.geo.cyl1, stoneMat, [0, 0.04, 0], [halfSize * 2.02, 0.08, halfSize * 2.02]);
  const outerRing = new THREE.Mesh(assets.geo.torus1, colorMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.09;
  outerRing.scale.set(halfSize * 1.98, halfSize * 1.98, 0.45);
  root.add(outerRing);

  const innerRing = new THREE.Mesh(assets.geo.ringThin, colorMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.095;
  innerRing.scale.setScalar(halfSize * 0.65);
  root.add(innerRing);

  // 4 Sculpted Runic Beacon Pillars framing the circle
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(a) * (halfSize * 0.98);
    const pz = Math.sin(a) * (halfSize * 0.98);
    addPart(root, assets.geo.cyl1, stoneMat, [px, 0.24, pz], [0.28, 0.48, 0.28]);
    addPart(root, assets.geo.octa1, colorMat, [px, 0.62, pz], [0.2, 0.26, 0.2]);
  }

  const hitProxy = new THREE.Mesh(
    assets.geo.cyl1,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.scale.set(halfSize * 2, 0.9, halfSize * 2);
  hitProxy.position.y = 0.45;
  hitProxy.userData.duelPadId = padId;
  root.add(hitProxy);
  root.userData.hitProxy = hitProxy;

  return root;
}

/**
 * Robloxian Voxel Sanctuary World Architectural Landmarks
 */
export function buildWatermillForge(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const plasterMat = getToyMaterial('#E7E5E4', { roughness: 0.6 });
  const roofMat = getToyMaterial('#78350F', { roughness: 0.72 });
  const metalMat = getToyMaterial('#475569', { metalness: 0.6, roughness: 0.3 });
  const glowMat = getToyMaterial('#F97316', { emissive: 0.75 });

  // Stone foundation & cottage walls
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.45, 0], [4.6, 0.9, 3.8]);
  addPart(root, assets.geo.brick1, plasterMat, [0, 1.9, 0], [4.2, 2.1, 3.4]);
  // Timber beams & peaked roof
  addPart(root, assets.geo.brick1, roofMat, [0, 3.35, 0], [4.8, 0.7, 4.0]);
  addPart(root, assets.geo.brick1, roofMat, [0, 3.9, 0], [3.6, 0.6, 3.2]);
  // Stone Chimney
  addPart(root, assets.geo.brick1, assets.mat.stone, [1.2, 4.4, -0.9], [0.8, 1.8, 0.8]);
  // Forge Hearth & Tool Rack Shed Wing
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [2.7, 1.1, 0.4], [1.8, 2.2, 2.4]);
  addPart(root, assets.geo.brick1, roofMat, [2.7, 2.4, 0.4], [2.1, 0.35, 2.7]);
  addPart(root, assets.geo.brick1, glowMat, [0, 1.0, 1.72], [0.85, 0.95, 0.16]);
  // Crates & Barrels
  addPart(root, assets.geo.brick1, assets.mat.wood, [-1.6, 0.45, 2.2], [0.85, 0.85, 0.85]);
  addPart(root, assets.geo.brick1, assets.mat.wood, [1.7, 0.4, 2.1], [0.75, 0.75, 0.75]);
  // Crossed Forge Swords Crest on Gable
  addPart(root, assets.geo.brick1, metalMat, [0, 3.3, 2.05], [0.16, 1.05, 0.12], [0, 0, 0.65]);
  addPart(root, assets.geo.brick1, metalMat, [0, 3.3, 2.05], [0.16, 1.05, 0.12], [0, 0, -0.65]);

  // Rotating Wooden Waterwheel on left flank
  const wheel = new THREE.Group();
  wheel.position.set(-2.55, 1.55, 0.3);
  addPart(wheel, assets.geo.torus1, assets.mat.darkWood, [0, 0, 0], [2.2, 2.2, 0.9], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(wheel, assets.geo.brick1, assets.mat.wood, [0, Math.cos(a) * 0.6, Math.sin(a) * 0.6], [0.35, 0.12, 1.25], [a, 0, 0]);
  }
  root.add(wheel);
  root.userData.waterwheel = wheel;
  return root;
}

export function buildDeckGazebo(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const roofMat = getToyMaterial('#92400E', { roughness: 0.68 });
  const leafTrim = getToyMaterial('#22C55E', { roughness: 0.4 });
  const cardMatA = getToyMaterial('#38BDF8', { emissive: 0.5 });
  const cardMatB = getToyMaterial('#F59E0B', { emissive: 0.5 });
  const cardMatC = getToyMaterial('#A855F7', { emissive: 0.5 });

  // Raised timber deck platform
  addPart(root, assets.geo.cyl1, assets.mat.wood, [0, 0.25, 0], [5.2, 0.5, 5.2]);
  addPart(root, assets.geo.cyl1, assets.mat.stone, [0, 0.08, 0], [5.6, 0.18, 5.6]);

  // 6 Gazebo Pillars
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * 2.15;
    const pz = Math.sin(a) * 2.15;
    addPart(root, assets.geo.brick1, assets.mat.darkWood, [px, 1.55, pz], [0.28, 2.3, 0.28]);
    addPart(root, assets.geo.brick1, leafTrim, [px, 2.45, pz], [0.46, 0.35, 0.46]);
  }

  // Two-tier pagoda / garden gazebo roof
  addPart(root, assets.geo.cone1, roofMat, [0, 3.25, 0], [5.4, 1.25, 5.4]);
  addPart(root, assets.geo.cone1, roofMat, [0, 4.1, 0], [3.1, 1.0, 3.1]);
  addPart(root, assets.geo.octa1, assets.mat.goldTrim, [0, 4.8, 0], [0.4, 0.55, 0.4]);

  // Floating Display Unit Cards inside Gazebo
  const cards = new THREE.Group();
  cards.position.set(0, 1.45, 0);
  addPart(cards, assets.geo.brick1, cardMatA, [-1.0, 0, 0.3], [0.62, 0.88, 0.08], [0, 0.3, 0]);
  addPart(cards, assets.geo.brick1, cardMatB, [0, 0.12, 0.45], [0.68, 0.94, 0.08]);
  addPart(cards, assets.geo.brick1, cardMatC, [1.0, 0, 0.3], [0.62, 0.88, 0.08], [0, -0.3, 0]);
  root.add(cards);
  root.userData.floatingCards = cards;
  return root;
}

export function buildMultiplayerPergola(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const vineMat = getToyMaterial('#22C55E', { roughness: 0.45 });
  const blossomMat = getToyMaterial('#F472B6', { emissive: 0.15 });
  const lampMat = getToyMaterial('#FDE047', { emissive: 0.85 });

  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.14, 0], [6.6, 0.28, 3.8]);
  for (const sx of [-2.7, 2.7]) {
    for (const sz of [-1.4, 1.4]) {
      addPart(root, assets.geo.brick1, assets.mat.darkWood, [sx, 1.65, sz], [0.34, 2.8, 0.34]);
    }
  }
  for (let i = -2.6; i <= 2.6; i += 1.3) {
    addPart(root, assets.geo.brick1, assets.mat.wood, [i, 3.1, 0], [0.28, 0.24, 3.6]);
    addPart(root, assets.geo.brick1, vineMat, [i, 3.32, 0], [0.65, 0.26, 3.5]);
  }
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 3.05, 1.4], [6.2, 0.28, 0.32]);
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 3.05, -1.4], [6.2, 0.28, 0.32]);
  addPart(root, assets.geo.brick1, blossomMat, [-1.5, 3.4, 1.3], [0.65, 0.28, 0.4]);
  addPart(root, assets.geo.brick1, blossomMat, [1.6, 3.4, 1.3], [0.65, 0.28, 0.4]);
  addPart(root, assets.geo.octa1, lampMat, [-1.8, 2.72, 1.3], [0.28, 0.32, 0.28]);
  addPart(root, assets.geo.octa1, lampMat, [1.8, 2.72, 1.3], [0.28, 0.32, 0.28]);
  return root;
}

export function buildCastleGatePortal(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const wallMat = getToyMaterial('#CBD5E1', { roughness: 0.55 });
  const trimStone = getToyMaterial('#64748B', { roughness: 0.6 });
  const portalOuterMat = getToyMaterial('#38BDF8', { emissive: 0.72, roughness: 0.15 });
  const portalCoreMat = getToyMaterial('#A855F7', { emissive: 0.88, roughness: 0.12 });
  const roofBlue = getToyMaterial('#1D4ED8', { roughness: 0.35 });

  // Flanking stone towers + castle wall archway
  for (const sx of [-2.4, 2.4]) {
    addPart(root, assets.geo.brick1, wallMat, [sx, 2.4, 0], [1.65, 4.8, 1.65]);
    addPart(root, assets.geo.brick1, trimStone, [sx, 4.9, 0], [1.95, 0.45, 1.95]);
    addPart(root, assets.geo.cone1, roofBlue, [sx, 5.85, 0], [1.75, 1.6, 1.75]);
    addPart(root, assets.geo.brick1, trimStone, [sx - 0.65, 5.28, 0.65], [0.35, 0.45, 0.35]);
    addPart(root, assets.geo.brick1, trimStone, [sx + 0.65, 5.28, 0.65], [0.35, 0.45, 0.35]);
  }
  addPart(root, assets.geo.brick1, wallMat, [0, 4.05, 0], [3.6, 1.35, 1.35]);
  for (let cx = -1.3; cx <= 1.3; cx += 0.85) {
    addPart(root, assets.geo.brick1, trimStone, [cx, 4.95, 0.45], [0.45, 0.5, 0.35]);
  }

  // Swirling Season 1 AI Portal Archway inside Gatehouse
  const portalRing = new THREE.Mesh(assets.geo.torus1, portalOuterMat);
  portalRing.position.set(0, 1.85, 0.15);
  portalRing.scale.set(2.3, 3.0, 1.3);
  root.add(portalRing);

  const portalCore = new THREE.Mesh(assets.geo.disc1, portalCoreMat);
  portalCore.position.set(0, 1.85, 0.15);
  portalCore.scale.set(1.05, 1.42, 1);
  root.add(portalCore);

  const crystal = new THREE.Mesh(assets.geo.octa1, portalOuterMat);
  crystal.position.set(0, 1.85, 0.28);
  crystal.scale.set(0.55, 0.9, 0.45);
  root.add(crystal);

  root.userData.portalRing = portalRing;
  root.userData.portalCore = crystal;
  return root;
}

export function buildBotanicalGreenhouse(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const frameMat = getToyMaterial('#064E3B', { roughness: 0.42 });
  const plantMat = getToyMaterial('#22C55E', { roughness: 0.35 });
  const flowerMat = getToyMaterial('#FACC15', { emissive: 0.25 });

  // Stone foundation & soil garden plot beds
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.35, 0], [5.8, 0.7, 4.2]);
  // Translucent Glass Conservatory Barrel Vault + Central Dome
  addPart(root, assets.geo.brick1, assets.mat.glassDome, [0, 1.85, 0], [5.2, 2.3, 3.6]);
  addPart(root, assets.geo.cyl1, assets.mat.glassDome, [0, 3.1, 0], [3.2, 1.3, 2.9]);
  // Ribbed dark green steel mullions
  for (const rx of [-2.55, -0.85, 0.85, 2.55]) {
    addPart(root, assets.geo.brick1, frameMat, [rx, 1.9, 0], [0.16, 2.45, 3.74]);
  }
  addPart(root, assets.geo.brick1, frameMat, [0, 3.78, 0], [3.3, 0.18, 0.22]);

  // Glowing plants & specimens visible inside the greenhouse!
  addPart(root, assets.geo.brick1, plantMat, [-1.3, 1.25, 0.3], [0.95, 1.1, 0.95]);
  addPart(root, assets.geo.brick1, plantMat, [1.2, 1.35, -0.2], [1.05, 1.3, 1.05]);
  addPart(root, assets.geo.octa1, flowerMat, [0, 1.6, 0.1], [0.65, 0.9, 0.65]);

  // Raised wooden planter boxes in front
  for (const px of [-1.8, 1.8]) {
    addPart(root, assets.geo.brick1, assets.mat.wood, [px, 0.28, 2.75], [2.1, 0.45, 1.1]);
    addPart(root, assets.geo.brick1, assets.mat.soil, [px, 0.48, 2.75], [1.9, 0.16, 0.9]);
    addPart(root, assets.geo.brick1, plantMat, [px - 0.5, 0.72, 2.75], [0.42, 0.38, 0.42]);
    addPart(root, assets.geo.brick1, flowerMat, [px + 0.45, 0.75, 2.75], [0.35, 0.42, 0.35]);
  }
  return root;
}

export function buildGoldenFountain(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const marbleMat = getToyMaterial('#E2E8F0', { roughness: 0.28, clearcoat: 0.6 });
  const waterMat = getToyMaterial('#38BDF8', { emissive: 0.42, roughness: 0.12, clearcoat: 0.95 });

  // Outer octagonal pool + golden trim
  addPart(root, assets.geo.cyl1, marbleMat, [0, 0.32, 0], [5.4, 0.64, 5.4]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 0.66, 0], [5.55, 0.14, 5.55]);
  addPart(root, assets.geo.cyl1, waterMat, [0, 0.56, 0], [4.75, 0.2, 4.75]);

  // Middle basin
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 1.25, 0], [1.1, 1.4, 1.1]);
  addPart(root, assets.geo.cyl1, marbleMat, [0, 1.85, 0], [3.1, 0.45, 3.1]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 2.1, 0], [3.22, 0.12, 3.22]);
  addPart(root, assets.geo.cyl1, waterMat, [0, 2.02, 0], [2.75, 0.16, 2.75]);

  // Upper basin + Nectar Spire
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 2.7, 0], [0.75, 1.2, 0.75]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 3.25, 0], [1.65, 0.36, 1.65]);
  addPart(root, assets.geo.octa1, getToyMaterial('#FDE047', { emissive: 0.85 }), [0, 4.05, 0], [0.65, 0.95, 0.65]);

  // Animated water jet sprays
  const jets = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addPart(jets, assets.geo.brick1, waterMat, [Math.cos(a) * 1.1, 2.45, Math.sin(a) * 1.1], [0.22, 0.85, 0.22]);
    addPart(jets, assets.geo.brick1, waterMat, [Math.cos(a) * 1.9, 1.25, Math.sin(a) * 1.9], [0.28, 1.15, 0.28]);
  }
  root.add(jets);
  root.userData.waterJets = jets;
  return root;
}

export function buildCherryBlossomTree(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const pinkA = getToyMaterial('#F472B6', { roughness: 0.35, clearcoat: 0.6 });
  const pinkB = getToyMaterial('#FBCFE8', { roughness: 0.32, clearcoat: 0.7 });
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 1.45, 0], [0.85, 2.9, 0.85]);
  addPart(root, assets.geo.brick1, pinkA, [0, 3.1, 0], [3.2, 1.3, 3.0]);
  addPart(root, assets.geo.brick1, pinkB, [-0.95, 3.7, 0.7], [1.9, 1.0, 1.8]);
  addPart(root, assets.geo.brick1, pinkB, [0.95, 3.6, -0.6], [1.9, 1.0, 1.8]);
  addPart(root, assets.geo.brick1, pinkA, [0, 4.35, 0], [1.85, 0.9, 1.85]);
  return root;
}

export function buildGiantSunflower(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const stemMat = getToyMaterial('#16A34A', { roughness: 0.45 });
  const petalMat = getToyMaterial('#FACC15', { emissive: 0.2, roughness: 0.28 });
  const centerMat = getToyMaterial('#78350F', { roughness: 0.6 });
  addPart(root, assets.geo.brick1, stemMat, [0, 1.1, 0], [0.22, 2.2, 0.22]);
  addPart(root, assets.geo.brick1, stemMat, [0.3, 0.9, 0], [0.48, 0.14, 0.28], [0, 0, 0.35]);
  addPart(root, assets.geo.brick1, petalMat, [0, 2.3, 0], [1.35, 1.35, 0.24]);
  addPart(root, assets.geo.brick1, centerMat, [0, 2.3, 0.14], [0.72, 0.72, 0.18]);
  return root;
}

export function buildWindmillTower(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const plaster = getToyMaterial('#F1F5F9', { roughness: 0.5 });
  const roof = getToyMaterial('#B91C1C', { roughness: 0.45 });
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.8, 0], [3.2, 1.6, 3.2]);
  addPart(root, assets.geo.brick1, plaster, [0, 3.2, 0], [2.6, 3.4, 2.6]);
  addPart(root, assets.geo.cone1, roof, [0, 5.65, 0], [3.2, 1.8, 3.2]);

  const blades = new THREE.Group();
  blades.position.set(0, 4.15, 1.48);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const arm = new THREE.Group();
    arm.rotation.z = a;
    addPart(arm, assets.geo.brick1, assets.mat.darkWood, [0, 1.45, 0], [0.22, 2.9, 0.12]);
    addPart(arm, assets.geo.brick1, plaster, [0.34, 1.75, 0.04], [0.64, 2.0, 0.06]);
    blades.add(arm);
  }
  root.add(blades);
  root.userData.blades = blades;
  return root;
}

export function buildVoxelVillager(
  shirtHex: string,
  hairHex: string,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const shirt = getToyMaterial(shirtHex, { roughness: 0.36 });
  const pants = getToyMaterial('#1E293B', { roughness: 0.52 });
  const hair = getToyMaterial(hairHex, { roughness: 0.46 });
  const skin = getToyMaterial('#FDE68A', { roughness: 0.38 });
  const lLeg = new THREE.Group();
  lLeg.position.set(-0.12, 0.42, 0);
  addPart(lLeg, assets.geo.capsule1, pants, [0, -0.2, 0], [0.1, 0.24, 0.1]);
  const rLeg = new THREE.Group();
  rLeg.position.set(0.12, 0.42, 0);
  addPart(rLeg, assets.geo.capsule1, pants, [0, -0.2, 0], [0.1, 0.24, 0.1]);
  root.add(lLeg, rLeg);
  addPart(root, assets.geo.cyl1, shirt, [0, 0.68, 0], [0.36, 0.54, 0.44]);
  addPart(root, assets.geo.sphere1, skin, [0, 1.16, 0], [0.22, 0.22, 0.21]);
  addPart(root, assets.geo.sphere1, hair, [0, 1.29, -0.02], [0.24, 0.12, 0.23]);
  root.userData.leftLeg = lLeg;
  root.userData.rightLeg = rLeg;
  return root;
}

export function buildShadowyBugSwarmMesh(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const shellMat = getToyMaterial('#1E1B4B', { emissive: 0.22, roughness: 0.3 });
  const eyeMat = getToyMaterial('#F43F5E', { emissive: 0.9 });
  const positions: [number, number, number, number][] = [
    [-2.4, 0.45, 0.6, 1.1],
    [-0.9, 0.5, -0.4, 1.35],
    [0.8, 0.45, 0.5, 1.2],
    [2.3, 0.45, -0.3, 1.05],
    [0, 1.65, 0.3, 0.95],
    [-1.6, 1.9, -0.6, 0.85],
  ];
  for (const [bx, by, bz, sc] of positions) {
    const bug = new THREE.Group();
    bug.position.set(bx, by, bz);
    bug.scale.setScalar(sc);
    addPart(bug, assets.geo.brick1, shellMat, [0, 0, 0], [0.75, 0.45, 0.9]);
    addPart(bug, assets.geo.brick1, eyeMat, [-0.18, 0.08, 0.46], [0.12, 0.12, 0.06]);
    addPart(bug, assets.geo.brick1, eyeMat, [0.18, 0.08, 0.46], [0.12, 0.12, 0.06]);
    root.add(bug);
  }
  return root;
}

