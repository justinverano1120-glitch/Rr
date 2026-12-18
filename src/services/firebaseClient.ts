import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DEFAULT_STARTER_DECK } from '../data/roster';
import {
  BattleInvite,
  DuelPadId,
  DuelPadState,
  HeroId,
  MapId,
  MatchActionEvent,
  MatchActionType,
  MatchStatus,
  MultiplayerMatch,
  OnlinePresence,
  PlayerProfile,
  PresenceStatus,
  TargetPriority,
  TriMatchSeat,
  TriMatchStatus,
  TriMultiplayerMatch,
} from '../types/game';
import { createDefaultProfile } from './profileStorage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const loggedListenerWarnings = new Set<string>();

function isExpectedFirestoreRejection(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  return (
    code === 'permission-denied' ||
    code === 'failed-precondition' ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied') ||
    msg.includes('requires an index')
  );
}

function reportListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  onFallback?: () => void,
  onErr?: (err: Error) => void
): void {
  onFallback?.();
  const key = `${operationType}:${path || ''}`;
  const msg = error instanceof Error ? error.message : String(error);
  if (!loggedListenerWarnings.has(key)) {
    loggedListenerWarnings.add(key);
    console.warn(`Firestore listener fallback [${operationType} ${path || ''}]:`, msg);
  }
  if (!isExpectedFirestoreRejection(error)) {
    onErr?.(error instanceof Error ? error : new Error(msg));
  }
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.warn('Firebase offline: local cache active.');
    }
  }
}
void testConnection();

// === Sanitization Helpers synchronized with firebase-blueprint.json ===
function sanitizeId(raw: string): string {
  const clean = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return clean || 'warden';
}

function sanitizeDisplayName(raw: string | null | undefined, email?: string | null): string {
  const base = (raw || email?.split('@')[0] || 'Warden').trim().slice(0, 32);
  return base.length >= 1 ? base : 'Warden';
}

function sanitizeHeroId(raw: string | undefined): HeroId {
  if (raw === 'raizel' || raw === 'mikmik') return raw;
  return 'jm';
}

function sanitizeMapId(raw: string | undefined): MapId {
  if (
    raw === 'twilight_cavern' ||
    raw === 'magma_forge' ||
    raw === 'frost_glacier' ||
    raw === 'astral_sanctuary'
  ) {
    return raw;
  }
  return 'sunlit_meadow';
}

function sanitizeDeck(raw: number[] | undefined): number[] {
  const list = Array.isArray(raw)
    ? raw.map((n) => Math.max(1, Math.min(45, Math.floor(Number(n) || 1))))
    : [];
  const res = [...list];
  for (const fallback of DEFAULT_STARTER_DECK) {
    if (res.length >= 6) break;
    res.push(fallback);
  }
  return res.slice(0, 6);
}

function sanitizeUnitStars(raw: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw) return { '1': 1, '3': 1, '5': 1, '6': 1, '21': 1, '22': 1 };
  const keys = Object.keys(raw).slice(0, 45);
  for (const k of keys) {
    out[k.slice(0, 8)] = Math.max(1, Math.min(5, Math.floor(Number(raw[k]) || 1)));
  }
  return out;
}

function sanitizeTraitsMap(raw: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw) return { sunlit_sapling: 1 };
  const keys = Object.keys(raw).slice(0, 20);
  for (const k of keys) {
    out[k.slice(0, 40)] = Math.max(1, Math.min(5, Math.floor(Number(raw[k]) || 1)));
  }
  return out;
}

function sanitizePetsMap(raw: Record<string, number> | undefined): Record<string, number> {
  const base: Record<string, number> = {
    dewdrop_slime: 1,
    baby_ladybug: 1,
    pebble_tortoise: 1,
    spark_firefly: 1,
    mini_bumblebee: 1,
    spirit_sprout: 1,
  };
  if (!raw || typeof raw !== 'object') return base;
  const keys = Object.keys(raw).slice(0, 30);
  for (const k of keys) {
    base[k.slice(0, 40)] = Math.max(1, Math.min(5, Math.floor(Number(raw[k]) || 1)));
  }
  return base;
}

function sanitizeHeroesList(raw: HeroId[] | undefined): HeroId[] {
  const set = new Set<HeroId>(['jm']);
  if (Array.isArray(raw)) {
    for (const h of raw) {
      if (h === 'jm' || h === 'raizel' || h === 'mikmik') set.add(h);
    }
  }
  return Array.from(set).slice(0, 3);
}

function sanitizeFirstClears(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<number>();
  for (const item of raw) {
    const n = Math.floor(Number(item));
    if (n >= 1 && n <= 6) set.add(n);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function sanitizeTierMap(raw: unknown, maxKeys = 50): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const k of Object.keys(obj).slice(0, maxKeys)) {
    out[k.slice(0, 32)] = Math.max(0, Math.min(5, Math.floor(Number(obj[k]) || 0)));
  }
  return out;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

// === Authentication ===
void getRedirectResult(auth).catch(() => {
  // Ignore redirect startup error when no redirect flow is active
});

export async function signInWithGooglePopup(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await signInWithPopup(auth, provider);
    return res.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      await deleteDoc(doc(db, 'presence', uid));
    } catch {
      // Ignore cleanup error if already offline
    }
  }
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

// === User Cloud Profile ===
export async function loadOrCreateCloudProfile(user: User): Promise<PlayerProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const starter = createDefaultProfile();
  const cleanName = sanitizeDisplayName(user.displayName, user.email);
  const email = (user.email || '').trim().slice(0, 160);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      const unlockedHeroes = sanitizeHeroesList(d.unlockedHeroes as HeroId[]);
      const equippedHero = sanitizeHeroId(d.equippedHero as string);
      return {
        ...starter,
        uid: user.uid,
        email,
        displayName: sanitizeDisplayName(d.displayName as string, email),
        isGuest: false,
        goldenNectar: Math.max(0, Math.min(10000000, Math.floor(Number(d.goldenNectar) || 0))),
        unlockedUnits: sanitizeUnitStars(d.unlockedUnits as Record<string, number>),
        equippedDeck: sanitizeDeck(d.equippedDeck as number[]),
        unlockedHeroes,
        equippedHero: unlockedHeroes.includes(equippedHero) ? equippedHero : 'jm',
        equippedPet: ((d.equippedPet as string) || 'dewdrop_slime').slice(0, 40),
        unlockedPets: sanitizePetsMap(d.unlockedPets as Record<string, number> | undefined),
        unlockedTraits: sanitizeTraitsMap(d.unlockedTraits as Record<string, number>),
        equippedTrait: (d.equippedTrait as string) ? String(d.equippedTrait).slice(0, 40) : null,
        seasonMaxStage: Math.max(1, Math.min(6, Math.floor(Number(d.seasonMaxStage) || 1))),
        seasonCutsceneSeen: Boolean(d.seasonCutsceneSeen),
        seasonFirstClears: sanitizeFirstClears(d.seasonFirstClears),
        crownRelicUnlocked: Boolean(d.crownRelicUnlocked),
        unitAscensions: sanitizeTierMap(d.unitAscensions, 50),
        permanentTraitLevels: sanitizeTierMap(d.permanentTraitLevels, 10),
        wins: Math.max(0, Math.min(1000000, Math.floor(Number(d.wins) || 0))),
        losses: Math.max(0, Math.min(1000000, Math.floor(Number(d.losses) || 0))),
        updatedAt: tsToMs(d.updatedAt),
      };
    }

    const fresh: PlayerProfile = {
      ...starter,
      uid: user.uid,
      email,
      displayName: cleanName,
      isGuest: false,
      seasonMaxStage: 1,
      updatedAt: Date.now(),
    };

    await setDoc(ref, {
      uid: sanitizeId(user.uid),
      email,
      displayName: cleanName,
      goldenNectar: Math.floor(fresh.goldenNectar),
      unlockedUnits: sanitizeUnitStars(fresh.unlockedUnits),
      equippedDeck: sanitizeDeck(fresh.equippedDeck),
      unlockedHeroes: sanitizeHeroesList(fresh.unlockedHeroes),
      equippedHero: sanitizeHeroId(fresh.equippedHero),
      equippedPet: fresh.equippedPet.slice(0, 40),
      unlockedPets: sanitizePetsMap(fresh.unlockedPets),
      unlockedTraits: sanitizeTraitsMap(fresh.unlockedTraits),
      equippedTrait: (fresh.equippedTrait || '').slice(0, 40),
      seasonMaxStage: 1,
      seasonCutsceneSeen: false,
      seasonFirstClears: [],
      crownRelicUnlocked: false,
      unitAscensions: {},
      permanentTraitLevels: { dew_harvest: 0, bastion_bark: 0, swarm_haste: 0 },
      wins: 0,
      losses: 0,
      updatedAt: serverTimestamp(),
    });

    return fresh;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudProfile(profile: PlayerProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || profile.isGuest) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const unlockedHeroes = sanitizeHeroesList(profile.unlockedHeroes);
  const hero = sanitizeHeroId(profile.equippedHero);
  try {
    await updateDoc(ref, {
      displayName: sanitizeDisplayName(profile.displayName, user.email),
      goldenNectar: Math.max(0, Math.min(10000000, Math.floor(profile.goldenNectar || 0))),
      unlockedUnits: sanitizeUnitStars(profile.unlockedUnits),
      equippedDeck: sanitizeDeck(profile.equippedDeck),
      unlockedHeroes,
      equippedHero: unlockedHeroes.includes(hero) ? hero : 'jm',
      equippedPet: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
      unlockedPets: sanitizePetsMap(profile.unlockedPets),
      unlockedTraits: sanitizeTraitsMap(profile.unlockedTraits),
      equippedTrait: (profile.equippedTrait || '').slice(0, 40),
      seasonMaxStage: Math.max(1, Math.min(6, Math.floor(profile.seasonMaxStage || 1))),
      seasonCutsceneSeen: Boolean(profile.seasonCutsceneSeen),
      seasonFirstClears: sanitizeFirstClears(profile.seasonFirstClears),
      crownRelicUnlocked: Boolean(profile.crownRelicUnlocked),
      unitAscensions: sanitizeTierMap(profile.unitAscensions, 50),
      permanentTraitLevels: sanitizeTierMap(profile.permanentTraitLevels, 10),
      wins: Math.max(0, Math.min(1000000, Math.floor(profile.wins || 0))),
      losses: Math.max(0, Math.min(1000000, Math.floor(profile.losses || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// === Live Online Presence ===
export async function upsertPresence(
  profile: PlayerProfile,
  status: PresenceStatus,
  mapId: MapId
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  try {
    await setDoc(doc(db, 'presence', user.uid), {
      uid: sanitizeId(user.uid),
      displayName: sanitizeDisplayName(profile.displayName, user.email),
      status,
      heroId: sanitizeHeroId(profile.equippedHero),
      petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
      traitId: (profile.equippedTrait || '').slice(0, 40),
      deck: sanitizeDeck(profile.equippedDeck),
      wins: Math.max(0, Math.min(1000000, Math.floor(profile.wins || 0))),
      losses: Math.max(0, Math.min(1000000, Math.floor(profile.losses || 0))),
      mapId: sanitizeMapId(mapId),
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    const key = `presence:${user.uid}`;
    if (!loggedListenerWarnings.has(key)) {
      loggedListenerWarnings.add(key);
      console.warn('Presence heartbeat skipped:', error instanceof Error ? error.message : String(error));
    }
  }
}

export async function markPresenceAway(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await updateDoc(doc(db, 'presence', user.uid), {
      status: 'away',
      lastActiveAt: serverTimestamp(),
    });
  } catch {
    // ignore if doc doesn't exist yet
  }
}

export function subscribeOnlinePlayers(
  onUpdate: (players: OnlinePresence[]) => void,
  onErr?: (err: Error) => void
): () => void {
  const path = 'presence';
  const q = query(
    collection(db, path),
    where('status', 'in', ['lobby', 'in_match']),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OnlinePresence[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            uid: String(x.uid || d.id),
            displayName: String(x.displayName || 'Warden'),
            status: (x.status as PresenceStatus) || 'lobby',
            heroId: sanitizeHeroId(x.heroId as string),
            petId: String(x.petId || 'dewdrop_slime'),
            traitId: String(x.traitId || ''),
            deck: sanitizeDeck(x.deck as number[]),
            wins: Number(x.wins) || 0,
            losses: Number(x.losses) || 0,
            mapId: sanitizeMapId(x.mapId as string),
            lastActiveMs: tsToMs(x.lastActiveAt),
          };
        })
        .sort((a, b) => b.lastActiveMs - a.lastActiveMs);
      onUpdate(list);
    },
    (error) => {
      reportListenerError(error, OperationType.LIST, path, () => onUpdate([]), onErr);
    }
  );
}

// === Real-Time PvP Battle Invites ===
export async function sendBattleInvite(
  fromProfile: PlayerProfile,
  target: OnlinePresence,
  mapId: MapId
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in');
  const inviteRef = doc(collection(db, 'invites'));
  const path = `invites/${inviteRef.id}`;
  try {
    await setDoc(inviteRef, {
      fromUid: sanitizeId(user.uid),
      fromName: sanitizeDisplayName(fromProfile.displayName, user.email),
      fromHeroId: sanitizeHeroId(fromProfile.equippedHero),
      fromPetId: (fromProfile.equippedPet || 'dewdrop_slime').slice(0, 40),
      fromTraitId: (fromProfile.equippedTrait || '').slice(0, 40),
      fromDeck: sanitizeDeck(fromProfile.equippedDeck),
      toUid: sanitizeId(target.uid),
      toName: sanitizeDisplayName(target.displayName),
      mapId: sanitizeMapId(mapId),
      status: 'pending',
      matchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeIncomingInvites(
  uid: string,
  onUpdate: (invites: BattleInvite[]) => void
): () => void {
  const path = 'invites';
  const q = query(
    collection(db, path),
    where('toUid', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: BattleInvite[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            fromUid: String(x.fromUid),
            fromName: String(x.fromName || 'Challenger'),
            fromHeroId: sanitizeHeroId(x.fromHeroId as string),
            fromPetId: String(x.fromPetId || 'dewdrop_slime'),
            fromTraitId: String(x.fromTraitId || ''),
            fromDeck: sanitizeDeck(x.fromDeck as number[]),
            toUid: String(x.toUid),
            toName: String(x.toName || 'Warden'),
            mapId: sanitizeMapId(x.mapId as string),
            status: (x.status as BattleInvite['status']) || 'pending',
            matchId: String(x.matchId || ''),
            createdAtMs: tsToMs(x.createdAt),
          };
        })
        .filter((inv) => inv.status === 'pending')
        .slice(0, 10);
      onUpdate(items);
    },
    (error) => reportListenerError(error, OperationType.LIST, path, () => onUpdate([]))
  );
}

export function subscribeOutgoingInvites(
  uid: string,
  onUpdate: (invites: BattleInvite[]) => void
): () => void {
  const path = 'invites';
  const q = query(
    collection(db, path),
    where('fromUid', '==', uid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: BattleInvite[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          fromUid: String(x.fromUid),
          fromName: String(x.fromName || 'Challenger'),
          fromHeroId: sanitizeHeroId(x.fromHeroId as string),
          fromPetId: String(x.fromPetId || 'dewdrop_slime'),
          fromTraitId: String(x.fromTraitId || ''),
          fromDeck: sanitizeDeck(x.fromDeck as number[]),
          toUid: String(x.toUid),
          toName: String(x.toName || 'Warden'),
          mapId: sanitizeMapId(x.mapId as string),
          status: (x.status as BattleInvite['status']) || 'pending',
          matchId: String(x.matchId || ''),
          createdAtMs: tsToMs(x.createdAt),
        };
      });
      onUpdate(items);
    },
    (error) => reportListenerError(error, OperationType.LIST, path, () => onUpdate([]))
  );
}

export async function acceptBattleInvite(
  invite: BattleInvite,
  acceptorProfile: PlayerProfile
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in');
  const matchId = invite.id;
  const matchRef = doc(db, 'matches', matchId);
  const inviteRef = doc(db, 'invites', invite.id);

  // Also grab host unitStars from host presence? Default to 1★ per card in hostDeck for balanced fairness
  const hostStars: Record<string, number> = {};
  for (const uId of invite.fromDeck) hostStars[String(uId)] = 1;

  const batch = writeBatch(db);
  batch.set(matchRef, {
    hostUid: sanitizeId(invite.fromUid),
    guestUid: sanitizeId(user.uid),
    hostName: sanitizeDisplayName(invite.fromName),
    guestName: sanitizeDisplayName(acceptorProfile.displayName, user.email),
    hostHeroId: sanitizeHeroId(invite.fromHeroId),
    guestHeroId: sanitizeHeroId(acceptorProfile.equippedHero),
    hostPetId: (invite.fromPetId || 'dewdrop_slime').slice(0, 40),
    guestPetId: (acceptorProfile.equippedPet || 'dewdrop_slime').slice(0, 40),
    hostTraitId: (invite.fromTraitId || '').slice(0, 40),
    guestTraitId: (acceptorProfile.equippedTrait || '').slice(0, 40),
    hostDeck: sanitizeDeck(invite.fromDeck),
    guestDeck: sanitizeDeck(acceptorProfile.equippedDeck),
    hostUnitStars: sanitizeUnitStars(hostStars),
    guestUnitStars: sanitizeUnitStars(acceptorProfile.unlockedUnits),
    mapId: sanitizeMapId(invite.mapId),
    status: 'active',
    winnerUid: '',
    hostHp: 2500,
    guestHp: 2500,
    hostHeroX: -12,
    hostHeroZ: 2.5,
    guestHeroX: -12,
    guestHeroZ: 2.5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(inviteRef, {
    status: 'accepted',
    matchId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return matchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}`);
  }
}

export async function declineBattleInvite(inviteId: string): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'invites', inviteId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelBattleInvite(inviteId: string): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'invites', inviteId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// === Live Multiplayer Match & Action Stream ===
export async function fetchMatchOnce(matchId: string): Promise<MultiplayerMatch | null> {
  const path = `matches/${matchId}`;
  try {
    const snap = await getDoc(doc(db, 'matches', matchId));
    if (!snap.exists()) return null;
    const x = snap.data();
    return {
      id: snap.id,
      hostUid: String(x.hostUid),
      guestUid: String(x.guestUid),
      hostName: String(x.hostName || 'Host'),
      guestName: String(x.guestName || 'Guest'),
      hostHeroId: sanitizeHeroId(x.hostHeroId as string),
      guestHeroId: sanitizeHeroId(x.guestHeroId as string),
      hostPetId: String(x.hostPetId || 'dewdrop_slime'),
      guestPetId: String(x.guestPetId || 'dewdrop_slime'),
      hostTraitId: String(x.hostTraitId || ''),
      guestTraitId: String(x.guestTraitId || ''),
      hostDeck: sanitizeDeck(x.hostDeck as number[]),
      guestDeck: sanitizeDeck(x.guestDeck as number[]),
      hostUnitStars: sanitizeUnitStars(x.hostUnitStars as Record<string, number>),
      guestUnitStars: sanitizeUnitStars(x.guestUnitStars as Record<string, number>),
      hostReady: Boolean(x.hostReady),
      guestReady: Boolean(x.guestReady),
      mapId: sanitizeMapId(x.mapId as string),
      status: (x.status as MatchStatus) || 'active',
      winnerUid: String(x.winnerUid || ''),
      hostHp: Number(x.hostHp ?? 2500),
      guestHp: Number(x.guestHp ?? 2500),
      hostHeroX: Number(x.hostHeroX ?? -12),
      hostHeroZ: Number(x.hostHeroZ ?? 2.5),
      guestHeroX: Number(x.guestHeroX ?? -12),
      guestHeroZ: Number(x.guestHeroZ ?? 2.5),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMatchRoom(
  matchId: string,
  onUpdate: (match: MultiplayerMatch) => void
): () => void {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      if (!snap.exists()) return;
      const x = snap.data();
      onUpdate({
        id: snap.id,
        hostUid: String(x.hostUid),
        guestUid: String(x.guestUid),
        hostName: String(x.hostName || 'Host'),
        guestName: String(x.guestName || 'Guest'),
        hostHeroId: sanitizeHeroId(x.hostHeroId as string),
        guestHeroId: sanitizeHeroId(x.guestHeroId as string),
        hostPetId: String(x.hostPetId || 'dewdrop_slime'),
        guestPetId: String(x.guestPetId || 'dewdrop_slime'),
        hostTraitId: String(x.hostTraitId || ''),
        guestTraitId: String(x.guestTraitId || ''),
        hostDeck: sanitizeDeck(x.hostDeck as number[]),
        guestDeck: sanitizeDeck(x.guestDeck as number[]),
        hostUnitStars: sanitizeUnitStars(x.hostUnitStars as Record<string, number>),
        guestUnitStars: sanitizeUnitStars(x.guestUnitStars as Record<string, number>),
        hostReady: Boolean(x.hostReady),
        guestReady: Boolean(x.guestReady),
        mapId: sanitizeMapId(x.mapId as string),
        status: (x.status as MatchStatus) || 'active',
        winnerUid: String(x.winnerUid || ''),
        hostHp: Number(x.hostHp ?? 2500),
        guestHp: Number(x.guestHp ?? 2500),
        hostHeroX: Number(x.hostHeroX ?? -12),
        hostHeroZ: Number(x.hostHeroZ ?? 2.5),
        guestHeroX: Number(x.guestHeroX ?? -12),
        guestHeroZ: Number(x.guestHeroZ ?? 2.5),
      });
    },
    (error) => reportListenerError(error, OperationType.GET, path)
  );
}

export function subscribeMatchEvents(
  matchId: string,
  onEvents: (events: MatchActionEvent[]) => void
): () => void {
  const path = `matches/${matchId}/events`;
  const q = query(collection(db, 'matches', matchId, 'events'), orderBy('createdAt', 'asc'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list: MatchActionEvent[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          senderUid: String(x.senderUid),
          action: x.action as MatchActionType,
          unitId: Number(x.unitId) || 0,
          clientTowerId: String(x.clientTowerId || ''),
          x: Number(x.x) || 0,
          y: Number(x.y) || 0,
          priority: (x.priority as TargetPriority) || 'FIRST',
        };
      });
      onEvents(list);
    },
    (error) => reportListenerError(error, OperationType.LIST, path)
  );
}

export async function sendMatchActionEvent(
  matchId: string,
  ev: {
    action: MatchActionType;
    unitId: number;
    clientTowerId: string;
    x: number;
    y: number;
    priority: TargetPriority;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const evRef = doc(collection(db, 'matches', matchId, 'events'));
  const path = `matches/${matchId}/events/${evRef.id}`;
  try {
    await setDoc(evRef, {
      senderUid: sanitizeId(user.uid),
      action: ev.action,
      unitId: Math.max(0, Math.min(100, Math.floor(ev.unitId || 0))),
      clientTowerId: (ev.clientTowerId || '').slice(0, 64),
      x: Math.max(0, Math.min(2000, Number(ev.x) || 0)),
      y: Math.max(0, Math.min(2000, Number(ev.y) || 0)),
      priority: ev.priority || 'FIRST',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMatchHeroState(
  matchId: string,
  isHost: boolean,
  heroX: number,
  heroZ: number,
  hostHp?: number,
  guestHp?: number
): Promise<void> {
  const path = `matches/${matchId}`;
  const cx = Math.max(-44, Math.min(44, Number(heroX) || 0));
  const cz = Math.max(-44, Math.min(44, Number(heroZ) || 0));
  try {
    if (isHost) {
      await updateDoc(doc(db, 'matches', matchId), {
        hostHeroX: cx,
        hostHeroZ: cz,
        hostHp: Math.max(0, Math.min(10000, Math.round(hostHp ?? 2500))),
        guestHp: Math.max(0, Math.min(10000, Math.round(guestHp ?? 2500))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'matches', matchId), {
        guestHeroX: cx,
        guestHeroZ: cz,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore transient sync failures if match already ended
  }
}

export async function finishOrAbortMatch(
  matchId: string,
  status: 'finished' | 'aborted',
  winnerUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status,
      winnerUid: winnerUid ? sanitizeId(winnerUid) : '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Match may already be marked finished/aborted (terminal state lock)
  }
}

// === Center Plaza Duel Pad Boxes (2-player Stand-In Matchmaking + Pre-Match Prep) ===
function parseDuelPadSnap(padId: DuelPadId, data: Record<string, unknown> | undefined): DuelPadState | null {
  if (!data || !data.uid) return null;
  const updatedAtMs = tsToMs(data.updatedAt);
  if (Date.now() - updatedAtMs > 120_000) return null;
  return {
    padId,
    uid: String(data.uid),
    displayName: String(data.displayName || 'Warden'),
    heroId: sanitizeHeroId(data.heroId as string),
    petId: String(data.petId || 'dewdrop_slime'),
    traitId: String(data.traitId || ''),
    deck: sanitizeDeck(data.deck as number[]),
    unitStars: sanitizeUnitStars(data.unitStars as Record<string, number>),
    matchId: String(data.matchId || ''),
    updatedAtMs,
  };
}

export function subscribeDuelPads(
  onUpdate: (pads: Partial<Record<DuelPadId, DuelPadState | null>>) => void
): () => void {
  const current: Partial<Record<DuelPadId, DuelPadState | null>> = {
    pad_1: null,
    pad_2: null,
  };
  const emit = () => onUpdate({ ...current });

  const unsub1 = onSnapshot(
    doc(db, 'duelPads', 'pad_1'),
    (snap) => {
      current.pad_1 = snap.exists()
        ? parseDuelPadSnap('pad_1', snap.data() as Record<string, unknown>)
        : null;
      emit();
    },
    () => {}
  );
  const unsub2 = onSnapshot(
    doc(db, 'duelPads', 'pad_2'),
    (snap) => {
      current.pad_2 = snap.exists()
        ? parseDuelPadSnap('pad_2', snap.data() as Record<string, unknown>)
        : null;
      emit();
    },
    () => {}
  );
  return () => {
    unsub1();
    unsub2();
  };
}

export async function claimDuelPad(
  padId: DuelPadId,
  profile: PlayerProfile,
  mapId: MapId
): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const otherPadId: DuelPadId = padId === 'pad_1' ? 'pad_2' : 'pad_1';
  const myPadRef = doc(db, 'duelPads', padId);
  const otherPadRef = doc(db, 'duelPads', otherPadId);

  try {
    const [mySnap, otherSnap] = await Promise.all([
      getDoc(myPadRef),
      getDoc(otherPadRef),
    ]);
    const existingOther = otherSnap.exists()
      ? parseDuelPadSnap(otherPadId, otherSnap.data() as Record<string, unknown>)
      : null;

    if (
      existingOther &&
      existingOther.uid !== user.uid &&
      !existingOther.matchId
    ) {
      const matchRef = doc(collection(db, 'matches'));
      const matchId = matchRef.id;
      const isHost = padId === 'pad_1';
      const batch = writeBatch(db);

      const hostData = isHost
        ? {
            uid: sanitizeId(user.uid),
            name: sanitizeDisplayName(profile.displayName, user.email),
            heroId: sanitizeHeroId(profile.equippedHero),
            petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
            traitId: (profile.equippedTrait || '').slice(0, 40),
            deck: sanitizeDeck(profile.equippedDeck),
            unitStars: sanitizeUnitStars(profile.unlockedUnits),
          }
        : {
            uid: sanitizeId(existingOther.uid),
            name: sanitizeDisplayName(existingOther.displayName),
            heroId: sanitizeHeroId(existingOther.heroId),
            petId: (existingOther.petId || 'dewdrop_slime').slice(0, 40),
            traitId: (existingOther.traitId || '').slice(0, 40),
            deck: sanitizeDeck(existingOther.deck),
            unitStars: sanitizeUnitStars(existingOther.unitStars),
          };

      const guestData = !isHost
        ? {
            uid: sanitizeId(user.uid),
            name: sanitizeDisplayName(profile.displayName, user.email),
            heroId: sanitizeHeroId(profile.equippedHero),
            petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
            traitId: (profile.equippedTrait || '').slice(0, 40),
            deck: sanitizeDeck(profile.equippedDeck),
            unitStars: sanitizeUnitStars(profile.unlockedUnits),
          }
        : {
            uid: sanitizeId(existingOther.uid),
            name: sanitizeDisplayName(existingOther.displayName),
            heroId: sanitizeHeroId(existingOther.heroId),
            petId: (existingOther.petId || 'dewdrop_slime').slice(0, 40),
            traitId: (existingOther.traitId || '').slice(0, 40),
            deck: sanitizeDeck(existingOther.deck),
            unitStars: sanitizeUnitStars(existingOther.unitStars),
          };

      batch.set(matchRef, {
        hostUid: hostData.uid,
        guestUid: guestData.uid,
        hostName: hostData.name,
        guestName: guestData.name,
        hostHeroId: hostData.heroId,
        guestHeroId: guestData.heroId,
        hostPetId: hostData.petId,
        guestPetId: guestData.petId,
        hostTraitId: hostData.traitId,
        guestTraitId: guestData.traitId,
        hostDeck: hostData.deck,
        guestDeck: guestData.deck,
        hostUnitStars: hostData.unitStars,
        guestUnitStars: guestData.unitStars,
        hostReady: false,
        guestReady: false,
        mapId: sanitizeMapId(mapId),
        status: 'prep',
        winnerUid: '',
        hostHp: 2500,
        guestHp: 2500,
        hostHeroX: -12,
        hostHeroZ: 2.5,
        guestHeroX: -12,
        guestHeroZ: 2.5,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(myPadRef, {
        padId,
        uid: sanitizeId(user.uid),
        displayName: sanitizeDisplayName(profile.displayName, user.email),
        heroId: sanitizeHeroId(profile.equippedHero),
        petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
        traitId: (profile.equippedTrait || '').slice(0, 40),
        deck: sanitizeDeck(profile.equippedDeck),
        unitStars: sanitizeUnitStars(profile.unlockedUnits),
        matchId,
        updatedAt: serverTimestamp(),
      });

      batch.update(otherPadRef, {
        matchId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return matchId;
    }

    const existingMine = mySnap.exists()
      ? parseDuelPadSnap(padId, mySnap.data() as Record<string, unknown>)
      : null;
    if (existingMine && existingMine.uid !== user.uid) {
      // Occupied cleanly by another live player -> don't overwrite
      return null;
    }

    await setDoc(myPadRef, {
      padId,
      uid: sanitizeId(user.uid),
      displayName: sanitizeDisplayName(profile.displayName, user.email),
      heroId: sanitizeHeroId(profile.equippedHero),
      petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
      traitId: (profile.equippedTrait || '').slice(0, 40),
      deck: sanitizeDeck(profile.equippedDeck),
      unitStars: sanitizeUnitStars(profile.unlockedUnits),
      matchId: '',
      updatedAt: serverTimestamp(),
    });
    return null;
  } catch (error) {
    console.warn('Duel pad claim skipped:', error);
    return null;
  }
}

export async function leaveDuelPad(padId?: DuelPadId | null): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const candidates: DuelPadId[] = padId ? [padId] : ['pad_1', 'pad_2'];
  await Promise.all(
    candidates.map(async (pId) => {
      try {
        const ref = doc(db, 'duelPads', pId);
        const snap = await getDoc(ref);
        if (snap.exists() && snap.data().uid === user.uid) {
          await deleteDoc(ref);
        }
      } catch {
        // ignore cleanup failure
      }
    })
  );
}

export async function updateMatchPrep(
  match: MultiplayerMatch,
  isHost: boolean,
  patch: { mapId?: MapId; deck?: number[]; ready?: boolean }
): Promise<void> {
  const ref = doc(db, 'matches', match.id);
  const nextHostReady = isHost && patch.ready !== undefined ? patch.ready : Boolean(match.hostReady);
  const nextGuestReady = !isHost && patch.ready !== undefined ? patch.ready : Boolean(match.guestReady);
  const nextStatus: MatchStatus = nextHostReady && nextGuestReady ? 'active' : 'prep';

  const payload: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (isHost) {
    if (patch.mapId) payload.mapId = sanitizeMapId(patch.mapId);
    if (patch.deck) payload.hostDeck = sanitizeDeck(patch.deck);
    if (patch.ready !== undefined) payload.hostReady = patch.ready;
  } else {
    if (patch.deck) payload.guestDeck = sanitizeDeck(patch.deck);
    if (patch.ready !== undefined) payload.guestReady = patch.ready;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${match.id}`);
  }
}

// === 1v1v1 Tri-Duel Online Rooms & Live Match Sync ===
function parseTriSeat(raw: unknown): TriMatchSeat | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (!s.uid) return null;
  return {
    uid: String(s.uid),
    name: sanitizeDisplayName(s.name as string),
    heroId: sanitizeHeroId(s.heroId as string),
    petId: String(s.petId || 'dewdrop_slime').slice(0, 40),
    traitId: String(s.traitId || '').slice(0, 40),
    deck: sanitizeDeck(s.deck as number[]),
    unitStars: sanitizeUnitStars(s.unitStars as Record<string, number>),
    ready: Boolean(s.ready),
    hp: Math.max(0, Math.min(10000, Number(s.hp ?? 2600))),
    heroX: Math.max(-56, Math.min(56, Number(s.heroX ?? -18))),
    heroZ: Math.max(-56, Math.min(56, Number(s.heroZ ?? 6))),
  };
}

function buildTriSeat(profile: PlayerProfile, uid: string, email?: string | null): TriMatchSeat {
  return {
    uid: sanitizeId(uid),
    name: sanitizeDisplayName(profile.displayName, email),
    heroId: sanitizeHeroId(profile.equippedHero),
    petId: (profile.equippedPet || 'dewdrop_slime').slice(0, 40),
    traitId: (profile.equippedTrait || '').slice(0, 40),
    deck: sanitizeDeck(profile.equippedDeck),
    unitStars: sanitizeUnitStars(profile.unlockedUnits),
    ready: false,
    hp: 2600,
    heroX: -18,
    heroZ: 6,
  };
}

function parseTriMatchDoc(id: string, x: Record<string, unknown>): TriMultiplayerMatch {
  const seat1 = parseTriSeat(x.seat1) || {
    uid: String(x.hostUid || 'host'),
    name: 'Host',
    heroId: 'jm',
    petId: 'dewdrop_slime',
    traitId: '',
    deck: [...DEFAULT_STARTER_DECK],
    unitStars: {},
    ready: false,
    hp: 2600,
    heroX: -18,
    heroZ: 6,
  };
  return {
    id,
    hostUid: String(x.hostUid || seat1.uid),
    seat1,
    seat2: parseTriSeat(x.seat2),
    seat3: parseTriSeat(x.seat3),
    mapId: sanitizeMapId(x.mapId as string),
    status: (x.status as TriMatchStatus) || 'waiting',
    winnerUid: String(x.winnerUid || ''),
    createdAtMs: tsToMs(x.createdAt),
    updatedAtMs: tsToMs(x.updatedAt),
  };
}

export async function createTriMatchRoom(
  profile: PlayerProfile,
  mapId: MapId
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in');
  const roomRef = doc(collection(db, 'triMatches'));
  const path = `triMatches/${roomRef.id}`;
  try {
    await setDoc(roomRef, {
      hostUid: sanitizeId(user.uid),
      seat1: buildTriSeat(profile, user.uid, user.email),
      seat2: null,
      seat3: null,
      mapId: sanitizeMapId(mapId),
      status: 'waiting',
      winnerUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return roomRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeOpenTriMatches(
  onUpdate: (rooms: TriMultiplayerMatch[]) => void
): () => void {
  const path = 'triMatches';
  const q = query(
    collection(db, path),
    where('status', '==', 'waiting'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const rooms = snap.docs
        .map((d) => parseTriMatchDoc(d.id, d.data() as Record<string, unknown>))
        .filter((r) => now - r.updatedAtMs < 20 * 60_000)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(rooms);
    },
    (error) => reportListenerError(error, OperationType.LIST, path, () => onUpdate([]))
  );
}

export async function joinTriMatchRoom(
  matchId: string,
  profile: PlayerProfile
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in');
  const path = `triMatches/${matchId}`;
  const ref = doc(db, 'triMatches', matchId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const room = parseTriMatchDoc(snap.id, snap.data() as Record<string, unknown>);
    if (
      room.seat1.uid === user.uid ||
      room.seat2?.uid === user.uid ||
      room.seat3?.uid === user.uid
    ) {
      return room.status === 'waiting' || room.status === 'prep' || room.status === 'active';
    }
    if (room.status !== 'waiting') return false;
    const mySeat = buildTriSeat(profile, user.uid, user.email);
    if (!room.seat2) {
      const nextStatus: TriMatchStatus = room.seat3 ? 'prep' : 'waiting';
      await updateDoc(ref, {
        seat2: mySeat,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    if (!room.seat3) {
      const nextStatus: TriMatchStatus = room.seat2 ? 'prep' : 'waiting';
      await updateDoc(ref, {
        seat3: mySeat,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeTriMatchRoom(
  matchId: string,
  onUpdate: (match: TriMultiplayerMatch) => void
): () => void {
  const path = `triMatches/${matchId}`;
  return onSnapshot(
    doc(db, 'triMatches', matchId),
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(parseTriMatchDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => reportListenerError(error, OperationType.GET, path)
  );
}

export async function updateTriMatchPrep(
  match: TriMultiplayerMatch,
  mySeat: 1 | 2 | 3,
  patch: { mapId?: MapId; deck?: number[]; ready?: boolean }
): Promise<void> {
  const ref = doc(db, 'triMatches', match.id);
  const path = `triMatches/${match.id}`;
  const currentSeat =
    mySeat === 1 ? match.seat1 : mySeat === 2 ? match.seat2 : match.seat3;
  if (!currentSeat) return;

  const updatedSeat: TriMatchSeat = {
    ...currentSeat,
    deck: patch.deck ? sanitizeDeck(patch.deck) : currentSeat.deck,
    ready: patch.ready !== undefined ? patch.ready : currentSeat.ready,
  };

  const s1Ready = mySeat === 1 ? updatedSeat.ready : Boolean(match.seat1.ready);
  const s2Ready = mySeat === 2 ? updatedSeat.ready : Boolean(match.seat2?.ready);
  const s3Ready = mySeat === 3 ? updatedSeat.ready : Boolean(match.seat3?.ready);
  const allFilled = Boolean(match.seat2 && match.seat3);
  const nextStatus: TriMatchStatus =
    match.status === 'waiting'
      ? 'waiting'
      : allFilled && s1Ready && s2Ready && s3Ready
        ? 'active'
        : 'prep';

  const seatKey = mySeat === 1 ? 'seat1' : mySeat === 2 ? 'seat2' : 'seat3';
  const payload: Record<string, unknown> = {
    [seatKey]: updatedSeat,
    updatedAt: serverTimestamp(),
  };
  if (match.status !== 'waiting') {
    payload.status = nextStatus;
  }
  if (mySeat === 1 && patch.mapId) {
    payload.mapId = sanitizeMapId(patch.mapId);
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveTriMatchRoom(
  match: TriMultiplayerMatch,
  uid: string
): Promise<void> {
  const ref = doc(db, 'triMatches', match.id);
  try {
    if (match.status === 'waiting') {
      if (match.hostUid === uid) {
        await updateDoc(ref, { status: 'aborted', updatedAt: serverTimestamp() });
      } else if (match.seat2?.uid === uid) {
        await updateDoc(ref, { seat2: null, updatedAt: serverTimestamp() });
      } else if (match.seat3?.uid === uid) {
        await updateDoc(ref, { seat3: null, updatedAt: serverTimestamp() });
      }
    } else if (match.status === 'prep') {
      await updateDoc(ref, {
        status: 'aborted',
        winnerUid: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // ignore cleanup failure if room already transitioned
  }
}

export function subscribeTriMatchEvents(
  matchId: string,
  onEvents: (events: MatchActionEvent[]) => void
): () => void {
  const path = `triMatches/${matchId}/events`;
  const q = query(
    collection(db, 'triMatches', matchId, 'events'),
    orderBy('createdAt', 'asc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: MatchActionEvent[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          senderUid: String(x.senderUid),
          action: x.action as MatchActionType,
          unitId: Number(x.unitId) || 0,
          clientTowerId: String(x.clientTowerId || ''),
          x: Number(x.x) || 0,
          y: Number(x.y) || 0,
          priority: (x.priority as TargetPriority) || 'FIRST',
        };
      });
      onEvents(list);
    },
    (error) => reportListenerError(error, OperationType.LIST, path)
  );
}

export async function sendTriMatchActionEvent(
  matchId: string,
  ev: {
    action: MatchActionType;
    unitId: number;
    clientTowerId: string;
    x: number;
    y: number;
    priority: TargetPriority;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const evRef = doc(collection(db, 'triMatches', matchId, 'events'));
  const path = `triMatches/${matchId}/events/${evRef.id}`;
  try {
    await setDoc(evRef, {
      senderUid: sanitizeId(user.uid),
      action: ev.action,
      unitId: Math.max(0, Math.min(100, Math.floor(ev.unitId || 0))),
      clientTowerId: (ev.clientTowerId || '').slice(0, 64),
      x: Math.max(0, Math.min(2000, Number(ev.x) || 0)),
      y: Math.max(0, Math.min(2000, Number(ev.y) || 0)),
      priority: ev.priority || 'FIRST',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncTriMatchHeroState(
  match: TriMultiplayerMatch,
  mySeat: 1 | 2 | 3,
  heroX: number,
  heroZ: number,
  hp?: { p1: number; p2: number; p3: number }
): Promise<void> {
  const cx = Math.max(-56, Math.min(56, Number(heroX) || 0));
  const cz = Math.max(-56, Math.min(56, Number(heroZ) || 0));
  const clampHp = (v: number) => Math.max(0, Math.min(10000, Math.round(v)));
  try {
    const ref = doc(db, 'triMatches', match.id);
    if (mySeat === 1) {
      const nextSeat1: TriMatchSeat = {
        ...match.seat1,
        heroX: cx,
        heroZ: cz,
        hp: hp ? clampHp(hp.p1) : match.seat1.hp,
      };
      const payload: Record<string, unknown> = {
        seat1: nextSeat1,
        updatedAt: serverTimestamp(),
      };
      if (match.seat2 && hp) {
        payload.seat2 = { ...match.seat2, hp: clampHp(hp.p2) };
      }
      if (match.seat3 && hp) {
        payload.seat3 = { ...match.seat3, hp: clampHp(hp.p3) };
      }
      await updateDoc(ref, payload);
    } else if (mySeat === 2 && match.seat2) {
      await updateDoc(ref, {
        seat2: { ...match.seat2, heroX: cx, heroZ: cz },
        updatedAt: serverTimestamp(),
      });
    } else if (mySeat === 3 && match.seat3) {
      await updateDoc(ref, {
        seat3: { ...match.seat3, heroX: cx, heroZ: cz },
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore transient sync failures if match already ended
  }
}

export async function finishOrAbortTriMatch(
  matchId: string,
  status: 'finished' | 'aborted',
  winnerUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'triMatches', matchId), {
      status,
      winnerUid: winnerUid ? sanitizeId(winnerUid) : '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if already in terminal state
  }
}


