import { Rarity } from '../types/game';

export type MusicScene =
  | 'silent'
  | 'lobby'
  | 'sanctuary'
  | 'early'
  | 'mid'
  | 'late'
  | 'boss';

interface LofiTheme {
  bpm: number;
  swing: number; // 0.50 straight .. 0.62 groovy lo-fi pocket
  // 4-bar Rhodes 7th/9th chord voicings (MIDI-like Hz frequencies)
  chords: number[][];
  // 4-bar bass root (with occasional 5th/octave pickups) on 16-step grid (64 total)
  bassSteps: Record<number, number>; // step 0..63 -> Hz
  // Rhodes comp hits: step 0..63 -> { barIdx, durSteps, vel }
  rhodesHits: { step: number; bar: number; dur: number; vel: number }[];
  // Sparse catchy call-and-response top hook (step 0..63 -> [Hz, vel, durSteps])
  hook: Record<number, [number, number, number]>;
  kickSteps: number[]; // 0..63
  snareSteps: number[]; // 0..63
  ghostSnareSteps: number[]; // 0..63
  openHatSteps: number[]; // 0..63
  hookWave: OscillatorType;
  rhodesCutoff: number;
  masterCutoff: number;
  vinylLevel: number;
  tremoloHz: number;
  tremoloDepth: number;
}

// 64-step (4-bar, 16th-note grid) warm, synced chill lo-fi hip-hop + Rhodes themes
// Every voice sits in its own frequency band with real rests & kick sidechain breathing.
const LOFI_THEMES: Record<Exclude<MusicScene, 'silent'>, LofiTheme> = {
  // HUB PLAZA — Warm Sunset Lo-Fi (84 BPM, Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
  lobby: {
    bpm: 84,
    swing: 0.585,
    chords: [
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9 (warm close spread)
      [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 11, vel: 0.95 },
      { step: 14, bar: 0, dur: 3, vel: 0.52 },
      { step: 16, bar: 1, dur: 10, vel: 0.9 },
      { step: 30, bar: 1, dur: 3, vel: 0.5 },
      { step: 32, bar: 2, dur: 11, vel: 0.92 },
      { step: 46, bar: 2, dur: 3, vel: 0.5 },
      { step: 48, bar: 3, dur: 12, vel: 0.95 },
      { step: 62, bar: 3, dur: 2, vel: 0.48 },
    ],
    bassSteps: {
      0: 87.31, 6: 87.31, 10: 130.81,
      16: 82.41, 22: 82.41, 26: 123.47,
      32: 73.42, 38: 73.42, 42: 110.0,
      48: 65.41, 54: 65.41, 58: 98.0, 62: 110.0,
    },
    hook: {
      4: [659.25, 0.8, 3], 7: [783.99, 0.65, 2], 10: [659.25, 0.72, 4],
      20: [587.33, 0.8, 3], 24: [493.88, 0.7, 5],
      36: [523.25, 0.82, 3], 39: [659.25, 0.68, 2], 42: [587.33, 0.72, 4],
      52: [659.25, 0.76, 2], 55: [523.25, 0.72, 3], 59: [493.88, 0.65, 3],
    },
    kickSteps: [0, 7, 10, 16, 23, 26, 32, 39, 42, 48, 55, 58],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [15, 29, 47, 63],
    openHatSteps: [14, 46],
    hookWave: 'sine',
    rhodesCutoff: 1450,
    masterCutoff: 3150,
    vinylLevel: 0.014,
    tremoloHz: 3.1,
    tremoloDepth: 0.14,
  },

  // SUMMON CITADEL — Dreamy Celestial Lo-Fi (80 BPM, Cmaj9 -> Am9 -> Fmaj9 -> G13sus4)
  sanctuary: {
    bpm: 80,
    swing: 0.565,
    chords: [
      [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
      [110.0, 196.0, 246.94, 261.63, 329.63],  // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [196.0, 261.63, 293.66, 329.63, 349.23], // G13sus4
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 13, vel: 0.92 },
      { step: 16, bar: 1, dur: 13, vel: 0.9 },
      { step: 32, bar: 2, dur: 13, vel: 0.92 },
      { step: 48, bar: 3, dur: 11, vel: 0.88 },
      { step: 60, bar: 3, dur: 4, vel: 0.55 },
    ],
    bassSteps: {
      0: 65.41, 10: 98.0,
      16: 55.0, 26: 82.41,
      32: 87.31, 42: 65.41,
      48: 98.0, 58: 73.42,
    },
    hook: {
      3: [783.99, 0.72, 4], 8: [987.77, 0.65, 3], 12: [783.99, 0.58, 3],
      19: [659.25, 0.74, 4], 25: [783.99, 0.62, 4],
      35: [880.0, 0.76, 4], 40: [783.99, 0.66, 3], 44: [659.25, 0.6, 3],
      51: [783.99, 0.74, 3], 56: [880.0, 0.62, 3], 60: [987.77, 0.68, 4],
    },
    kickSteps: [0, 10, 16, 26, 32, 42, 48, 58],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [7, 23, 39, 55],
    openHatSteps: [14, 30, 46, 62],
    hookWave: 'sine',
    rhodesCutoff: 1620,
    masterCutoff: 3450,
    vinylLevel: 0.011,
    tremoloHz: 2.6,
    tremoloDepth: 0.18,
  },

  // BATTLE EARLY — Head-Nod Boom-Bap (96 BPM, Am9 -> Fmaj9 -> Cmaj7 -> G6)
  early: {
    bpm: 96,
    swing: 0.575,
    chords: [
      [110.0, 196.0, 246.94, 261.63, 329.63], // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
      [130.81, 196.0, 246.94, 329.63],        // Cmaj7
      [196.0, 246.94, 293.66, 329.63],        // G6
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 9, vel: 0.95 },
      { step: 11, bar: 0, dur: 4, vel: 0.62 },
      { step: 16, bar: 1, dur: 9, vel: 0.92 },
      { step: 27, bar: 1, dur: 4, vel: 0.6 },
      { step: 32, bar: 2, dur: 9, vel: 0.94 },
      { step: 43, bar: 2, dur: 4, vel: 0.6 },
      { step: 48, bar: 3, dur: 9, vel: 0.92 },
      { step: 59, bar: 3, dur: 4, vel: 0.65 },
    ],
    bassSteps: {
      0: 55.0, 6: 55.0, 10: 82.41, 14: 65.41,
      16: 87.31, 22: 87.31, 26: 130.81, 30: 73.42,
      32: 65.41, 38: 65.41, 42: 98.0, 46: 82.41,
      48: 98.0, 54: 98.0, 58: 73.42, 62: 110.0,
    },
    hook: {
      2: [523.25, 0.8, 2], 6: [659.25, 0.72, 3], 12: [587.33, 0.68, 3],
      18: [523.25, 0.78, 2], 22: [440.0, 0.72, 3],
      34: [523.25, 0.82, 2], 38: [659.25, 0.76, 3], 44: [783.99, 0.72, 3],
      50: [659.25, 0.75, 2], 54: [587.33, 0.72, 3], 59: [493.88, 0.65, 3],
    },
    kickSteps: [0, 3, 10, 16, 19, 26, 32, 35, 42, 48, 51, 58],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [7, 15, 23, 31, 39, 47, 55, 63],
    openHatSteps: [14, 30, 46, 62],
    hookWave: 'triangle',
    rhodesCutoff: 1580,
    masterCutoff: 3400,
    vinylLevel: 0.01,
    tremoloHz: 3.4,
    tremoloDepth: 0.12,
  },

  // BATTLE MID — Tight Funky Rim Pocket (104 BPM, Em9 -> Dmaj9 -> Cmaj7 -> Bm7)
  mid: {
    bpm: 104,
    swing: 0.56,
    chords: [
      [164.81, 196.0, 246.94, 293.66, 369.99], // Em9
      [146.83, 185.0, 220.0, 277.18, 329.63],  // Dmaj9
      [130.81, 164.81, 196.0, 246.94],         // Cmaj7
      [123.47, 185.0, 220.0, 293.66],          // Bm7
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 6, vel: 0.92 },
      { step: 7, bar: 0, dur: 4, vel: 0.68 },
      { step: 14, bar: 0, dur: 2, vel: 0.52 },
      { step: 16, bar: 1, dur: 6, vel: 0.9 },
      { step: 23, bar: 1, dur: 4, vel: 0.68 },
      { step: 30, bar: 1, dur: 2, vel: 0.52 },
      { step: 32, bar: 2, dur: 6, vel: 0.92 },
      { step: 39, bar: 2, dur: 4, vel: 0.68 },
      { step: 48, bar: 3, dur: 6, vel: 0.92 },
      { step: 55, bar: 3, dur: 5, vel: 0.7 },
    ],
    bassSteps: {
      0: 82.41, 6: 82.41, 10: 123.47, 14: 98.0,
      16: 73.42, 22: 73.42, 26: 110.0, 30: 82.41,
      32: 65.41, 38: 65.41, 42: 98.0, 46: 73.42,
      48: 61.74, 54: 61.74, 58: 92.5, 62: 73.42,
    },
    hook: {
      0: [659.25, 0.72, 2], 4: [783.99, 0.76, 3], 11: [659.25, 0.64, 2],
      16: [587.33, 0.74, 2], 20: [739.99, 0.74, 3], 27: [587.33, 0.62, 2],
      32: [523.25, 0.76, 2], 36: [659.25, 0.78, 3], 43: [783.99, 0.7, 2],
      48: [587.33, 0.72, 2], 52: [659.25, 0.7, 3], 59: [493.88, 0.66, 3],
    },
    kickSteps: [0, 6, 10, 16, 22, 26, 32, 38, 42, 48, 54, 58],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [9, 15, 25, 31, 41, 47, 57, 63],
    openHatSteps: [14, 30, 46, 62],
    hookWave: 'triangle',
    rhodesCutoff: 1700,
    masterCutoff: 3600,
    vinylLevel: 0.008,
    tremoloHz: 3.8,
    tremoloDepth: 0.1,
  },

  // BATTLE LATE — Uplifting Golden-Hour Drive (110 BPM, Am9 -> G6 -> Fmaj9 -> E7sus4)
  late: {
    bpm: 110,
    swing: 0.55,
    chords: [
      [110.0, 196.0, 246.94, 261.63, 329.63], // Am9
      [196.0, 246.94, 293.66, 329.63],        // G6
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
      [164.81, 220.0, 246.94, 293.66],        // E7sus4
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 6, vel: 0.94 },
      { step: 8, bar: 0, dur: 6, vel: 0.8 },
      { step: 16, bar: 1, dur: 6, vel: 0.92 },
      { step: 24, bar: 1, dur: 6, vel: 0.8 },
      { step: 32, bar: 2, dur: 6, vel: 0.94 },
      { step: 40, bar: 2, dur: 6, vel: 0.82 },
      { step: 48, bar: 3, dur: 6, vel: 0.92 },
      { step: 56, bar: 3, dur: 6, vel: 0.86 },
    ],
    bassSteps: {
      0: 55.0, 3: 55.0, 6: 82.41, 10: 55.0, 14: 65.41,
      16: 98.0, 19: 98.0, 22: 73.42, 26: 98.0, 30: 82.41,
      32: 87.31, 35: 87.31, 38: 130.81, 42: 87.31, 46: 73.42,
      48: 82.41, 51: 82.41, 54: 123.47, 58: 82.41, 62: 98.0,
    },
    hook: {
      2: [659.25, 0.78, 2], 6: [783.99, 0.78, 2], 10: [880.0, 0.82, 4],
      18: [783.99, 0.76, 2], 22: [659.25, 0.76, 2], 26: [587.33, 0.72, 4],
      34: [523.25, 0.8, 2], 38: [659.25, 0.78, 2], 42: [783.99, 0.82, 4],
      50: [880.0, 0.8, 2], 54: [783.99, 0.75, 2], 58: [659.25, 0.74, 4],
    },
    kickSteps: [0, 3, 8, 10, 16, 19, 24, 26, 32, 35, 40, 42, 48, 51, 56, 58],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [7, 15, 23, 31, 39, 47, 55, 63],
    openHatSteps: [6, 14, 22, 30, 38, 46, 54, 62],
    hookWave: 'triangle',
    rhodesCutoff: 1850,
    masterCutoff: 3900,
    vinylLevel: 0.006,
    tremoloHz: 4.1,
    tremoloDepth: 0.1,
  },

  // BOSS WAVE — Moody Punchy Minor-9th Groove (114 BPM, Dm9 -> Bbmaj9 -> Gm9 -> A7alt)
  boss: {
    bpm: 114,
    swing: 0.54,
    chords: [
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [116.54, 174.61, 220.0, 261.63, 293.66], // Bbmaj9
      [196.0, 233.08, 293.66, 349.23, 440.0],  // Gm9
      [110.0, 174.61, 196.0, 261.63, 311.13],  // A7alt tension
    ],
    rhodesHits: [
      { step: 0, bar: 0, dur: 5, vel: 0.96 },
      { step: 6, bar: 0, dur: 3, vel: 0.72 },
      { step: 11, bar: 0, dur: 3, vel: 0.78 },
      { step: 16, bar: 1, dur: 5, vel: 0.94 },
      { step: 22, bar: 1, dur: 3, vel: 0.72 },
      { step: 27, bar: 1, dur: 3, vel: 0.76 },
      { step: 32, bar: 2, dur: 5, vel: 0.94 },
      { step: 38, bar: 2, dur: 3, vel: 0.74 },
      { step: 43, bar: 2, dur: 3, vel: 0.76 },
      { step: 48, bar: 3, dur: 5, vel: 0.98 },
      { step: 54, bar: 3, dur: 4, vel: 0.8 },
      { step: 60, bar: 3, dur: 3, vel: 0.86 },
    ],
    bassSteps: {
      0: 73.42, 3: 73.42, 6: 73.42, 10: 110.0, 14: 82.41,
      16: 58.27, 19: 58.27, 22: 58.27, 26: 87.31, 30: 65.41,
      32: 98.0, 35: 98.0, 38: 98.0, 42: 73.42, 46: 82.41,
      48: 55.0, 51: 55.0, 54: 82.41, 58: 73.42, 62: 65.41,
    },
    hook: {
      0: [587.33, 0.78, 2], 4: [659.25, 0.75, 2], 10: [523.25, 0.72, 3],
      16: [587.33, 0.76, 2], 20: [698.46, 0.8, 3], 27: [587.33, 0.68, 2],
      32: [659.25, 0.78, 2], 36: [783.99, 0.82, 3], 42: [698.46, 0.75, 3],
      48: [622.25, 0.82, 2], 52: [587.33, 0.78, 2], 58: [554.37, 0.8, 4],
    },
    kickSteps: [0, 3, 6, 10, 16, 19, 22, 26, 32, 35, 38, 42, 48, 51, 54, 58, 62],
    snareSteps: [4, 12, 20, 28, 36, 44, 52, 60],
    ghostSnareSteps: [7, 15, 23, 31, 39, 47, 55, 63],
    openHatSteps: [14, 30, 46, 62],
    hookWave: 'triangle',
    rhodesCutoff: 1500,
    masterCutoff: 3500,
    vinylLevel: 0.006,
    tremoloHz: 4.5,
    tremoloDepth: 0.12,
  },
};

type AudioCategory = 'combat' | 'summon' | 'ui' | 'event';

const CATEGORY_CAPS: Record<AudioCategory, number> = {
  combat: 5,
  summon: 3,
  ui: 4,
  event: 5,
};

function makeSoftSaturationCurve(amount = 1.45): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buf);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / norm;
  }
  return curve;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private sfxEchoSend: DelayNode | null = null;
  private musicBus: GainNode | null = null;
  private musicMasterFilter: BiquadFilterNode | null = null;
  private musicSidechainGain: GainNode | null = null;
  private rhodesBus: GainNode | null = null;
  private rhodesTremoloLfo: OscillatorNode | null = null;
  private rhodesTremoloGain: GainNode | null = null;
  private vinylSrc: AudioBufferSourceNode | null = null;
  private vinylGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicDelayL: DelayNode | null = null;
  private musicDelayR: DelayNode | null = null;
  private ambienceBus: GainNode | null = null;
  private ambienceSrc: AudioBufferSourceNode | null = null;
  private ambienceLfo: OscillatorNode | null = null;
  private ambienceChimeTimer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  // Unit SFX sit punchy & clear above the warm lo-fi groove
  private volume = 0.68;
  private musicVolume = 0.21;
  private activeSfxVoices = 0;
  private readonly maxSfxVoices = 16;
  private categoryVoices: Record<AudioCategory, number> = {
    combat: 0,
    summon: 0,
    ui: 0,
    event: 0,
  };

  private lastShotTime = 0;
  private lastShotByUnit: Record<number, number> = {};
  private lastHitTime = 0;
  private lastCritTime = 0;
  private lastSummonTime = 0;
  private lastTreeDmgTime = 0;
  private lastDisruptorTime = 0;
  private lastUiTapTime = 0;
  private lastChimeTime = 0;

  private musicScene: MusicScene = 'silent';
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;
  private unlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'running' && this.musicScene !== 'silent') {
        if (this.musicTimerId === null) this.startMusicLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    // Delegated crisp tactile button-press foley across every UI control
    document.addEventListener(
      'click',
      (ev) => {
        if (this.muted) return;
        const target = ev.target as HTMLElement | null;
        const el = target?.closest('button, [role="tab"], [role="button"]');
        if (!el || el.hasAttribute('disabled')) return;
        const sfxHint = el.getAttribute('data-sfx');
        if (sfxHint === 'none') return;
        if (sfxHint === 'tab') {
          this.playUiTab();
        } else if (sfxHint === 'close') {
          this.playUiClose();
        } else if (sfxHint === 'open') {
          this.playUiOpen();
        } else if (sfxHint === 'confirm') {
          this.playUiConfirm();
        } else if (sfxHint === 'error') {
          this.playUiError();
        } else if (el.getAttribute('aria-label')?.toLowerCase().includes('close')) {
          this.playUiClose();
        } else {
          this.playUiTap();
        }
      },
      true
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopMusicLoop();
      } else if (!this.muted && this.musicScene !== 'silent') {
        this.startMusicLoop();
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master Analog-Warmth Chain: Compressor -> Soft Saturator -> Safety Limiter
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 16;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;

      const saturator = ctx.createWaveShaper();
      saturator.curve = makeSoftSaturationCurve(1.35);
      saturator.oversample = '2x';

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3.5;
      limiter.knee.value = 3;
      limiter.ratio.value = 18;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;

      comp.connect(saturator);
      saturator.connect(limiter);
      limiter.connect(ctx.destination);

      // Crisp SFX Bus (opened up to 5.8kHz so arcade pops & chimes sparkle cleanly)
      const sfxFilter = ctx.createBiquadFilter();
      sfxFilter.type = 'lowpass';
      sfxFilter.frequency.value = 5800;
      sfxFilter.Q.value = 0.5;
      sfxFilter.connect(comp);

      const sfx = ctx.createGain();
      sfx.gain.value = this.volume;
      sfx.connect(sfxFilter);
      this.sfxBus = sfx;

      // Subtle Space/Shimmer Send for melodic SFX (chimes, lasers, portals, upgrades)
      const sfxDelay = ctx.createDelay(0.4);
      sfxDelay.delayTime.value = 0.115;
      const sfxEchoFilt = ctx.createBiquadFilter();
      sfxEchoFilt.type = 'bandpass';
      sfxEchoFilt.frequency.value = 1800;
      sfxEchoFilt.Q.value = 0.65;
      const sfxEchoFb = ctx.createGain();
      sfxEchoFb.gain.value = 0.22;
      const sfxEchoOut = ctx.createGain();
      sfxEchoOut.gain.value = 0.24;
      sfxDelay.connect(sfxEchoFilt);
      sfxEchoFilt.connect(sfxEchoFb);
      sfxEchoFb.connect(sfxDelay);
      sfxEchoFilt.connect(sfxEchoOut);
      sfxEchoOut.connect(sfxFilter);
      this.sfxEchoSend = sfxDelay;

      // Shared Music Ducking Bus -> Gentle Warm Low-Pass Tilt Filter -> Compressor
      const duck = ctx.createGain();
      duck.gain.value = 1.0;
      duck.connect(comp);
      this.musicDuckGain = duck;

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.value = 3250;
      masterFilter.Q.value = 0.45;
      masterFilter.connect(duck);
      this.musicMasterFilter = masterFilter;

      const mus = ctx.createGain();
      mus.gain.value = this.musicVolume;
      mus.connect(masterFilter);
      this.musicBus = mus;

      // Kick-Triggered Sidechain Breathing Bus (Rhodes + Sub-Bass duck gently together)
      const sc = ctx.createGain();
      sc.gain.value = 1.0;
      sc.connect(mus);
      this.musicSidechainGain = sc;

      // Warm Stereo-Feel Rhodes Bus with Subtle Slow Tremolo
      const rGain = ctx.createGain();
      rGain.gain.value = 1.0;
      rGain.connect(sc);
      this.rhodesBus = rGain;

      const tremLfo = ctx.createOscillator();
      tremLfo.type = 'sine';
      tremLfo.frequency.value = 3.1;
      const tremDepth = ctx.createGain();
      tremDepth.gain.value = 0.14;
      tremLfo.connect(tremDepth);
      tremDepth.connect(rGain.gain);
      tremLfo.start();
      this.rhodesTremoloLfo = tremLfo;
      this.rhodesTremoloGain = tremDepth;

      const amb = ctx.createGain();
      amb.gain.value = 0; // Nature ambience removed per user request
      amb.connect(duck);
      this.ambienceBus = amb;

      // Subtle Tempo-Synced Filtered Delay Send (only for sparse high hook notes)
      const dL = ctx.createDelay(0.6);
      dL.delayTime.value = 0.268;
      const dR = ctx.createDelay(0.6);
      dR.delayTime.value = 0.402;
      const fbL = ctx.createGain();
      fbL.gain.value = 0.18;
      const fbR = ctx.createGain();
      fbR.gain.value = 0.15;
      const dFilt = ctx.createBiquadFilter();
      dFilt.type = 'lowpass';
      dFilt.frequency.value = 1850;
      const dOut = ctx.createGain();
      dOut.gain.value = 0.28;

      dL.connect(dFilt);
      dR.connect(dFilt);
      dFilt.connect(fbL);
      fbL.connect(dR);
      dFilt.connect(fbR);
      fbR.connect(dL);
      dFilt.connect(dOut);
      dOut.connect(mus);
      this.musicDelayL = dL;
      this.musicDelayR = dR;

      // Smooth Pink-Weighted Noise Buffer (1.4s loopable)
      const len = Math.floor(ctx.sampleRate * 1.4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.6));
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private duckMusic(depth = 0.64, holdSec = 0.28) {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(depth, now, 0.025);
    this.musicDuckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.18);
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(m ? 0 : this.musicVolume, this.ctx.currentTime, 0.03);
    }
    if (m) {
      this.stopMusicLoop();
    } else if (this.musicScene !== 'silent') {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicScene(scene: MusicScene) {
    if (this.musicScene === scene) return;
    this.musicScene = scene;
    this.musicStep = 0;
    this.stopMusicLoop();
    this.stopAmbienceLoop();
    if (!this.muted && scene !== 'silent') {
      this.startMusicLoop();
    }
  }

  private startAmbienceLoop() {
    if (this.ambienceBus && this.ctx) {
      this.ambienceBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  private stopAmbienceLoop() {
    if (this.ambienceChimeTimer !== null) {
      clearInterval(this.ambienceChimeTimer);
      this.ambienceChimeTimer = null;
    }
    if (this.ambienceSrc) {
      try {
        this.ambienceSrc.stop();
        this.ambienceSrc.disconnect();
      } catch {}
      this.ambienceSrc = null;
    }
    if (this.ambienceLfo) {
      try {
        this.ambienceLfo.stop();
        this.ambienceLfo.disconnect();
      } catch {}
      this.ambienceLfo = null;
    }
  }

  private stopMusicLoop() {
    if (this.musicTimerId !== null) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.stopVinylBed();
  }

  private startVinylBed(level: number) {
    this.stopVinylBed();
    if (!this.ctx || !this.musicBus || !this.noiseBuffer || level <= 0.001) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.55;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.55);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    src.start();
    this.vinylSrc = src;
    this.vinylGain = g;
  }

  private stopVinylBed() {
    if (this.vinylSrc) {
      try {
        this.vinylSrc.stop();
        this.vinylSrc.disconnect();
      } catch {}
      this.vinylSrc = null;
    }
    if (this.vinylGain) {
      try {
        this.vinylGain.disconnect();
      } catch {}
      this.vinylGain = null;
    }
  }

  private playRhodesChord(
    now: number,
    chord: number[],
    durSec: number,
    vel: number,
    cutoffHz: number
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.rhodesBus) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz * 1.18, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(580, cutoffHz * 0.62), now + durSec * 0.85);
    filter.Q.value = 0.55;
    filter.connect(this.rhodesBus);

    const perVoiceGain = (0.044 * vel) / Math.max(1, Math.sqrt(chord.length / 4));

    chord.forEach((freq, ci) => {
      // Subtle human strum roll (~6ms between fingers)
      const t = now + ci * 0.0065;
      // Soft tape warmth detune
      const detuneCents = (ci % 2 === 0 ? -2.2 : 2.6) + (Math.random() - 0.5) * 1.6;

      // Fundamental warm body
      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(freq, t);
      body.detune.setValueAtTime(detuneCents, t);

      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0004, t);
      bg.gain.linearRampToValueAtTime(perVoiceGain, t + 0.018);
      bg.gain.exponentialRampToValueAtTime(perVoiceGain * 0.42, t + Math.min(0.45, durSec * 0.4));
      bg.gain.exponentialRampToValueAtTime(0.0004, t + durSec);

      body.connect(bg);
      bg.connect(filter);
      body.start(t);
      body.stop(t + durSec + 0.04);

      // Authentic electric-piano tine bell (2nd harmonic decaying smoothly)
      const tine = ctx.createOscillator();
      tine.type = 'sine';
      tine.frequency.setValueAtTime(freq * 2, t);
      tine.detune.setValueAtTime(detuneCents * 0.6, t);

      const tg = ctx.createGain();
      const tinePeak = perVoiceGain * (ci >= 2 ? 0.28 : 0.16);
      tg.gain.setValueAtTime(0.0004, t);
      tg.gain.linearRampToValueAtTime(tinePeak, t + 0.008);
      tg.gain.exponentialRampToValueAtTime(0.0004, t + Math.min(0.32, durSec * 0.32));

      tine.connect(tg);
      tg.connect(filter);
      tine.start(t);
      tine.stop(t + Math.min(0.36, durSec * 0.36));
    });
  }

  private scheduleMusicStep(now: number, step16Sec: number, idx: number) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.musicSidechainGain) return;
    const theme = LOFI_THEMES[this.musicScene === 'silent' ? 'lobby' : this.musicScene];

    // 1. Kick (triggers warm sidechain duck on Rhodes + Bass so the pocket breathes!)
    if (theme.kickSteps.includes(idx)) {
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.type = 'sine';
      const isDownbeat = idx % 16 === 0;
      k.frequency.setValueAtTime(118, now);
      k.frequency.exponentialRampToValueAtTime(42, now + 0.095);
      kg.gain.setValueAtTime(0.001, now);
      kg.gain.linearRampToValueAtTime(isDownbeat ? 0.21 : 0.165, now + 0.005);
      kg.gain.exponentialRampToValueAtTime(0.0005, now + 0.19);
      k.connect(kg);
      kg.connect(this.musicBus);
      k.start(now);
      k.stop(now + 0.21);

      // Gentle low-thump sidechain breathe
      this.musicSidechainGain.gain.cancelScheduledValues(now);
      this.musicSidechainGain.gain.setValueAtTime(isDownbeat ? 0.56 : 0.68, now);
      this.musicSidechainGain.gain.exponentialRampToValueAtTime(1.0, now + Math.min(0.24, step16Sec * 2.1));
    }

    // 2. Laid-back Warm Rim / Snare on backbeats (slightly relaxed +9ms behind grid for real feel)
    if (theme.snareSteps.includes(idx) && this.noiseBuffer) {
      const t = now + 0.009;
      const sn = ctx.createBufferSource();
      sn.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 0.9;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.072, t);
      sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.105);
      sn.connect(bp);
      bp.connect(sg);
      sg.connect(this.musicBus);
      sn.start(t);
      sn.stop(t + 0.12);

      // Soft woody rim body
      const rim = ctx.createOscillator();
      const rg = ctx.createGain();
      rim.type = 'triangle';
      rim.frequency.setValueAtTime(215, t);
      rim.frequency.exponentialRampToValueAtTime(125, t + 0.045);
      rg.gain.setValueAtTime(0.055, t);
      rg.gain.exponentialRampToValueAtTime(0.0005, t + 0.055);
      rim.connect(rg);
      rg.connect(this.musicBus);
      rim.start(t);
      rim.stop(t + 0.065);
    }

    // 3. Whisper-quiet ghost snares for head-nod groove
    if (theme.ghostSnareSteps.includes(idx) && this.noiseBuffer) {
      const gs = ctx.createBufferSource();
      gs.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2100;
      hp.Q.value = 1.2;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.018, now);
      gg.gain.exponentialRampToValueAtTime(0.0005, now + 0.042);
      gs.connect(hp);
      hp.connect(gg);
      gg.connect(this.musicBus);
      gs.start(now);
      gs.stop(now + 0.05);
    }

    // 4. Soft brushed swung hi-hats on every 8th note (humanized velocity)
    if (idx % 2 === 0 && this.noiseBuffer) {
      const isOpen = theme.openHatSteps.includes(idx);
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = isOpen ? 4600 : 5600;
      const hg = ctx.createGain();
      const vel = idx % 4 === 0 ? 0.032 : 0.02;
      hg.gain.setValueAtTime(isOpen ? 0.038 : vel, now);
      hg.gain.exponentialRampToValueAtTime(0.0005, now + (isOpen ? 0.145 : 0.042));
      hat.connect(hp);
      hp.connect(hg);
      hg.connect(this.musicBus);
      hat.start(now);
      hat.stop(now + (isOpen ? 0.16 : 0.05));
    }

    // 5. Lush Warm Rhodes 7th/9th Chords
    for (const hit of theme.rhodesHits) {
      if (hit.step === idx) {
        const chord = theme.chords[hit.bar % theme.chords.length];
        this.playRhodesChord(
          now,
          chord,
          hit.dur * step16Sec,
          hit.vel,
          theme.rhodesCutoff
        );
      }
    }

    // 6. Clean Warm Sub-Bass (strictly below 220 Hz, glued to kick)
    const bassFreq = theme.bassSteps[idx];
    if (bassFreq) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(bassFreq, now);
      const warm = ctx.createOscillator();
      warm.type = 'triangle';
      warm.frequency.setValueAtTime(bassFreq, now);
      const bf = ctx.createBiquadFilter();
      bf.type = 'lowpass';
      bf.frequency.value = 230;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0005, now);
      bg.gain.linearRampToValueAtTime(0.115, now + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0005, now + step16Sec * 3.1);
      sub.connect(bf);
      warm.connect(bf);
      bf.connect(bg);
      bg.connect(this.musicSidechainGain);
      sub.start(now);
      warm.start(now);
      sub.stop(now + step16Sec * 3.3);
      warm.stop(now + step16Sec * 3.3);
    }

    // 7. Sparse Catchy Top Bell / Kalimba Hook (high octave, plenty of rests, subtle synced echo)
    const hookNote = theme.hook[idx];
    if (hookNote) {
      const [freq, vel, durSteps] = hookNote;
      const osc = ctx.createOscillator();
      osc.type = theme.hookWave;
      osc.frequency.setValueAtTime(freq, now);
      const hf = ctx.createBiquadFilter();
      hf.type = 'lowpass';
      hf.frequency.setValueAtTime(2450, now);
      hf.frequency.exponentialRampToValueAtTime(1100, now + durSteps * step16Sec);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0004, now);
      hg.gain.linearRampToValueAtTime(0.048 * vel, now + 0.014);
      hg.gain.exponentialRampToValueAtTime(0.0004, now + durSteps * step16Sec * 0.95);
      osc.connect(hf);
      hf.connect(hg);
      hg.connect(this.musicBus);
      if (idx % 4 === 0 && this.musicDelayL) hg.connect(this.musicDelayL);
      else if (this.musicDelayR) hg.connect(this.musicDelayR);
      osc.start(now);
      osc.stop(now + durSteps * step16Sec + 0.04);
    }
  }

  private startMusicLoop() {
    this.stopMusicLoop();
    this.stopAmbienceLoop();
    if (this.muted || this.musicScene === 'silent') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus || ctx.state !== 'running') return;

    const theme = LOFI_THEMES[this.musicScene];
    const beatSec = 60 / theme.bpm;

    // Update master warmth filter, tempo-synced echo taps, and Rhodes tremolo
    if (this.musicMasterFilter) {
      this.musicMasterFilter.frequency.setTargetAtTime(theme.masterCutoff, ctx.currentTime, 0.12);
    }
    if (this.rhodesTremoloLfo && this.rhodesTremoloGain) {
      this.rhodesTremoloLfo.frequency.setTargetAtTime(theme.tremoloHz, ctx.currentTime, 0.1);
      this.rhodesTremoloGain.gain.setTargetAtTime(theme.tremoloDepth, ctx.currentTime, 0.1);
    }
    if (this.musicDelayL && this.musicDelayR) {
      // Dotted 8th & quarter echo synced exactly to the groove BPM
      this.musicDelayL.delayTime.setTargetAtTime(Math.min(0.55, beatSec * 0.75), ctx.currentTime, 0.08);
      this.musicDelayR.delayTime.setTargetAtTime(Math.min(0.58, beatSec * 0.5), ctx.currentTime, 0.08);
    }
    this.startVinylBed(theme.vinylLevel);

    this.nextNoteTime = ctx.currentTime + 0.06;
    const lookaheadMs = 28;
    const scheduleAheadSec = 0.16;

    this.musicTimerId = window.setInterval(() => {
      if (this.muted || this.musicScene === 'silent' || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const activeTheme = LOFI_THEMES[this.musicScene];
      const step16 = 60 / activeTheme.bpm / 4; // 16th-note resolution
      // Swing pushes odd 16th notes softly behind the beat for real lo-fi pocket
      const swingDelta = (activeTheme.swing - 0.5) * 2 * step16;
      if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const idx = this.musicStep % 64;
        const swingOffset = idx % 2 === 1 ? swingDelta : 0;
        this.scheduleMusicStep(this.nextNoteTime + swingOffset, step16, idx);
        this.nextNoteTime += step16;
        this.musicStep = (this.musicStep + 1) % 64;
      }
    }, lookaheadMs);
  }

  public playPortalShimmer() {
    this.playTone(392, 784, 0.34, 'sine', 0.14, 0, true, 'event', 4200, true);
    this.playTone(587.33, 1174.66, 0.42, 'sine', 0.1, 0.06, true, 'event', 4600, true);
  }

  public playChatPop() {
    this.playTone(640, 920, 0.085, 'sine', 0.11, 0, true, 'ui', 4200, false);
  }

  private canAllocateVoice(category: AudioCategory, bypassCap: boolean): boolean {
    if (bypassCap) return this.activeSfxVoices < this.maxSfxVoices + 3;
    if (this.activeSfxVoices >= this.maxSfxVoices) return false;
    return this.categoryVoices[category] < CATEGORY_CAPS[category];
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    bypassCap = false,
    category: AudioCategory = 'combat',
    filterHz = 4200,
    sendEcho = false
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (!this.canAllocateVoice(category, bypassCap)) return;

    const now = ctx.currentTime + 0.006 + delaySec;
    const osc = ctx.createOscillator();
    const vFilter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(38, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq), now + duration);

    vFilter.type = 'lowpass';
    vFilter.frequency.setValueAtTime(
      type === 'sawtooth' || type === 'square' ? Math.min(2800, filterHz) : filterHz,
      now
    );
    vFilter.Q.value = 0.7;

    const concurrencyScale = Math.max(0.62, 1 - this.activeSfxVoices * 0.032);
    const peak = Math.min(0.42, gainPeak * concurrencyScale);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, duration * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vFilter);
    vFilter.connect(g);
    g.connect(this.sfxBus);
    if (sendEcho && this.sfxEchoSend) {
      g.connect(this.sfxEchoSend);
    }

    this.activeSfxVoices++;
    this.categoryVoices[category]++;
    osc.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      this.categoryVoices[category] = Math.max(0, this.categoryVoices[category] - 1);
    };
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoise(
    duration: number,
    filterHz: number,
    gainPeak: number,
    delaySec = 0,
    category: AudioCategory = 'combat',
    bypassCap = false,
    filterType: BiquadFilterType = 'bandpass',
    endFilterHz?: number,
    sendEcho = false
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    if (!this.canAllocateVoice(category, bypassCap)) return;

    const now = ctx.currentTime + 0.006 + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.min(4800, filterHz), now);
    if (endFilterHz) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, endFilterHz), now + duration);
    }
    filter.Q.value = 1.05;

    const concurrencyScale = Math.max(0.62, 1 - this.activeSfxVoices * 0.032);
    const peak = Math.min(0.32, gainPeak * concurrencyScale);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    if (sendEcho && this.sfxEchoSend) {
      g.connect(this.sfxEchoSend);
    }

    this.activeSfxVoices++;
    this.categoryVoices[category]++;
    src.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      this.categoryVoices[category] = Math.max(0, this.categoryVoices[category] - 1);
    };
    src.start(now);
    src.stop(now + duration + 0.025);
  }

  public playUiTap() {
    const now = performance.now();
    if (now - this.lastUiTapTime < 48) return;
    this.lastUiTapTime = now;
    const j = 0.96 + Math.random() * 0.08;
    // Juicy tactile mechanical-glass pop + shimmering harmonic sparkle
    this.playTone(540 * j, 920 * j, 0.048, 'triangle', 0.16, 0, false, 'ui', 4800, false);
    this.playTone(1320 * j, 1760 * j, 0.042, 'sine', 0.095, 0.008, false, 'ui', 5400, true);
  }

  public playUiTab() {
    const now = performance.now();
    if (now - this.lastUiTapTime < 45) return;
    this.lastUiTapTime = now;
    this.playTone(680, 1020, 0.055, 'sine', 0.14, 0, false, 'ui', 5000, false);
    this.playTone(1020, 1360, 0.045, 'triangle', 0.07, 0.014, false, 'ui', 5200, false);
  }

  public playUiOpen() {
    this.playTone(440, 880, 0.11, 'sine', 0.15, 0, true, 'ui', 4800, true);
    this.playTone(659.25, 1318.5, 0.14, 'triangle', 0.1, 0.035, true, 'ui', 5200, true);
    this.playNoise(0.08, 2800, 0.05, 0, 'ui', false, 'bandpass', 4200, false);
  }

  public playUiClose() {
    this.playTone(680, 360, 0.085, 'triangle', 0.13, 0, true, 'ui', 3800, false);
    this.playTone(420, 260, 0.075, 'sine', 0.07, 0.018, true, 'ui', 3200, false);
  }

  public playUiConfirm() {
    this.playTone(587.33, 880, 0.095, 'triangle', 0.18, 0, true, 'ui', 4800, true);
    this.playTone(880, 1318.51, 0.15, 'sine', 0.16, 0.045, true, 'ui', 5400, true);
  }

  public playUiError() {
    this.playTone(210, 155, 0.09, 'sawtooth', 0.13, 0, true, 'ui', 1600, false);
    this.playTone(175, 128, 0.11, 'sawtooth', 0.11, 0.075, true, 'ui', 1400, false);
  }

  public playWorldWarp() {
    this.duckMusic(0.45, 0.52);
    this.playTone(280, 1080, 0.34, 'sine', 0.21, 0, true, 'event', 4600, true);
    this.playTone(420, 1520, 0.32, 'triangle', 0.14, 0.05, true, 'event', 5000, true);
    this.playNoise(0.28, 1200, 0.11, 0.02, 'event', true, 'bandpass', 3600, true);
  }

  public playJump() {
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(230 * j, 580 * j, 0.14, 'triangle', 0.19, 0, false, 'ui', 3800);
    this.playNoise(0.08, 1200, 0.06, 0, 'ui', false, 'bandpass', 2400);
  }

  public playHeroAbility(heroId: string) {
    this.duckMusic(0.54, 0.5);
    if (heroId === 'jm') {
      // Time-Stop Clockwork Drop + Sub Resonance
      this.playTone(1320, 195, 0.48, 'sine', 0.22, 0, true, 'event', 4200, true);
      this.playTone(880, 260, 0.42, 'triangle', 0.16, 0.04, true, 'event', 3600, true);
      this.playTone(110, 52, 0.36, 'sine', 0.22, 0.02, true, 'event', 600);
    } else if (heroId === 'raizel') {
      // Overdrive Blazing Surge
      this.playTone(293.66, 783.99, 0.32, 'sawtooth', 0.18, 0, true, 'event', 2400, true);
      this.playTone(440, 1174.66, 0.32, 'triangle', 0.16, 0.04, true, 'event', 3400, true);
      this.playNoise(0.24, 1800, 0.15, 0.02, 'event', true, 'bandpass', 600, true);
    } else {
      // Swarm Command Brass-Synth Fanfare
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playTone(f, f * 1.06, 0.18, 'triangle', 0.18, i * 0.05, true, 'event', 3600, true);
      });
      this.playNoise(0.18, 1600, 0.11, 0.04, 'event', true);
    }
  }

  public playPlace() {
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(165 * j, 115 * j, 0.09, 'sine', 0.2, 0, false, 'ui', 900);
    this.playTone(392 * j, 784 * j, 0.11, 'triangle', 0.17, 0.015, false, 'ui', 3800, true);
    this.playNoise(0.06, 1500, 0.08, 0, 'ui', false, 'bandpass', 700);
  }

  public playUpgrade() {
    this.playTone(523.25, 659.25, 0.12, 'triangle', 0.19, 0, false, 'ui', 4200, true);
    this.playTone(659.25, 1046.5, 0.18, 'sine', 0.2, 0.065, false, 'ui', 4800, true);
    this.playTone(1046.5, 1318.5, 0.16, 'sine', 0.12, 0.11, false, 'ui', 5200, true);
  }

  public playTraitUnlock() {
    this.duckMusic(0.6, 0.42);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, f * 1.03, 0.24, 'triangle', 0.18, i * 0.055, true, 'event', 4200, true);
    });
    this.playNoise(0.22, 2400, 0.09, 0.04, 'event', true, 'highpass', undefined, true);
  }

  public playDisruptorBurst() {
    const now = performance.now();
    if (now - this.lastDisruptorTime < 160) return;
    this.lastDisruptorTime = now;
    const j = 0.94 + Math.random() * 0.12;
    this.playTone(230 * j, 62, 0.24, 'triangle', 0.15, 0, false, 'combat', 1400);
    this.playTone(720 * j, 260, 0.18, 'sawtooth', 0.09, 0.015, false, 'combat', 2200, true);
    this.playNoise(0.16, 1150, 0.095, 0, 'combat', false, 'bandpass', 420);
  }

  public playSell() {
    this.playTone(880, 523.25, 0.12, 'sine', 0.17, 0, false, 'ui', 4200, true);
    this.playTone(659.25, 1046.5, 0.15, 'triangle', 0.15, 0.05, false, 'ui', 4600, true);
  }

  public playDewdropChime() {
    const now = performance.now();
    if (now - this.lastChimeTime < 340) return;
    this.lastChimeTime = now;
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(987.77 * j, 1318.51 * j, 0.13, 'sine', 0.12, 0, false, 'ui', 5200, true);
    this.playTone(1479.98 * j, 1975.53 * j, 0.14, 'sine', 0.075, 0.045, false, 'ui', 5600, true);
  }

  public playPlantShoot(unitId: number) {
    const now = performance.now();
    const lastForUnit = this.lastShotByUnit[unitId] || 0;
    if (now - this.lastShotTime < 75 || now - lastForUnit < 155) return;
    this.lastShotTime = now;
    this.lastShotByUnit[unitId] = now;
    const j = 0.93 + Math.random() * 0.14;

    if (unitId === 19 || unitId === 20) {
      // Solar Helios & World-Tree Yggdrasil: Loud radiant chordal shimmer + beam snap
      this.playTone(660 * j, 310 * j, 0.18, 'triangle', 0.2, 0, false, 'combat', 3800, true);
      this.playTone(990 * j, 1320 * j, 0.16, 'sine', 0.15, 0.01, false, 'combat', 5000, true);
      this.playNoise(0.11, 2200, 0.11, 0, 'combat', false, 'bandpass', 900);
    } else if (unitId === 11) {
      // Crystal Cactus Sniper: Loud railgun crack + piercing zip
      this.playTone(1240 * j, 290 * j, 0.16, 'sawtooth', 0.19, 0, false, 'combat', 2800, true);
      this.playNoise(0.075, 3200, 0.16, 0, 'combat', false, 'highpass');
    } else if (unitId === 15 || unitId === 18) {
      // Lotus Prism & Orchid Tesla: Loud electric arc zap + crystalline ring
      this.playTone(840 * j, 410 * j, 0.14, 'sawtooth', 0.16, 0, false, 'combat', 2800, true);
      this.playTone(1260 * j, 1620 * j, 0.12, 'sine', 0.12, 0.01, false, 'combat', 5000, true);
    } else if (unitId === 8 || unitId === 13 || unitId === 17) {
      // Root-Thumper, Mortar Oak & Tectonic Bonsai: Huge punchy sub-thump + rocky crunch
      this.playTone(155 * j, 46, 0.21, 'triangle', 0.29, 0, false, 'combat', 1100);
      this.playNoise(0.13, 820, 0.17, 0, 'combat', false, 'lowpass', 320);
    } else if (unitId === 14 || unitId === 16) {
      // Snapdragon Inferno & Venus Void-Snapper: Loud flame whoosh / void jaw crunch
      if (unitId === 14) {
        this.playNoise(0.18, 1200 * j, 0.19, 0, 'combat', false, 'bandpass', 380);
        this.playTone(220 * j, 130, 0.14, 'triangle', 0.14, 0, false, 'combat', 1600);
      } else {
        this.playTone(240 * j, 82, 0.17, 'sawtooth', 0.19, 0, false, 'combat', 1800, true);
        this.playNoise(0.095, 1800, 0.15, 0.01, 'combat');
      }
    } else if (unitId === 6 || unitId === 7) {
      // Moss Catapult & Dandelion Flak Cannon: Punchy launcher thump + airburst pop
      this.playTone(240 * j, 95, 0.14, 'triangle', 0.21, 0, false, 'combat', 1900);
      this.playNoise(0.1, 1400, 0.13, 0.01, 'combat', false, 'bandpass', 700);
    } else if (unitId === 9 || unitId === 12) {
      // Dew-Drop Pitcher & Acidic Vat: Loud bubbly launch + splash fizz
      this.playTone(340 * j, 690 * j, 0.11, 'sine', 0.18, 0, false, 'combat', 3800);
      this.playNoise(0.08, 2400, 0.11, 0.015, 'combat', false, 'bandpass', 1100);
    } else if (unitId === 4 || unitId === 5) {
      // Thorn Bramble & Clover Dart: Crisp whip-snap needle zip
      this.playTone(860 * j, 360 * j, 0.085, 'triangle', 0.15, 0, false, 'combat', 4000);
      this.playNoise(0.05, 2900, 0.11, 0, 'combat', false, 'highpass');
    } else {
      // Peashooter Sprout (#3) & Twin-Pod Turret (#10): Punchy cork-pop
      this.playTone(480 * j, 195 * j, 0.085, 'triangle', 0.18, 0, false, 'combat', 3400);
      this.playNoise(0.036, 2100, 0.095, 0, 'combat');
    }
  }

  public playCritHit() {
    const now = performance.now();
    if (now - this.lastCritTime < 90) return;
    this.lastCritTime = now;
    const j = 0.96 + Math.random() * 0.08;
    this.playTone(1174.66 * j, 1567.98 * j, 0.13, 'sine', 0.19, 0, false, 'combat', 5400, true);
    this.playNoise(0.05, 3400, 0.1, 0, 'combat', false, 'highpass');
  }

  public playBugPop(isBoss = false, isCrit = false) {
    const now = performance.now();
    if (!isBoss && now - this.lastHitTime < 82) return;
    this.lastHitTime = now;
    const j = 0.93 + Math.random() * 0.14;
    if (isBoss) {
      this.duckMusic(0.42, 0.65);
      this.playTone(155, 44, 0.38, 'triangle', 0.34, 0, true, 'event', 1400);
      this.playNoise(0.28, 720, 0.24, 0, 'event', true, 'lowpass', 240);
      [523.25, 659.25, 783.99].forEach((f, i) => {
        this.playTone(f, f * 1.03, 0.26, 'triangle', 0.2, 0.06 + i * 0.05, true, 'event', 4600, true);
      });
    } else {
      // Punchy arcade shell pop + bright crit sparkle
      this.playTone(490 * j, 170 * j, 0.08, 'triangle', 0.17, 0, false, 'combat', 3200);
      this.playNoise(0.042, 1900, 0.1, 0, 'combat');
      if (isCrit) {
        this.playTone(1318.5 * j, 1760 * j, 0.11, 'sine', 0.16, 0.015, false, 'combat', 5400, true);
      }
    }
  }

  public playSummon(isBoss = false) {
    const now = performance.now();
    if (!isBoss && now - this.lastSummonTime < 200) return;
    this.lastSummonTime = now;
    const j = 0.95 + Math.random() * 0.1;
    if (isBoss) {
      this.duckMusic(0.42, 0.72);
      this.playTone(110, 56, 0.56, 'sawtooth', 0.28, 0, true, 'event', 1200, true);
      this.playTone(164.81, 86, 0.5, 'triangle', 0.26, 0.04, true, 'event', 1700, true);
      this.playNoise(0.36, 650, 0.22, 0.02, 'event', true, 'bandpass', 220);
    } else {
      this.playTone(260 * j, 490 * j, 0.13, 'sine', 0.15, 0, false, 'summon', 3800, true);
      this.playTone(520 * j, 820 * j, 0.14, 'triangle', 0.11, 0.025, false, 'summon', 4600, true);
    }
  }

  public playErupt() {
    this.playTone(195, 640, 0.2, 'triangle', 0.115, 0, false, 'combat', 3200, true);
    this.playNoise(0.12, 1100, 0.075, 0, 'combat', false, 'bandpass', 2200);
  }

  public playPhaseTransition(phase: 'bloom' | 'overgrowth' | 'apex') {
    this.duckMusic(0.55, 0.48);
    const notes =
      phase === 'bloom'
        ? [523.25, 659.25, 783.99]
        : phase === 'overgrowth'
        ? [587.33, 739.99, 880, 1174.66]
        : [659.25, 880, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.25, 'triangle', 0.14, i * 0.075, true, 'event', 4200, true);
    });
  }

  public playTreeDamage() {
    const now = performance.now();
    if (now - this.lastTreeDmgTime < 340) return;
    this.lastTreeDmgTime = now;
    const j = 0.94 + Math.random() * 0.12;
    this.playTone(145 * j, 52, 0.22, 'triangle', 0.16, 0, false, 'combat', 1100);
    this.playNoise(0.12, 620, 0.09, 0, 'combat');
  }

  public playPodDrop() {
    this.playTone(230, 88, 0.26, 'triangle', 0.21, 0, true, 'event', 2400, true);
    this.playNoise(0.18, 720, 0.14, 0, 'event', true, 'lowpass', 260);
  }

  public playPodCharge(step: number) {
    const base = 360 + step * 145;
    this.playTone(base, base * 1.28, 0.18, 'sine', 0.18, 0, true, 'event', 4400, true);
    this.playTone(base * 1.5, base * 1.85, 0.15, 'triangle', 0.09, 0.02, true, 'event', 4800, true);
  }

  public playPodBurst(rarity: Rarity) {
    this.duckMusic(0.5, 0.5);
    this.playNoise(0.3, 1800, 0.18, 0, 'event', true, 'bandpass', 600, true);
    const notes =
      rarity === 'Mythic'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : rarity === 'Legendary'
        ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.28, 'triangle', 0.19, i * 0.065, true, 'event', 4600, true);
    });
  }

  public playDialogueStep(stepIndex = 0) {
    const pitch = 520 + (stepIndex % 4) * 85;
    this.playTone(pitch, pitch * 1.15, 0.075, 'triangle', 0.12, 0, false, 'ui', 3800, true);
    this.playTone(pitch * 1.5, pitch * 1.62, 0.065, 'sine', 0.08, 0.035, false, 'ui', 4600, true);
  }

  public playCutsceneBeat(sfx: 'chime' | 'alert' | 'roar' | 'warp') {
    this.duckMusic(0.55, 0.4);
    if (sfx === 'chime') {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        this.playTone(f, f * 1.05, 0.2, 'sine', 0.14, i * 0.055, true, 'event', 4800, true);
      });
    } else if (sfx === 'alert') {
      this.playTone(440, 880, 0.15, 'triangle', 0.17, 0, true, 'event', 3600, true);
      this.playTone(660, 990, 0.17, 'triangle', 0.15, 0.065, true, 'event', 4000, true);
    } else if (sfx === 'roar') {
      this.playTone(145, 55, 0.38, 'sawtooth', 0.16, 0, true, 'event', 1100, true);
      this.playNoise(0.26, 620, 0.14, 0.02, 'event', true, 'lowpass', 240);
    } else {
      this.playTone(330, 1180, 0.28, 'sine', 0.17, 0, true, 'event', 4400, true);
      this.playTone(495, 1320, 0.26, 'triangle', 0.12, 0.045, true, 'event', 4800, true);
    }
  }

  public playPadEnter() {
    this.playTone(440, 659.25, 0.12, 'sine', 0.14, 0, false, 'ui', 4200, true);
    this.playTone(659.25, 880, 0.15, 'triangle', 0.12, 0.045, false, 'ui', 4600, true);
  }

  public playVictory() {
    this.duckMusic(0.4, 0.9);
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.32, 'triangle', 0.2, i * 0.085, true, 'event', 4800, true);
    });
  }

  public playSummonRiser(peakRarity: Rarity) {
    this.duckMusic(0.35, 1.4);
    const highEnd = peakRarity === 'Mythic' ? 1480 : peakRarity === 'Legendary' ? 1240 : 920;
    this.playTone(140, highEnd, 0.92, 'sawtooth', 0.14, 0, true, 'event', 2400, true);
    this.playTone(280, highEnd * 1.25, 0.92, 'triangle', 0.12, 0.04, true, 'event', 3800, true);
    this.playNoise(0.88, 520, 0.11, 0, 'event', true, 'bandpass', 3800, true);
  }

  public playSummonShatter(peakRarity: Rarity) {
    this.duckMusic(0.28, 0.85);
    this.playTone(190, 48, 0.36, 'sine', 0.32, 0, true, 'event', 900);
    this.playNoise(0.34, 2400, 0.24, 0, 'event', true, 'bandpass', 480, true);
    const chord =
      peakRarity === 'Mythic'
        ? [523.25, 659.25, 783.99, 1046.5, 1567.98]
        : peakRarity === 'Legendary'
        ? [440, 554.37, 659.25, 880, 1318.5]
        : [392, 493.88, 587.33, 783.99];
    chord.forEach((f, i) => {
      this.playTone(f, f * 1.02, 0.32, 'triangle', 0.18, i * 0.04, true, 'event', 5000, true);
    });
  }

  public playSummonSpewPop(rarity: Rarity, index: number) {
    const step = (index % 12) * 0.025;
    const base =
      rarity === 'Mythic'
        ? 987.77
        : rarity === 'Legendary'
        ? 880
        : rarity === 'Epic'
        ? 659.25
        : rarity === 'Rare'
        ? 523.25
        : 392;
    this.playTone(base * (1 + step), base * (1.28 + step), 0.095, 'triangle', 0.18, 0, true, 'ui', 4800, rarity !== 'Common');
  }

  public playLegendaryCinematic() {
    this.duckMusic(0.2, 1.8);
    // Warm golden brass swell + shimmering octave fanfare
    this.playTone(110, 55, 0.72, 'sine', 0.34, 0, true, 'event', 650);
    [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this.playTone(f, f * 1.015, 0.65, i < 2 ? 'sawtooth' : 'triangle', 0.18, i * 0.06, true, 'event', 4200, true);
    });
    this.playNoise(0.46, 2200, 0.16, 0.04, 'event', true, 'highpass', undefined, true);
  }

  public playMythicCinematic() {
    this.duckMusic(0.14, 2.2);
    // Massive cosmic sub-drop + prismatic choir arpeggio
    this.playTone(125, 38, 0.95, 'sine', 0.38, 0, true, 'event', 550);
    this.playTone(185, 58, 0.8, 'sawtooth', 0.17, 0.02, true, 'event', 1100, true);
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      this.playTone(f, f * 1.03, 0.82, i % 2 === 0 ? 'triangle' : 'sine', 0.19, 0.05 + i * 0.055, true, 'event', 5600, true);
    });
    this.playNoise(0.62, 3200, 0.2, 0.05, 'event', true, 'bandpass', 1100, true);
  }

  public playDefeat() {
    this.duckMusic(0.4, 0.9);
    [392, 349.23, 311.13, 261.63].forEach((n, i) => {
      this.playTone(n, n * 0.94, 0.34, 'sawtooth', 0.15, i * 0.11, true, 'event', 1500, true);
    });
  }
}

export const soundEngine = new SoundEngine();
