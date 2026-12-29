export type GameMode = 'endless' | 'level' | 'time_attack' | 'impossible' | 'daily';

export type SkinId =
  | 'blaze'
  | 'aqua'
  | 'citrus'
  | 'bubblegum'
  | 'frost'
  | 'magma'
  | 'gold'
  | 'prism';

export type BiomeId = 'skyway' | 'candy' | 'magma' | 'frost';

export type ScreenState = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

export type ModalType =
  | 'none'
  | 'modes'
  | 'skins'
  | 'hero'
  | 'leaderboard'
  | 'missions'
  | 'achievements'
  | 'settings';

export type DeathStyle = 'ragdoll_spin' | 'pancake' | 'sky_launch' | 'void_plunge' | 'confetti_pop';

export interface CharacterSkin {
  id: SkinId;
  name: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  price: number;
  unlockHint?: string;
  primary: string;
  secondary: string;
  accent: string;
  visor: string;
  accessory: 'none' | 'fin' | 'bolt' | 'bunny_ears' | 'crown' | 'horns' | 'crystal' | 'wings';
  metalness: number;
  roughness: number;
  emissive?: string;
  tagline: string;
  bio: string;
  signatureTrait: string;
}

export interface LevelConfig {
  id: number;
  name: string;
  biome: BiomeId;
  distance: number;
  baseSpeed: number;
  maxSpeed: number;
  difficulty: number; // 1 to 8
  starCoins: [number, number, number];
  rewardCoins: number;
}

export interface ChallengeEvent {
  id: string;
  name: string;
  subtitle: string;
  biome: BiomeId;
  accentColor: string;
}

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  reward: number;
  metric: 'coins' | 'distance' | 'near_misses' | 'jumps' | 'slides' | 'runs' | 'score';
}

export interface MissionProgress extends MissionDef {
  progress: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  reward: number;
  metric:
    | 'total_runs'
    | 'total_coins'
    | 'best_endless'
    | 'best_distance'
    | 'total_near_misses'
    | 'levels_cleared'
    | 'skins_owned'
    | 'impossible_30s'
    | 'daily_completed'
    | 'time_attack_survive'
    | 'combo_10'
    | 'gems_collected';
  target: number;
  unlockSkin?: SkinId;
}

export interface GameSettings {
  musicVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  muted: boolean;
  touchControls: 'auto' | 'on' | 'off';
  quality: 'high' | 'low';
}

export interface PlayerProgress {
  nickname: string;
  coins: number;
  totalCoinsEarned: number;
  totalRuns: number;
  totalDistance: number;
  totalNearMisses: number;
  totalGems: number;
  maxComboEver: number;
  impossibleBestSeconds: number;
  timeAttackSurvived: boolean;
  dailyCompletedDates: string[];
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  personalBests: Record<GameMode, number>;
  bestDistances: Record<GameMode, number>;
  levelStars: Record<number, number>; // levelId -> 1..3
  claimedAchievements: string[];
  dailyKey: string;
  dailyMissions: MissionProgress[];
  settings: GameSettings;
}

export interface RunSummary {
  mode: GameMode;
  levelId?: number;
  score: number;
  distance: number;
  targetDistance?: number;
  coins: number;
  gems: number;
  timeSeconds: number;
  maxCombo: number;
  nearMisses: number;
  challengesReached: number;
  isVictory: boolean;
  isNewBest: boolean;
  deathStyle?: DeathStyle;
  deathReason?: string;
  starsEarned?: number;
  bonusCoinsEarned: number;
}

export interface LiveHudState {
  score: number;
  distance: number;
  targetDistance: number;
  timeLeft: number; // for Time Attack
  elapsed: number;
  coins: number;
  gems: number;
  combo: number;
  speedKmh: number;
  lives: number;
  maxLives: number;
  shieldActive: boolean;
  startInvulnTimeLeft: number;
  boostTimeLeft: number;
  magnetTimeLeft: number;
  coinStreak: number;
  coinMultiplier: number;
  challengeTitle: string;
  challengeSubtitle: string;
  challengeColor: string;
  challengeCountdown: number; // seconds until next 30s event
  floatingCallout: string;
  floatingCalloutColor: string;
  floatingCalloutId: number;
  biome: BiomeId;
  isWarningFlash: boolean;
}

export interface LeaderboardEntry {
  id: string;
  playerId: string;
  displayName: string;
  mode: GameMode;
  score: number;
  distance: number;
  coins: number;
  skinId: SkinId;
  dailyKey?: string;
  createdAt?: number;
}
