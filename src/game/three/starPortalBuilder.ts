import * as THREE from 'three';
import { getToyMaterial } from './models';
import { SharedThreeAssets } from './materials';

export interface StarRingPortalOptions {
  scale?: number;
  isSoftwareGl?: boolean;
  accentHex?: string;
  secondaryHex?: string;
}

export interface StarRingPortalHandle {
  group: THREE.Group;
  vortexMat: THREE.ShaderMaterial;
  rings: THREE.Mesh[];
  starMotes: THREE.Points | null;
  update: (elapsed: number, dt: number, boost: number) => void;
  dispose: () => void;
}

const PORTAL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBoost;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uCoreColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float t = uTime * (0.48 + uBoost * 0.55);

    // Swirling logarithmic galaxy arms
    float swirl = angle + (1.0 - r) * 3.8 - t * 1.15;
    vec2 sp = vec2(cos(swirl), sin(swirl)) * (r * 3.2);
    float neb1 = fbm(sp + vec2(t * 0.14, -t * 0.11));
    float neb2 = fbm(sp * 1.8 - vec2(t * 0.22, t * 0.18));

    float arms = 0.5 + 0.5 * sin(swirl * 3.0 + neb1 * 4.2);
    float core = exp(-r * r * 5.8);
    float rim = smoothstep(0.68, 0.99, r);

    // Deep cosmic indigo -> swirling nebula teal/violet -> radiant white-gold core
    vec3 deepSpace = vec3(0.03, 0.04, 0.14);
    vec3 col = mix(deepSpace, uColorA, smoothstep(0.25, 0.85, neb1) * (0.75 + 0.35 * arms));
    col = mix(col, uColorB, smoothstep(0.35, 0.92, neb2) * arms * (1.0 - rim * 0.4));
    col += uCoreColor * core * (1.15 + 0.5 * uBoost);

    // Crisp parallax star speckles inside the galaxy disk
    float starGrid = hash21(floor((p * 18.0) + vec2(sin(t * 0.1) * 1.4, cos(t * 0.12) * 1.4)));
    float starSpark = pow(smoothstep(0.968, 0.999, starGrid), 2.0) * (1.0 - rim * 0.6);
    float twinkle = 0.6 + 0.4 * sin(uTime * 5.0 + starGrid * 90.0);
    col += vec3(1.0, 0.96, 0.84) * starSpark * twinkle * 1.65;

    // Luminous inner horizon ring glow
    float edgeGlow = smoothstep(0.76, 0.95, r) * (1.0 - smoothstep(0.96, 1.0, r));
    col += mix(uColorA, uCoreColor, 0.55) * edgeGlow * (1.25 + uBoost * 0.9);

    float alpha = smoothstep(1.0, 0.84, r) * (0.86 + 0.14 * core + uBoost * 0.1);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

export function buildStarRingPortal(
  assets: SharedThreeAssets,
  options: StarRingPortalOptions = {}
): StarRingPortalHandle {
  const scale = options.scale ?? 1.0;
  const isSoftwareGl = options.isSoftwareGl ?? false;
  const accentHex = options.accentHex ?? '#38BDF8';
  const secondaryHex = options.secondaryHex ?? '#A855F7';

  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const marbleMat = getToyMaterial('#F8FAFC', { roughness: 0.34, clearcoat: 0.35 });
  const obsidianMat = getToyMaterial('#1E293B', { roughness: 0.28, metalness: 0.35 });
  const goldMat = assets.mat.goldTrim;
  const runeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.2,
    })
  );
  const violetRuneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(secondaryHex),
      emissive: new THREE.Color(secondaryHex),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.2,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#F5D07B'),
      emissive: new THREE.Color('#B45309'),
      emissiveIntensity: 0.22,
      metalness: 0.88,
      roughness: 0.22,
    })
  );

  // 1. Grand Stepped Obsidian & Marble Dais
  const daisBase = new THREE.Mesh(assets.geo.cyl1, obsidianMat);
  daisBase.scale.set(5.4, 0.38, 2.4);
  daisBase.position.set(0, 0.19, 0);
  daisBase.receiveShadow = true;

  const daisMid = new THREE.Mesh(assets.geo.cyl1, marbleMat);
  daisMid.scale.set(4.5, 0.28, 1.9);
  daisMid.position.set(0, 0.48, 0);
  daisMid.receiveShadow = true;

  const daisTrim = new THREE.Mesh(assets.geo.brick1, goldMat);
  daisTrim.scale.set(8.8, 0.14, 2.35);
  daisTrim.position.set(0, 0.62, 0);

  // Front inviting stair treads facing North (-Z)
  for (let i = 0; i < 3; i++) {
    const tread = new THREE.Mesh(assets.geo.brick1, marbleMat);
    tread.scale.set(5.2 - i * 0.45, 0.18, 0.85);
    tread.position.set(0, 0.09 + i * 0.18, -1.95 + i * 0.52);
    tread.receiveShadow = true;
    group.add(tread);
  }
  group.add(daisBase, daisMid, daisTrim);

  // 2. Twin Carved Bastion Pylons with Runestone Ribs & Star Finials
  for (const sx of [-1, 1]) {
    const pylon = new THREE.Group();
    pylon.position.set(sx * 3.85, 0.6, 0);

    const plinth = new THREE.Mesh(assets.geo.brick1, obsidianMat);
    plinth.scale.set(1.55, 1.25, 1.65);
    plinth.position.y = 0.62;
    plinth.castShadow = true;

    const shaft = new THREE.Mesh(assets.geo.brick1, marbleMat);
    shaft.scale.set(1.08, 6.2, 1.15);
    shaft.position.set(0, 4.15, 0);
    shaft.castShadow = true;

    // Angled inner buttress hugging the star rings
    const wing = new THREE.Mesh(assets.geo.brick1, obsidianMat);
    wing.scale.set(0.72, 4.8, 0.86);
    wing.position.set(sx * 0.72, 3.3, 0);
    wing.rotation.z = sx * -0.18;

    // Glowing runestone vertical ribs facing both directions
    for (const fz of [-0.62, 0.62]) {
      const rib = new THREE.Mesh(assets.geo.brick1, sx < 0 ? runeMat : violetRuneMat);
      rib.scale.set(0.22, 4.7, 0.14);
      rib.position.set(0, 4.0, fz);
      pylon.add(rib);
    }

    // Brass capital collar + soaring crystal spire
    const collar = new THREE.Mesh(assets.geo.brick1, brassMat);
    collar.scale.set(1.42, 0.34, 1.48);
    collar.position.set(0, 7.35, 0);

    const finial = new THREE.Mesh(assets.geo.octa1, sx < 0 ? runeMat : violetRuneMat);
    finial.scale.set(0.45, 0.92, 0.45);
    finial.position.set(0, 8.2, 0);

    const finialHalo = new THREE.Mesh(assets.geo.torus1, brassMat);
    finialHalo.rotation.x = Math.PI / 2;
    finialHalo.scale.setScalar(0.58);
    finialHalo.position.set(0, 7.95, 0);

    pylon.add(plinth, shaft, wing, collar, finial, finialHalo);
    group.add(pylon);
  }

  // Overarching Crown Keystone connecting both pylons
  const archSpan = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(4.05, 0.38, 12, 40, Math.PI)),
    marbleMat
  );
  archSpan.position.set(0, 4.8, 0);
  archSpan.castShadow = true;
  group.add(archSpan);

  const archGoldTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(4.42, 0.14, 10, 40, Math.PI)),
    brassMat
  );
  archGoldTrim.position.set(0, 4.8, 0);
  group.add(archGoldTrim);

  const crownStar = new THREE.Mesh(assets.geo.octa1, runeMat);
  crownStar.scale.set(0.58, 1.12, 0.58);
  crownStar.position.set(0, 9.6, 0);
  const crownHalo = new THREE.Mesh(assets.geo.torus1, brassMat);
  crownHalo.rotation.x = Math.PI / 2.2;
  crownHalo.scale.setScalar(0.92);
  crownHalo.position.set(0, 9.48, 0);
  group.add(crownStar, crownHalo);

  // 3. Swirling GLSL Galaxy Vortex Core (Double-Sided!)
  const vortexMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: PORTAL_VERTEX_SHADER,
      fragmentShader: PORTAL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 0 },
        uColorA: { value: new THREE.Color(accentHex) },
        uColorB: { value: new THREE.Color(secondaryHex) },
        uCoreColor: { value: new THREE.Color('#FEF08A') },
      },
    })
  );
  const vortexDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(3.25, isSoftwareGl ? 24 : 48)),
    vortexMat
  );
  vortexDisc.position.set(0, 4.2, 0);
  group.add(vortexDisc);

  // 4. Three Counter-Rotating Brushed-Brass Star-Rings with Beacon Gems
  const rings: THREE.Mesh[] = [];
  const ringConfigs = [
    { r: 3.45, tube: 0.16, mat: brassMat, gems: 8 },
    { r: 3.78, tube: 0.11, mat: runeMat, gems: 6 },
    { r: 4.18, tube: 0.085, mat: violetRuneMat, gems: 10 },
  ];
  for (let i = 0; i < ringConfigs.length; i++) {
    const cfg = ringConfigs[i];
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(cfg.r, cfg.tube, isSoftwareGl ? 8 : 12, isSoftwareGl ? 32 : 56)),
      cfg.mat
    );
    ring.position.set(0, 4.2, 0);
    for (let gi = 0; gi < cfg.gems; gi++) {
      const a = (gi / cfg.gems) * Math.PI * 2;
      const gem = new THREE.Mesh(
        assets.geo.octa1,
        gi % 2 === 0 ? runeMat : goldMat
      );
      gem.scale.setScalar(i === 0 ? 0.24 : 0.17);
      gem.position.set(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0);
      ring.add(gem);
    }
    group.add(ring);
    rings.push(ring);
  }

  // 5. Levitating Carved Stone Fragments orbiting the arch
  const shards: { mesh: THREE.Mesh; baseAngle: number; radius: number; baseY: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const sh = new THREE.Mesh(assets.geo.brick1, i % 2 === 0 ? marbleMat : obsidianMat);
    const sz = 0.28 + (i % 3) * 0.12;
    sh.scale.set(sz, sz * 1.45, sz * 0.9);
    const baseAngle = (i / 6) * Math.PI * 2;
    const radius = 4.95 + (i % 2) * 0.55;
    const baseY = 2.6 + (i % 3) * 1.9;
    sh.position.set(Math.cos(baseAngle) * radius, baseY, Math.sin(baseAngle) * 1.35);
    group.add(sh);
    shards.push({ mesh: sh, baseAngle, radius, baseY, speed: 0.25 + (i % 3) * 0.08, phase: i * 1.2 });
  }

  // 6. Floating Starlight Motes bursting gently around the portal horizon
  let starMotes: THREE.Points | null = null;
  const moteCount = isSoftwareGl ? 36 : 90;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds: { ang: number; rad: number; y: number; spd: number }[] = [];
  for (let i = 0; i < moteCount; i++) {
    const ang = (i / moteCount) * Math.PI * 2;
    const rad = 1.6 + ((i * 3.17) % 3.1);
    const y = 1.1 + ((i * 1.73) % 6.8);
    motePos[i * 3] = Math.cos(ang) * rad;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = Math.sin(ang) * 1.8 - 0.5;
    moteSeeds.push({ ang, rad, y, spd: 0.35 + (i % 5) * 0.12 });
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.22 * scale,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  starMotes = new THREE.Points(moteGeo, moteMat);
  group.add(starMotes);

  // Subtle floor portal pool glow ring in front of the arch
  const floorGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const floorGlow = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.4, 3.6, 36)), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, 0.08, -1.65);
  group.add(floorGlow);

  let smoothBoost = 0;

  return {
    group,
    vortexMat,
    rings,
    starMotes,
    update(elapsed: number, dt: number, boost: number) {
      smoothBoost = THREE.MathUtils.damp(smoothBoost, boost, 5.5, dt);
      vortexMat.uniforms.uTime.value = elapsed;
      vortexMat.uniforms.uBoost.value = smoothBoost;

      // Primary vertical rings counter-rotate cleanly around portal axis
      if (rings[0]) {
        rings[0].rotation.z = elapsed * (0.42 + smoothBoost * 0.7);
      }
      if (rings[1]) {
        rings[1].rotation.z = -elapsed * (0.68 + smoothBoost * 1.1);
        rings[1].rotation.x = Math.sin(elapsed * 0.55) * 0.24;
      }
      if (rings[2]) {
        rings[2].rotation.z = elapsed * (0.31 + smoothBoost * 0.8);
        rings[2].rotation.y = Math.cos(elapsed * 0.42) * 0.28;
      }

      crownStar.rotation.y = elapsed * 1.6;
      crownStar.position.y = 9.6 + Math.sin(elapsed * 2.2) * 0.16;
      crownHalo.rotation.z = -elapsed * 1.1;

      floorGlowMat.opacity = 0.22 + smoothBoost * 0.32 + Math.sin(elapsed * 2.8) * 0.06;

      for (const s of shards) {
        const a = s.baseAngle + elapsed * s.speed;
        s.mesh.position.set(
          Math.cos(a) * s.radius,
          s.baseY + Math.sin(elapsed * 1.5 + s.phase) * 0.28,
          Math.sin(a) * 1.35
        );
        s.mesh.rotation.y = elapsed * 0.9 + s.phase;
        s.mesh.rotation.x = Math.sin(elapsed * 0.7 + s.phase) * 0.35;
      }

      if (starMotes) {
        const attr = starMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < moteSeeds.length; i++) {
          const sd = moteSeeds[i];
          const a = sd.ang + elapsed * sd.spd * (0.55 + smoothBoost);
          attr.setXYZ(
            i,
            Math.cos(a) * sd.rad,
            sd.y + Math.sin(elapsed * 2.0 + i) * 0.32,
            Math.sin(a * 1.3) * 1.75 - 0.35
          );
        }
        attr.needsUpdate = true;
        moteMat.opacity = 0.72 + smoothBoost * 0.28;
      }
    },
    dispose() {
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
    },
  };
}
