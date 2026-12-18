import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function createEnvironmentTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  return rt.texture;
}

export interface SharedThreeAssets {
  geo: {
    brick1: RoundedBoxGeometry;
    box1: THREE.BoxGeometry;
    stud1: THREE.CylinderGeometry;
    sphere1: THREE.SphereGeometry;
    cyl1: THREE.CylinderGeometry;
    cone1: THREE.ConeGeometry;
    torus1: THREE.TorusGeometry;
    octa1: THREE.OctahedronGeometry;
    icosa1: THREE.IcosahedronGeometry;
    capsule1: THREE.CapsuleGeometry;
    ringThin: THREE.RingGeometry;
    disc1: THREE.CircleGeometry;
    beamCyl: THREE.CylinderGeometry;
  };
  mat: {
    turfMeadow: THREE.MeshPhysicalMaterial;
    turfCavern: THREE.MeshPhysicalMaterial;
    turfForge: THREE.MeshPhysicalMaterial;
    turfFrost: THREE.MeshPhysicalMaterial;
    turfAstral: THREE.MeshPhysicalMaterial;
    pathMeadow: THREE.MeshStandardMaterial;
    pathCavern: THREE.MeshStandardMaterial;
    pathForge: THREE.MeshStandardMaterial;
    pathFrost: THREE.MeshStandardMaterial;
    pathAstral: THREE.MeshStandardMaterial;
    cliffMeadow: THREE.MeshStandardMaterial;
    cliffCavern: THREE.MeshStandardMaterial;
    cliffForge: THREE.MeshStandardMaterial;
    cliffFrost: THREE.MeshStandardMaterial;
    cliffAstral: THREE.MeshStandardMaterial;
    wood: THREE.MeshStandardMaterial;
    darkWood: THREE.MeshStandardMaterial;
    soil: THREE.MeshStandardMaterial;
    stone: THREE.MeshStandardMaterial;
    whiteFence: THREE.MeshPhysicalMaterial;
    goldTrim: THREE.MeshStandardMaterial;
    crystalTrim: THREE.MeshPhysicalMaterial;
    magmaTrim: THREE.MeshStandardMaterial;
    frostTrim: THREE.MeshPhysicalMaterial;
    astralTrim: THREE.MeshStandardMaterial;
    p1BaseRing: THREE.MeshBasicMaterial;
    p2BaseRing: THREE.MeshBasicMaterial;
    p3BaseRing: THREE.MeshBasicMaterial;
    shadowDisc: THREE.MeshBasicMaterial;
    wingTranslucent: THREE.MeshPhysicalMaterial;
    glassDome: THREE.MeshPhysicalMaterial;
    validRing: THREE.MeshBasicMaterial;
    invalidRing: THREE.MeshBasicMaterial;
    rangeFill: THREE.MeshBasicMaterial;
    rangeBorder: THREE.MeshBasicMaterial;
    fertileGlow: THREE.MeshBasicMaterial;
    supportAuraGlow: THREE.MeshBasicMaterial;
    sonarRing: THREE.MeshBasicMaterial;
    outlineInk: THREE.MeshBasicMaterial;
  };
  dispose: () => void;
}

function makeSmoothBiomeTurfTexture(
  baseHex: string,
  stripeHex: string,
  patchHexA: string,
  patchHexB: string,
  veinRgba: string,
  gridRgba: string,
  style: 'meadow' | 'cavern' | 'forge' | 'frost' | 'astral'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Smooth broad directional tonal bands (subtle mown lawn / stone strata / ice drift)
  if (style === 'meadow') {
    const stripeW = 64;
    for (let x = 0; x < 512; x += stripeW * 2) {
      ctx.fillStyle = stripeHex;
      ctx.fillRect(x, 0, stripeW, 512);
    }
    // Delicate diagonal brush grass grain (no dots/circles!)
    ctx.strokeStyle = patchHexA;
    ctx.lineWidth = 2;
    for (let i = 0; i < 240; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 193) % 512;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 5, gy - 11);
      ctx.stroke();
    }
    ctx.strokeStyle = patchHexB;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 160; i++) {
      const gx = (i * 149 + 21) % 512;
      const gy = (i * 71 + 13) % 512;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 4, gy - 9);
      ctx.stroke();
    }
  } else if (style === 'cavern' || style === 'forge' || style === 'astral') {
    // Smooth wide architectural stone slabs with subtle tonal variation and clean hairline seams
    const tile = style === 'astral' ? 128 : 128;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const hash = ((x * 7 + y * 13) / tile) % 3;
        ctx.fillStyle = hash < 1 ? stripeHex : hash < 2 ? patchHexA : baseHex;
        ctx.fillRect(x, y, tile, tile);
        // Inner soft beveled light sheen
        ctx.fillStyle = patchHexB;
        ctx.fillRect(x + 4, y + 4, tile - 8, 6);
        ctx.strokeStyle = gridRgba;
        ctx.lineWidth = style === 'forge' ? 3 : 2;
        ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    // Delicate diagonal vein / mineral fracture lines
    ctx.strokeStyle = veinRgba;
    ctx.lineWidth = style === 'forge' ? 2.2 : 1.6;
    for (let i = 0; i < 10; i++) {
      const sx = (i * 83) % 512;
      const sy = (i * 137) % 512;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo((sx + 58) % 512, (sy + 26) % 512);
      ctx.lineTo((sx + 104) % 512, (sy + 14) % 512);
      ctx.stroke();
    }
    if (style === 'astral') {
      // Refined celestial diamond lattice
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 1.4;
      for (let y = 0; y < 512; y += 128) {
        for (let x = 0; x < 512; x += 128) {
          ctx.beginPath();
          ctx.moveTo(x + 64, y + 14);
          ctx.lineTo(x + 114, y + 64);
          ctx.lineTo(x + 64, y + 114);
          ctx.lineTo(x + 14, y + 64);
          ctx.closePath();
          ctx.stroke();
        }
      }
    }
  } else {
    // Frost: silky wind-swept glacier drifts with smooth diagonal sheen streaks
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.5, stripeHex);
    grad.addColorStop(1, baseHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = patchHexA;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(0, i * 88);
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.quadraticCurveTo(180, -14, 340, 20);
      ctx.quadraticCurveTo(440, 40, 512, 12);
      ctx.lineTo(512, 42);
      ctx.quadraticCurveTo(360, 58, 190, 28);
      ctx.quadraticCurveTo(80, 14, 0, 38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = veinRgba;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const sx = (i * 113) % 512;
      const sy = (i * 67) % 512;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 68, sy - 22);
      ctx.stroke();
    }
  }

  // Soft seamless subtle edge blend
  ctx.strokeStyle = gridRgba;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 511, 511);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmoothBiomePathTexture(
  stoneA: string,
  stoneB: string,
  mortarHex: string,
  curbHex: string,
  inlayRgba: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 512, 512);

  // Smooth long carved flagstones (zero circles or studs!)
  const rows = 4;
  const rowH = 512 / rows;
  const slabW = 256;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (slabW / 2);
    for (let x = -slabW; x < 512 + slabW; x += slabW) {
      const isAlt = (r + Math.floor(x / slabW)) % 2 === 0;
      const gx = x + offset + 4;
      const gy = r * rowH + 4;
      const gw = slabW - 8;
      const gh = rowH - 8;
      const g = ctx.createLinearGradient(gx, gy, gx, gy + gh);
      g.addColorStop(0, isAlt ? stoneA : stoneB);
      g.addColorStop(1, isAlt ? stoneB : stoneA);
      ctx.fillStyle = g;
      ctx.fillRect(gx, gy, gw, gh);
      // Soft top highlight edge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(gx, gy, gw, 5);
    }
  }

  // Sleek flanking carved curbs + subtle center directional inlay stripe
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 490, 512, 22);
  ctx.fillStyle = inlayRgba;
  ctx.fillRect(0, 248, 512, 16);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedThreeAssets(
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): SharedThreeAssets {
  // Smooth, flat, painterly, dot-free textures for all 5 diverse biomes
  const meadowTex = makeSmoothBiomeTurfTexture(
    '#2FA84F',
    '#299646',
    'rgba(110, 231, 140, 0.22)',
    'rgba(22, 101, 52, 0.16)',
    'rgba(134, 239, 172, 0.18)',
    'rgba(20, 83, 45, 0.10)',
    'meadow'
  );
  const cavernTex = makeSmoothBiomeTurfTexture(
    '#1F2B3D',
    '#1A2434',
    '#243347',
    'rgba(45, 212, 191, 0.08)',
    'rgba(45, 212, 191, 0.30)',
    'rgba(15, 23, 42, 0.55)',
    'cavern'
  );
  const forgeTex = makeSmoothBiomeTurfTexture(
    '#2C2523',
    '#251F1E',
    '#342B28',
    'rgba(251, 146, 60, 0.08)',
    'rgba(234, 88, 12, 0.42)',
    'rgba(124, 45, 18, 0.42)',
    'forge'
  );
  const frostTex = makeSmoothBiomeTurfTexture(
    '#8CC4DF',
    '#7EB6D4',
    'rgba(224, 242, 254, 0.36)',
    'rgba(56, 189, 248, 0.20)',
    'rgba(240, 249, 255, 0.45)',
    'rgba(12, 74, 110, 0.10)',
    'frost'
  );
  const astralTex = makeSmoothBiomeTurfTexture(
    '#2E1C52',
    '#281848',
    '#35215E',
    'rgba(232, 121, 249, 0.10)',
    'rgba(192, 132, 252, 0.32)',
    'rgba(250, 204, 21, 0.16)',
    'astral'
  );
  meadowTex.anisotropy = maxAnisotropy;
  cavernTex.anisotropy = maxAnisotropy;
  forgeTex.anisotropy = maxAnisotropy;
  frostTex.anisotropy = maxAnisotropy;
  astralTex.anisotropy = maxAnisotropy;

  const pathMeadowTex = makeSmoothBiomePathTexture('#D6B992', '#C9A87E', '#8C6B43', '#E7D8BE', 'rgba(255, 247, 224, 0.32)');
  const pathCavernTex = makeSmoothBiomePathTexture('#3A4A5E', '#303F52', '#172230', '#2DD4BF', 'rgba(45, 212, 191, 0.26)');
  const pathForgeTex = makeSmoothBiomePathTexture('#574B46', '#4A403C', '#291D1A', '#C2410C', 'rgba(251, 146, 60, 0.30)');
  const pathFrostTex = makeSmoothBiomePathTexture('#3B8CB8', '#3179A2', '#144B6E', '#E0F2FE', 'rgba(224, 242, 254, 0.38)');
  const pathAstralTex = makeSmoothBiomePathTexture('#5E3BA6', '#502F92', '#26144A', '#FACC15', 'rgba(250, 204, 21, 0.32)');
  pathMeadowTex.anisotropy = maxAnisotropy;
  pathCavernTex.anisotropy = maxAnisotropy;
  pathForgeTex.anisotropy = maxAnisotropy;
  pathFrostTex.anisotropy = maxAnisotropy;
  pathAstralTex.anisotropy = maxAnisotropy;

  const geo = {
    brick1: new RoundedBoxGeometry(1, 1, 1, 2, 0.08),
    box1: new THREE.BoxGeometry(1, 1, 1),
    stud1: new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12),
    sphere1: new THREE.SphereGeometry(0.5, 16, 14),
    cyl1: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
    cone1: new THREE.ConeGeometry(0.5, 1, 12),
    torus1: new THREE.TorusGeometry(0.5, 0.13, 10, 26),
    octa1: new THREE.OctahedronGeometry(0.5, 0),
    icosa1: new THREE.IcosahedronGeometry(0.5, 0),
    capsule1: new THREE.CapsuleGeometry(0.3, 0.6, 6, 10),
    ringThin: new THREE.RingGeometry(0.84, 1.0, 32),
    disc1: new THREE.CircleGeometry(1, 32),
    beamCyl: (() => {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, false);
      g.rotateX(Math.PI / 2);
      return g;
    })(),
  };

  const mat = {
    turfMeadow: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: meadowTex,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0,
    }),
    turfCavern: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: cavernTex,
      roughness: 0.58,
      metalness: 0.08,
      clearcoat: isSoftwareGl ? 0 : 0.22,
      clearcoatRoughness: 0.42,
    }),
    turfForge: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: forgeTex,
      roughness: 0.72,
      metalness: 0.12,
      clearcoat: 0,
    }),
    turfFrost: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: frostTex,
      roughness: 0.52,
      metalness: 0.06,
      clearcoat: isSoftwareGl ? 0 : 0.35,
      clearcoatRoughness: 0.3,
    }),
    turfAstral: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: astralTex,
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: isSoftwareGl ? 0 : 0.42,
      clearcoatRoughness: 0.24,
    }),
    pathMeadow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathMeadowTex,
      roughness: 0.82,
      metalness: 0.02,
    }),
    pathCavern: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathCavernTex,
      roughness: 0.52,
      metalness: 0.14,
    }),
    pathForge: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathForgeTex,
      roughness: 0.62,
      metalness: 0.2,
    }),
    pathFrost: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathFrostTex,
      roughness: 0.36,
      metalness: 0.16,
    }),
    pathAstral: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathAstralTex,
      roughness: 0.38,
      metalness: 0.26,
    }),
    cliffMeadow: new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.78, metalness: 0.04 }),
    cliffCavern: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.18 }),
    cliffForge: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.68, metalness: 0.22 }),
    cliffFrost: new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.45, metalness: 0.18 }),
    cliffAstral: new THREE.MeshStandardMaterial({ color: 0x2e1065, roughness: 0.5, metalness: 0.25 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.76, metalness: 0.04 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.82, metalness: 0.05 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.88, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.52, metalness: 0.15 }),
    whiteFence: new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: isSoftwareGl ? 0 : 0.75,
      clearcoatRoughness: 0.12,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.85,
    }),
    crystalTrim: new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: isSoftwareGl ? 0 : 1.0,
    }),
    magmaTrim: new THREE.MeshStandardMaterial({
      color: 0xea7a3a,
      emissive: 0xc2410c,
      emissiveIntensity: 0.36,
      roughness: 0.36,
      metalness: 0.14,
    }),
    frostTrim: new THREE.MeshPhysicalMaterial({
      color: 0x93d5f5,
      emissive: 0x0284c7,
      emissiveIntensity: 0.32,
      roughness: 0.3,
      metalness: 0.14,
      clearcoat: isSoftwareGl ? 0 : 0.4,
    }),
    astralTrim: new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0x9333ea,
      emissiveIntensity: 0.5,
      roughness: 0.24,
      metalness: 0.4,
    }),
    p1BaseRing: new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }),
    p2BaseRing: new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.DoubleSide }),
    p3BaseRing: new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    shadowDisc: new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    wingTranslucent: new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
      clearcoat: isSoftwareGl ? 0 : 0.8,
      side: THREE.DoubleSide,
    }),
    glassDome: new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.44,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: isSoftwareGl ? 0 : 1.0,
      depthWrite: false,
    }),
    validRing: new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    invalidRing: new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeFill: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeBorder: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    fertileGlow: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    supportAuraGlow: new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    sonarRing: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    outlineInk: new THREE.MeshBasicMaterial({
      color: 0x090d16,
      side: THREE.BackSide,
    }),
  };

  const dispose = () => {
    meadowTex.dispose();
    cavernTex.dispose();
    forgeTex.dispose();
    frostTex.dispose();
    astralTex.dispose();
    pathMeadowTex.dispose();
    pathCavernTex.dispose();
    pathForgeTex.dispose();
    pathFrostTex.dispose();
    pathAstralTex.dispose();
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
  };

  return { geo, mat, dispose };
}
