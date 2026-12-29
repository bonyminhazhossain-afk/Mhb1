import type {
  AchievementDef,
  BiomeId,
  ChallengeEvent,
  CharacterSkin,
  GameMode,
  LevelConfig,
  MissionDef,
} from './types';

export const LANE_WIDTH = 2.55;
export const LANE_POSITIONS = [-LANE_WIDTH, 0, LANE_WIDTH] as const;
export const PLAYER_BASE_HEIGHT = 1.65;
export const PLAYER_SLIDE_HEIGHT = 0.68;

export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    id: 'blaze',
    name: 'Blaze Runner',
    rarity: 'Common',
    price: 0,
    primary: '#FF5A36',
    secondary: '#F8FAFC',
    accent: '#FFD166',
    visor: '#1E293B',
    accessory: 'fin',
    metalness: 0.25,
    roughness: 0.35,
    tagline: 'Fearless Skyway Sprinter',
    bio: 'First on the track and last to hit the brakes. Blaze thrives on giant hammers, turbo pads, and split-second lane swaps.',
    signatureTrait: 'Aero Fin & Twin Thrusters',
  },
  {
    id: 'aqua',
    name: 'Aqua Dash',
    rarity: 'Common',
    price: 150,
    primary: '#06B6D4',
    secondary: '#ECFEFF',
    accent: '#FACC15',
    visor: '#0F172A',
    accessory: 'fin',
    metalness: 0.3,
    roughness: 0.3,
    tagline: 'Cool Under Pressure',
    bio: 'Glides through laser gauntlets like a dolphin through ocean foam. Nothing rattles Aqua at 100 km/h.',
    signatureTrait: 'Hydro-Glaze Visor',
  },
  {
    id: 'citrus',
    name: 'Citrus Bolt',
    rarity: 'Common',
    price: 300,
    primary: '#FACC15',
    secondary: '#1E293B',
    accent: '#FB923C',
    visor: '#38BDF8',
    accessory: 'bolt',
    metalness: 0.35,
    roughness: 0.32,
    tagline: 'High-Voltage Daredevil',
    bio: 'Powered by pure espresso and lightning bolts. Lives for near-miss combos and absurd jump arcs.',
    signatureTrait: 'Lightning Crest',
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum',
    rarity: 'Rare',
    price: 500,
    primary: '#F472B6',
    secondary: '#FFF1F2',
    accent: '#67E8F9',
    visor: '#312E81',
    accessory: 'bunny_ears',
    metalness: 0.2,
    roughness: 0.28,
    tagline: 'Bounce Queen of Neon',
    bio: 'Do not let the bunny ears fool you — Bubblegum leaps over falling platforms with fearless arcade swagger.',
    signatureTrait: 'Spring Bunny Ears',
  },
  {
    id: 'frost',
    name: 'Frost Byte',
    rarity: 'Rare',
    price: 800,
    primary: '#E0F2FE',
    secondary: '#0284C7',
    accent: '#38BDF8',
    visor: '#0C4A6E',
    accessory: 'crystal',
    metalness: 0.55,
    roughness: 0.18,
    emissive: '#0284C7',
    tagline: 'Ice-Cold Reflexes',
    bio: 'Forged on the glacier peaks of Frost Peak. Calculates every gap, bounce, and hammer swing in a heartbeat.',
    signatureTrait: 'Glacier Prism Core',
  },
  {
    id: 'magma',
    name: 'Magma Knight',
    rarity: 'Epic',
    price: 1200,
    primary: '#1E293B',
    secondary: '#334155',
    accent: '#F97316',
    visor: '#EF4444',
    accessory: 'horns',
    metalness: 0.72,
    roughness: 0.26,
    emissive: '#EA580C',
    tagline: 'Forged in the Foundry',
    bio: 'Clad in dark titanium forged above molten traps. Rolling boulders bounce off this legend’s confidence.',
    signatureTrait: 'Ember Horns',
  },
  {
    id: 'gold',
    name: 'Gold Crown',
    rarity: 'Epic',
    price: 2000,
    primary: '#F59E0B',
    secondary: '#FEF3C7',
    accent: '#FFFFFF',
    visor: '#0F172A',
    accessory: 'crown',
    metalness: 0.88,
    roughness: 0.16,
    emissive: '#B45309',
    tagline: 'Champion of the Course',
    bio: 'Wears brushed solid gold and leaves a trail of bragging rights on every single global leaderboard.',
    signatureTrait: 'Royal Skyway Crown',
  },
  {
    id: 'prism',
    name: 'Prism Phantom',
    rarity: 'Legendary',
    price: 3000,
    unlockHint: 'Survive 30s in Impossible Mode or buy for 3,000 coins',
    primary: '#8B5CF6',
    secondary: '#06B6D4',
    accent: '#F472B6',
    visor: '#FFFFFF',
    accessory: 'wings',
    metalness: 0.75,
    roughness: 0.14,
    emissive: '#6D28D9',
    tagline: 'Myth of Impossible Mode',
    bio: 'Only runners who defy Impossible Mode earn the shimmering cyber-wings of the Prism Phantom.',
    signatureTrait: 'Iridescent Aero Wings',
  },
];

export const GAME_MODES: {
  id: GameMode;
  title: string;
  tagline: string;
  accent: string;
  badgeText: string;
}[] = [
  {
    id: 'endless',
    title: 'Endless Survival',
    tagline: 'New surprise challenge every 30 seconds. How far can you run?',
    accent: '#FF5A36',
    badgeText: 'Classic',
  },
  {
    id: 'level',
    title: 'Level Challenge',
    tagline: '8 hand-tuned courses with finish gates and 3-star coin goals.',
    accent: '#0EA5E9',
    badgeText: '8 Stages',
  },
  {
    id: 'time_attack',
    title: 'Time Attack',
    tagline: '60-second turbo sprint. Hit boost pads and beat the clock!',
    accent: '#F59E0B',
    badgeText: '60s Sprint',
  },
  {
    id: 'impossible',
    title: 'Impossible Mode',
    tagline: 'Blazing speed, zero shields, relentless traps. Pure adrenaline.',
    accent: '#E11D48',
    badgeText: 'Extreme',
  },
  {
    id: 'daily',
    title: 'Daily Challenge',
    tagline: 'Same seeded track for everyone today. Bonus 150 coin prize!',
    accent: '#8B5CF6',
    badgeText: 'Daily Seed',
  },
];

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: 'Cloudline Warmup',
    biome: 'skyway',
    distance: 280,
    baseSpeed: 19,
    maxSpeed: 24,
    difficulty: 1,
    starCoins: [12, 22, 32],
    rewardCoins: 60,
  },
  {
    id: 2,
    name: 'Laser Boulevard',
    biome: 'candy',
    distance: 360,
    baseSpeed: 21,
    maxSpeed: 27,
    difficulty: 2,
    starCoins: [18, 30, 42],
    rewardCoins: 85,
  },
  {
    id: 3,
    name: 'Hammer Viaduct',
    biome: 'skyway',
    distance: 440,
    baseSpeed: 23,
    maxSpeed: 29,
    difficulty: 3,
    starCoins: [22, 36, 50],
    rewardCoins: 110,
  },
  {
    id: 4,
    name: 'Glacier Drop',
    biome: 'frost',
    distance: 520,
    baseSpeed: 24,
    maxSpeed: 31,
    difficulty: 4,
    starCoins: [26, 44, 60],
    rewardCoins: 140,
  },
  {
    id: 5,
    name: 'Foundry Gauntlet',
    biome: 'magma',
    distance: 620,
    baseSpeed: 26,
    maxSpeed: 34,
    difficulty: 5,
    starCoins: [32, 52, 72],
    rewardCoins: 180,
  },
  {
    id: 6,
    name: 'Neon Overdrive',
    biome: 'candy',
    distance: 740,
    baseSpeed: 28,
    maxSpeed: 37,
    difficulty: 6,
    starCoins: [38, 60, 84],
    rewardCoins: 230,
  },
  {
    id: 7,
    name: 'Avalanche Express',
    biome: 'frost',
    distance: 880,
    baseSpeed: 30,
    maxSpeed: 40,
    difficulty: 7,
    starCoins: [44, 70, 96],
    rewardCoins: 290,
  },
  {
    id: 8,
    name: 'Impossible Finale',
    biome: 'magma',
    distance: 1050,
    baseSpeed: 32,
    maxSpeed: 44,
    difficulty: 8,
    starCoins: [55, 85, 115],
    rewardCoins: 450,
  },
];

export interface BiomePalette {
  skyTop: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  deckA: string;
  deckB: string;
  rail: number;
  railEmissive: number;
  keyLight: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  accentProp: number;
  accentProp2: number;
  islandColor: number;
}

export const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  skyway: {
    skyTop: 0x4fc3f7,
    fog: 0x9be2ff,
    fogNear: 48,
    fogFar: 165,
    deckA: '#F8FAFC',
    deckB: '#E2E8F0',
    rail: 0xff5a36,
    railEmissive: 0x7c2d12,
    keyLight: 0xfff5e4,
    keyIntensity: 2.35,
    hemiSky: 0x9be2ff,
    hemiGround: 0x3b82f6,
    hemiIntensity: 1.15,
    accentProp: 0xffd166,
    accentProp2: 0x06b6d4,
    islandColor: 0x34d399,
  },
  candy: {
    skyTop: 0x3b1e6d,
    fog: 0x6b2f8c,
    fogNear: 44,
    fogFar: 155,
    deckA: '#2D1B4E',
    deckB: '#3D2468',
    rail: 0x22d3ee,
    railEmissive: 0x0891b2,
    keyLight: 0xffd6f9,
    keyIntensity: 2.1,
    hemiSky: 0xc084fc,
    hemiGround: 0xec4899,
    hemiIntensity: 1.25,
    accentProp: 0xf472b6,
    accentProp2: 0x22d3ee,
    islandColor: 0x581c87,
  },
  magma: {
    skyTop: 0x451a13,
    fog: 0x7c2d12,
    fogNear: 42,
    fogFar: 145,
    deckA: '#292524',
    deckB: '#3F3A36',
    rail: 0xf97316,
    railEmissive: 0xc2410c,
    keyLight: 0xffedd5,
    keyIntensity: 2.3,
    hemiSky: 0xfb923c,
    hemiGround: 0x1c1917,
    hemiIntensity: 1.05,
    accentProp: 0xef4444,
    accentProp2: 0xfacc15,
    islandColor: 0x44403c,
  },
  frost: {
    skyTop: 0x7dd3fc,
    fog: 0xcceeff,
    fogNear: 50,
    fogFar: 170,
    deckA: '#F0F9FF',
    deckB: '#CFE8FA',
    rail: 0x0ea5e9,
    railEmissive: 0x0369a1,
    keyLight: 0xffffff,
    keyIntensity: 2.25,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x0284c7,
    hemiIntensity: 1.3,
    accentProp: 0x38bdf8,
    accentProp2: 0xa5f3fc,
    islandColor: 0xbae6fd,
  },
};

export const CHALLENGE_EVENTS: ChallengeEvent[] = [
  {
    id: 'hammer_storm',
    name: 'Hammer Storm',
    subtitle: 'Swinging mallets ahead!',
    biome: 'skyway',
    accentColor: '#FF5A36',
  },
  {
    id: 'laser_gauntlet',
    name: 'Laser Gauntlet',
    subtitle: 'Slide low through the neon grid!',
    biome: 'candy',
    accentColor: '#22D3EE',
  },
  {
    id: 'meteor_roll',
    name: 'Boulder Rush',
    subtitle: 'Giant rolling spheres incoming!',
    biome: 'magma',
    accentColor: '#F97316',
  },
  {
    id: 'quake_falls',
    name: 'Falling Deck',
    subtitle: 'Cracked tiles drop fast — jump!',
    biome: 'frost',
    accentColor: '#38BDF8',
  },
  {
    id: 'speed_surge',
    name: 'Hyper Speed',
    subtitle: 'Boost pads engaged! Hold on!',
    biome: 'candy',
    accentColor: '#F472B6',
  },
  {
    id: 'gold_rush',
    name: 'Gold Rush',
    subtitle: 'Bonus coins and gems everywhere!',
    biome: 'skyway',
    accentColor: '#FACC15',
  },
  {
    id: 'crusher_zone',
    name: 'Moving Crushers',
    subtitle: 'Watch the sliding walls!',
    biome: 'magma',
    accentColor: '#EF4444',
  },
];

export const MISSION_POOL: MissionDef[] = [
  { id: 'm_coins_60', title: 'Collect 60 coins today', target: 60, reward: 90, metric: 'coins' },
  { id: 'm_coins_150', title: 'Collect 150 coins today', target: 150, reward: 180, metric: 'coins' },
  { id: 'm_dist_500', title: 'Run 500 total meters', target: 500, reward: 100, metric: 'distance' },
  { id: 'm_dist_1200', title: 'Run 1,200 total meters', target: 1200, reward: 190, metric: 'distance' },
  { id: 'm_near_5', title: 'Pull off 5 near misses', target: 5, reward: 120, metric: 'near_misses' },
  { id: 'm_jumps_25', title: 'Execute 25 jumps', target: 25, reward: 80, metric: 'jumps' },
  { id: 'm_slides_15', title: 'Slide 15 times under traps', target: 15, reward: 85, metric: 'slides' },
  { id: 'm_runs_4', title: 'Finish 4 runs in any mode', target: 4, reward: 95, metric: 'runs' },
  { id: 'm_score_2500', title: 'Score 2,500 in one run', target: 2500, reward: 150, metric: 'score' },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_run',
    title: 'First Leap',
    description: 'Complete your very first run.',
    reward: 50,
    metric: 'total_runs',
    target: 1,
  },
  {
    id: 'runner_10',
    title: 'One More Try',
    description: 'Play 10 runs.',
    reward: 120,
    metric: 'total_runs',
    target: 10,
  },
  {
    id: 'coin_hoarder_500',
    title: 'Pocket Full of Gold',
    description: 'Collect 500 total coins.',
    reward: 150,
    metric: 'total_coins',
    target: 500,
  },
  {
    id: 'coin_hoarder_2500',
    title: 'Arcade Tycoon',
    description: 'Collect 2,500 total coins.',
    reward: 350,
    metric: 'total_coins',
    target: 2500,
  },
  {
    id: 'dist_500',
    title: 'Sky Sprinter',
    description: 'Reach 500m in a single run.',
    reward: 150,
    metric: 'best_distance',
    target: 500,
  },
  {
    id: 'dist_1000',
    title: 'Unstoppable',
    description: 'Reach 1,000m in a single run.',
    reward: 300,
    metric: 'best_distance',
    target: 1000,
  },
  {
    id: 'score_5000',
    title: 'High Roller',
    description: 'Score 5,000 points in Endless mode.',
    reward: 220,
    metric: 'best_endless',
    target: 5000,
  },
  {
    id: 'near_miss_20',
    title: 'Daredevil',
    description: 'Land 20 lifetime near misses.',
    reward: 180,
    metric: 'total_near_misses',
    target: 20,
  },
  {
    id: 'combo_10',
    title: 'Flow State',
    description: 'Reach a 10x combo multiplier.',
    reward: 200,
    metric: 'combo_10',
    target: 10,
  },
  {
    id: 'levels_4',
    title: 'Stage Crusher',
    description: 'Clear 4 Level Challenge courses.',
    reward: 250,
    metric: 'levels_cleared',
    target: 4,
  },
  {
    id: 'time_survive',
    title: 'Beat the Clock',
    description: 'Survive all 60 seconds in Time Attack.',
    reward: 250,
    metric: 'time_attack_survive',
    target: 1,
  },
  {
    id: 'impossible_30',
    title: 'Impossible Legend',
    description: 'Survive 30s in Impossible Mode to unlock Prism Phantom.',
    reward: 400,
    metric: 'impossible_30s',
    target: 30,
    unlockSkin: 'prism',
  },
];

export const DEATH_LABELS: Record<string, string> = {
  ragdoll_spin: 'Launched into Orbit!',
  pancake: 'Flattened Like a Pancake!',
  sky_launch: 'Team Skyway Blasted Off!',
  void_plunge: 'Forgot How to Fly!',
  confetti_pop: 'Exploded into Confetti!',
};

export function getTodayUtcKey(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSkinById(id: string): CharacterSkin {
  return CHARACTER_SKINS.find((s) => s.id === id) ?? CHARACTER_SKINS[0];
}
