import { DefensePathSet, FertileZone, MapDef, MapId, PlayerOwner, TriMapDef } from '../types/game';

const WORLD_WIDTH = 1680;
const WORLD_HEIGHT = 945;

const mirror = (pts: { x: number; y: number }[]) =>
  pts.map((pt) => ({ x: WORLD_WIDTH - pt.x, y: pt.y }));

function buildSunlitMeadow(): MapDef {
  const p1Path = [
    { x: 840, y: 472 },
    { x: 735, y: 185 },
    { x: 565, y: 185 },
    { x: 510, y: 745 },
    { x: 355, y: 745 },
    { x: 300, y: 215 },
    { x: 168, y: 215 },
    { x: 145, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones: { x: number; y: number }[] = [
    { x: 645, y: 460 },
    { x: 432, y: 480 },
    { x: 235, y: 472 },
    { x: 660, y: 735 },
  ];

  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({
      id: `p1_fertile_${idx}`,
      owner: 1,
      x: z.x,
      y: z.y,
      radius: 64,
    });
    fertileZones.push({
      id: `p2_fertile_${idx}`,
      owner: 2,
      x: WORLD_WIDTH - z.x,
      y: z.y,
      radius: 64,
    });
  });

  return {
    id: 'sunlit_meadow',
    name: 'Sunlit Meadow',
    subtitle: 'Grand LEGO Stud Valley & River Bridges',
    mechanicName: 'Fertile Golden Flowerbeds',
    mechanicDesc:
      '4 glowing golden brick patches per side grant +15% Plant attack speed or +15% Farm Dewdrop yield.',
    themeAccent: '#10B981',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Path,
      lower: p1Path,
      underground: p1Path,
    },
    p2DefensePaths: {
      upper: mirror(p1Path),
      lower: mirror(p1Path),
      underground: mirror(p1Path),
    },
  };
}

function buildTwilightCavern(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 745, y: 215 },
    { x: 590, y: 150 },
    { x: 445, y: 270 },
    { x: 295, y: 155 },
    { x: 175, y: 265 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 745, y: 730 },
    { x: 590, y: 795 },
    { x: 445, y: 675 },
    { x: 295, y: 790 },
    { x: 175, y: 680 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 650, y: 472 },
    { x: 460, y: 472 },
    { x: 265, y: 472 },
    { x: 96, y: 472 },
  ];

  return {
    id: 'twilight_cavern',
    name: 'Twilight Cavern',
    subtitle: 'Deep Amethyst Cavern & Crystal Archways',
    mechanicName: 'Amethyst Dual-Lane & Shortcut',
    mechanicDesc:
      'Surface & Air bugs weave through sweeping crystal caverns while Underground bugs rush the glowing bridge.',
    themeAccent: '#8B5CF6',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones: [],
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildMagmaForge(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 730, y: 275 },
    { x: 575, y: 275 },
    { x: 490, y: 155 },
    { x: 330, y: 155 },
    { x: 245, y: 305 },
    { x: 155, y: 305 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 730, y: 670 },
    { x: 575, y: 670 },
    { x: 490, y: 790 },
    { x: 330, y: 790 },
    { x: 245, y: 640 },
    { x: 155, y: 640 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 635, y: 415 },
    { x: 430, y: 530 },
    { x: 245, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 475, y: 365 },
    { x: 475, y: 580 },
    { x: 270, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_forge_${idx}`, owner: 1, x: z.x, y: z.y, radius: 60 });
    fertileZones.push({ id: `p2_forge_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 60 });
  });

  return {
    id: 'magma_forge',
    name: 'Magma Forge',
    subtitle: 'Obsidian Brick Citadel & Molten Channels',
    mechanicName: 'Ember Power Pads',
    mechanicDesc:
      'Extended volcanic switchbacks plus 3 Ember Power Pads per side (+18% Plant Speed & +18% Farm Dew).',
    themeAccent: '#F97316',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildFrostGlacier(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 730, y: 335 },
    { x: 605, y: 165 },
    { x: 415, y: 165 },
    { x: 315, y: 320 },
    { x: 190, y: 260 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 730, y: 610 },
    { x: 605, y: 780 },
    { x: 415, y: 780 },
    { x: 315, y: 625 },
    { x: 190, y: 685 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 620, y: 445 },
    { x: 410, y: 472 },
    { x: 225, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 500, y: 325 },
    { x: 500, y: 620 },
    { x: 310, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_frost_${idx}`, owner: 1, x: z.x, y: z.y, radius: 60 });
    fertileZones.push({ id: `p2_frost_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 60 });
  });

  return {
    id: 'frost_glacier',
    name: 'Frostbite Glacier',
    subtitle: 'Cryo Chasm & Permafrost Bridge',
    mechanicName: 'Permafrost Conduits',
    mechanicDesc:
      'Sweeping glacier diamonds and 3 Cryo Conduits per side granting +18% Plant Attack Speed & +18% Farm Dew.',
    themeAccent: '#38BDF8',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildAstralSanctuary(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 725, y: 215 },
    { x: 565, y: 215 },
    { x: 495, y: 360 },
    { x: 355, y: 175 },
    { x: 205, y: 270 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 725, y: 730 },
    { x: 565, y: 730 },
    { x: 495, y: 585 },
    { x: 355, y: 770 },
    { x: 205, y: 675 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 650, y: 472 },
    { x: 455, y: 472 },
    { x: 265, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 645, y: 360 },
    { x: 645, y: 585 },
    { x: 345, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_astral_${idx}`, owner: 1, x: z.x, y: z.y, radius: 62 });
    fertileZones.push({ id: `p2_astral_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 62 });
  });

  return {
    id: 'astral_sanctuary',
    name: 'Astral Citadel',
    subtitle: 'Starlight Bridges & Void Core',
    mechanicName: 'Starlight Nexus Tiles',
    mechanicDesc:
      'Double-helix Astral lanes with 3 Starlight Nexus zones per side boosting Plant Spd & Farm Dew by +20%.',
    themeAccent: '#E879F9',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

export const MAPS: Record<MapId, MapDef> = {
  sunlit_meadow: buildSunlitMeadow(),
  twilight_cavern: buildTwilightCavern(),
  magma_forge: buildMagmaForge(),
  frost_glacier: buildFrostGlacier(),
  astral_sanctuary: buildAstralSanctuary(),
};

// === 1v1v1 Triangular Tri-Duel Arena Maps (1680 x 1680 centered at 840, 840) ===
export const TRI_WORLD_SIZE = 1680;
export const TRI_CENTER = TRI_WORLD_SIZE / 2;
export const TRI_SECTOR_ANGLES: Record<PlayerOwner, number> = {
  1: (5 * Math.PI) / 6, // Bottom-Left (South-West, You)
  2: Math.PI / 6,       // Bottom-Right (South-East, Rival A)
  3: -Math.PI / 2,      // Top-Center (North, Rival B)
};

function wedgePoint(
  theta: number,
  along: number,
  perp: number
): { x: number; y: number } {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  // Perpendicular vector pointing counter-clockwise
  const px = -sin;
  const py = cos;
  return {
    x: Math.round(TRI_CENTER + along * cos + perp * px),
    y: Math.round(TRI_CENTER + along * sin + perp * py),
  };
}

function buildTriMapForBiome(mapId: MapId): TriMapDef {
  const base = MAPS[mapId];
  const treeDist = 625;

  // Define symmetrical local (along, perp) path waypoints inside a 120-deg wedge
  let upperLocal: [number, number][];
  let lowerLocal: [number, number][];
  let subLocal: [number, number][];
  let fertileLocal: { along: number; perp: number; radius: number }[];

  if (mapId === 'sunlit_meadow') {
    upperLocal = [
      [0, 0],
      [145, 0],
      [210, -105],
      [330, -105],
      [395, 115],
      [505, 115],
      [560, 0],
      [treeDist, 0],
    ];
    lowerLocal = upperLocal;
    subLocal = upperLocal;
    fertileLocal = [
      { along: 245, perp: 105, radius: 58 },
      { along: 415, perp: -115, radius: 58 },
      { along: 485, perp: -105, radius: 58 },
    ];
  } else if (mapId === 'twilight_cavern') {
    upperLocal = [
      [0, 0],
      [130, -65],
      [265, -145],
      [410, -195],
      [530, -125],
      [treeDist, 0],
    ];
    lowerLocal = [
      [0, 0],
      [130, 65],
      [265, 145],
      [410, 195],
      [530, 125],
      [treeDist, 0],
    ];
    subLocal = [
      [0, 0],
      [210, 0],
      [420, 0],
      [treeDist, 0],
    ];
    fertileLocal = [];
  } else if (mapId === 'magma_forge') {
    upperLocal = [
      [0, 0],
      [135, -75],
      [255, -75],
      [345, -185],
      [470, -185],
      [545, -95],
      [treeDist, 0],
    ];
    lowerLocal = [
      [0, 0],
      [135, 75],
      [255, 75],
      [345, 185],
      [470, 185],
      [545, 95],
      [treeDist, 0],
    ];
    subLocal = [
      [0, 0],
      [195, -40],
      [395, 40],
      [treeDist, 0],
    ];
    fertileLocal = [
      { along: 295, perp: 0, radius: 56 },
      { along: 445, perp: -85, radius: 56 },
      { along: 445, perp: 85, radius: 56 },
    ];
  } else if (mapId === 'frost_glacier') {
    upperLocal = [
      [0, 0],
      [140, -55],
      [285, -175],
      [455, -175],
      [540, -90],
      [treeDist, 0],
    ];
    lowerLocal = [
      [0, 0],
      [140, 55],
      [285, 175],
      [455, 175],
      [540, 90],
      [treeDist, 0],
    ];
    subLocal = [
      [0, 0],
      [205, 0],
      [420, 0],
      [treeDist, 0],
    ];
    fertileLocal = [
      { along: 315, perp: -75, radius: 56 },
      { along: 315, perp: 75, radius: 56 },
      { along: 480, perp: 0, radius: 56 },
    ];
  } else {
    // astral_sanctuary
    upperLocal = [
      [0, 0],
      [140, -85],
      [285, -150],
      [395, -60],
      [495, -185],
      [565, -85],
      [treeDist, 0],
    ];
    lowerLocal = [
      [0, 0],
      [140, 85],
      [285, 150],
      [395, 60],
      [495, 185],
      [565, 85],
      [treeDist, 0],
    ];
    subLocal = [
      [0, 0],
      [215, 0],
      [430, 0],
      [treeDist, 0],
    ];
    fertileLocal = [
      { along: 255, perp: -58, radius: 56 },
      { along: 255, perp: 58, radius: 56 },
      { along: 475, perp: 0, radius: 58 },
    ];
  }

  const buildOwnerPaths = (owner: PlayerOwner): DefensePathSet => {
    const th = TRI_SECTOR_ANGLES[owner];
    return {
      upper: upperLocal.map(([a, p]) => wedgePoint(th, a, p)),
      lower: lowerLocal.map(([a, p]) => wedgePoint(th, a, p)),
      underground: subLocal.map(([a, p]) => wedgePoint(th, a, p)),
    };
  };

  const fertileZones: FertileZone[] = [];
  ([1, 2, 3] as PlayerOwner[]).forEach((owner) => {
    const th = TRI_SECTOR_ANGLES[owner];
    fertileLocal.forEach((z, idx) => {
      const pt = wedgePoint(th, z.along, z.perp);
      fertileZones.push({
        id: `tri_p${owner}_${mapId}_${idx}`,
        owner,
        x: pt.x,
        y: pt.y,
        radius: z.radius,
      });
    });
  });

  return {
    ...base,
    worldWidth: TRI_WORLD_SIZE,
    worldHeight: TRI_WORLD_SIZE,
    p1TreePos: wedgePoint(TRI_SECTOR_ANGLES[1], treeDist, 0),
    p2TreePos: wedgePoint(TRI_SECTOR_ANGLES[2], treeDist, 0),
    p3TreePos: wedgePoint(TRI_SECTOR_ANGLES[3], treeDist, 0),
    fertileZones,
    p1DefensePaths: buildOwnerPaths(1),
    p2DefensePaths: buildOwnerPaths(2),
    p3DefensePaths: buildOwnerPaths(3),
    sectorAngles: { ...TRI_SECTOR_ANGLES },
  };
}

export const TRI_MAPS: Record<MapId, TriMapDef> = {
  sunlit_meadow: buildTriMapForBiome('sunlit_meadow'),
  twilight_cavern: buildTriMapForBiome('twilight_cavern'),
  magma_forge: buildTriMapForBiome('magma_forge'),
  frost_glacier: buildTriMapForBiome('frost_glacier'),
  astral_sanctuary: buildTriMapForBiome('astral_sanctuary'),
};

