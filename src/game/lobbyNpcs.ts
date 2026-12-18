import { MapId } from '../types/game';
import { WorldCollider } from './three/spatialPhysics';

export type LobbyNpcId =
  | 'ai_campaign'
  | 'multiplayer_hub'
  | 'sandbox_guide'
  | 'gacha'
  | 'deck'
  | 'gear';

export interface NpcDialogueChoice {
  label: string;
  nextStep?: number;
  action?: 'primary' | 'secondary' | 'close';
  variant?: 'emerald' | 'sky' | 'amber' | 'slate';
}

export interface NpcDialogueStep {
  line: string;
  speakerMood: string;
  choices: NpcDialogueChoice[];
}

export interface LobbyNpcDef {
  id: LobbyNpcId;
  name: string;
  roleTitle: string;
  buttonLabel: string;
  districtName: string;
  districtColor: string;
  x: number;
  z: number;
  facingYaw: number;
  warpX: number;
  warpZ: number;
  warpYaw: number;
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
  greeting: string;
  primaryCta: string;
  secondaryCta?: string;
  dialogueSteps: NpcDialogueStep[];
}

export interface DuelPadDef {
  id: 'pad_1' | 'pad_2';
  label: string;
  shortLabel: string;
  x: number;
  z: number;
  halfSize: number;
  color: string;
}

// Vast open Sanctuary World Hub Plaza (128 x 96 walkable town inside ~148 x 114 coastal island)
export const LOBBY_HALF_W = 64;
export const LOBBY_HALF_D = 48;
export const LOBBY_NPC_PROXIMITY = 3.4;

// Two dedicated Stand-In Duel Pad Boxes right in front of the center Multiplayer Pergola
export const DUEL_PADS: DuelPadDef[] = [
  {
    id: 'pad_1',
    label: 'PLAYER 1 PAD',
    shortLabel: 'P1 BOX - STEP IN',
    x: -4.0,
    z: 2.5,
    halfSize: 1.85,
    color: '#EF4444',
  },
  {
    id: 'pad_2',
    label: 'PLAYER 2 PAD',
    shortLabel: 'P2 BOX - STEP IN',
    x: 4.0,
    z: 2.5,
    halfSize: 1.85,
    color: '#3B82F6',
  },
];

export const LOBBY_NPCS: LobbyNpcDef[] = [
  // === CENTER BATTLE HUB & LANDMARK STATIONS ===
  {
    id: 'ai_campaign',
    name: 'Commander Sprout',
    roleTitle: 'Season 1 Story & AI (6 Levels)',
    buttonLabel: 'Season 1 AI',
    districtName: 'North Bastion',
    districtColor: '#10B981',
    x: 4.2,
    z: -30.5,
    facingYaw: -0.2,
    warpX: 0.8,
    warpZ: -26.8,
    warpYaw: -2.4,
    shirtColor: '#059669',
    trimColor: '#FDE047',
    hatColor: '#064E3B',
    visorColor: '#6EE7B7',
    propKind: 'campaign_flag',
    greeting:
      'Hear the wind through this North Bastion gate? Six rogue Commanders are guarding the Nectar Wells right beyond these walls!',
    primaryCta: 'Open Season 1',
    secondaryCta: 'Quick Rematch',
    dialogueSteps: [
      {
        line: 'Listen closely! Just past this stone bastion wall, six rogue Commanders stole the Nectar Wells—and every single one studies your board to counter splash or greedy mythics!',
        speakerMood: 'Battle-Ready',
        choices: [
          { label: 'What loot do they guard?', nextStep: 1, variant: 'sky' },
          { label: 'Select Season 1 Level', action: 'primary', variant: 'emerald' },
          { label: 'Jump Into Last Stage', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Clear all six and you earn piles of Golden Nectar plus the Crown Relic on Level 6. Take your spoils across the east bridge to the Sanctuary Temple or west to Tink’s Watermill!',
        speakerMood: 'Tactical Intel',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open Season 1 Map', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'multiplayer_hub',
    name: 'Scout Willow',
    roleTitle: 'PvP Duel Pads & Live Match',
    buttonLabel: 'Multiplayer',
    districtName: 'Duel Arena',
    districtColor: '#FBBF24',
    x: 0.0,
    z: -5.4,
    facingYaw: 0.0,
    warpX: 0.0,
    warpZ: -1.4,
    warpYaw: Math.PI,
    shirtColor: '#E11D48',
    trimColor: '#FBBF24',
    hatColor: '#312E81',
    visorColor: '#FDE047',
    propKind: 'duel_trophy',
    greeting:
      'Best seat in the plaza right under this pergola! Wave to your rivals in chat, then step onto the Red or Blue pads to lock in a duel!',
    primaryCta: 'Live Players & Prep',
    secondaryCta: 'Practice Duel',
    dialogueSteps: [
      {
        line: 'Welcome to the heart of the Sanctuary! Those glowing Red and Blue pads right in front of me link straight into live 1v1 duels—and if a friend joins the plaza, you can chat with them right above their head!',
        speakerMood: 'Energetic Host',
        choices: [
          { label: 'How do Duel Pads work?', nextStep: 1, variant: 'sky' },
          { label: 'Open Online Wardens', action: 'primary', variant: 'emerald' },
          { label: 'Launch 2P Practice Prep', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'The moment both Duel Boxes light up, you pick the biome map, tune your 6-card deck, hit Ready, and clash! Keep an eye on Burn, Weak, and Slow combos—they melt armored bosses.',
        speakerMood: 'Referee',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open PvP Queue', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'sandbox_guide',
    name: 'Architect Moss',
    roleTitle: 'Unlimited Botanical Conservatory',
    buttonLabel: 'Sandbox',
    districtName: 'Conservatory',
    districtColor: '#0EA5E9',
    x: 23.2,
    z: -15.6,
    facingYaw: -0.5,
    warpX: 20.4,
    warpZ: -18.8,
    warpYaw: 2.35,
    shirtColor: '#0284C7',
    trimColor: '#38BDF8',
    hatColor: '#0F172A',
    visorColor: '#BAE6FD',
    propKind: 'sandbox_cube',
    greeting:
      'Mind the misty glass panels! Inside my Conservatory, there are zero caps—place all 45 units on both sides and test crazy combos!',
    primaryCta: 'Enter Sandbox',
    secondaryCta: 'Pick Sandbox Map',
    dialogueSteps: [
      {
        line: 'Aha! You found my quiet corner past the eastern koi bridge! Inside this Conservatory there are zero placement caps and infinite Dewdrop tests—perfect for watching Burn, Weak, and Slow shred giant swarms!',
        speakerMood: 'Curious Inventor',
        choices: [
          { label: 'Can I spawn enemy bugs too?', nextStep: 1, variant: 'sky' },
          { label: 'Launch Sandbox Now', action: 'primary', variant: 'emerald' },
          { label: 'Choose Biome First', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Oh absolutely! Flip to Side 2 and drop Armored, Disruptor, or Swift Summoners marching straight into your Side 1 line. Every Defender badge shows its exact elemental effect!',
        speakerMood: 'Testing Lab',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Start Sandbox Lab', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },

  // === OUTER PLAZA LANDMARK STATIONS ===
  {
    id: 'gacha',
    name: 'Pip Seedweaver',
    roleTitle: 'Golden Fountain Summon',
    buttonLabel: 'Gacha',
    districtName: 'Nectar Fountain',
    districtColor: '#FACC15',
    x: 24.5,
    z: 4.8,
    facingYaw: -1.05,
    warpX: 21.0,
    warpZ: 2.2,
    warpYaw: 2.1,
    shirtColor: '#D97706',
    trimColor: '#FDE047',
    hatColor: '#7C3AED',
    visorColor: '#FEF08A',
    propKind: 'seed_staff',
    greeting:
      'Hear that golden splash behind me? Step through my portal to the NEW Terraced Sanctuary Temple—four shrines, Pet Eggs, and 50x rolls!',
    primaryCta: 'Enter Sanctuary Temple',
    secondaryCta: 'Pet Egg Shrine',
    dialogueSteps: [
      {
        line: 'Whoa, you caught the fountain right at golden shimmer! My portal now opens into a whole walkable Sanctuary Temple with four shrines—Units, Traits, Pet Eggs, and Heroes—plus easy 1x, 10x, and 50x pulls!',
        speakerMood: 'Excited',
        choices: [
          { label: 'What are the exact odds?', nextStep: 1, variant: 'sky' },
          { label: 'Walk Into Sanctuary Temple', action: 'primary', variant: 'emerald' },
          { label: 'Jump to Pet Eggs', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Mythics drop at 2%, Legendaries 6%, Epics 14%, Rares 28%, and every 10x or 50x pull discounts your Nectar and guarantees Rare or higher! Wait till you hatch a Worldseed Dragon Egg!',
        speakerMood: 'Explaining Odds',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Take Me to the Temple!', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'deck',
    name: 'Captain Bramble',
    roleTitle: 'Gazebo Deck Architect',
    buttonLabel: 'Deck',
    districtName: 'Deck Pavilion',
    districtColor: '#34D399',
    x: -22.5,
    z: -15.6,
    facingYaw: 0.55,
    warpX: -19.8,
    warpZ: -18.8,
    warpYaw: -2.35,
    shirtColor: '#15803D',
    trimColor: '#34D399',
    hatColor: '#064E3B',
    visorColor: '#A7F3D0',
    propKind: 'card_board',
    greeting:
      'Nice shady spot here under the Deck Gazebo, eh? Pair one Burn, one Weak, and one Slow Defender and watch bosses melt!',
    primaryCta: 'Edit Deck',
    dialogueSteps: [
      {
        line: 'Pull up a bench beneath the gazebo! The breeze off the western canal helps me think—never stack pure damage without synergy. A Slow plant paired with Weak and Burn hits twice as hard!',
        speakerMood: 'Tactical Mentor',
        choices: [
          { label: 'What should fill my 6 slots?', nextStep: 1, variant: 'sky' },
          { label: 'Open Deck Builder', action: 'primary', variant: 'emerald' },
        ],
      },
      {
        line: 'Pack 1 Farm, 1 anti-air or hybrid Defender, 1 status debuffer (Slow, Weak, or Burn), 1 heavy hitter, 1 Support Totem, and a strong Summoner. Check the colored effect badges on every card!',
        speakerMood: 'Sharing Intel',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Customize My 6 Cards', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'gear',
    name: 'Tink Sprocket',
    roleTitle: 'Watermill Forge, Ascensions & Traits',
    buttonLabel: 'Gear',
    districtName: 'Watermill Forge',
    districtColor: '#38BDF8',
    x: -24.5,
    z: 4.8,
    facingYaw: 1.05,
    warpX: -21.0,
    warpZ: 2.2,
    warpYaw: -2.1,
    shirtColor: '#2563EB',
    trimColor: '#38BDF8',
    hatColor: '#1E293B',
    visorColor: '#7DD3FC',
    propKind: 'wrench_pack',
    greeting:
      'Clink-clank! That waterwheel never stops turning, and neither do my upgrades—bring your Pet Eggs, Heroes, and Root Traits here!',
    primaryCta: 'Forge, Ascend & Traits',
    secondaryCta: 'Hero Shrine',
    dialogueSteps: [
      {
        line: 'WHOA—watch your toes near the spinning mill gear! This forge turns Golden Nectar into massive Ascensions, and my workbench tracks all 12 Pet Eggs, their star tiers, and Root Traits!',
        speakerMood: 'Tinkering',
        choices: [
          { label: 'Which Hero fits my style?', nextStep: 1, variant: 'sky' },
          { label: 'Equip Pets & Traits', action: 'primary', variant: 'emerald' },
          { label: 'Visit Hero Shrine', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'JM freezes lanes with Time Stop and amps damage against stunned bugs! Raizel cranks raw crit firepower with Overdrive! Mikmik floods lanes with Dew and shielded swarms. Check the new Hero tab in battle!',
        speakerMood: 'Hero Tech',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open Hero Shrine', action: 'secondary', variant: 'emerald' },
        ],
      },
    ],
  },
];

export const LOBBY_NPC_MAP: Record<LobbyNpcId, LobbyNpcDef> = Object.fromEntries(
  LOBBY_NPCS.map((n) => [n.id, n])
) as Record<LobbyNpcId, LobbyNpcDef>;

export function clampLobbyPosition(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.max(-LOBBY_HALF_W, Math.min(LOBBY_HALF_W, x)),
    z: Math.max(-LOBBY_HALF_D, Math.min(LOBBY_HALF_D, z)),
  };
}

export function findNearestLobbyNpc(
  heroX: number,
  heroZ: number,
  maxDist = LOBBY_NPC_PROXIMITY
): LobbyNpcDef | null {
  let best: LobbyNpcDef | null = null;
  let bestDist = maxDist;
  for (const npc of LOBBY_NPCS) {
    const d = Math.hypot(heroX - npc.x, heroZ - npc.z);
    if (d <= bestDist) {
      bestDist = d;
      best = npc;
    }
  }
  return best;
}

export function findStandingDuelPad(heroX: number, heroZ: number): DuelPadDef | null {
  for (const pad of DUEL_PADS) {
    if (
      Math.abs(heroX - pad.x) <= pad.halfSize &&
      Math.abs(heroZ - pad.z) <= pad.halfSize
    ) {
      return pad;
    }
  }
  return null;
}

export interface DistrictArchDef {
  id: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
  span: number;
  color: string;
}

export const LOBBY_DISTRICT_ARCHES: DistrictArchDef[] = [
  { id: 'arch_campaign', label: 'NORTH BASTION · AI', x: 0, z: -22.5, rotY: 0, span: 6.4, color: '#10B981' },
  { id: 'arch_west_bridge', label: 'FORGE & DECK', x: -12.4, z: 2.0, rotY: Math.PI / 2, span: 5.8, color: '#38BDF8' },
  { id: 'arch_east_bridge', label: 'FOUNTAIN & LAB', x: 12.4, z: 2.0, rotY: Math.PI / 2, span: 5.8, color: '#FACC15' },
  { id: 'arch_deck', label: 'DECK PAVILION', x: -14.5, z: -20.5, rotY: Math.PI / 2, span: 5.4, color: '#34D399' },
  { id: 'arch_sandbox', label: 'SANDBOX LAB', x: 14.5, z: -20.5, rotY: Math.PI / 2, span: 5.4, color: '#0EA5E9' },
  { id: 'arch_south', label: 'DUEL AMPHITHEATER', x: 0, z: 14.0, rotY: 0, span: 6.8, color: '#FBBF24' },
];

/**
 * Continuous walkable terrace elevation across the Zoned Sanctuary Hub.
 * Ensures Hero, Pet, NPC pedestals, and props sit flush on every terrace, ramp, and curved bridge.
 */
export function getLobbyGroundY(x: number, z: number): number {
  let y = 0.06;

  // Arched East/West Wooden Bridges spanning the twin koi canals (x in [-19.6..-12.4] or [12.4..19.6], z in [-1.6..5.6])
  if (Math.abs(z - 2.0) <= 3.6) {
    const bridgeRel = Math.abs(Math.abs(x) - 16.0);
    if (bridgeRel <= 3.6) {
      const t = 1 - bridgeRel / 3.6;
      y = Math.max(y, 0.24 + Math.sin((t * Math.PI) / 2) * 0.34);
    }
  }

  // South Arrival Overlook Terrace (z >= 18.0) with wide stone ramp (z in [13.5..18.0])
  if (Math.abs(x) <= 13.5) {
    if (z >= 18.0) {
      y = Math.max(y, 0.52);
    } else if (z >= 13.5 && Math.abs(x) <= 4.4) {
      const t = (z - 13.5) / 4.5;
      y = Math.max(y, 0.06 + t * 0.46);
    }
  }

  // North Campaign Bastion Terrace (z <= -26.5) with wide ramp (z in [-26.5..-22.0])
  if (Math.abs(x) <= 15.5) {
    if (z <= -26.5) {
      y = Math.max(y, 0.46);
    } else if (z <= -22.0 && Math.abs(x) <= 4.8) {
      const t = (-22.0 - z) / 4.5;
      y = Math.max(y, 0.06 + t * 0.4);
    }
  }

  // West & East Wing Terraces (|x| >= 19.8) with gentle step ramps near x = ±19.2..20.5
  const absX = Math.abs(x);
  if (absX >= 20.4) {
    y = Math.max(y, 0.26);
  } else if (absX > 19.0) {
    const t = (absX - 19.0) / 1.4;
    y = Math.max(y, 0.06 + t * 0.2);
  }

  // Central Scout Willow dais
  if (Math.hypot(x - 0, z - -5.4) <= 2.3) {
    y = Math.max(y, 0.24);
  }

  return y;
}

export function computeNpcCameraFocusPose(
  npc: LobbyNpcDef,
  isPortrait: boolean,
  stepIndex = 0
): {
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
} {
  const groundY = getLobbyGroundY(npc.x, npc.z);
  const sideSign = npc.x >= 0 ? 1 : -1;
  // Step 0: Heroic close-up two-shot facing NPC; Step 1+: Dramatic opposite-flank angle
  const angleOffset = stepIndex % 2 === 1 ? -sideSign * 0.48 : sideSign * 0.28;
  const yaw = npc.facingYaw + angleOffset;
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);
  const dist = (isPortrait ? 4.35 : 3.55) - (stepIndex > 0 ? 0.25 : 0);
  const sideShift = (stepIndex % 2 === 1 ? -sideSign : sideSign) * (isPortrait ? 0.22 : 0.42);
  return {
    camPos: {
      x: npc.x + dirX * dist + sideShift,
      y: groundY + (isPortrait ? 2.22 : stepIndex % 2 === 1 ? 1.72 : 1.92),
      z: npc.z + dirZ * dist,
    },
    lookAt: {
      x: npc.x - sideSign * 0.16,
      y: groundY + 1.24,
      z: npc.z,
    },
  };
}

export function computeOnlinePlayerHubSpot(
  uid: string,
  index: number
): { x: number; z: number; phase: number } {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const angle = ((abs % 360) * Math.PI) / 180 + index * 0.9;
  const radiusX = 9.0 + (abs % 7) * 2.1;
  const radiusZ = 7.5 + ((abs >> 3) % 6) * 2.1;
  const clamped = clampLobbyPosition(Math.cos(angle) * radiusX, Math.sin(angle) * radiusZ);
  return {
    x: clamped.x,
    z: clamped.z,
    phase: (abs % 100) * 0.0628,
  };
}

/**
 * Solid obstacles across the Sanctuary World Hub Plaza.
 * Twin Koi Canals split cleanly around z in [-1.6, 5.6] so the arched wooden bridges remain walkable.
 */
export function getLobbyWorldColliders(): WorldCollider[] {
  return [
    // Landmarks
    { kind: 'aabb', minX: -36.5, maxX: -26.8, minZ: -2.8, maxZ: 6.4, label: 'watermill_forge' },
    { kind: 'circle', x: -28.5, z: -20.5, radius: 4.1, label: 'deck_gazebo' },
    { kind: 'aabb', minX: -3.8, maxX: 3.8, minZ: -11.9, maxZ: -8.1, label: 'multiplayer_pergola' },
    { kind: 'aabb', minX: 24.4, maxX: 35.0, minZ: -25.0, maxZ: -16.4, label: 'botanical_greenhouse' },
    { kind: 'circle', x: 31.5, z: 2.0, radius: 4.1, label: 'golden_fountain' },
    { kind: 'circle', x: 42.0, z: -33.0, radius: 3.6, label: 'windmill_tower' },

    // Northern Castle Curtain Walls & Gatehouse Piers (portal threshold stays walkable up to z = -37.2)
    { kind: 'aabb', minX: -56.0, maxX: -7.2, minZ: -39.5, maxZ: -35.8, label: 'north_wall_west' },
    { kind: 'aabb', minX: 7.2, maxX: 56.0, minZ: -39.5, maxZ: -35.8, label: 'north_wall_east' },
    { kind: 'aabb', minX: -7.2, maxX: -2.8, minZ: -39.2, maxZ: -34.2, label: 'gate_pier_west' },
    { kind: 'aabb', minX: 2.8, maxX: 7.2, minZ: -39.2, maxZ: -34.2, label: 'gate_pier_east' },
    { kind: 'aabb', minX: -3.2, maxX: 3.2, minZ: -40.2, maxZ: -37.2, label: 'gate_portal_back' },

    // Twin Koi Canals (split north/south of z in [-1.6, 5.6] wooden bridge decks)
    { kind: 'aabb', minX: -19.2, maxX: -12.8, minZ: -15.5, maxZ: -1.6, label: 'left_canal_north' },
    { kind: 'aabb', minX: -19.2, maxX: -12.8, minZ: 5.6, maxZ: 18.5, label: 'left_canal_south' },
    { kind: 'aabb', minX: 12.8, maxX: 19.2, minZ: -15.5, maxZ: -1.6, label: 'right_canal_north' },
    { kind: 'aabb', minX: 12.8, maxX: 19.2, minZ: 5.6, maxZ: 18.5, label: 'right_canal_south' },

    // Foreground Terrace Balustrades (opening in center x in [-3.4, 3.4])
    { kind: 'aabb', minX: -10.4, maxX: -3.4, minZ: 17.5, maxZ: 18.6, label: 'terrace_rail_west' },
    { kind: 'aabb', minX: 3.4, maxX: 10.4, minZ: 17.5, maxZ: 18.6, label: 'terrace_rail_east' },

    // Cherry Blossom & Oak Tree Trunks framing the town
    { kind: 'circle', x: -38.0, z: -26.5, radius: 1.4, label: 'cherry_tree' },
    { kind: 'circle', x: -48.0, z: -12.0, radius: 1.2, label: 'oak_1' },
    { kind: 'circle', x: -46.0, z: 18.0, radius: 1.2, label: 'oak_2' },
    { kind: 'circle', x: 48.0, z: -8.0, radius: 1.2, label: 'oak_3' },
    { kind: 'circle', x: 46.0, z: 18.0, radius: 1.2, label: 'oak_4' },
    { kind: 'circle', x: -20.0, z: -29.0, radius: 1.1, label: 'oak_5' },
    { kind: 'circle', x: 20.0, z: -29.0, radius: 1.1, label: 'oak_6' },
  ];
}

export function getSanctuarySkyPalette(mapId: MapId): {
  skyHex: number;
  floorHex: string;
  accentHex: string;
} {
  if (mapId === 'twilight_cavern') {
    return { skyHex: 0x0f1230, floorHex: '#1E1B4B', accentHex: '#38BDF8' };
  }
  if (mapId === 'magma_forge') {
    return { skyHex: 0x1e110f, floorHex: '#292524', accentHex: '#F97316' };
  }
  if (mapId === 'frost_glacier') {
    return { skyHex: 0x0b1f33, floorHex: '#0F2942', accentHex: '#38BDF8' };
  }
  if (mapId === 'astral_sanctuary') {
    return { skyHex: 0x160c2b, floorHex: '#221042', accentHex: '#E879F9' };
  }
  return { skyHex: 0x111c2d, floorHex: '#0F2942', accentHex: '#FBBF24' };
}
