import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { AdminPanelDrawer } from './components/AdminPanelDrawer';
import { ArenaView } from './components/ArenaView';
import { AuthScreen } from './components/AuthScreen';
import { LandscapeManager } from './components/LandscapeManager';
import { LobbyView } from './components/LobbyView';
import { SanctuaryWorldView } from './components/SanctuaryWorldView';
import { WorldTransitionOverlay, WorldTransitionState } from './components/WorldTransitionOverlay';
import { HERO_MAP, PETS, TRAITS, UNITS, UNIT_MAP } from './data/roster';
import { SanctuaryShrineId } from './game/sanctuaryShrines';
import {
  canHeroBeUnlocked,
  computePermanentTraitCost,
  computeUnitAscensionCost,
  getBannerPullCost,
  isAuthorizedAdminProfile,
  performGachaPull,
  performPetGachaPull,
  performTraitGachaPull,
  PermanentTraitId,
} from './game/rules';
import {
  SEASON_1_MAP,
} from './game/campaign';
import { ThreeArenaEngine } from './game/three/ThreeArenaEngine';
import {
  acceptBattleInvite,
  cancelBattleInvite,
  claimDuelPad,
  createTriMatchRoom,
  declineBattleInvite,
  fetchMatchOnce,
  finishOrAbortMatch,
  joinTriMatchRoom,
  leaveDuelPad,
  leaveTriMatchRoom,
  loadOrCreateCloudProfile,
  markPresenceAway,
  saveCloudProfile,
  sendBattleInvite,
  signOutFirebase,
  subscribeAuth,
  subscribeDuelPads,
  subscribeIncomingInvites,
  subscribeMatchRoom,
  subscribeOnlinePlayers,
  subscribeOpenTriMatches,
  subscribeOutgoingInvites,
  subscribeTriMatchRoom,
  updateMatchPrep,
  updateTriMatchPrep,
  upsertPresence,
} from './services/firebaseClient';
import {
  createDefaultProfile,
  loadProfile,
  saveProfile,
} from './services/profileStorage';
import {
  AdminSettings,
  BattleInvite,
  Difficulty,
  DuelPadId,
  DuelPadState,
  GachaBanner,
  GameMode,
  HeroId,
  MapId,
  MultiplayerMatch,
  OnlinePresence,
  PlayerProfile,
  TriMultiplayerMatch,
} from './types/game';

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getAutostartScreen(): 'lobby' | 'sanctuary' | 'arena' {
  if (typeof window === 'undefined') return 'lobby';
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') !== '1') return 'lobby';
  const v = params.get('view');
  if (v === 'lobby') return 'lobby';
  if (v === 'sanctuary') return 'sanctuary';
  return 'arena';
}

export default function App() {
  const [autostart] = useState<boolean>(() => hasAutostartParam());
  const [sanctuaryInitialTab, setSanctuaryInitialTab] = useState<SanctuaryShrineId | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [screen, setScreen] = useState<'lobby' | 'sanctuary' | 'arena'>(() =>
    getAutostartScreen()
  );
  const [profile, setProfile] = useState<PlayerProfile>(() => createDefaultProfile());
  const [selectedMapId, setSelectedMapId] = useState<MapId>('sunlit_meadow');
  const [selectedMode, setSelectedMode] = useState<GameMode>('ai');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('normal');
  const [seasonStageNumber, setSeasonStageNumber] = useState<number | undefined>(undefined);
  const [muted, setMuted] = useState<boolean>(false);

  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePresence[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<BattleInvite[]>([]);
  const [outgoingInvites, setOutgoingInvites] = useState<BattleInvite[]>([]);
  const [activeOnlineMatch, setActiveOnlineMatch] = useState<MultiplayerMatch | null>(null);
  const [duelPadStates, setDuelPadStates] = useState<Partial<Record<DuelPadId, DuelPadState | null>>>({});
  const [prepMatch, setPrepMatch] = useState<MultiplayerMatch | null>(null);
  const [openTriMatches, setOpenTriMatches] = useState<TriMultiplayerMatch[]>([]);
  const [activeTriRoomId, setActiveTriRoomId] = useState<string | null>(null);
  const [triRoomState, setTriRoomState] = useState<TriMultiplayerMatch | null>(null);
  const [activeOnlineTriMatch, setActiveOnlineTriMatch] = useState<TriMultiplayerMatch | null>(null);

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    dewMultiplier: 1,
    instantCooldowns: false,
    gameSpeed: 1,
    vfxIntensity: 'high',
  });

  const arenaEngineRef = useRef<ThreeArenaEngine | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const launchedMatchIdsRef = useRef<Set<string>>(new Set());
  const transitionTimersRef = useRef<number[]>([]);
  const [worldTransition, setWorldTransition] = useState<WorldTransitionState>({
    phase: 'idle',
    label: '',
    accentHex: '#34d399',
  });
  const isAdmin = isAuthorizedAdminProfile(profile);

  const triggerWorldTransition = useCallback(
    (label: string, accentHex: string, applyFn: () => void) => {
      for (const id of transitionTimersRef.current) window.clearTimeout(id);
      transitionTimersRef.current = [];
      soundEngine.playWorldWarp();
      setWorldTransition({ phase: 'closing', label, accentHex });
      const t1 = window.setTimeout(() => {
        applyFn();
        setWorldTransition({ phase: 'opening', label, accentHex });
        const t2 = window.setTimeout(() => {
          setWorldTransition({ phase: 'idle', label: '', accentHex });
        }, 380);
        transitionTimersRef.current.push(t2);
      }, 300);
      transitionTimersRef.current.push(t1);
    },
    []
  );

  useEffect(() => {
    return () => {
      for (const id of transitionTimersRef.current) window.clearTimeout(id);
    };
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  // Subscribe to Firebase Auth & hydrate Cloud Firestore profile
  useEffect(() => {
    let active = true;
    const unsub = subscribeAuth(async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) {
        setProfile(createDefaultProfile());
        setOnlinePlayers([]);
        setIncomingInvites([]);
        setOutgoingInvites([]);
        setActiveOnlineMatch(null);
        setDuelPadStates({});
        setPrepMatch(null);
        setOpenTriMatches([]);
        setActiveTriRoomId(null);
        setTriRoomState(null);
        setActiveOnlineTriMatch(null);
        setSeasonStageNumber(undefined);
        if (!autostart) setScreen('lobby');
        setProfileLoading(false);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const cloudProfile = await loadOrCreateCloudProfile(user);
        if (!active) return;
        setProfile(cloudProfile);
        saveProfile(cloudProfile);
      } catch (err) {
        if (!active) return;
        console.warn(
          'Cloud profile sync fallback to local cache:',
          err instanceof Error ? err.message : String(err)
        );
        const localFallback = loadProfile();
        setProfile({
          ...localFallback,
          uid: user.uid,
          email: user.email || localFallback.email || '',
          displayName: user.displayName || localFallback.displayName || 'Warden',
          isGuest: false,
        });
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [autostart]);

  const scheduleCloudSave = useCallback((next: PlayerProfile) => {
    if (next.isGuest || !firebaseUser?.emailVerified) return;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
    cloudSaveTimerRef.current = window.setTimeout(() => {
      void saveCloudProfile(next).catch((err) => {
        console.warn(
          'Cloud profile sync deferred:',
          err instanceof Error ? err.message : String(err)
        );
      });
    }, 240);
  }, [firebaseUser?.emailVerified]);

  const commitProfile = useCallback(
    (updater: (prev: PlayerProfile) => PlayerProfile) => {
      setProfile((prev) => {
        const next = { ...updater(prev), updatedAt: Date.now() };
        saveProfile(next);
        scheduleCloudSave(next);
        return next;
      });
    },
    [scheduleCloudSave]
  );

  // Sync document.body.dataset.state & Lobby/Auth music
  useEffect(() => {
    if (!autostart && !guestMode && (!authReady || !firebaseUser)) {
      document.body.dataset.state = 'auth';
      soundEngine.setMusicScene('silent');
      return;
    }
    if (screen === 'lobby') {
      document.body.dataset.state = 'title';
      soundEngine.setMusicScene('lobby');
    } else if (screen === 'sanctuary') {
      document.body.dataset.state = 'sanctuary';
      soundEngine.setMusicScene('sanctuary');
    }
  }, [screen, autostart, guestMode, authReady, firebaseUser]);

  // Live Online Presence Heartbeat + Activity Listeners
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || profile.isGuest) return;
    const status = screen === 'arena' ? 'in_match' : 'lobby';
    void upsertPresence(profile, status, selectedMapId).catch(() => {});

    let lastPingMs = Date.now();
    const pingIfStale = () => {
      const now = Date.now();
      if (now - lastPingMs >= 22000) {
        lastPingMs = now;
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastPingMs = Date.now();
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    }, 25000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void markPresenceAway();
      } else {
        lastPingMs = Date.now();
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    };

    const onPageHide = () => {
      void markPresenceAway();
    };

    window.addEventListener('pointerdown', pingIfStale, { passive: true });
    window.addEventListener('keydown', pingIfStale);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', pingIfStale);
      window.removeEventListener('keydown', pingIfStale);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [
    firebaseUser?.uid,
    profile.isGuest,
    profile.displayName,
    profile.equippedHero,
    profile.equippedPet,
    profile.equippedTrait,
    profile.equippedDeck,
    profile.wins,
    profile.losses,
    screen,
    selectedMapId,
  ]);

  // Subscribe to Online Wardens, Duel Pads & Incoming/Outgoing Battle Invites
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || profileLoading) return;
    const unsubPlayers = subscribeOnlinePlayers(setOnlinePlayers);
    const unsubPads = subscribeDuelPads(setDuelPadStates);
    const unsubOpenTri = subscribeOpenTriMatches(setOpenTriMatches);
    const unsubIn = subscribeIncomingInvites(firebaseUser.uid, setIncomingInvites);
    const unsubOut = subscribeOutgoingInvites(firebaseUser.uid, (invites) => {
      setOutgoingInvites(invites);
      const accepted = invites.find(
        (inv) =>
          inv.status === 'accepted' &&
          inv.matchId &&
          !launchedMatchIdsRef.current.has(inv.matchId)
      );
      if (accepted) {
        launchedMatchIdsRef.current.add(accepted.matchId);
        void fetchMatchOnce(accepted.matchId).then((match) => {
          if (match && match.status === 'active') {
            setSeasonStageNumber(undefined);
            setPrepMatch(null);
            setActiveOnlineMatch(match);
            setSelectedMapId(match.mapId);
            setSelectedMode('online_pvp');
            setScreen('arena');
            soundEngine.playUpgrade();
          }
        });
      }
    });

    return () => {
      unsubPlayers();
      unsubPads();
      unsubOpenTri();
      unsubIn();
      unsubOut();
    };
  }, [firebaseUser?.uid]);

  // Watch joined/hosted 1v1v1 Tri-Duel room transitions (waiting -> prep -> active)
  useEffect(() => {
    if (!firebaseUser || !activeTriRoomId || screen !== 'lobby') return;
    const unsub = subscribeTriMatchRoom(activeTriRoomId, (room) => {
      if (room.status === 'aborted' || room.status === 'finished') {
        setTriRoomState(null);
        setActiveTriRoomId(null);
        return;
      }
      if (room.status === 'active' && !launchedMatchIdsRef.current.has(room.id)) {
        launchedMatchIdsRef.current.add(room.id);
        setTriRoomState(null);
        setActiveTriRoomId(null);
        setActiveOnlineMatch(null);
        setPrepMatch(null);
        void leaveDuelPad();
        setSeasonStageNumber(undefined);
        setActiveOnlineTriMatch(room);
        setSelectedMapId(room.mapId);
        setSelectedMode('tri_online');
        setScreen('arena');
        soundEngine.playUpgrade();
        return;
      }
      setTriRoomState(room);
      if (room.status === 'prep') {
        setSelectedMapId(room.mapId);
      }
    });
    return () => unsub();
  }, [firebaseUser?.uid, activeTriRoomId, screen]);

  // Watch Duel Pad pairings & live Pre-Match Prep Room
  const pairedPadMatchId = (() => {
    if (!firebaseUser) return '';
    const p1 = duelPadStates.pad_1;
    const p2 = duelPadStates.pad_2;
    if (p1?.uid === firebaseUser.uid && p1.matchId) return p1.matchId;
    if (p2?.uid === firebaseUser.uid && p2.matchId) return p2.matchId;
    return '';
  })();

  const activePrepMatchId = prepMatch?.id || pairedPadMatchId;

  useEffect(() => {
    if (!firebaseUser || !activePrepMatchId || screen !== 'lobby') return;
    if (launchedMatchIdsRef.current.has(activePrepMatchId)) return;

    const unsub = subscribeMatchRoom(activePrepMatchId, (match) => {
      if (match.status === 'prep') {
        setPrepMatch(match);
        setSelectedMapId(match.mapId);
      } else if (match.status === 'active') {
        launchedMatchIdsRef.current.add(match.id);
        setPrepMatch(null);
        void leaveDuelPad();
        setSeasonStageNumber(undefined);
        setActiveOnlineMatch(match);
        setSelectedMapId(match.mapId);
        setSelectedMode('online_pvp');
        setScreen('arena');
        soundEngine.playUpgrade();
      } else if (match.status === 'aborted' || match.status === 'finished') {
        setPrepMatch(null);
        void leaveDuelPad();
      }
    });
    return () => unsub();
  }, [firebaseUser?.uid, activePrepMatchId, screen]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectOrUnlockHero = useCallback(
    (heroId: HeroId) => {
      if (profile.unlockedHeroes.includes(heroId)) {
        commitProfile((prev) => ({ ...prev, equippedHero: heroId }));
        soundEngine.playUpgrade();
        return { ok: true };
      }
      const check = canHeroBeUnlocked(heroId, profile.unlockedHeroes, profile.goldenNectar);
      if (!check.ok) return { ok: false, reason: check.reason };
      const hero = HERO_MAP[heroId];
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - hero.unlockCostNectar,
        unlockedHeroes: [...prev.unlockedHeroes, heroId],
        equippedHero: heroId,
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.unlockedHeroes, profile.goldenNectar, commitProfile]
  );

  const handleEquipPet = useCallback(
    (petId: string) => {
      commitProfile((prev) => ({ ...prev, equippedPet: petId }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleEquipTrait = useCallback(
    (traitId: string | null) => {
      commitProfile((prev) => ({ ...prev, equippedTrait: traitId }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleUpdateDeck = useCallback(
    (deck: number[]) => {
      commitProfile((prev) => ({ ...prev, equippedDeck: deck }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleGachaPull = useCallback(
    (banner: GachaBanner, count: 1 | 10 | 50) => {
      const cost = getBannerPullCost(banner, count);
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }

      if (banner === 'units') {
        const pull = performGachaPull(count, profile.unlockedUnits);
        commitProfile((prev) => ({
          ...prev,
          goldenNectar: prev.goldenNectar - cost + pull.bonusNectar,
          unlockedUnits: pull.updatedUnlocked,
        }));
        return { ok: true, unitResults: pull.results, bonusNectar: pull.bonusNectar };
      } else if (banner === 'traits') {
        const pull = performTraitGachaPull(count, profile.unlockedTraits || {});
        commitProfile((prev) => ({
          ...prev,
          goldenNectar: prev.goldenNectar - cost + pull.bonusNectar,
          unlockedTraits: pull.updatedUnlockedTraits,
        }));
        return { ok: true, traitResults: pull.results, bonusNectar: pull.bonusNectar };
      } else {
        const pull = performPetGachaPull(count, profile.unlockedPets || {});
        commitProfile((prev) => ({
          ...prev,
          goldenNectar: prev.goldenNectar - cost + pull.bonusNectar,
          unlockedPets: pull.updatedUnlockedPets,
        }));
        return { ok: true, petResults: pull.results, bonusNectar: pull.bonusNectar };
      }
    },
    [profile.goldenNectar, profile.unlockedUnits, profile.unlockedTraits, profile.unlockedPets, commitProfile]
  );

  const handleMatchStateChange = useCallback(
    (state: 'playing' | 'paused' | 'gameover', phase?: string, hasBoss?: boolean) => {
      document.body.dataset.state = state;
      if (state === 'playing') {
        if (hasBoss) {
          soundEngine.setMusicScene('boss');
        } else if (phase === 'sprout') {
          soundEngine.setMusicScene('early');
        } else if (phase === 'bloom') {
          soundEngine.setMusicScene('mid');
        } else {
          soundEngine.setMusicScene('late');
        }
      } else {
        soundEngine.setMusicScene('silent');
      }
    },
    []
  );

  const handleMarkCutsceneSeen = useCallback(() => {
    commitProfile((prev) => (prev.seasonCutsceneSeen ? prev : { ...prev, seasonCutsceneSeen: true }));
  }, [commitProfile]);

  const handleAscendUnit = useCallback(
    (unitId: number): { ok: boolean; reason?: string } => {
      const unit = UNIT_MAP[unitId];
      if (!unit) return { ok: false, reason: 'Unknown unit' };
      const curTier = profile.unitAscensions?.[String(unitId)] || 0;
      const cost = computeUnitAscensionCost(unit.rarity, curTier);
      if (cost === null) return { ok: false, reason: 'Max Ascension Tier reached' };
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - cost,
        unitAscensions: {
          ...(prev.unitAscensions || {}),
          [String(unitId)]: curTier + 1,
        },
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.goldenNectar, profile.unitAscensions, commitProfile]
  );

  const handleUpgradePermanentTrait = useCallback(
    (traitId: PermanentTraitId): { ok: boolean; reason?: string } => {
      const curLv = profile.permanentTraitLevels?.[traitId] || 0;
      const cost = computePermanentTraitCost(traitId, curLv);
      if (cost === null) return { ok: false, reason: 'Max Blessing Level reached' };
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - cost,
        permanentTraitLevels: {
          ...(prev.permanentTraitLevels || {}),
          [traitId]: curLv + 1,
        },
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.goldenNectar, profile.permanentTraitLevels, commitProfile]
  );

  const handleMatchFinish = useCallback(
    (won: boolean, nectarEarned: number) => {
      commitProfile((prev) => {
        const curMax = prev.seasonMaxStage || 1;
        const nextMax =
          won && seasonStageNumber && seasonStageNumber >= curMax
            ? Math.min(6, seasonStageNumber + 1)
            : curMax;
        const existingClears = prev.seasonFirstClears || [];
        const nextClears =
          won && seasonStageNumber && !existingClears.includes(seasonStageNumber)
            ? [...existingClears, seasonStageNumber]
            : existingClears;
        const nextRelic = Boolean(prev.crownRelicUnlocked || (won && seasonStageNumber === 6));
        return {
          ...prev,
          goldenNectar: prev.goldenNectar + nectarEarned,
          seasonMaxStage: nextMax,
          seasonFirstClears: nextClears,
          crownRelicUnlocked: nextRelic,
          wins: prev.wins + (won ? 1 : 0),
          losses: prev.losses + (won ? 0 : 1),
        };
      });
    },
    [commitProfile, seasonStageNumber]
  );

  const handleInvitePlayer = useCallback(
    async (target: OnlinePresence, mapId: MapId) => {
      await sendBattleInvite(profile, target, mapId);
      soundEngine.playUiTap();
    },
    [profile]
  );

  const handleAcceptInvite = useCallback(
    async (invite: BattleInvite) => {
      const matchId = await acceptBattleInvite(invite, profile);
      launchedMatchIdsRef.current.add(matchId);
      const match = await fetchMatchOnce(matchId);
      if (match) {
        setSeasonStageNumber(undefined);
        setPrepMatch(null);
        setActiveOnlineMatch(match);
        setSelectedMapId(match.mapId);
        setSelectedMode('online_pvp');
        setScreen('arena');
        soundEngine.playUpgrade();
      }
    },
    [profile]
  );

  const handleDeclineInvite = useCallback(async (inviteId: string) => {
    await declineBattleInvite(inviteId);
    soundEngine.playUiTap();
  }, []);

  const handleCancelInvite = useCallback(async (inviteId: string) => {
    await cancelBattleInvite(inviteId);
    soundEngine.playUiTap();
  }, []);

  const handleStandDuelPad = useCallback(
    (padId: DuelPadId | null) => {
      if (!firebaseUser) return;
      if (padId) {
        void claimDuelPad(padId, profile, selectedMapId);
      } else if (!prepMatch) {
        void leaveDuelPad();
      }
    },
    [firebaseUser, profile, selectedMapId, prepMatch]
  );

  const handleUpdatePrepMatch = useCallback(
    async (patch: { mapId?: MapId; deck?: number[]; ready?: boolean }) => {
      if (!prepMatch || !firebaseUser) return;
      const isHost = prepMatch.hostUid === firebaseUser.uid;
      await updateMatchPrep(prepMatch, isHost, patch);
    },
    [prepMatch, firebaseUser]
  );

  const handleLeavePrepMatch = useCallback(async () => {
    if (prepMatch && firebaseUser) {
      const otherUid =
        prepMatch.hostUid === firebaseUser.uid ? prepMatch.guestUid : prepMatch.hostUid;
      await finishOrAbortMatch(prepMatch.id, 'aborted', otherUid);
      setPrepMatch(null);
    }
    await leaveDuelPad();
    soundEngine.playUiTap();
  }, [prepMatch, firebaseUser]);

  const handleCreateTriRoom = useCallback(
    async (mapId: MapId) => {
      if (!firebaseUser) return;
      const roomId = await createTriMatchRoom(profile, mapId);
      setActiveTriRoomId(roomId);
      soundEngine.playUiTap();
    },
    [firebaseUser, profile]
  );

  const handleJoinTriRoom = useCallback(
    async (matchId: string) => {
      if (!firebaseUser) return false;
      const ok = await joinTriMatchRoom(matchId, profile);
      if (ok) {
        setActiveTriRoomId(matchId);
        soundEngine.playUpgrade();
      }
      return ok;
    },
    [firebaseUser, profile]
  );

  const handleUpdateTriPrep = useCallback(
    async (patch: { mapId?: MapId; deck?: number[]; ready?: boolean }) => {
      if (!triRoomState || !firebaseUser) return;
      const mySeat: 1 | 2 | 3 =
        triRoomState.seat1.uid === firebaseUser.uid
          ? 1
          : triRoomState.seat2?.uid === firebaseUser.uid
            ? 2
            : 3;
      await updateTriMatchPrep(triRoomState, mySeat, patch);
    },
    [triRoomState, firebaseUser]
  );

  const handleLeaveTriRoom = useCallback(async () => {
    if (triRoomState && firebaseUser) {
      await leaveTriMatchRoom(triRoomState, firebaseUser.uid);
    }
    setActiveTriRoomId(null);
    setTriRoomState(null);
    soundEngine.playUiTap();
  }, [triRoomState, firebaseUser]);

  const handleStartCampaignStage = useCallback((stageNumber: number) => {
    const stage = SEASON_1_MAP[stageNumber];
    if (!stage) return;
    triggerWorldTransition(stage.title || 'Entering Arena', stage.accentHex || '#38bdf8', () => {
      setActiveOnlineMatch(null);
      setActiveOnlineTriMatch(null);
      setPrepMatch(null);
      void leaveDuelPad();
      setSelectedMapId(stage.mapId);
      setSelectedMode('ai');
      setSelectedDifficulty(stage.difficulty);
      setSeasonStageNumber(stage.stageNumber);
      soundEngine.playUpgrade();
      setScreen('arena');
    });
  }, [triggerWorldTransition]);

  const handleStartSandbox = useCallback((mapId: MapId) => {
    triggerWorldTransition('Entering Sandbox Lab', '#38bdf8', () => {
      setActiveOnlineMatch(null);
      setActiveOnlineTriMatch(null);
      setPrepMatch(null);
      void leaveDuelPad();
      setSelectedMapId(mapId);
      setSelectedMode('sandbox');
      setSeasonStageNumber(undefined);
      soundEngine.playUpgrade();
      setScreen('arena');
    });
  }, [triggerWorldTransition]);

  const handleSignOut = useCallback(async () => {
    await leaveDuelPad();
    if (triRoomState && firebaseUser) {
      await leaveTriMatchRoom(triRoomState, firebaseUser.uid);
    }
    setActiveOnlineMatch(null);
    setActiveOnlineTriMatch(null);
    setActiveTriRoomId(null);
    setTriRoomState(null);
    setPrepMatch(null);
    setSeasonStageNumber(undefined);
    setAdminOpen(false);
    setGuestMode(false);
    setScreen('lobby');
    await signOutFirebase();
  }, [triRoomState, firebaseUser]);

  // Strict Firebase Google Auth Gate (bypassed by ?autostart=1 or explicit Offline Guest Mode)
  if (!autostart && !guestMode) {
    if (!authReady || (firebaseUser && profileLoading)) {
      return (
        <div className="flex h-dvh w-screen items-center justify-center bg-slate-950 p-4 text-center">
          <div className="hud-panel rounded-2xl px-6 py-4">
            <p className="font-display text-sm font-black text-white">
              Verdant Clash 3D <span className="text-amber-300">v16</span>
            </p>
            <p className="mt-1 text-xs font-semibold text-emerald-300">
              Syncing Warden Sanctuary...
            </p>
          </div>
        </div>
      );
    }

    if (!firebaseUser) {
      return (
        <AuthScreen
          muted={muted}
          onToggleMute={handleToggleMute}
          onPlayGuest={() => {
            setProfile({ ...loadProfile(), isGuest: true });
            setGuestMode(true);
          }}
        />
      );
    }
  }

  const equippedTraitStar =
    (profile.equippedTrait && profile.unlockedTraits?.[profile.equippedTrait]) || 1;
  const equippedPetStar = profile.unlockedPets?.[profile.equippedPet] || 1;

  return (
    <>
      <LandscapeManager />
      {screen === 'lobby' ? (
        <LobbyView
          profile={profile}
          selectedMapId={selectedMapId}
          selectedMode={selectedMode}
          selectedDifficulty={selectedDifficulty}
          muted={muted}
          onlinePlayers={onlinePlayers}
          incomingInvites={incomingInvites}
          outgoingInvites={outgoingInvites}
          duelPadStates={duelPadStates}
          prepMatch={prepMatch}
          openTriMatches={openTriMatches}
          triRoomState={triRoomState}
          onToggleMute={handleToggleMute}
          onSelectMap={(m) => {
            setSelectedMapId(m);
            soundEngine.playUiTap();
          }}
          onSelectMode={(m) => {
            setSelectedMode(m);
            soundEngine.playUiTap();
          }}
          onSelectDifficulty={(d) => {
            setSelectedDifficulty(d);
            soundEngine.playUiTap();
          }}
          onSelectOrUnlockHero={handleSelectOrUnlockHero}
          onEquipPet={handleEquipPet}
          onEquipTrait={handleEquipTrait}
          onUpdateDeck={handleUpdateDeck}
          onOpenSanctuary={(tab) => {
            triggerWorldTransition('Summon Citadel', '#38bdf8', () => {
              setSanctuaryInitialTab(tab || null);
              setScreen('sanctuary');
            });
          }}
          onOpenAdmin={() => setAdminOpen(true)}
          onUpdateDisplayName={(displayName) => {
            commitProfile((prev) => ({ ...prev, displayName }));
            soundEngine.playUiTap();
          }}
          onSignOut={handleSignOut}
          onInvitePlayer={handleInvitePlayer}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onCancelInvite={handleCancelInvite}
          onStandDuelPad={handleStandDuelPad}
          onUpdatePrepMatch={handleUpdatePrepMatch}
          onLeavePrepMatch={handleLeavePrepMatch}
          onCreateTriRoom={handleCreateTriRoom}
          onJoinTriRoom={handleJoinTriRoom}
          onUpdateTriPrep={handleUpdateTriPrep}
          onLeaveTriRoom={handleLeaveTriRoom}
          onStartCampaignStage={handleStartCampaignStage}
          onStartSandbox={handleStartSandbox}
          onMarkCutsceneSeen={handleMarkCutsceneSeen}
          onAscendUnit={handleAscendUnit}
          onUpgradePermanentTrait={handleUpgradePermanentTrait}
          onStartBattle={() => {
            triggerWorldTransition('Entering Battle Arena', '#34d399', () => {
              setActiveOnlineMatch(null);
              setActiveOnlineTriMatch(null);
              setPrepMatch(null);
              void leaveDuelPad();
              setSeasonStageNumber(undefined);
              if (selectedMode === 'online_pvp' || selectedMode === 'tri_online') {
                setSelectedMode('ai');
              }
              setScreen('arena');
            });
          }}
        />
      ) : screen === 'sanctuary' ? (
        <SanctuaryWorldView
          profile={profile}
          initialTab={sanctuaryInitialTab}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenAdmin={() => setAdminOpen(true)}
          onBackToHub={() => {
            triggerWorldTransition('Hub Plaza', '#2dd4bf', () => {
              setSanctuaryInitialTab(null);
              setScreen('lobby');
            });
          }}
          onQuickBattle={() => {
            triggerWorldTransition('Entering Battle Arena', '#34d399', () => {
              setActiveOnlineMatch(null);
              setActiveOnlineTriMatch(null);
              setPrepMatch(null);
              void leaveDuelPad();
              setSeasonStageNumber(undefined);
              if (selectedMode === 'online_pvp' || selectedMode === 'tri_online') {
                setSelectedMode('ai');
              }
              setScreen('arena');
            });
          }}
          onPull={handleGachaPull}
          onSelectOrUnlockHero={handleSelectOrUnlockHero}
        />
      ) : (
        <ArenaView
          mapId={
            activeOnlineTriMatch
              ? activeOnlineTriMatch.mapId
              : activeOnlineMatch
                ? activeOnlineMatch.mapId
                : selectedMapId
          }
          mode={
            activeOnlineTriMatch
              ? 'tri_online'
              : activeOnlineMatch
                ? 'online_pvp'
                : selectedMode
          }
          difficulty={selectedDifficulty}
          seasonStageNumber={activeOnlineMatch || activeOnlineTriMatch ? undefined : seasonStageNumber}
          deck={profile.equippedDeck}
          unitStars={profile.unlockedUnits}
          unitAscensions={profile.unitAscensions}
          permanentTraitLevels={profile.permanentTraitLevels}
          crownRelicUnlocked={profile.crownRelicUnlocked}
          seasonFirstClears={profile.seasonFirstClears}
          heroId={profile.equippedHero}
          petId={profile.equippedPet}
          petStar={equippedPetStar}
          traitId={profile.equippedTrait || null}
          traitStar={equippedTraitStar}
          onlineMatch={activeOnlineMatch}
          onlineTriMatch={activeOnlineTriMatch}
          currentUid={firebaseUser?.uid || profile.uid}
          skipIntro={autostart}
          isAdmin={isAdmin}
          adminSettings={adminSettings}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenAdmin={() => setAdminOpen(true)}
          onRegisterEngine={(eng) => {
            arenaEngineRef.current = eng;
          }}
          onMatchStateChange={handleMatchStateChange}
          onMatchFinish={handleMatchFinish}
          onReturnToLobby={() => {
            triggerWorldTransition('Hub Plaza', '#38bdf8', () => {
              setActiveOnlineMatch(null);
              setActiveOnlineTriMatch(null);
              setPrepMatch(null);
              setSeasonStageNumber(undefined);
              if (selectedMode === 'online_pvp' || selectedMode === 'tri_online') {
                setSelectedMode('ai');
              }
              setScreen('lobby');
            });
          }}
        />
      )}

      {isAdmin && (
        <AdminPanelDrawer
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          inMatch={screen === 'arena' && !activeOnlineMatch && !activeOnlineTriMatch}
          settings={adminSettings}
          onUpdateSettings={setAdminSettings}
          onGrantNectar={(amt) =>
            commitProfile((prev) => ({
              ...prev,
              goldenNectar: prev.goldenNectar + amt,
            }))
          }
          onUnlockAllHeroes={() =>
            commitProfile((prev) => ({
              ...prev,
              unlockedHeroes: ['jm', 'raizel', 'mikmik'],
            }))
          }
          onUnlockAllUnits={() => {
            const allU: Record<string, number> = {};
            UNITS.forEach((u) => {
              allU[String(u.id)] = 5;
            });
            const allT: Record<string, number> = {};
            TRAITS.forEach((t) => {
              allT[t.id] = 5;
            });
            const allP: Record<string, number> = {};
            PETS.forEach((p) => {
              allP[p.id] = 5;
            });
            commitProfile((prev) => ({
              ...prev,
              unlockedUnits: allU,
              unlockedTraits: allT,
              unlockedPets: allP,
            }));
          }}
          onResetAccount={() => {
            commitProfile((prev) => ({
              ...createDefaultProfile(),
              uid: prev.uid,
              email: prev.email,
              displayName: prev.displayName,
              isGuest: false,
            }));
            soundEngine.playUiTap();
          }}
          onMatchAddDew={() => arenaEngineRef.current?.adminAddDewdrops(10000)}
          onMatchHealTree={() => arenaEngineRef.current?.adminHealMotherTree()}
          onMatchKillBugs={() => arenaEngineRef.current?.adminKillEnemyBugs()}
          onMatchSpawnBoss={() => arenaEngineRef.current?.adminSpawnTestBossWave()}
        />
      )}
      <WorldTransitionOverlay state={worldTransition} />
    </>
  );
}
