export type StoryTtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface VoicePreset {
  voice: StoryTtsVoice;
  style: string;
  synthPitch: number;
  synthRate: number;
  preferFemale?: boolean;
}

const SPEAKER_VOICE_MAP: Record<string, VoicePreset> = {
  Narrator: {
    voice: 'Charon',
    style: 'Epic fantasy chronicle narrator, warm, cinematic, resonant, measured pacing',
    synthPitch: 0.9,
    synthRate: 0.94,
  },
  'Sprout Knight': {
    voice: 'Puck',
    style: 'Brave young heroic knight commander, resolute, clear, uplifting',
    synthPitch: 1.06,
    synthRate: 1.03,
  },
  'Commander Sprout': {
    voice: 'Puck',
    style: 'Heroic vanguard champion standing by the North Bastion gate, confident, inspiring',
    synthPitch: 1.02,
    synthRate: 1.02,
  },
  'Scout Willow': {
    voice: 'Zephyr',
    style: 'Lively agile duel referee welcoming players to the center amphitheater, friendly, energetic',
    synthPitch: 1.16,
    synthRate: 1.06,
    preferFemale: true,
  },
  'Architect Moss': {
    voice: 'Charon',
    style: 'Curious eccentric greenhouse inventor surrounded by glass domes, thoughtful, warm',
    synthPitch: 0.88,
    synthRate: 0.96,
  },
  'Pip Seedweaver': {
    voice: 'Puck',
    style: 'Excited golden fountain gacha keeper, cheerful, upbeat, playful sparkle',
    synthPitch: 1.24,
    synthRate: 1.1,
  },
  'Captain Bramble': {
    voice: 'Fenrir',
    style: 'Seasoned deck tactician guarding the gazebo pavilion, gruff yet encouraging',
    synthPitch: 0.84,
    synthRate: 0.98,
  },
  'Tink Sprocket': {
    voice: 'Puck',
    style: 'Speedy enthusiastic watermill blacksmith and tinkerer, bright, bouncy',
    synthPitch: 1.18,
    synthRate: 1.14,
  },
  'Rune-Keeper Orin': {
    voice: 'Charon',
    style: 'Mystical ancient root rune scholar inside a sunlit temple shrine, calm, resonant',
    synthPitch: 0.82,
    synthRate: 0.9,
  },
  'Warden Luma': {
    voice: 'Kore',
    style: 'Warm gentle hatchery caretaker surrounded by glowing pet eggs, joyful, nurturing',
    synthPitch: 1.2,
    synthRate: 1.04,
    preferFemale: true,
  },
  'Valkyrie Astra': {
    voice: 'Kore',
    style: 'Noble heroic temple guardian overlooking the hero pedestals, bold, clear, inspiring',
    synthPitch: 1.02,
    synthRate: 1.0,
    preferFemale: true,
  },
  'Sanctuary Guide': {
    voice: 'Kore',
    style: 'Wise botanical codex sage, gentle, clear, informative',
    synthPitch: 1.08,
    synthRate: 0.98,
    preferFemale: true,
  },
  'Pip, the Hedge Scout': {
    voice: 'Puck',
    style: 'Cocky playful garden scout rival, brisk, boastful energy',
    synthPitch: 1.22,
    synthRate: 1.12,
  },
  'Bram, the Shellwright': {
    voice: 'Fenrir',
    style: 'Heavy armored tactician, gruff, deliberate, calculating tone',
    synthPitch: 0.8,
    synthRate: 0.94,
  },
  'Lyra, the Spore Weaver': {
    voice: 'Zephyr',
    style: 'Clever mystical botanist tactician, poised, sharp, enigmatic',
    synthPitch: 1.14,
    synthRate: 1.0,
    preferFemale: true,
  },
  'Kael, the Gale Runner': {
    voice: 'Puck',
    style: 'Fast tempest duelist, confident, brisk tempo',
    synthPitch: 1.08,
    synthRate: 1.14,
  },
  'Vespera, the Iron Botanist': {
    voice: 'Kore',
    style: 'Cold analytical master strategist, crisp, precise, commanding',
    synthPitch: 0.98,
    synthRate: 0.97,
    preferFemale: true,
  },
  'Malakor, the Blight Sovereign': {
    voice: 'Fenrir',
    style: 'Deep imposing overlord villain, dramatic, imperious, menacing',
    synthPitch: 0.72,
    synthRate: 0.88,
  },
};

export function resolveStoryVoicePreset(speaker: string, mood?: string): VoicePreset {
  const base = SPEAKER_VOICE_MAP[speaker] || SPEAKER_VOICE_MAP.Narrator;
  if (mood && mood.trim()) {
    return {
      ...base,
      style: `${base.style}, ${mood.trim()}`,
    };
  }
  return base;
}

export function buildVoiceCacheKey(text: string, voice: StoryTtsVoice, style: string): string {
  return `${voice}::${style}::${text.trim()}`;
}

export function estimateVoiceDurationMs(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const rawMs = words * 410 + 1400;
  return Math.max(4200, Math.min(13000, rawMs));
}
