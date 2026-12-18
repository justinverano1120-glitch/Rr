import { useCallback, useEffect, useRef, useState } from 'react';
import { HeroId } from '../types/game';

export type WorldRealm = 'hub' | 'sanctuary';

export interface LiveWorldPlayer {
  id: string;
  displayName: string;
  realm: WorldRealm;
  heroId: HeroId;
  petId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  jumping: boolean;
  moving: boolean;
  ts: number;
}

export interface WorldChatMessage {
  id: string;
  realm: WorldRealm;
  senderId: string;
  senderName: string;
  senderHeroId: HeroId;
  text: string;
  kind: 'chat' | 'system';
  ts: number;
}

export interface SpeechBubbleState {
  text: string;
  expiresAt: number;
}

interface UseWorldSyncOptions {
  enabled: boolean;
  realm: WorldRealm;
  playerId: string;
  displayName: string;
  heroId: HeroId;
  petId: string;
  onChatSpeak?: (msg: WorldChatMessage) => void;
}

const BUBBLE_DURATION_MS = 5200;

function getClientSessionId(baseId: string): string {
  if (typeof window === 'undefined') return baseId;
  try {
    const k = 'vc_world_session_id';
    let s = window.sessionStorage.getItem(k);
    if (!s) {
      const rand = Math.random().toString(36).slice(2, 8);
      s = `${(baseId || 'warden').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}_${rand}`;
      window.sessionStorage.setItem(k, s);
    }
    return s;
  } catch {
    return `${baseId || 'warden'}_${Math.random().toString(36).slice(2, 7)}`;
  }
}

export function useWorldSync({
  enabled,
  realm,
  playerId,
  displayName,
  heroId,
  petId,
  onChatSpeak,
}: UseWorldSyncOptions) {
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<LiveWorldPlayer[]>([]);
  const [messages, setMessages] = useState<WorldChatMessage[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, SpeechBubbleState>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const playersMapRef = useRef<Map<string, LiveWorldPlayer>>(new Map());
  const sessionIdRef = useRef<string>('');
  const realmRef = useRef<WorldRealm>(realm);
  const onChatSpeakRef = useRef(onChatSpeak);
  const lastMoveSentRef = useRef(0);
  const lastPoseKeyRef = useRef('');
  const reconnectTimerRef = useRef<number | null>(null);
  const retriesRef = useRef(0);

  onChatSpeakRef.current = onChatSpeak;
  realmRef.current = realm;

  const metaRef = useRef({ displayName, heroId, petId, playerId });
  metaRef.current = { displayName, heroId, petId, playerId };

  const syncPlayersState = useCallback(() => {
    setPlayers(Array.from(playersMapRef.current.values()));
  }, []);

  const pushBubble = useCallback((senderId: string, text: string) => {
    const expiresAt = Date.now() + BUBBLE_DURATION_MS;
    setBubbles((prev) => ({
      ...prev,
      [senderId]: { text, expiresAt },
    }));
  }, []);

  // Periodically prune expired bubbles
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setBubbles((prev) => {
        let changed = false;
        const next: Record<string, SpeechBubbleState> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.expiresAt > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 600);
    return () => window.clearInterval(id);
  }, []);

  // Main WebSocket connection with auto-reconnect
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    let disposed = false;
    if (!sessionIdRef.current) {
      sessionIdRef.current = getClientSessionId(playerId);
    }

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/world`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        retriesRef.current = 0;
        setConnected(true);
        const m = metaRef.current;
        ws.send(
          JSON.stringify({
            type: 'hello',
            id: sessionIdRef.current,
            displayName: m.displayName,
            realm: realmRef.current,
            heroId: m.heroId,
            petId: m.petId,
            x: 0,
            y: 0,
            z: realmRef.current === 'sanctuary' ? 14 : 18,
            yaw: Math.PI,
          })
        );
      };

      ws.onmessage = (ev) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(data.type || '');

        if (type === 'init') {
          const list = Array.isArray(data.players) ? (data.players as LiveWorldPlayer[]) : [];
          const nextMap = new Map<string, LiveWorldPlayer>();
          for (const p of list) {
            if (p && p.id && p.id !== sessionIdRef.current) {
              nextMap.set(p.id, p);
            }
          }
          playersMapRef.current = nextMap;
          syncPlayersState();
          const hist = Array.isArray(data.history) ? (data.history as WorldChatMessage[]) : [];
          setMessages(hist.slice(-40));
          return;
        }

        if (type === 'player:joined') {
          const p = data.player as LiveWorldPlayer | undefined;
          if (!p || !p.id || p.id === sessionIdRef.current) return;
          playersMapRef.current.set(p.id, p);
          syncPlayersState();
          return;
        }

        if (type === 'player:moved') {
          const id = String(data.id || '');
          if (!id || id === sessionIdRef.current) return;
          const existing = playersMapRef.current.get(id);
          if (!existing) return;
          playersMapRef.current.set(id, {
            ...existing,
            x: Number(data.x) || 0,
            y: Number(data.y) || 0,
            z: Number(data.z) || 0,
            yaw: Number(data.yaw) || 0,
            jumping: Boolean(data.jumping),
            moving: Boolean(data.moving),
            ts: Number(data.ts) || Date.now(),
          });
          syncPlayersState();
          return;
        }

        if (type === 'player:left') {
          const id = String(data.id || '');
          if (playersMapRef.current.delete(id)) {
            syncPlayersState();
          }
          return;
        }

        if (type === 'chat:message') {
          const msg = data.message as WorldChatMessage | undefined;
          if (!msg || !msg.id) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            const next = [...prev, msg];
            return next.length > 50 ? next.slice(next.length - 50) : next;
          });
          if (msg.kind === 'chat') {
            pushBubble(msg.senderId, msg.text);
            if (msg.senderId !== sessionIdRef.current) {
              onChatSpeakRef.current?.(msg);
            }
          }
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (!disposed) scheduleReconnect();
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimerRef.current !== null) return;
      const delay = Math.min(8000, 900 * Math.pow(1.6, retriesRef.current));
      retriesRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        connect();
      }, delay);
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      playersMapRef.current.clear();
      setPlayers([]);
      setConnected(false);
    };
  }, [enabled, playerId, syncPlayersState, pushBubble]);

  // Sync avatar swaps (Hero/Pet/Name) without reconnecting
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'avatar',
        displayName,
        heroId,
        petId,
      })
    );
  }, [displayName, heroId, petId]);

  const sendMove = useCallback(
    (pose: {
      x: number;
      y?: number;
      z: number;
      yaw: number;
      jumping?: boolean;
      moving?: boolean;
    }) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      const key = `${pose.x.toFixed(1)},${(pose.y || 0).toFixed(1)},${pose.z.toFixed(1)},${pose.yaw.toFixed(1)},${pose.jumping ? 1 : 0}`;
      if (key === lastPoseKeyRef.current && now - lastMoveSentRef.current < 1200) return;
      if (now - lastMoveSentRef.current < 75) return; // ~13 Hz max
      lastMoveSentRef.current = now;
      lastPoseKeyRef.current = key;
      ws.send(
        JSON.stringify({
          type: 'move',
          x: pose.x,
          y: pose.y || 0,
          z: pose.z,
          yaw: pose.yaw,
          jumping: Boolean(pose.jumping),
          moving: Boolean(pose.moving),
        })
      );
    },
    []
  );

  const sendChat = useCallback((rawText: string) => {
    const ws = wsRef.current;
    const text = rawText.trim().slice(0, 140);
    if (!text) return false;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: 'chat', text }));
    return true;
  }, []);

  return {
    connected,
    selfId: sessionIdRef.current || playerId,
    players,
    messages,
    bubbles,
    sendMove,
    sendChat,
  };
}
