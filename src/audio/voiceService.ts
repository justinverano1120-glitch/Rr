import {
  buildVoiceCacheKey,
  estimateVoiceDurationMs,
  resolveStoryVoicePreset,
} from './voiceConfig';

export interface CutsceneVoiceRequest {
  speaker: string;
  text: string;
  mood?: string;
  muted?: boolean;
  fallbackDurationMs?: number;
  postSpeechPauseMs?: number;
  onDurationReady?: (totalMs: number) => void;
  onComplete?: () => void;
}

const blobUrlCache = new Map<string, string>();
const inFlightFetchCache = new Map<string, Promise<string | null>>();
let ttsConfiguredPromise: Promise<boolean> | null = null;

async function isTtsServerConfigured(): Promise<boolean> {
  if (!ttsConfiguredPromise) {
    ttsConfiguredPromise = fetch('/api/tts/health')
      .then(async (resp) => {
        if (!resp.ok) return false;
        const data = (await resp.json()) as { configured?: boolean };
        return Boolean(data?.configured);
      })
      .catch(() => false);
  }
  return ttsConfiguredPromise;
}

let activePlayToken = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeTimerId: number | null = null;

function cancelBrowserSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function pickBrowserVoice(preferFemale?: boolean): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = enVoices.length > 0 ? enVoices : voices;
  if (preferFemale) {
    const match = pool.find((v) =>
      /samantha|victoria|karen|zira|aria|jenny|ava|allison|google us english|female/i.test(v.name)
    );
    if (match) return match;
  } else {
    const match = pool.find((v) =>
      /daniel|david|alex|mark|guy|andrew|fred|george|google uk english male/i.test(v.name)
    );
    if (match) return match;
  }
  return pool[0];
}

function speakWithBrowserFallback(
  speaker: string,
  text: string,
  mood: string | undefined,
  token: number,
  postPauseMs: number,
  onDone: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const clean = text.trim();
  if (!clean) return false;
  try {
    window.speechSynthesis.cancel();
    const preset = resolveStoryVoicePreset(speaker, mood);
    const utt = new SpeechSynthesisUtterance(clean);
    const voice = pickBrowserVoice(preset.preferFemale);
    if (voice) utt.voice = voice;
    utt.lang = voice?.lang || 'en-US';
    utt.pitch = Math.max(0.6, Math.min(1.5, preset.synthPitch));
    utt.rate = Math.max(0.75, Math.min(1.3, preset.synthRate));
    utt.volume = 0.92;
    utt.onend = () => {
      if (token !== activePlayToken) return;
      if (activeTimerId !== null) window.clearTimeout(activeTimerId);
      activeTimerId = window.setTimeout(onDone, postPauseMs);
    };
    utt.onerror = () => {
      // Fallback timer already keeps subtitle pacing alive
    };
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    return false;
  }
}

export function speakQuickChatLine(speaker: string, text: string, muted = false): void {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const utt = new SpeechSynthesisUtterance(`${speaker} says: ${text.slice(0, 100)}`);
    utt.rate = 1.08;
    utt.pitch = 1.05;
    utt.volume = 0.55;
    window.speechSynthesis.speak(utt);
  } catch {
    // ignore
  }
}

export function stopCutsceneVoice(): void {
  activePlayToken += 1;
  if (activeTimerId !== null) {
    window.clearTimeout(activeTimerId);
    activeTimerId = null;
  }
  cancelBrowserSpeech();
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.onloadedmetadata = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
}

export async function fetchCachedVoiceUrl(
  speaker: string,
  text: string,
  mood?: string
): Promise<string | null> {
  const cleanText = text.trim();
  if (!cleanText) return null;

  const configured = await isTtsServerConfigured();
  if (!configured) return null;

  const { voice, style } = resolveStoryVoicePreset(speaker, mood);
  const key = buildVoiceCacheKey(cleanText, voice, style);
  const cached = blobUrlCache.get(key);
  if (cached) return cached;

  let pending = inFlightFetchCache.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, voice, style }),
        });
        if (!resp.ok) return null;
        const blob = await resp.blob();
        if (!blob || blob.size === 0) return null;
        const url = URL.createObjectURL(blob);
        blobUrlCache.set(key, url);
        return url;
      } catch {
        return null;
      } finally {
        inFlightFetchCache.delete(key);
      }
    })();
    inFlightFetchCache.set(key, pending);
  }
  return pending;
}

export function prefetchCutsceneLines(
  lines: Array<{ speaker: string; text: string; mood?: string }>
): void {
  for (const item of lines) {
    void fetchCachedVoiceUrl(item.speaker, item.text, item.mood);
  }
}

export function playCutsceneVoice(req: CutsceneVoiceRequest): () => void {
  stopCutsceneVoice();
  const token = activePlayToken;
  const fallbackMs = Math.max(
    2500,
    req.fallbackDurationMs ?? estimateVoiceDurationMs(req.text)
  );
  const postPauseMs = req.postSpeechPauseMs ?? 600;

  let finished = false;
  const finishOnce = () => {
    if (finished || token !== activePlayToken) return;
    finished = true;
    req.onComplete?.();
  };

  const scheduleFallbackTimer = (ms: number) => {
    if (token !== activePlayToken || finished) return;
    if (activeTimerId !== null) window.clearTimeout(activeTimerId);
    req.onDurationReady?.(ms);
    activeTimerId = window.setTimeout(() => {
      finishOnce();
    }, ms);
  };

  scheduleFallbackTimer(fallbackMs);

  if (req.muted) {
    return () => {
      if (token === activePlayToken) stopCutsceneVoice();
    };
  }

  void (async () => {
    const url = await fetchCachedVoiceUrl(req.speaker, req.text, req.mood);
    if (token !== activePlayToken || finished) return;

    if (!url) {
      // Server TTS unconfigured/unavailable: speak immediately using tuned browser voice!
      speakWithBrowserFallback(req.speaker, req.text, req.mood, token, postPauseMs, finishOnce);
      return;
    }

    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      activeAudioEl = audio;

      audio.onloadedmetadata = () => {
        if (token !== activePlayToken || finished) return;
        const durSec = audio.duration;
        if (Number.isFinite(durSec) && durSec > 0.25) {
          const totalMs = Math.round(durSec * 1000) + postPauseMs;
          if (activeTimerId !== null) window.clearTimeout(activeTimerId);
          req.onDurationReady?.(totalMs);
          activeTimerId = window.setTimeout(() => {
            finishOnce();
          }, totalMs + 1400);
        }
      };

      audio.onended = () => {
        if (token !== activePlayToken || finished) return;
        if (activeTimerId !== null) window.clearTimeout(activeTimerId);
        activeTimerId = window.setTimeout(() => {
          finishOnce();
        }, postPauseMs);
      };

      audio.onerror = () => {
        if (token !== activePlayToken || finished) return;
        speakWithBrowserFallback(req.speaker, req.text, req.mood, token, postPauseMs, finishOnce);
      };

      await audio.play();
    } catch {
      if (token !== activePlayToken || finished) return;
      speakWithBrowserFallback(req.speaker, req.text, req.mood, token, postPauseMs, finishOnce);
    }
  })();

  return () => {
    if (token === activePlayToken) {
      stopCutsceneVoice();
    }
  };
}
