import { GachaBanner, HeroId } from '../types/game';
import { WorldCollider } from './three/spatialPhysics';

export type SanctuaryShrineId = 'units' | 'traits' | 'pets' | 'heroes';

export interface SanctuaryShrineDef {
  id: SanctuaryShrineId;
  npcId: string;
  npcName: string;
  npcRole: string;
  shrineTitle: string;
  shortLabel: string;
  accentHex: string;
  bodyColor: string;
  trimColor: string;
  shrineX: number;
  shrineZ: number;
  npcX: number;
  npcZ: number;
  npcYaw: number;
  terraceY: number;
  warpX: number;
  warpZ: number;
  warpYaw: number;
  interactRadius: number;
  greeting: string;
  dialogueSteps: {
    speaker: string;
    role: string;
    text: string;
    durationMs: number;
  }[];
  banner?: GachaBanner;
}

/** Floating Sky-Island Citadel islands & connecting sky-bridges */
export const CITADEL_ISLANDS = {
  center: { x: 0, z: 0, radius: 14.6, y: 0 },
  west: { x: -23.0, z: 0, radius: 8.6, y: 0 },
  east: { x: 23.0, z: 0, radius: 8.6, y: 0 },
  north: { x: 0, z: -24.2, radius: 9.6, y: 1.0 },
  southGate: { x: 0, z: 22.8, radius: 5.8, y: 0 },
} as const;

export const SANCTUARY_PORTAL_POS = { x: 0, z: 23.2 };
export const SANCTUARY_SPAWN_POS = { x: 0, z: 12.6, yaw: Math.PI };

export const SANCTUARY_SHRINES: SanctuaryShrineDef[] = [
  {
    id: 'units',
    npcId: 'sanctuary_pip',
    npcName: 'Pip Seedweaver',
    npcRole: 'Unit Seed Keeper',
    shrineTitle: 'Unit Summon Spire',
    shortLabel: 'Units',
    accentHex: '#22C55E',
    bodyColor: '#059669',
    trimColor: '#FDE047',
    shrineX: 0,
    shrineZ: 0,
    npcX: 3.1,
    npcZ: 3.6,
    npcYaw: -0.58,
    terraceY: 0,
    warpX: 0,
    warpZ: 6.4,
    warpYaw: Math.PI,
    interactRadius: 5.8,
    banner: 'units',
    greeting: 'Welcome to the heart of the Citadel! Every defender and summoner awakens inside this spire.',
    dialogueSteps: [
      {
        speaker: 'Pip Seedweaver',
        role: 'Unit Seed Keeper',
        text: 'Welcome to the Floating Sky-Island Citadel! Right here in the center stands the Unit Summon Spire—home to every Burn, Weak, Slow, and Summoner unit.',
        durationMs: 4300,
      },
      {
        speaker: 'Pip Seedweaver',
        role: 'Unit Seed Keeper',
        text: 'Cross the West bridge for Root Traits, the East bridge for all twelve Elemental Pet Eggs, or ascend the North stairs to meet your Heroes!',
        durationMs: 4200,
      },
    ],
  },
  {
    id: 'traits',
    npcId: 'sanctuary_orin',
    npcName: 'Rune-Keeper Orin',
    npcRole: 'Ancient Root Scholar',
    shrineTitle: 'Trait Observatory',
    shortLabel: 'Traits',
    accentHex: '#A855F7',
    bodyColor: '#6D28D9',
    trimColor: '#38BDF8',
    shrineX: -23.0,
    shrineZ: 0,
    npcX: -19.8,
    npcZ: 3.0,
    npcYaw: 0.72,
    terraceY: 0,
    warpX: -17.6,
    warpZ: 0.0,
    warpYaw: -Math.PI / 2,
    interactRadius: 5.2,
    banner: 'traits',
    greeting: 'The western sky-observatory reads the starlight in every root. Bind a Trait to power up your squad!',
    dialogueSteps: [
      {
        speaker: 'Rune-Keeper Orin',
        role: 'Ancient Root Scholar',
        text: 'Up here among the clouds, Root Traits resonate with crystal clarity—boosting attack speed, crit chance, splash radius, and Dew income.',
        durationMs: 4300,
      },
      {
        speaker: 'Rune-Keeper Orin',
        role: 'Ancient Root Scholar',
        text: 'Duplicates star up your Trait all the way to five stars. Try a 10x or 50x astral ritual for guaranteed Rare or better!',
        durationMs: 4000,
      },
    ],
  },
  {
    id: 'pets',
    npcId: 'sanctuary_luma',
    npcName: 'Warden Luma',
    npcRole: 'Hatchery Caretaker',
    shrineTitle: 'Pet Egg Hatchery',
    shortLabel: 'Pets',
    accentHex: '#14B8A6',
    bodyColor: '#0F766E',
    trimColor: '#F59E0B',
    shrineX: 23.0,
    shrineZ: 0,
    npcX: 19.8,
    npcZ: 3.0,
    npcYaw: -0.72,
    terraceY: 0,
    warpX: 17.6,
    warpZ: 0.0,
    warpYaw: Math.PI / 2,
    interactRadius: 5.2,
    banner: 'pets',
    greeting: 'All twelve elemental Pet Eggs are glowing in the eastern sky-nest! Ready to hatch a Mythic companion?',
    dialogueSteps: [
      {
        speaker: 'Warden Luma',
        role: 'Hatchery Caretaker',
        text: 'Twelve celestial Pet Eggs orbit our eastern Sanctuary nest—from Ember Fox to the Mythic Worldseed Dragon.',
        durationMs: 4300,
      },
      {
        speaker: 'Warden Luma',
        role: 'Hatchery Caretaker',
        text: 'Each star boosts Pet buffs by fifteen percent! Roll 1x, 10x, or hatch a whole nest of 50 eggs at once.',
        durationMs: 4000,
      },
    ],
  },
  {
    id: 'heroes',
    npcId: 'sanctuary_astra',
    npcName: 'Valkyrie Astra',
    npcRole: 'Astral Champion Guide',
    shrineTitle: 'Astral Hero Hall',
    shortLabel: 'Heroes',
    accentHex: '#F59E0B',
    bodyColor: '#B91C1C',
    trimColor: '#FDE047',
    shrineX: 0,
    shrineZ: -24.2,
    npcX: 3.4,
    npcZ: -20.8,
    npcYaw: -0.58,
    terraceY: 1.0,
    warpX: 0,
    warpZ: -18.2,
    warpYaw: Math.PI,
    interactRadius: 5.4,
    greeting: 'Welcome to the crowned northern terrace. Choose the Champion who marches at your side!',
    dialogueSteps: [
      {
        speaker: 'Valkyrie Astra',
        role: 'Astral Champion Guide',
        text: 'JM, Raizel, and Mikmik stand honoured beneath the star-colonnade. Switch champions anytime or unlock new ones with Nectar.',
        durationMs: 4200,
      },
      {
        speaker: 'Valkyrie Astra',
        role: 'Astral Champion Guide',
        text: 'JM freezes and weakens foes, Raizel surges crit and fire rate, and Mikmik commands massive bug swarms!',
        durationMs: 4100,
      },
    ],
  },
];

export const SANCTUARY_SHRINE_MAP: Record<SanctuaryShrineId, SanctuaryShrineDef> = {
  units: SANCTUARY_SHRINES[0],
  traits: SANCTUARY_SHRINES[1],
  pets: SANCTUARY_SHRINES[2],
  heroes: SANCTUARY_SHRINES[3],
};

export const SANCTUARY_COLLIDERS: WorldCollider[] = [
  // Central Unit Summon Spire core plinth
  { kind: 'circle', x: 0, z: 0, radius: 2.35, label: 'units' },
  // West Trait Observatory pedestal
  { kind: 'circle', x: -23.0, z: 0, radius: 2.15, label: 'traits' },
  // East Pet Egg Hatchery centerpiece nest
  { kind: 'circle', x: 23.0, z: 0, radius: 2.25, label: 'pets' },
  // North Hero Hall live triple pedestals (wide enough to walk around)
  { kind: 'circle', x: 0, z: -24.2, radius: 1.65, label: 'heroes' },
  { kind: 'circle', x: -3.2, z: -25.4, radius: 1.15, label: 'hero_left' },
  { kind: 'circle', x: 3.2, z: -25.4, radius: 1.15, label: 'hero_right' },
  // NPC Keepers
  ...SANCTUARY_SHRINES.map((s) => ({
    kind: 'circle' as const,
    x: s.npcX,
    z: s.npcZ,
    radius: 0.65,
    label: s.npcId,
  })),
  // South Return Portal stone pylons
  { kind: 'circle', x: -3.55, z: 23.2, radius: 0.95, label: 'portal_l' },
  { kind: 'circle', x: 3.55, z: 23.2, radius: 0.95, label: 'portal_r' },
];

export function isOnCitadelWalkableSurface(x: number, z: number): boolean {
  const margin = 0.55;
  // Main islands
  if (Math.hypot(x - CITADEL_ISLANDS.center.x, z - CITADEL_ISLANDS.center.z) <= CITADEL_ISLANDS.center.radius - margin) {
    return true;
  }
  if (Math.hypot(x - CITADEL_ISLANDS.west.x, z - CITADEL_ISLANDS.west.z) <= CITADEL_ISLANDS.west.radius - margin) {
    return true;
  }
  if (Math.hypot(x - CITADEL_ISLANDS.east.x, z - CITADEL_ISLANDS.east.z) <= CITADEL_ISLANDS.east.radius - margin) {
    return true;
  }
  if (Math.hypot(x - CITADEL_ISLANDS.north.x, z - CITADEL_ISLANDS.north.z) <= CITADEL_ISLANDS.north.radius - margin) {
    return true;
  }
  if (Math.hypot(x - CITADEL_ISLANDS.southGate.x, z - CITADEL_ISLANDS.southGate.z) <= CITADEL_ISLANDS.southGate.radius - margin) {
    return true;
  }
  // West & East arched sky-bridges
  if (Math.abs(z) <= 2.35 && Math.abs(x) >= 12.0 && Math.abs(x) <= 17.6) {
    return true;
  }
  // North ascending marble sky-stair bridge
  if (Math.abs(x) <= 2.65 && z <= -12.0 && z >= -16.8) {
    return true;
  }
  // South return causeway bridge
  if (Math.abs(x) <= 2.85 && z >= 12.0 && z <= 19.2) {
    return true;
  }
  return false;
}

export function clampToCitadelWalkable(
  nextX: number,
  nextZ: number,
  prevX: number,
  prevZ: number
): { x: number; z: number } {
  if (isOnCitadelWalkableSurface(nextX, nextZ)) {
    return { x: nextX, z: nextZ };
  }
  // Smooth wall-sliding along island rims & bridge railings
  if (isOnCitadelWalkableSurface(nextX, prevZ)) {
    return { x: nextX, z: prevZ };
  }
  if (isOnCitadelWalkableSurface(prevX, nextZ)) {
    return { x: prevX, z: nextZ };
  }
  return { x: prevX, z: prevZ };
}

export function getSanctuaryGroundY(x: number, z: number): number {
  // North Hero Hall elevated terrace
  if (z <= -16.2) return CITADEL_ISLANDS.north.y;
  // North ascending sky-stair bridge ramp (-12.4 -> -16.2)
  if (z < -12.4 && z > -16.2 && Math.abs(x) <= 3.1) {
    const t = (-12.4 - z) / 3.8;
    return CITADEL_ISLANDS.north.y * Math.min(1, Math.max(0, t));
  }
  // West & East slight arched sky-bridge camber
  if (Math.abs(z) <= 2.7 && Math.abs(x) > 13.0 && Math.abs(x) < 16.8) {
    const u = (Math.abs(x) - 13.0) / 3.8;
    return Math.sin(u * Math.PI) * 0.28;
  }
  // South return bridge camber
  if (Math.abs(x) <= 3.0 && z > 13.2 && z < 18.2) {
    const u = (z - 13.2) / 5.0;
    return Math.sin(u * Math.PI) * 0.16;
  }
  return 0;
}

export function resolveShrineFromHero(heroId: HeroId): HeroId {
  return heroId === 'raizel' || heroId === 'mikmik' ? heroId : 'jm';
}
