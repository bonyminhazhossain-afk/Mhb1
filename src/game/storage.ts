import { ACHIEVEMENTS, getTodayUtcKey, hashString, createSeededRng, MISSION_POOL } from './constants';
import type {
  GameMode,
  MissionProgress,
  PlayerProgress,
  RunSummary,
  SkinId,
} from './types';

const STORAGE_KEY = 'dont_stop_impossible_v1';

function buildDailyMissions(dailyKey: string): MissionProgress[] {
  const rng = createSeededRng(hashString(`missions_${dailyKey}`));
  const pool = [...MISSION_POOL];
  const selected: MissionProgress[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const def = pool.splice(idx, 1)[0];
    selected.push({ ...def, progress: 0, claimed: false });
  }
  return selected;
}

export function getDefaultProgress(): PlayerProgress {
  const dailyKey = getTodayUtcKey();
  return {
    nickname: `Runner${Math.floor(100 + Math.random() * 899)}`,
    coins: 120,
    totalCoinsEarned: 120,
    totalRuns: 0,
    totalDistance: 0,
    totalNearMisses: 0,
    totalGems: 0,
    maxComboEver: 0,
    impossibleBestSeconds: 0,
    timeAttackSurvived: false,
    dailyCompletedDates: [],
    unlockedSkins: ['blaze'],
    equippedSkin: 'blaze',
    personalBests: {
      endless: 0,
      level: 0,
      time_attack: 0,
      impossible: 0,
      daily: 0,
    },
    bestDistances: {
      endless: 0,
      level: 0,
      time_attack: 0,
      impossible: 0,
      daily: 0,
    },
    levelStars: {},
    claimedAchievements: [],
    dailyKey,
    dailyMissions: buildDailyMissions(dailyKey),
    settings: {
      musicVolume: 0.42,
      sfxVolume: 0.72,
      muted: false,
      touchControls: 'auto',
      quality: 'high',
    },
  };
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-!.]/g, '').trim().slice(0, 24);
  return cleaned || 'Runner';
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = getDefaultProgress();
    const dailyKey = getTodayUtcKey();

    const merged: PlayerProgress = {
      ...defaults,
      ...parsed,
      nickname: sanitizeNickname(parsed.nickname ?? defaults.nickname),
      personalBests: { ...defaults.personalBests, ...(parsed.personalBests ?? {}) },
      bestDistances: { ...defaults.bestDistances, ...(parsed.bestDistances ?? {}) },
      levelStars: { ...(parsed.levelStars ?? {}) },
      unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
        ? Array.from(new Set(['blaze', ...parsed.unlockedSkins])) as SkinId[]
        : ['blaze'],
      claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
      dailyCompletedDates: Array.isArray(parsed.dailyCompletedDates) ? parsed.dailyCompletedDates : [],
      settings: { ...defaults.settings, ...(parsed.settings ?? {}) },
      dailyKey,
      dailyMissions:
        parsed.dailyKey === dailyKey && Array.isArray(parsed.dailyMissions) && parsed.dailyMissions.length === 3
          ? parsed.dailyMissions
          : buildDailyMissions(dailyKey),
    };

    if (!merged.unlockedSkins.includes(merged.equippedSkin)) {
      merged.equippedSkin = 'blaze';
    }
    return merged;
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function resetProgress(): PlayerProgress {
  const fresh = getDefaultProgress();
  saveProgress(fresh);
  return fresh;
}

export function getAchievementMetricValue(progress: PlayerProgress, metric: (typeof ACHIEVEMENTS)[number]['metric']): number {
  switch (metric) {
    case 'total_runs':
      return progress.totalRuns;
    case 'total_coins':
      return progress.totalCoinsEarned;
    case 'best_endless':
      return progress.personalBests.endless;
    case 'best_distance':
      return Math.max(
        progress.bestDistances.endless,
        progress.bestDistances.level,
        progress.bestDistances.time_attack,
        progress.bestDistances.impossible,
        progress.bestDistances.daily
      );
    case 'total_near_misses':
      return progress.totalNearMisses;
    case 'levels_cleared':
      return Object.keys(progress.levelStars).length;
    case 'skins_owned':
      return progress.unlockedSkins.length;
    case 'impossible_30s':
      return Math.floor(progress.impossibleBestSeconds);
    case 'daily_completed':
      return progress.dailyCompletedDates.length;
    case 'time_attack_survive':
      return progress.timeAttackSurvived ? 1 : 0;
    case 'combo_10':
      return progress.maxComboEver;
    case 'gems_collected':
      return progress.totalGems;
  }
}

export function applyRunToProgress(
  prev: PlayerProgress,
  summary: RunSummary,
  runStats: { jumps: number; slides: number }
): { next: PlayerProgress; isNewBest: boolean; newlyUnlockedSkins: SkinId[] } {
  const dailyKey = getTodayUtcKey();
  const mode: GameMode = summary.mode;
  const totalCoinsWon = summary.coins + summary.bonusCoinsEarned;
  const isNewBest = summary.score > (prev.personalBests[mode] ?? 0);
  const newlyUnlockedSkins: SkinId[] = [];

  const missions =
    prev.dailyKey === dailyKey ? prev.dailyMissions.map((m) => ({ ...m })) : buildDailyMissions(dailyKey);

  for (const m of missions) {
    if (m.claimed) continue;
    if (m.metric === 'coins') m.progress = Math.min(m.target, m.progress + summary.coins);
    if (m.metric === 'distance') m.progress = Math.min(m.target, m.progress + Math.floor(summary.distance));
    if (m.metric === 'near_misses') m.progress = Math.min(m.target, m.progress + summary.nearMisses);
    if (m.metric === 'jumps') m.progress = Math.min(m.target, m.progress + runStats.jumps);
    if (m.metric === 'slides') m.progress = Math.min(m.target, m.progress + runStats.slides);
    if (m.metric === 'runs') m.progress = Math.min(m.target, m.progress + 1);
    if (m.metric === 'score') m.progress = Math.max(m.progress, Math.min(m.target, summary.score));
  }

  const levelStars = { ...prev.levelStars };
  if (mode === 'level' && summary.isVictory && summary.levelId && summary.starsEarned) {
    levelStars[summary.levelId] = Math.max(levelStars[summary.levelId] ?? 0, summary.starsEarned);
  }

  const dailyCompletedDates = [...prev.dailyCompletedDates];
  if (mode === 'daily' && summary.isVictory && !dailyCompletedDates.includes(dailyKey)) {
    dailyCompletedDates.push(dailyKey);
  }

  const unlockedSkins = [...prev.unlockedSkins];
  const impossibleBestSeconds =
    mode === 'impossible'
      ? Math.max(prev.impossibleBestSeconds, summary.timeSeconds)
      : prev.impossibleBestSeconds;

  if (impossibleBestSeconds >= 30 && !unlockedSkins.includes('prism')) {
    unlockedSkins.push('prism');
    newlyUnlockedSkins.push('prism');
  }

  const next: PlayerProgress = {
    ...prev,
    coins: prev.coins + totalCoinsWon,
    totalCoinsEarned: prev.totalCoinsEarned + totalCoinsWon,
    totalRuns: prev.totalRuns + 1,
    totalDistance: prev.totalDistance + Math.floor(summary.distance),
    totalNearMisses: prev.totalNearMisses + summary.nearMisses,
    totalGems: prev.totalGems + summary.gems,
    maxComboEver: Math.max(prev.maxComboEver, summary.maxCombo),
    impossibleBestSeconds,
    timeAttackSurvived: prev.timeAttackSurvived || (mode === 'time_attack' && summary.isVictory),
    dailyCompletedDates,
    unlockedSkins,
    personalBests: {
      ...prev.personalBests,
      [mode]: Math.max(prev.personalBests[mode] ?? 0, summary.score),
    },
    bestDistances: {
      ...prev.bestDistances,
      [mode]: Math.max(prev.bestDistances[mode] ?? 0, Math.floor(summary.distance)),
    },
    levelStars,
    dailyKey,
    dailyMissions: missions,
  };

  saveProgress(next);
  return { next, isNewBest, newlyUnlockedSkins };
}
