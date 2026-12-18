import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Egg,
  Flame,
  Maximize2,
  MessageCircle,
  Minimize2,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { playCutsceneVoice, speakQuickChatLine, stopCutsceneVoice } from '../audio/voiceService';
import { isAuthorizedAdminProfile } from '../game/rules';
import {
  SANCTUARY_SHRINE_MAP,
  SANCTUARY_SHRINES,
  SanctuaryShrineDef,
  SanctuaryShrineId,
} from '../game/sanctuaryShrines';
import { useShiftLock } from '../game/shiftLock';
import { SanctuaryWorldEngine } from '../game/three/SanctuaryWorldEngine';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useWorldSync } from '../services/worldSyncClient';
import { HeroId, PlayerProfile } from '../types/game';
import { isFullscreenActive, toggleLandscapeFullscreen } from '../utils/displayMode';
import { HubSummonModal, HubSummonModalProps } from './HubSummonModal';
import { ShiftLockCrosshair } from './ShiftLockCrosshair';
import { WorldChatBox } from './WorldChatBox';

interface SanctuaryWorldViewProps {
  profile: PlayerProfile;
  initialTab: SanctuaryShrineId | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAdmin: () => void;
  onBackToHub: () => void;
  onQuickBattle: () => void;
  onPull: HubSummonModalProps['onPull'];
  onSelectOrUnlockHero: (heroId: HeroId) => { ok: boolean; reason?: string };
}

export const SanctuaryWorldView: React.FC<SanctuaryWorldViewProps> = ({
  profile,
  initialTab,
  muted,
  onToggleMute,
  onOpenAdmin,
  onBackToHub,
  onQuickBattle,
  onPull,
  onSelectOrUnlockHero,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SanctuaryWorldEngine | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const onBackToHubRef = useRef(onBackToHub);
  onBackToHubRef.current = onBackToHub;

  const [tab, setTab] = useState<SanctuaryShrineId>(initialTab || 'units');
  const [modalTab, setModalTab] = useState<SanctuaryShrineId | null>(null);
  const [nearbyShrine, setNearbyShrine] = useState<SanctuaryShrineId | null>(null);
  const [nearPortal, setNearPortal] = useState(false);
  const [activeDialogue, setActiveDialogue] = useState<{
    shrine: SanctuaryShrineDef;
    stepIdx: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const [chatFocused, setChatFocused] = useState(false);
  const [talkAloud, setTalkAloud] = useState(false);
  const [stickKnob, setStickKnob] = useState({ x: 0, y: 0 });

  const summonPresence = useAnimatedPresence<SanctuaryShrineId>(modalTab, 190);
  const nearbyPresence = useAnimatedPresence<SanctuaryShrineId>(nearbyShrine, 150);
  const isAdmin = isAuthorizedAdminProfile(profile);

  const handleIncomingChatSpeak = useCallback(
    (msg: { kind: string; senderName: string; text: string }) => {
      if (msg.kind === 'chat') {
        soundEngine.playChatPop();
        if (talkAloud) speakQuickChatLine(msg.senderName, msg.text, muted);
      }
    },
    [talkAloud, muted]
  );

  const worldSync = useWorldSync({
    enabled: true,
    realm: 'sanctuary',
    playerId: profile.uid,
    displayName: profile.displayName,
    heroId: profile.equippedHero,
    petId: profile.equippedPet,
    onChatSpeak: handleIncomingChatSpeak,
  });

  useEffect(() => {
    const onFs = () => setIsFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const openShrineModal = useCallback((shrineId: SanctuaryShrineId) => {
    setActiveDialogue(null);
    stopCutsceneVoice();
    setTab(shrineId);
    setModalTab(shrineId);
    soundEngine.playUiOpen();
  }, []);

  // Init Floating Sky-Island Citadel 3D Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new SanctuaryWorldEngine(
      container,
      initialTab || 'units',
      profile.equippedHero,
      profile.equippedPet,
      (shrineId, atPortal) => {
        setNearbyShrine(shrineId);
        setNearPortal(atPortal);
      },
      () => {
        onBackToHubRef.current();
      },
      (shrineId) => {
        openShrineModal(shrineId);
      }
    );
    engineRef.current = engine;
    if (initialTab) {
      engine.warpToShrine(initialTab);
    }

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    const syncTimer = window.setInterval(() => {
      if (!engineRef.current) return;
      worldSync.sendMove(engineRef.current.getHeroPose());
    }, 90);

    return () => {
      window.clearInterval(syncTimer);
      window.removeEventListener('resize', onResize);
      stopCutsceneVoice();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep local profile synced to 3D avatar
  useEffect(() => {
    engineRef.current?.setLocalProfile(
      worldSync.selfId,
      profile.displayName,
      profile.equippedHero,
      profile.equippedPet
    );
  }, [worldSync.selfId, profile.displayName, profile.equippedHero, profile.equippedPet]);

  useEffect(() => {
    engineRef.current?.setLiveWorldPlayers(worldSync.players);
  }, [worldSync.players]);

  useEffect(() => {
    engineRef.current?.setSpeechBubbles(worldSync.bubbles);
  }, [worldSync.bubbles]);

  useEffect(() => {
    engineRef.current?.setState(tab, modalTab ? 'charging' : 'ready', profile.equippedHero);
  }, [tab, modalTab, profile.equippedHero]);

  useEffect(() => {
    const busy = modalTab !== null || Boolean(activeDialogue);
    engineRef.current?.setSuspended(busy);
    engineRef.current?.focusShrine(busy ? tab : null);
  }, [modalTab, activeDialogue, tab]);

  useEffect(() => {
    engineRef.current?.setChatFocused(chatFocused);
  }, [chatFocused]);

  // Escape closes active summon modal or dialogue
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalTab !== null) {
          setModalTab(null);
          soundEngine.playUiClose();
        } else if (activeDialogue) {
          setActiveDialogue(null);
          stopCutsceneVoice();
          soundEngine.playUiClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalTab, activeDialogue]);

  const shiftLockBlocked = modalTab !== null || Boolean(activeDialogue) || chatFocused;

  const shiftLock = useShiftLock({
    targetRef: mountRef,
    blocked: shiftLockBlocked,
    onLookDelta: (dx, dy) => {
      engineRef.current?.orbitCamera(-dx * 0.0046, dy * 0.0034);
    },
    onToggle: (active) => {
      engineRef.current?.setShiftLockActive(active);
    },
  });

  // Voiced NPC dialogue
  useEffect(() => {
    if (!activeDialogue) {
      stopCutsceneVoice();
      return;
    }
    const step = activeDialogue.shrine.dialogueSteps[activeDialogue.stepIdx];
    if (!step) return;
    playCutsceneVoice({
      speaker: step.speaker,
      text: step.text,
      muted,
      fallbackDurationMs: step.durationMs,
    });
    return () => stopCutsceneVoice();
  }, [activeDialogue, muted]);

  const startShrineDialogue = (shrineId: SanctuaryShrineId) => {
    const def = SANCTUARY_SHRINE_MAP[shrineId];
    if (!def) return;
    setTab(shrineId);
    setModalTab(null);
    setActiveDialogue({ shrine: def, stepIdx: 0 });
    soundEngine.playUiOpen();
  };

  // Virtual thumbstick
  const handleStickMove = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR && len > 0) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    setStickKnob({ x: dx, y: dy });
    engineRef.current?.setMoveInput(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    setStickKnob({ x: 0, y: 0 });
    engineRef.current?.setMoveInput(0, 0);
  };

  const nearbyDef = nearbyPresence.rendered ? SANCTUARY_SHRINE_MAP[nearbyPresence.rendered] : null;

  return (
    <div
      data-testid="sanctuary-world-view"
      className="relative h-dvh w-screen overflow-hidden bg-indigo-950"
    >
      {/* Walkable 3D Floating Sky-Island Citadel */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* TOP HUD BAR */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-nowrap items-center justify-between gap-2 px-2.5 pt-2 lg:px-4">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            data-testid="sanctuary-back-hub-btn"
            onClick={() => {
              soundEngine.playUiTap();
              onBackToHub();
            }}
            className="hud-pill hud-top-pill flex items-center gap-1.5 whitespace-nowrap px-3 font-extrabold hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-teal-300 lg:h-4 lg:w-4" />
            <span>Hub Plaza</span>
          </button>

          <div className="hud-pill-world hud-top-pill hidden items-center gap-1.5 whitespace-nowrap px-3 sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="font-display font-black text-white lg:text-[13px]">
              Summon Citadel
            </span>
          </div>
        </div>

        <div className="pointer-events-auto hud-pill-nectar hud-top-pill flex items-center gap-1.5 px-3.5 lg:px-5">
          <Sparkles className="h-3.5 w-3.5 text-amber-100 lg:h-4 lg:w-4" />
          <span className="font-mono-num text-[12px] font-black text-white lg:text-[15px]">
            {profile.goldenNectar.toLocaleString()}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiTap();
              onQuickBattle();
            }}
            className="hud-cta-play hud-top-pill hidden items-center gap-1.5 whitespace-nowrap px-3 font-black sm:flex"
          >
            <Swords className="h-3.5 w-3.5" />
            <span>Battle</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Open Admin Console"
              className="hud-pill hud-top-icon flex items-center justify-center text-amber-300 hover:bg-slate-800"
            >
              <ShieldAlert className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="hud-pill hud-top-icon flex items-center justify-center text-slate-200 hover:bg-slate-800"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400 lg:h-4 lg:w-4" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
            )}
          </button>
          <button
            type="button"
            data-testid="enlarge-fullscreen-btn"
            onClick={async () => {
              const res = await toggleLandscapeFullscreen();
              setIsFullscreen(res.active);
            }}
            aria-label="Fullscreen Landscape"
            className="hud-pill hud-top-icon flex items-center justify-center text-slate-200 hover:bg-slate-800"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-amber-300 lg:h-4 lg:w-4" />
            )}
          </button>
          <ShiftLockCrosshair
            active={shiftLock.active}
            hintText={shiftLock.hintText}
            onToggle={shiftLock.toggle}
          />
        </div>
      </header>

      {/* LIVE CHAT BOX */}
      {modalTab === null && !activeDialogue && (
        <div className="pointer-events-none fixed left-2.5 top-[48px] z-20 lg:left-4 lg:top-[58px]">
          <WorldChatBox
            messages={worldSync.messages}
            connected={worldSync.connected}
            playerCount={Math.max(1, worldSync.players.length)}
            realmLabel="Citadel Chat"
            mySessionId={worldSync.selfId}
            onSendChat={(text) => worldSync.sendChat(text)}
            onFocusChange={setChatFocused}
            talkAloud={talkAloud}
            onToggleTalkAloud={() => setTalkAloud((v) => !v)}
          />
        </div>
      )}

      {/* PROXIMITY PROMPT (Shrine / Keeper / Return Gate) */}
      {modalTab === null && !activeDialogue && (nearbyDef || nearPortal) && (
        <div className="pointer-events-none fixed bottom-[76px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 lg:bottom-[92px]">
          {nearbyDef ? (
            <div
              className={`flex items-center gap-2 ${
                nearbyPresence.isClosing ? 'ui-card-out' : 'ui-card-in'
              }`}
            >
              <button
                type="button"
                onClick={() => openShrineModal(nearbyDef.id)}
                className="pointer-events-auto hud-cta-play td-btn flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-200" />
                <span>Open {nearbyDef.shrineTitle}</span>
              </button>
              <button
                type="button"
                onClick={() => startShrineDialogue(nearbyDef.id)}
                className="pointer-events-auto hud-pill td-btn flex items-center gap-1.5 whitespace-nowrap px-3 text-amber-200 hover:bg-slate-800"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Talk to {nearbyDef.npcName}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiTap();
                onBackToHub();
              }}
              className="pointer-events-auto hud-pill-world td-btn ui-card-in flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Hub Plaza</span>
            </button>
          )}
        </div>
      )}

      {/* MOBILE THUMBSTICK & JUMP */}
      {modalTab === null && !activeDialogue && (
        <>
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              stickPointerIdRef.current = e.pointerId;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              handleStickMove(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerIdRef.current === e.pointerId) {
                handleStickMove(e.clientX, e.clientY);
              }
            }}
            onPointerUp={resetStick}
            onPointerCancel={resetStick}
            className="hud-thumbstick hud-stick-scaled pointer-events-auto fixed bottom-16 left-4 z-20 flex items-center justify-center sm:hidden"
          >
            <div
              style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
              className="hud-thumbstick-knob hud-knob-scaled pointer-events-none"
            />
          </div>

          <button
            type="button"
            onPointerDown={() => engineRef.current?.jump()}
            className="hud-jump-btn hud-jump-scaled pointer-events-auto fixed bottom-16 right-4 z-20 flex items-center justify-center font-black sm:hidden"
          >
            JUMP
          </button>
        </>
      )}

      {/* BOTTOM QUICK-WARP BAR (Central Spire + 3 Satellite Islands) */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-center px-2 pb-2 lg:pb-3">
        <div className="pointer-events-auto hud-dock flex items-center gap-1.5 px-2 py-1.5">
          {SANCTUARY_SHRINES.map((s) => {
            const active = modalTab === s.id;
            return (
              <button
                key={s.id}
                type="button"
                data-testid={`sanctuary-shrine-btn-${s.id}`}
                onClick={() => {
                  engineRef.current?.warpToShrine(s.id);
                  openShrineModal(s.id);
                }}
                style={active ? { borderColor: s.accentHex, backgroundColor: '#1e293b' } : undefined}
                className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5 whitespace-nowrap"
              >
                {s.id === 'units' ? (
                  <Sparkles className="hud-dock-icon-scaled text-emerald-400" />
                ) : s.id === 'traits' ? (
                  <Flame className="hud-dock-icon-scaled text-violet-400" />
                ) : s.id === 'pets' ? (
                  <Egg className="hud-dock-icon-scaled text-teal-300" />
                ) : (
                  <Crown className="hud-dock-icon-scaled text-amber-300" />
                )}
                <span className="hud-dock-label-scaled font-black">{s.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </footer>

      {/* VOICED NPC DIALOGUE LETTERBOX */}
      {activeDialogue && (
        <div className="pointer-events-auto fixed inset-x-0 bottom-0 z-40">
          <div className="cinema-subtitle-scrim flex flex-col items-center gap-2 px-4 pb-6 pt-12 text-center">
            <div className="animate-subtitle-in flex flex-col items-center gap-1">
              <span
                style={{ color: activeDialogue.shrine.accentHex }}
                className="text-[11px] font-black uppercase tracking-wider"
              >
                {activeDialogue.shrine.dialogueSteps[activeDialogue.stepIdx]?.speaker} ·{' '}
                {activeDialogue.shrine.dialogueSteps[activeDialogue.stepIdx]?.role}
              </span>
              <p className="cinema-subtitle-text max-w-[740px] font-bold text-white">
                &ldquo;{activeDialogue.shrine.dialogueSteps[activeDialogue.stepIdx]?.text}&rdquo;
              </p>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextIdx = activeDialogue.stepIdx + 1;
                  if (nextIdx < activeDialogue.shrine.dialogueSteps.length) {
                    setActiveDialogue({ shrine: activeDialogue.shrine, stepIdx: nextIdx });
                  } else {
                    openShrineModal(activeDialogue.shrine.id);
                  }
                }}
                className="hud-cta-play td-btn"
              >
                {activeDialogue.stepIdx + 1 < activeDialogue.shrine.dialogueSteps.length
                  ? 'Next'
                  : `Open ${activeDialogue.shrine.shortLabel}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCutsceneVoice();
                  setActiveDialogue(null);
                  soundEngine.playUiClose();
                }}
                className="hud-pill td-btn bg-slate-800 px-3 text-slate-200 hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED SMOOTH SLIDE-SCALE SUMMON MODAL + THEATRICAL CUTSCENE */}
      {summonPresence.rendered && (
        <HubSummonModal
          profile={profile}
          tab={summonPresence.rendered}
          onChangeTab={(next) => {
            setTab(next);
            setModalTab(next);
            engineRef.current?.warpToShrine(next);
          }}
          closing={summonPresence.isClosing}
          onClose={() => {
            setModalTab(null);
            soundEngine.playUiClose();
          }}
          onPull={onPull}
          onSelectOrUnlockHero={onSelectOrUnlockHero}
        />
      )}
    </div>
  );
};
