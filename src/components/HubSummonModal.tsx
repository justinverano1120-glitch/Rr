import React, { useMemo, useState } from 'react';
import { Crown, Egg, Sparkles, Star, X, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  getUnitEffectBadges,
  getUnitRoleTag,
  HEROES,
  HERO_MAP,
  RARITY_COLORS,
} from '../data/roster';
import {
  formatCompactBuff,
  getBannerPullCost,
  getPetBannerOdds,
  getRarityChancePercent,
  getTraitBannerOdds,
  getUnitBannerOdds,
} from '../game/rules';
import { SANCTUARY_SHRINES, SanctuaryShrineId } from '../game/sanctuaryShrines';
import {
  GachaBanner,
  GachaPullResult,
  HeroId,
  PetGachaPullResult,
  PlayerProfile,
  Rarity,
  TraitGachaPullResult,
} from '../types/game';
import { TraitLogoIcon, UnitLayerLogos } from './LayerTraitIcons';
import { SummonCutsceneItem, SummonCutsceneOverlay } from './SummonCutsceneOverlay';
import { HeroAvatarIcon, UnitSpriteIcon } from './UnitSpriteIcon';

const RARITY_ORDER: Record<Rarity, number> = {
  Common: 0,
  Rare: 1,
  Epic: 2,
  Legendary: 3,
  Mythic: 4,
};

const RARITY_GLOW_HEX: Record<Rarity, string> = {
  Common: '#94A3B8',
  Rare: '#38BDF8',
  Epic: '#C084FC',
  Legendary: '#FBBF24',
  Mythic: '#F472B6',
};

export interface HubSummonModalProps {
  profile: PlayerProfile;
  tab: SanctuaryShrineId;
  onChangeTab: (tab: SanctuaryShrineId) => void;
  closing: boolean;
  onClose: () => void;
  onPull: (
    banner: GachaBanner,
    count: 1 | 10 | 50
  ) => {
    ok: boolean;
    reason?: string;
    unitResults?: GachaPullResult[];
    traitResults?: TraitGachaPullResult[];
    petResults?: PetGachaPullResult[];
    bonusNectar?: number;
  };
  onSelectOrUnlockHero: (heroId: HeroId) => { ok: boolean; reason?: string };
}

export const HubSummonModal: React.FC<HubSummonModalProps> = ({
  profile,
  tab,
  onChangeTab,
  closing,
  onClose,
  onPull,
  onSelectOrUnlockHero,
}) => {
  const [subView, setSubView] = useState<'pool' | 'rates'>('pool');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heroFeedback, setHeroFeedback] = useState<string | null>(null);
  const [phase, setPhase] = useState<'ready' | 'charging' | 'revealed'>('ready');
  const [lastRefund, setLastRefund] = useState(0);
  const [bestRarity, setBestRarity] = useState<Rarity>('Common');
  const [revealSkipped, setRevealSkipped] = useState(false);
  const [unitResults, setUnitResults] = useState<GachaPullResult[]>([]);
  const [traitResults, setTraitResults] = useState<TraitGachaPullResult[]>([]);
  const [petResults, setPetResults] = useState<PetGachaPullResult[]>([]);
  const [cutsceneItems, setCutsceneItems] = useState<SummonCutsceneItem[]>([]);

  const activeBanner: GachaBanner =
    tab === 'traits' ? 'traits' : tab === 'pets' ? 'pets' : 'units';

  const unitOdds = useMemo(() => getUnitBannerOdds(), []);
  const traitOdds = useMemo(() => getTraitBannerOdds(), []);
  const petOdds = useMemo(() => getPetBannerOdds(), []);

  const cost1 = getBannerPullCost(activeBanner, 1);
  const cost10 = getBannerPullCost(activeBanner, 10);
  const cost50 = getBannerPullCost(activeBanner, 50);

  const handlePull = (count: 1 | 10 | 50) => {
    setErrorMsg(null);
    const res = onPull(activeBanner, count);
    if (!res.ok) {
      setErrorMsg(res.reason || 'Not enough Golden Nectar');
      soundEngine.playUiError();
      return;
    }

    const uSorted = [...(res.unitResults || [])].sort(
      (a, b) => RARITY_ORDER[b.unit.rarity] - RARITY_ORDER[a.unit.rarity]
    );
    const tSorted = [...(res.traitResults || [])].sort(
      (a, b) => RARITY_ORDER[b.trait.rarity] - RARITY_ORDER[a.trait.rarity]
    );
    const pSorted = [...(res.petResults || [])].sort(
      (a, b) => RARITY_ORDER[b.pet.rarity] - RARITY_ORDER[a.pet.rarity]
    );
    setUnitResults(uSorted);
    setTraitResults(tSorted);
    setPetResults(pSorted);
    setLastRefund(res.bonusNectar || 0);
    setRevealSkipped(false);

    const highest: Rarity =
      activeBanner === 'units'
        ? uSorted[0]?.unit.rarity || 'Common'
        : activeBanner === 'traits'
          ? tSorted[0]?.trait.rarity || 'Common'
          : pSorted[0]?.pet.rarity || 'Common';
    setBestRarity(highest);

    const rawItems: SummonCutsceneItem[] =
      activeBanner === 'units'
        ? (res.unitResults || []).map((r, i) => ({
            key: `u-${r.unit.id}-${i}`,
            banner: 'units',
            name: r.unit.name,
            rarity: r.unit.rarity,
            starLevel: r.newStarLevel,
            isNew: r.isNew,
            unitId: r.unit.id,
            roleTag: getUnitRoleTag(r.unit)?.fullLabel,
          }))
        : activeBanner === 'traits'
          ? (res.traitResults || []).map((r, i) => ({
              key: `t-${r.trait.id}-${i}`,
              banner: 'traits',
              name: r.trait.name,
              rarity: r.trait.rarity,
              starLevel: r.newStarLevel,
              isNew: r.isNew,
              traitId: r.trait.id,
            }))
          : (res.petResults || []).map((r, i) => ({
              key: `p-${r.pet.id}-${i}`,
              banner: 'pets',
              name: r.pet.name,
              rarity: r.pet.rarity,
              starLevel: r.newStarLevel,
              isNew: r.isNew,
              eggColor: r.pet.eggColor,
              eggAccent: r.pet.eggAccent,
            }));

    if (rawItems.length > 2) {
      for (let i = rawItems.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = rawItems[i];
        rawItems[i] = rawItems[j];
        rawItems[j] = tmp;
      }
      const peakIdx = rawItems.findIndex((it) => it.rarity === highest);
      if (peakIdx >= 0 && peakIdx < Math.floor(rawItems.length * 0.35)) {
        const swapTo = Math.min(rawItems.length - 1, Math.floor(rawItems.length * 0.72));
        const tmp = rawItems[peakIdx];
        rawItems[peakIdx] = rawItems[swapTo];
        rawItems[swapTo] = tmp;
      }
    }
    setCutsceneItems(rawItems);
    setPhase('charging');
    soundEngine.playPodDrop();
  };

  const totalResults =
    activeBanner === 'units'
      ? unitResults.length
      : activeBanner === 'traits'
        ? traitResults.length
        : petResults.length;

  const activeShrine = SANCTUARY_SHRINES.find((s) => s.id === tab) || SANCTUARY_SHRINES[0];

  return (
    <>
      <div
        className={`gacha-overlay pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-2 ${
          closing ? 'ui-backdrop-out' : 'ui-backdrop-in'
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget && phase === 'ready') onClose();
        }}
      >
        <div
          data-testid="hub-summon-modal"
          className={`gacha-modal flex flex-col overflow-hidden ${
            closing ? 'ui-modal-out' : 'ui-modal-in'
          }`}
        >
          {/* Header */}
          <div className="gacha-header flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-500 lg:h-5 lg:w-5" />
              <h2 className="ui-title-text truncate font-display font-black leading-none text-slate-950">
                {activeShrine.shrineTitle}
              </h2>
              <span className="hidden rounded-md border-2 border-slate-950 bg-amber-300 px-2 py-0.5 font-mono-num text-[10px] font-black text-slate-950 sm:inline">
                {profile.goldenNectar.toLocaleString()} Nectar
              </span>
            </div>
            <button
              type="button"
              data-sfx="close"
              onClick={onClose}
              aria-label="Close Summon Shrines"
              className="gtd-close-btn flex h-7 w-7 items-center justify-center hover:brightness-110"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>

          {/* 4 Shrine Tabs */}
          <div className="gacha-odds-bar flex shrink-0 flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 lg:px-4">
            <div className="flex items-center gap-1">
              {SANCTUARY_SHRINES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-sfx="tab"
                  data-testid={`summon-tab-${s.id}`}
                  onClick={() => {
                    onChangeTab(s.id);
                    setErrorMsg(null);
                    setSubView('pool');
                  }}
                  className={`td-btn flex items-center gap-1 px-2.5 py-1 text-[10px] font-black lg:text-xs ${
                    tab === s.id
                      ? 'border-white bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {s.id === 'pets' ? (
                    <Egg className="h-3 w-3" />
                  ) : s.id === 'heroes' ? (
                    <Crown className="h-3 w-3" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>{s.shortLabel}</span>
                </button>
              ))}
            </div>

            {tab !== 'heroes' && (
              <div className="flex items-center gap-1">
                {(['pool', 'rates'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setSubView(v)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${
                      subView === v
                        ? 'border-amber-300 bg-amber-400 text-slate-950'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {v === 'pool' ? 'Preview Pool' : 'Drop Chances'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Animated Inner Tab Content */}
          <div
            key={`${tab}-${subView}`}
            className="ui-tab-swap custom-scroll mx-2.5 my-2 min-h-0 flex-1 overflow-y-auto rounded-[8px] border-[2.5px] border-slate-950 bg-[#151b28] p-2.5 lg:mx-3 lg:p-3"
          >
            {tab === 'heroes' ? (
              <div className="flex flex-col gap-2.5">
                {heroFeedback && (
                  <p className="rounded-md border border-rose-400 bg-rose-950/90 px-2.5 py-1 text-xs font-extrabold text-rose-200">
                    {heroFeedback}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {HEROES.map((h) => {
                    const owned = profile.unlockedHeroes.includes(h.id);
                    const equipped = profile.equippedHero === h.id;
                    return (
                      <div
                        key={h.id}
                        className={`flex flex-col gap-2 rounded-xl border-2 p-3 ${
                          equipped
                            ? 'border-amber-300 bg-slate-800/95'
                            : 'border-slate-700 bg-slate-900/90'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <HeroAvatarIcon heroId={h.id} size={42} />
                          <div className="min-w-0">
                            <p className="font-display text-sm font-black text-white">{h.name}</p>
                            <p className="text-[10px] font-bold text-amber-300">{h.title}</p>
                          </div>
                        </div>
                        <p className="text-[10.5px] font-semibold leading-snug text-slate-200">
                          <span className="font-black text-emerald-300">Passive:</span> {h.passiveDesc}
                        </p>
                        <p className="text-[10.5px] font-semibold leading-snug text-slate-300">
                          <span className="font-black text-amber-300">{h.activeSkillName}:</span> {h.activeSkillDesc}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const res = onSelectOrUnlockHero(h.id);
                            if (!res.ok) {
                              setHeroFeedback(res.reason || 'Cannot unlock hero');
                              soundEngine.playUiError();
                              window.setTimeout(() => setHeroFeedback(null), 2400);
                            } else {
                              setHeroFeedback(null);
                            }
                          }}
                          className={`mt-auto td-btn w-full ${
                            equipped
                              ? 'bg-emerald-500 text-slate-950'
                              : owned
                                ? 'bg-sky-500 text-white hover:bg-sky-400'
                                : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          }`}
                        >
                          {equipped
                            ? 'Equipped'
                            : owned
                              ? 'Equip Hero'
                              : `Unlock · ${h.unlockCostNectar.toLocaleString()} Nectar`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : subView === 'rates' ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'] as Rarity[]).map((r) => {
                  const rc = RARITY_COLORS[r];
                  return (
                    <div
                      key={r}
                      style={{ borderColor: rc.border, background: `linear-gradient(180deg, ${rc.bg} 0%, #0f172a 100%)` }}
                      className="flex flex-col items-center justify-center rounded-xl border-2 px-2 py-3 text-center"
                    >
                      <span className="text-[11px] font-black uppercase text-white">{r}</span>
                      <span className="mt-1 font-mono-num text-xl font-black text-amber-300">
                        {getRarityChancePercent(r)}%
                      </span>
                    </div>
                  );
                })}
                <div className="col-span-full rounded-lg border border-slate-700 bg-slate-900/90 p-2.5 text-[11px] font-semibold text-slate-200">
                  Every <strong>10x</strong> and <strong>50x</strong> pull guarantees at least one{' '}
                  <span className="font-black text-sky-300">Rare+</span> result and refunds bonus Golden Nectar for maxed duplicates!
                </div>
              </div>
            ) : activeBanner === 'units' ? (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-6">
                {unitOdds.slice(0, 30).map((entry) => {
                  const u = entry.unit;
                  const rc = RARITY_COLORS[u.rarity];
                  const ownedStar = profile.unlockedUnits[String(u.id)] || 0;
                  const role = getUnitRoleTag(u);
                  const fx = getUnitEffectBadges(u);
                  return (
                    <div
                      key={u.id}
                      style={{
                        borderColor: rc.border,
                        background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                      }}
                      className="flex flex-col items-center gap-0.5 rounded-lg border-2 p-1.5 text-center"
                    >
                      <UnitSpriteIcon unitId={u.id} size={30} />
                      <p className="line-clamp-1 w-full text-[9px] font-black text-white">{u.name}</p>
                      <UnitLayerLogos unit={u} size={10} />
                      <div className="flex flex-wrap justify-center gap-0.5">
                        {role && (
                          <span className="rounded bg-slate-950/80 px-1 text-[6.5px] font-black text-slate-200">
                            {role.shortRole}
                          </span>
                        )}
                        {fx.slice(0, 1).map((b) => (
                          <span
                            key={b.label}
                            style={{ backgroundColor: b.bgHex }}
                            className="rounded px-1 text-[6.5px] font-black text-white"
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono-num text-[7.5px] font-bold text-amber-300">
                        {entry.unitChancePct.toFixed(1)}% {ownedStar > 0 ? `· ${ownedStar}★` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : activeBanner === 'traits' ? (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-5">
                {traitOdds.map((entry) => {
                  const t = entry.trait;
                  const rc = RARITY_COLORS[t.rarity];
                  const ownedStar = profile.unlockedTraits?.[t.id] || 0;
                  return (
                    <div
                      key={t.id}
                      style={{
                        borderColor: rc.border,
                        background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                      }}
                      className="flex flex-col items-center gap-1 rounded-lg border-2 p-2 text-center"
                    >
                      <TraitLogoIcon traitId={t.id} size={30} />
                      <p className="line-clamp-1 text-[10px] font-black text-white">{t.name}</p>
                      <p className="line-clamp-1 text-[8.5px] font-bold text-emerald-300">
                        {formatCompactBuff(t.buffLabel)}
                      </p>
                      <span className="font-mono-num text-[8px] font-bold text-amber-300">
                        {entry.traitChancePct.toFixed(1)}% {ownedStar > 0 ? `· ${ownedStar}★` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                {petOdds.map((entry) => {
                  const p = entry.pet;
                  const rc = RARITY_COLORS[p.rarity];
                  const ownedStar = profile.unlockedPets?.[p.id] || 0;
                  return (
                    <div
                      key={p.id}
                      style={{
                        borderColor: rc.border,
                        background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                      }}
                      className="flex flex-col items-center gap-1 rounded-lg border-2 p-2 text-center"
                    >
                      <div
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${p.eggAccent}, ${p.eggColor})`,
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-slate-950"
                      >
                        <Egg className="h-5 w-5 text-slate-950" />
                      </div>
                      <p className="line-clamp-1 text-[10px] font-black text-white">{p.name}</p>
                      <p className="line-clamp-1 text-[8.5px] font-bold text-emerald-300">
                        {formatCompactBuff(p.buffLabel)}
                      </p>
                      <span className="font-mono-num text-[8px] font-bold text-amber-300">
                        {entry.petChancePct.toFixed(1)}% {ownedStar > 0 ? `· ${ownedStar}★` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Pull Buttons */}
          {tab !== 'heroes' && (
            <div className="gacha-footer flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 lg:px-4">
              {errorMsg ? (
                <p className="text-xs font-black text-rose-600">{errorMsg}</p>
              ) : (
                <p className="text-[11px] font-bold text-slate-700">
                  {activeShrine.greeting}
                </p>
              )}
              <div className="flex items-center gap-1.5">
                {([
                  [1, cost1, 'bg-sky-500 hover:bg-sky-400 text-white'],
                  [10, cost10, 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'],
                  [50, cost50, 'bg-amber-400 hover:bg-amber-300 text-slate-950'],
                ] as const).map(([cnt, cst, cls]) => (
                  <button
                    key={cnt}
                    type="button"
                    data-testid={`hub-pull-${cnt}-btn`}
                    data-sfx="confirm"
                    disabled={phase !== 'ready'}
                    onClick={() => handlePull(cnt)}
                    className={`td-btn flex flex-col items-center px-3 py-1 leading-tight disabled:opacity-50 ${cls}`}
                  >
                    <span className="text-[11px] font-black lg:text-xs">Summon {cnt}x</span>
                    <span className="font-mono-num text-[9px] font-extrabold opacity-90">
                      {cst.toLocaleString()} Nectar
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BULK REVEAL MODAL */}
      {tab !== 'heroes' && phase === 'revealed' && (
        <div
          data-testid="gacha-reveal-modal"
          className="gacha-overlay ui-backdrop-in pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-2"
        >
          <div className="gacha-reveal-modal ui-modal-in flex flex-col overflow-hidden">
            <div className="gacha-header flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="ui-title-text font-display font-black leading-none text-slate-950">
                  {tab === 'pets' ? 'Egg Hatchery' : tab === 'traits' ? 'Trait Altar' : 'Seed Pod'} Reveal
                </h2>
                <span className="font-mono-num rounded-md border-2 border-slate-950 bg-amber-300 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  {totalResults}x · Best: {bestRarity}
                </span>
                {lastRefund > 0 && (
                  <span className="font-mono-num rounded-md border-2 border-slate-950 bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    +{lastRefund.toLocaleString()} Refund
                  </span>
                )}
              </div>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setRevealSkipped(true)}
                className="td-btn flex items-center gap-1 bg-sky-500 text-white hover:bg-sky-400"
              >
                <Zap className="h-3 w-3 text-amber-200" />
                <span>{revealSkipped ? 'Shown' : 'Fast'}</span>
              </button>
            </div>

            <div className="custom-scroll mx-2.5 my-2 min-h-0 flex-1 overflow-y-auto rounded-[8px] border-[2.5px] border-slate-950 bg-[#151b28] p-2 lg:mx-3">
              <div
                className={`gacha-reveal-grid ${
                  totalResults === 1
                    ? 'gacha-reveal-grid--single'
                    : totalResults > 10
                      ? 'gacha-reveal-grid--fifty'
                      : 'gacha-reveal-grid--ten'
                }`}
              >
                {activeBanner === 'units'
                  ? unitResults.map((r, idx) => {
                      const rc = RARITY_COLORS[r.unit.rarity] || RARITY_COLORS.Common;
                      const glow = RARITY_GLOW_HEX[r.unit.rarity] || '#10B981';
                      return (
                        <div
                          key={`${r.unit.id}-${idx}`}
                          style={{
                            background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                            borderColor: '#0f172a',
                            boxShadow: `inset 0 0 0 1.5px ${glow}, 0 3px 0 #090d16`,
                            animationDelay: revealSkipped ? '0ms' : `${Math.min(idx, 20) * 24}ms`,
                          }}
                          className={`gacha-reveal-card ${
                            totalResults > 10 ? '!p-1' : ''
                          } ${revealSkipped ? 'animate-reveal-instant' : 'animate-reveal-pop'}`}
                        >
                          {r.isNew && (
                            <span className="absolute right-0.5 top-0.5 rounded bg-rose-500 px-1 text-[6.5px] font-black text-white">
                              NEW
                            </span>
                          )}
                          <UnitSpriteIcon unitId={r.unit.id} size={totalResults > 10 ? 22 : 34} />
                          <p className="line-clamp-1 w-full text-[8.5px] font-black text-white">{r.unit.name}</p>
                          <p className="text-[7.5px] font-extrabold text-amber-300">{r.newStarLevel}★</p>
                        </div>
                      );
                    })
                  : activeBanner === 'traits'
                    ? traitResults.map((r, idx) => {
                        const rc = RARITY_COLORS[r.trait.rarity] || RARITY_COLORS.Common;
                        const glow = RARITY_GLOW_HEX[r.trait.rarity] || '#10B981';
                        return (
                          <div
                            key={`${r.trait.id}-${idx}`}
                            style={{
                              background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                              borderColor: '#0f172a',
                              boxShadow: `inset 0 0 0 1.5px ${glow}, 0 3px 0 #090d16`,
                              animationDelay: revealSkipped ? '0ms' : `${Math.min(idx, 20) * 24}ms`,
                            }}
                            className={`gacha-reveal-card ${
                              totalResults > 10 ? '!p-1' : ''
                            } ${revealSkipped ? 'animate-reveal-instant' : 'animate-reveal-pop'}`}
                          >
                            {r.isNew && (
                              <span className="absolute right-0.5 top-0.5 rounded bg-rose-500 px-1 text-[6.5px] font-black text-white">
                                NEW
                              </span>
                            )}
                            <TraitLogoIcon traitId={r.trait.id} size={totalResults > 10 ? 22 : 32} />
                            <p className="line-clamp-1 w-full text-[8.5px] font-black text-white">{r.trait.name}</p>
                            <p className="text-[7.5px] font-extrabold text-amber-300">{r.newStarLevel}★</p>
                          </div>
                        );
                      })
                    : petResults.map((r, idx) => {
                        const rc = RARITY_COLORS[r.pet.rarity] || RARITY_COLORS.Common;
                        const glow = RARITY_GLOW_HEX[r.pet.rarity] || '#10B981';
                        return (
                          <div
                            key={`${r.pet.id}-${idx}`}
                            style={{
                              background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                              borderColor: '#0f172a',
                              boxShadow: `inset 0 0 0 1.5px ${glow}, 0 3px 0 #090d16`,
                              animationDelay: revealSkipped ? '0ms' : `${Math.min(idx, 20) * 24}ms`,
                            }}
                            className={`gacha-reveal-card ${
                              totalResults > 10 ? '!p-1' : ''
                            } ${revealSkipped ? 'animate-reveal-instant' : 'animate-reveal-pop'}`}
                          >
                            {r.isNew && (
                              <span className="absolute right-0.5 top-0.5 rounded bg-rose-500 px-1 text-[6.5px] font-black text-white">
                                NEW
                              </span>
                            )}
                            <div
                              style={{
                                background: `radial-gradient(circle at 35% 30%, ${r.pet.eggAccent}, ${r.pet.eggColor})`,
                              }}
                              className={`flex items-center justify-center rounded-full border-2 border-slate-950 ${
                                totalResults > 10 ? 'h-6 w-6' : 'h-9 w-9'
                              }`}
                            >
                              <Egg className={`${totalResults > 10 ? 'h-3.5 w-3.5' : 'h-5 w-5'} text-slate-950`} />
                            </div>
                            <p className="line-clamp-1 w-full text-[8.5px] font-black text-white">{r.pet.name}</p>
                            <p className="flex items-center gap-0.5 text-[7.5px] font-extrabold text-amber-300">
                              {r.newStarLevel}
                              <Star className="h-2 w-2 fill-amber-300" />
                            </p>
                          </div>
                        );
                      })}
              </div>
            </div>

            <div className="gacha-footer flex shrink-0 items-center justify-end gap-2 px-3 py-2 lg:px-4">
              <button
                type="button"
                data-sfx="close"
                onClick={() => setPhase('ready')}
                className="gtd-close-btn td-btn hover:brightness-110"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* THEATRICAL SUMMON OPENING CUTSCENE */}
      <SummonCutsceneOverlay
        active={tab !== 'heroes' && phase === 'charging'}
        banner={activeBanner}
        items={cutsceneItems}
        peakRarity={bestRarity}
        onComplete={() => {
          setPhase('revealed');
          soundEngine.playPodBurst(bestRarity);
        }}
      />
    </>
  );
};
