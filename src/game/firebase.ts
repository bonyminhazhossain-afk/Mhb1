import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { getTodayUtcKey } from './constants';
import { sanitizeNickname } from './storage';
import type { GameMode, LeaderboardEntry, PlayerProgress, SkinId } from './types';

const app = initializeApp(firebaseConfig);
// Pass explicit firestoreDatabaseId required by AI Studio provisioned database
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

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchLeaderboard(mode: GameMode, maxRows = 25): Promise<LeaderboardEntry[]> {
  const path = 'leaderboards';
  const clampedLimit = Math.min(50, Math.max(1, maxRows));
  try {
    const q =
      mode === 'daily'
        ? query(
            collection(db, path),
            where('mode', '==', mode),
            where('dailyKey', '==', getTodayUtcKey()),
            orderBy('score', 'desc'),
            limit(clampedLimit)
          )
        : query(
            collection(db, path),
            where('mode', '==', mode),
            orderBy('score', 'desc'),
            limit(clampedLimit)
          );

    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        playerId: String(data.playerId ?? ''),
        displayName: String(data.displayName ?? 'Runner'),
        mode: (data.mode as GameMode) ?? mode,
        score: Number(data.score ?? 0),
        distance: Number(data.distance ?? 0),
        coins: Number(data.coins ?? 0),
        skinId: (data.skinId as SkinId) ?? 'blaze',
        dailyKey: data.dailyKey ? String(data.dailyKey) : undefined,
        createdAt: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    // Fallback query without composite index requirement if index is still building
    try {
      const fallbackQ = query(
        collection(db, path),
        where('mode', '==', mode),
        limit(50)
      );
      const snap = await getDocs(fallbackQ);
      const todayKey = getTodayUtcKey();
      const rows = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            playerId: String(data.playerId ?? ''),
            displayName: String(data.displayName ?? 'Runner'),
            mode: (data.mode as GameMode) ?? mode,
            score: Number(data.score ?? 0),
            distance: Number(data.distance ?? 0),
            coins: Number(data.coins ?? 0),
            skinId: (data.skinId as SkinId) ?? 'blaze',
            dailyKey: data.dailyKey ? String(data.dailyKey) : undefined,
            createdAt: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .filter((row) => mode !== 'daily' || row.dailyKey === todayKey)
        .sort((a, b) => b.score - a.score)
        .slice(0, clampedLimit);
      return rows;
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function submitLeaderboardScore(params: {
  displayName: string;
  mode: GameMode;
  score: number;
  distance: number;
  coins: number;
  skinId: SkinId;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google to post your score to the global leaderboard.');
  }
  const path = 'leaderboards';
  const payload: Record<string, unknown> = {
    playerId: user.uid,
    displayName: sanitizeNickname(params.displayName),
    mode: params.mode,
    score: Math.min(5000000, Math.max(0, Math.floor(params.score))),
    distance: Math.min(250000, Math.max(0, Math.floor(params.distance))),
    coins: Math.min(25000, Math.max(0, Math.floor(params.coins))),
    skinId: params.skinId,
    createdAt: serverTimestamp(),
  };
  if (params.mode === 'daily') {
    payload.dailyKey = getTodayUtcKey();
  }
  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncPlayerCloudSummary(progress: PlayerProgress): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `players/${user.uid}`;
  try {
    await setDoc(
      doc(db, 'players', user.uid),
      {
        ownerId: user.uid,
        nickname: sanitizeNickname(progress.nickname),
        bestEndless: Math.min(5000000, Math.max(0, Math.floor(progress.personalBests.endless))),
        bestImpossible: Math.min(5000000, Math.max(0, Math.floor(progress.personalBests.impossible))),
        bestTimeAttack: Math.min(5000000, Math.max(0, Math.floor(progress.personalBests.time_attack))),
        bestDaily: Math.min(5000000, Math.max(0, Math.floor(progress.personalBests.daily))),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
