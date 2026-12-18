import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

type GeminiTtsVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

const ALLOWED_VOICES = new Set<GeminiTtsVoice>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
]);

const MAX_TEXT_CHARS = 600;
const MAX_STYLE_CHARS = 180;
const MAX_CACHE_ENTRIES = 240;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated module-scope audioAi using v1beta as required by Gemini 3.8 TTS Interactions API
const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const audioAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAudioCache = new Map<string, Buffer>();
const ttsInFlight = new Map<string, Promise<Buffer | null>>();

function makeCacheKey(voice: GeminiTtsVoice, style: string, text: string): string {
  return `${voice}::${style}::${text}`;
}

function setCachedWav(key: string, wav: Buffer): void {
  if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, wav);
}

async function synthesizeTtsWav(
  text: string,
  voice: GeminiTtsVoice,
  style: string
): Promise<Buffer | null> {
  if (!audioAi) return null;

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice,
        },
      ],
    },
    store: false,
  });

  const base64Data = interaction.output_audio?.data;
  if (!base64Data) return null;
  return Buffer.from(base64Data, 'base64');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/tts/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(audioAi),
      cachedLines: ttsAudioCache.size,
    });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      text?: unknown;
      voice?: unknown;
      style?: unknown;
    };

    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Missing required text field' });
      return;
    }
    const text = rawText.slice(0, MAX_TEXT_CHARS);

    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice: GeminiTtsVoice = ALLOWED_VOICES.has(requestedVoice as GeminiTtsVoice)
      ? (requestedVoice as GeminiTtsVoice)
      : 'Charon';

    const rawStyle = typeof body.style === 'string' ? body.style.trim() : '';
    const style = (
      rawStyle || 'Epic cinematic fantasy game narrator, warm and expressive'
    ).slice(0, MAX_STYLE_CHARS);

    const key = makeCacheKey(voice, style, text);
    const cached = ttsAudioCache.get(key);
    if (cached) {
      res
        .status(200)
        .set({
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'X-TTS-Cache': 'HIT',
        })
        .send(cached);
      return;
    }

    if (!audioAi) {
      res.status(503).json({
        error: 'TTS synthesis unavailable because server GEMINI_API_KEY is not configured.',
      });
      return;
    }

    try {
      let pending = ttsInFlight.get(key);
      if (!pending) {
        pending = synthesizeTtsWav(text, voice, style).finally(() => {
          ttsInFlight.delete(key);
        });
        ttsInFlight.set(key, pending);
      }

      const wavBuffer = await pending;
      if (!wavBuffer || wavBuffer.length === 0) {
        res.status(502).json({ error: 'TTS model returned empty audio output.' });
        return;
      }

      setCachedWav(key, wavBuffer);
      res
        .status(200)
        .set({
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'X-TTS-Cache': 'MISS',
        })
        .send(wavBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS request failed';
      console.error('[TTS Error]', msg);
      res.status(502).json({ error: 'Failed to synthesize story voice line.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production bundle missing. Run npm run build.');
      }
    });
  }

  const server = http.createServer(app);
  setupWorldWebSocket(server);

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Verdant Clash 3D server listening on http://0.0.0.0:${port}`);
  });
}

type WorldRealm = 'hub' | 'sanctuary';

interface WorldPlayerState {
  id: string;
  displayName: string;
  realm: WorldRealm;
  heroId: 'jm' | 'raizel' | 'mikmik';
  petId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  jumping: boolean;
  moving: boolean;
  ts: number;
}

interface WorldChatMessage {
  id: string;
  realm: WorldRealm;
  senderId: string;
  senderName: string;
  senderHeroId: 'jm' | 'raizel' | 'mikmik';
  text: string;
  kind: 'chat' | 'system';
  ts: number;
}

function sanitizePlainText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeHero(raw: unknown): 'jm' | 'raizel' | 'mikmik' {
  if (raw === 'raizel' || raw === 'mikmik') return raw;
  return 'jm';
}

function sanitizeRealm(raw: unknown): WorldRealm {
  return raw === 'sanctuary' ? 'sanctuary' : 'hub';
}

function clampCoord(raw: unknown, limit = 80): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-limit, Math.min(limit, n));
}

function setupWorldWebSocket(server: http.Server): void {
  const wss = new WebSocketServer({ server, path: '/ws/world' });

  const clients = new Map<WebSocket, WorldPlayerState>();
  const historyByRealm: Record<WorldRealm, WorldChatMessage[]> = {
    hub: [],
    sanctuary: [],
  };
  const lastChatAt = new Map<WebSocket, number>();
  let msgSeq = 1;

  const pushChat = (realm: WorldRealm, msg: WorldChatMessage) => {
    const buf = historyByRealm[realm];
    buf.push(msg);
    if (buf.length > 40) buf.shift();
  };

  const broadcastRealm = (realm: WorldRealm, payload: object, exclude?: WebSocket) => {
    const data = JSON.stringify(payload);
    for (const [sock, state] of clients.entries()) {
      if (sock === exclude || state.realm !== realm) continue;
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(data);
      }
    }
  };

  const sendSafe = (sock: WebSocket, payload: object) => {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify(payload));
    }
  };

  const removeClient = (sock: WebSocket) => {
    const prev = clients.get(sock);
    if (!prev) return;
    clients.delete(sock);
    lastChatAt.delete(sock);
    broadcastRealm(prev.realm, { type: 'player:left', id: prev.id });
    const sysMsg: WorldChatMessage = {
      id: `sys_${Date.now()}_${msgSeq++}`,
      realm: prev.realm,
      senderId: 'system',
      senderName: 'System',
      senderHeroId: 'jm',
      text: `${prev.displayName} left the ${prev.realm === 'sanctuary' ? 'Sanctuary Temple' : 'Hub Plaza'}`,
      kind: 'system',
      ts: Date.now(),
    };
    pushChat(prev.realm, sysMsg);
    broadcastRealm(prev.realm, { type: 'chat:message', message: sysMsg });
  };

  wss.on('connection', (sock) => {
    const pingTimer = setInterval(() => {
      if (sock.readyState === WebSocket.OPEN) sock.ping();
    }, 25000);

    sock.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawBuf)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'hello') {
        const prev = clients.get(sock);
        if (prev) {
          broadcastRealm(prev.realm, { type: 'player:left', id: prev.id }, sock);
        }
        const id = sanitizePlainText(msg.id, 96).replace(/[^a-zA-Z0-9_-]/g, '') || `p_${Date.now()}_${msgSeq++}`;
        const displayName = sanitizePlainText(msg.displayName, 24) || 'Warden';
        const realm = sanitizeRealm(msg.realm);
        const state: WorldPlayerState = {
          id,
          displayName,
          realm,
          heroId: sanitizeHero(msg.heroId),
          petId: sanitizePlainText(msg.petId, 40) || 'dewdrop_slime',
          x: clampCoord(msg.x, 75),
          y: clampCoord(msg.y, 16),
          z: clampCoord(msg.z, 75),
          yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0,
          jumping: Boolean(msg.jumping),
          moving: Boolean(msg.moving),
          ts: Date.now(),
        };
        clients.set(sock, state);

        const roomPlayers: WorldPlayerState[] = [];
        for (const [otherSock, otherState] of clients.entries()) {
          if (otherSock !== sock && otherState.realm === realm) {
            roomPlayers.push(otherState);
          }
        }
        sendSafe(sock, {
          type: 'init',
          selfId: state.id,
          realm,
          players: roomPlayers,
          history: historyByRealm[realm],
        });

        broadcastRealm(realm, { type: 'player:joined', player: state }, sock);
        const sysMsg: WorldChatMessage = {
          id: `sys_${Date.now()}_${msgSeq++}`,
          realm,
          senderId: 'system',
          senderName: 'System',
          senderHeroId: 'jm',
          text: `${state.displayName} joined the ${realm === 'sanctuary' ? 'Sanctuary Temple' : 'Hub Plaza'}`,
          kind: 'system',
          ts: Date.now(),
        };
        pushChat(realm, sysMsg);
        broadcastRealm(realm, { type: 'chat:message', message: sysMsg });
        return;
      }

      const state = clients.get(sock);
      if (!state) return;

      if (type === 'move') {
        state.x = clampCoord(msg.x, 75);
        state.y = clampCoord(msg.y, 16);
        state.z = clampCoord(msg.z, 75);
        state.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : state.yaw;
        state.jumping = Boolean(msg.jumping);
        state.moving = Boolean(msg.moving);
        state.ts = Date.now();
        broadcastRealm(
          state.realm,
          {
            type: 'player:moved',
            id: state.id,
            x: state.x,
            y: state.y,
            z: state.z,
            yaw: state.yaw,
            jumping: state.jumping,
            moving: state.moving,
            ts: state.ts,
          },
          sock
        );
        return;
      }

      if (type === 'avatar') {
        state.displayName = sanitizePlainText(msg.displayName, 24) || state.displayName;
        state.heroId = sanitizeHero(msg.heroId);
        state.petId = sanitizePlainText(msg.petId, 40) || state.petId;
        state.ts = Date.now();
        broadcastRealm(state.realm, { type: 'player:joined', player: state }, sock);
        return;
      }

      if (type === 'switch_realm') {
        const nextRealm = sanitizeRealm(msg.realm);
        if (nextRealm === state.realm) return;
        const oldRealm = state.realm;
        broadcastRealm(oldRealm, { type: 'player:left', id: state.id }, sock);
        state.realm = nextRealm;
        state.x = clampCoord(msg.x, 75);
        state.y = clampCoord(msg.y, 16);
        state.z = clampCoord(msg.z, 75);
        state.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0;
        state.jumping = false;
        state.moving = false;
        state.ts = Date.now();

        const roomPlayers: WorldPlayerState[] = [];
        for (const [otherSock, otherState] of clients.entries()) {
          if (otherSock !== sock && otherState.realm === nextRealm) {
            roomPlayers.push(otherState);
          }
        }
        sendSafe(sock, {
          type: 'init',
          selfId: state.id,
          realm: nextRealm,
          players: roomPlayers,
          history: historyByRealm[nextRealm],
        });
        broadcastRealm(nextRealm, { type: 'player:joined', player: state }, sock);
        const sysMsg: WorldChatMessage = {
          id: `sys_${Date.now()}_${msgSeq++}`,
          realm: nextRealm,
          senderId: 'system',
          senderName: 'System',
          senderHeroId: 'jm',
          text: `${state.displayName} entered the ${nextRealm === 'sanctuary' ? 'Sanctuary Temple' : 'Hub Plaza'}`,
          kind: 'system',
          ts: Date.now(),
        };
        pushChat(nextRealm, sysMsg);
        broadcastRealm(nextRealm, { type: 'chat:message', message: sysMsg });
        return;
      }

      if (type === 'chat') {
        const now = Date.now();
        const prevChat = lastChatAt.get(sock) || 0;
        if (now - prevChat < 350) return;
        const text = sanitizePlainText(msg.text, 140);
        if (!text) return;
        lastChatAt.set(sock, now);
        const chatMsg: WorldChatMessage = {
          id: `msg_${now}_${msgSeq++}`,
          realm: state.realm,
          senderId: state.id,
          senderName: state.displayName,
          senderHeroId: state.heroId,
          text,
          kind: 'chat',
          ts: now,
        };
        pushChat(state.realm, chatMsg);
        broadcastRealm(state.realm, { type: 'chat:message', message: chatMsg });
      }
    });

    sock.on('close', () => {
      clearInterval(pingTimer);
      removeClient(sock);
    });

    sock.on('error', () => {
      clearInterval(pingTimer);
      removeClient(sock);
    });
  });
}

void startServer();
