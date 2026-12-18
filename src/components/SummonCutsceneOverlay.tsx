import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Egg, FastForward, Sparkles, Star } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { RARITY_COLORS } from '../data/roster';
import { GachaBanner, Rarity } from '../types/game';
import { TraitLogoIcon } from './LayerTraitIcons';
import { UnitSpriteIcon } from './UnitSpriteIcon';

export interface SummonCutsceneItem {
  key: string;
  banner: GachaBanner;
  name: string;
  rarity: Rarity;
  starLevel: number;
  isNew: boolean;
  unitId?: number;
  traitId?: string;
  eggColor?: string;
  eggAccent?: string;
  roleTag?: string;
}

type CutscenePhase =
  | 'charge'
  | 'burst'
  | 'legendary_spotlight'
  | 'mythic_spotlight'
  | 'complete';

interface SummonCutsceneOverlayProps {
  active: boolean;
  banner: GachaBanner;
  /** Pull items in reveal order (shuffled/dramatic order works best!). */
  items: SummonCutsceneItem[];
  peakRarity: Rarity;
  onComplete: () => void;
}

const RARITY_ORDER: Record<Rarity, number> = {
  Common: 0,
  Rare: 1,
  Epic: 2,
  Legendary: 3,
  Mythic: 4,
};

const RARITY_ACCENT: Record<Rarity, string> = {
  Common: '#94A3B8',
  Rare: '#38BDF8',
  Epic: '#C084FC',
  Legendary: '#FBBF24',
  Mythic: '#F472B6',
};

function getSpewIntervalMs(total: number): number {
  if (total <= 1) return 320;
  if (total <= 10) return 115;
  return 62;
}

export const SummonCutsceneOverlay: React.FC<SummonCutsceneOverlayProps> = ({
  active,
  banner,
  items,
  peakRarity,
  onComplete,
}) => {
  const [phase, setPhase] = useState<CutscenePhase>('charge');
  const [burstIdx, setBurstIdx] = useState(0);
  const [showShockwave, setShowShockwave] = useState(false);
  const [flashHex, setFlashHex] = useState<string | null>(null);
  const [spotlightItem, setSpotlightItem] = useState<SummonCutsceneItem | null>(null);

  const timersRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const burstIdxRef = useRef(0);
  const completedCallbackRef = useRef(onComplete);
  completedCallbackRef.current = onComplete;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const finishNow = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setPhase('complete');
    completedCallbackRef.current();
  }, [clearTimers]);

  // Step through burst items rapidly, slamming into slow-mo cinematic on Legendary / Mythic!
  const stepBurstFrom = useCallback(
    (startIndex: number) => {
      if (finishedRef.current) return;
      if (startIndex >= items.length) {
        schedule(finishNow, items.length === 1 ? 360 : 280);
        return;
      }

      const item = items[startIndex];
      burstIdxRef.current = startIndex;
      setBurstIdx(startIndex + 1);
      soundEngine.playSummonSpewPop(item.rarity, startIndex);

      if (item.rarity === 'Mythic' || item.rarity === 'Legendary') {
        setSpotlightItem(item);
        const isMythic = item.rarity === 'Mythic';
        setPhase(isMythic ? 'mythic_spotlight' : 'legendary_spotlight');
        setFlashHex(isMythic ? '#F472B6' : '#FDE047');
        schedule(() => setFlashHex(null), 420);
        if (isMythic) {
          soundEngine.playMythicCinematic();
        } else {
          soundEngine.playLegendaryCinematic();
        }
        // Auto-resume after dramatic slow-mo spotlight (or user can tap/Space immediately!)
        schedule(() => {
          if (finishedRef.current) return;
          setSpotlightItem(null);
          setPhase('burst');
          stepBurstFrom(startIndex + 1);
        }, isMythic ? 2100 : 1650);
        return;
      }

      schedule(() => {
        stepBurstFrom(startIndex + 1);
      }, getSpewIntervalMs(items.length));
    },
    [items, schedule, finishNow]
  );

  const resumeFromSpotlight = useCallback(() => {
    if (phase !== 'legendary_spotlight' && phase !== 'mythic_spotlight') return;
    clearTimers();
    const nextIdx = burstIdxRef.current + 1;
    setSpotlightItem(null);
    setPhase('burst');
    stepBurstFrom(nextIdx);
  }, [phase, clearTimers, stepBurstFrom]);

  // Kick off the cutscene state machine when mounted / activated
  useEffect(() => {
    if (!active || items.length === 0) return;
    finishedRef.current = false;
    burstIdxRef.current = 0;
    setBurstIdx(0);
    setSpotlightItem(null);
    setShowShockwave(false);
    setFlashHex(null);

    if (reducedMotion) {
      soundEngine.playSummonShatter(peakRarity);
      schedule(finishNow, 260);
      return () => clearTimers();
    }

    setPhase('charge');
    soundEngine.playSummonRiser(peakRarity);

    const chargeMs = items.length >= 50 ? 1120 : 960;
    // Brief peak flare just before shattering
    schedule(() => {
      setShowShockwave(true);
      setFlashHex(RARITY_ACCENT[peakRarity] || '#34D399');
      soundEngine.playSummonShatter(peakRarity);
    }, chargeMs - 140);

    schedule(() => {
      setFlashHex(null);
      setPhase('burst');
      stepBurstFrom(0);
    }, chargeMs);

    return () => {
      clearTimers();
    };
  }, [active, items, peakRarity, reducedMotion, clearTimers, schedule, finishNow, stepBurstFrom]);

  // Space / Enter skips spotlight or completes smoothly
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishNow();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (phase === 'legendary_spotlight' || phase === 'mythic_spotlight') {
          resumeFromSpotlight();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, phase, finishNow, resumeFromSpotlight]);

  if (!active || phase === 'complete') return null;

  const peakHex = RARITY_ACCENT[peakRarity] || '#34D399';
  const revealedItems = items.slice(0, burstIdx);
  const recentBurstCards = revealedItems.slice(-Math.min(revealedItems.length, items.length > 10 ? 12 : 10));
  const rareTrophies = revealedItems
    .filter((it) => RARITY_ORDER[it.rarity] >= RARITY_ORDER.Rare)
    .slice(-8);

  const isSpotlight = phase === 'legendary_spotlight' || phase === 'mythic_spotlight';
  const isMythicSpot = phase === 'mythic_spotlight';

  const renderArtwork = (item: SummonCutsceneItem, size: number) => {
    if (item.banner === 'units' && item.unitId !== undefined) {
      return <UnitSpriteIcon unitId={item.unitId} size={size} />;
    }
    if (item.banner === 'traits' && item.traitId) {
      return <TraitLogoIcon traitId={item.traitId} size={size} />;
    }
    return (
      <div
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 35% 28%, ${item.eggAccent || '#FEF9C3'}, ${item.eggColor || '#F472B6'})`,
        }}
        className="flex items-center justify-center rounded-full border-2 border-slate-950 shadow-inner"
      >
        <Egg style={{ width: size * 0.56, height: size * 0.56 }} className="text-slate-950" />
      </div>
    );
  };

  return (
    <div
      data-testid="summon-cutscene-overlay"
      data-phase={phase}
      onClick={() => {
        if (isSpotlight) resumeFromSpotlight();
      }}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background: isMythicSpot
          ? 'radial-gradient(circle at 50% 48%, #4c1d95 0%, #1e1b4b 38%, #05060f 100%)'
          : phase === 'legendary_spotlight'
            ? 'radial-gradient(circle at 50% 48%, #78350f 0%, #1f1712 42%, #06070c 100%)'
            : `radial-gradient(circle at 50% 50%, ${peakHex}30 0%, #0f172a 48%, #04060d 100%)`,
      }}
    >
      {/* Screen-wide peak impact flash */}
      {flashHex && (
        <div
          className="animate-summon-flash pointer-events-none absolute inset-0 z-40"
          style={{ backgroundColor: flashHex }}
        />
      )}

      {/* Letterbox Cinema Bars during Legendary / Mythic Slow-Mo */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 bg-black transition-transform duration-300 ${
          isSpotlight ? 'h-12 translate-y-0 lg:h-16' : 'h-12 -translate-y-full lg:h-16'
        }`}
      />
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-black transition-transform duration-300 ${
          isSpotlight ? 'h-12 translate-y-0 lg:h-16' : 'h-12 translate-y-full lg:h-16'
        }`}
      />

      {/* Always-accessible Instant Skip Button */}
      <button
        type="button"
        data-testid="cutscene-skip-btn"
        data-sfx="close"
        onClick={(e) => {
          e.stopPropagation();
          finishNow();
        }}
        className="td-btn fixed right-3 top-3 z-50 flex items-center gap-1.5 border-slate-700 bg-slate-950/90 px-3 py-1.5 text-xs font-black text-white shadow-lg hover:bg-slate-800 lg:right-5 lg:top-5"
      >
        <FastForward className="h-3.5 w-3.5 text-amber-300" />
        <span>Skip</span>
      </button>

      {/* PHASE 1: CHARGE VESSEL */}
      {phase === 'charge' && (
        <div className="relative flex flex-col items-center justify-center">
          {/* Spinning outer energy halos tinted to peak rarity */}
          <div
            className="animate-ray-spin absolute h-64 w-64 rounded-full opacity-45 lg:h-80 lg:w-80"
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, ${peakHex} 18deg, transparent 36deg, transparent 90deg, ${peakHex} 108deg, transparent 126deg, transparent 180deg, ${peakHex} 198deg, transparent 216deg, transparent 270deg, ${peakHex} 288deg, transparent 306deg)`,
            }}
          />

          {/* Charging Vessel */}
          <div
            className="animate-vessel-charge relative z-10 flex h-32 w-32 items-center justify-center rounded-3xl border-[3px] lg:h-40 lg:w-40"
            style={{
              borderColor: peakHex,
              background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${peakHex} 45%, #0f172a 100%)`,
              boxShadow: `0 0 55px ${peakHex}aa, inset 0 0 28px rgba(255,255,255,0.65)`,
            }}
          >
            {banner === 'pets' ? (
              <Egg className="h-16 w-16 text-slate-950 drop-shadow-md lg:h-20 lg:w-20" />
            ) : banner === 'traits' ? (
              <Sparkles className="h-16 w-16 text-slate-950 drop-shadow-md lg:h-20 lg:w-20" />
            ) : (
              <Crown className="h-16 w-16 text-slate-950 drop-shadow-md lg:h-20 lg:w-20" />
            )}
          </div>

          {showShockwave && (
            <div
              className="animate-summon-shockwave pointer-events-none absolute h-40 w-40 rounded-full border-4"
              style={{ borderColor: peakHex }}
            />
          )}

          <p className="font-display relative z-10 mt-8 text-lg font-black uppercase tracking-widest text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] lg:text-2xl">
            {banner === 'pets' ? 'Hatching Celestial Eggs' : banner === 'traits' ? 'Awakening Relic Altar' : 'Summoning Seed Pod'}
          </p>
          <p className="font-mono-num relative z-10 mt-1 text-xs font-extrabold tracking-wider" style={{ color: peakHex }}>
            {items.length}x Pull · Channeling Energy
          </p>
        </div>
      )}

      {/* PHASE 2: RAPID-FIRE SPEW BURST */}
      {phase === 'burst' && (
        <div className="relative flex h-full w-full flex-col items-center justify-between px-4 py-6 lg:py-8">
          {/* Top live progress counter */}
          <div className="flex flex-col items-center">
            <span className="font-display text-sm font-black uppercase tracking-widest text-white lg:text-lg">
              Opening {banner === 'pets' ? 'Eggs' : banner === 'traits' ? 'Traits' : 'Units'}
            </span>
            <span className="font-mono-num mt-0.5 text-2xl font-black text-amber-300 drop-shadow lg:text-3xl">
              {burstIdx} / {items.length}
            </span>
          </div>

          {/* Center erupting portal + flying spew cards */}
          <div className="relative flex min-h-0 flex-1 w-full max-w-5xl items-center justify-center">
            <div
              className="pointer-events-none absolute h-44 w-44 rounded-full opacity-35 lg:h-56 lg:w-56"
              style={{
                background: `radial-gradient(circle, ${peakHex} 0%, transparent 70%)`,
              }}
            />

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 px-2 lg:gap-3.5">
              {recentBurstCards.map((item, localIdx) => {
                const rc = RARITY_COLORS[item.rarity] || RARITY_COLORS.Common;
                const glow = RARITY_ACCENT[item.rarity];
                const arcX = ((localIdx % 2 === 0 ? -1 : 1) * (18 + (localIdx % 4) * 14));
                const arcY = -(24 + (localIdx % 3) * 14);
                return (
                  <div
                    key={item.key}
                    className="animate-summon-spew relative flex w-[84px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-2 text-center lg:w-[104px] lg:py-2.5"
                    style={
                      {
                        '--spew-x': `${arcX}px`,
                        '--spew-y': `${arcY}px`,
                        background: `linear-gradient(180deg, ${rc.bg} 0%, #0f172a 100%)`,
                        borderColor: glow,
                        boxShadow: `0 0 18px ${glow}66, 0 4px 0 #090d16`,
                      } as React.CSSProperties
                    }
                  >
                    {item.isNew && (
                      <span className="absolute -right-1 -top-1.5 rounded bg-rose-500 px-1 py-0.5 text-[7px] font-black text-white shadow">
                        NEW
                      </span>
                    )}
                    {renderArtwork(item, 40)}
                    <p className="line-clamp-1 w-full text-[9px] font-black text-white lg:text-[10px]">
                      {item.name}
                    </p>
                    <p className="flex items-center gap-0.5 text-[8px] font-extrabold" style={{ color: glow }}>
                      <span>{item.rarity}</span>
                      <span className="text-amber-300">{item.starLevel}★</span>
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Rare+ Trophy Rail */}
          <div className="flex h-12 w-full max-w-2xl items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950/75 px-3">
            {rareTrophies.length === 0 ? (
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Rare+ Highlights Appear Here
              </span>
            ) : (
              rareTrophies.map((t) => (
                <div
                  key={`trophy-${t.key}`}
                  className="flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[9px] font-black text-white"
                  style={{
                    borderColor: RARITY_ACCENT[t.rarity],
                    backgroundColor: `${RARITY_ACCENT[t.rarity]}25`,
                  }}
                >
                  <span>{t.rarity[0]}</span>
                  <span className="max-w-[72px] truncate">{t.name}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PHASE 3: LEGENDARY / MYTHIC SLOW-MOTION CINEMATIC SPOTLIGHT */}
      {isSpotlight && spotlightItem && (
        <div className="relative z-20 flex flex-col items-center justify-center text-center">
          {/* Spinning sunburst rays */}
          <div
            className="animate-ray-spin pointer-events-none fixed h-[140vmax] w-[140vmax] opacity-35"
            style={{
              background: isMythicSpot
                ? 'conic-gradient(from 0deg, transparent 0deg, #F472B6 14deg, transparent 28deg, #38BDF8 44deg, transparent 58deg, #C084FC 74deg, transparent 90deg, #FDE047 104deg, transparent 120deg, #F472B6 150deg, transparent 180deg, #38BDF8 210deg, transparent 240deg, #C084FC 270deg, transparent 300deg, #FDE047 330deg, transparent 360deg)'
                : 'conic-gradient(from 0deg, transparent 0deg, #FBBF24 16deg, transparent 32deg, transparent 60deg, #FDE047 76deg, transparent 92deg, transparent 120deg, #F59E0B 136deg, transparent 152deg, transparent 180deg, #FBBF24 196deg, transparent 212deg, transparent 240deg, #FDE047 256deg, transparent 272deg, transparent 300deg, #F59E0B 316deg, transparent 332deg)',
            }}
          />

          <div className="animate-spotlight-slam relative flex flex-col items-center gap-3 px-6">
            <span
              className="rounded-lg border-2 border-slate-950 px-4 py-1 font-display text-xs font-black uppercase tracking-[0.22em] text-slate-950 shadow-xl lg:text-sm"
              style={{
                background: isMythicSpot
                  ? 'linear-gradient(90deg, #F472B6, #C084FC, #38BDF8)'
                  : 'linear-gradient(90deg, #F59E0B, #FEF08A, #F59E0B)',
              }}
            >
              {isMythicSpot ? '✦ MYTHIC PULL ✦' : '★ LEGENDARY PULL ★'}
            </span>

            <div
              className="relative flex h-44 w-44 items-center justify-center rounded-3xl border-4 lg:h-56 lg:w-56"
              style={{
                borderColor: isMythicSpot ? '#F472B6' : '#FDE047',
                background: `radial-gradient(circle at 35% 28%, ${isMythicSpot ? '#312E81' : '#78350F'}, #090d16)`,
                boxShadow: isMythicSpot
                  ? '0 0 70px rgba(244,114,182,0.85), 0 0 120px rgba(56,189,248,0.5)'
                  : '0 0 70px rgba(251,191,36,0.9), 0 0 120px rgba(253,224,71,0.45)',
              }}
            >
              {spotlightItem.isNew && (
                <span className="absolute -right-2 -top-2 rounded-md border-2 border-slate-950 bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white shadow-lg">
                  NEW!
                </span>
              )}
              {renderArtwork(spotlightItem, 118)}
            </div>

            <div>
              <h3 className="font-display text-3xl font-black tracking-tight text-white drop-shadow-[0_3px_16px_rgba(0,0,0,0.9)] lg:text-5xl">
                {spotlightItem.name}
              </h3>
              <div className="mt-1.5 flex items-center justify-center gap-2 text-sm font-extrabold text-amber-300 lg:text-base">
                <span className="flex items-center gap-0.5">
                  {Array.from({ length: Math.min(5, spotlightItem.starLevel) }).map((_, si) => (
                    <Star key={si} className="h-4 w-4 fill-amber-300 text-amber-300" />
                  ))}
                </span>
                {spotlightItem.roleTag && (
                  <span className="rounded bg-slate-900/90 px-2 py-0.5 text-xs font-black uppercase text-slate-100">
                    {spotlightItem.roleTag}
                  </span>
                )}
              </div>
            </div>

            <p className="mt-2 text-[11px] font-bold uppercase tracking-widest text-slate-300/90">
              Tap or press Space to continue
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
