import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Coins,
  Globe,
  Home,
  Palette,
  Play,
  RotateCcw,
  Settings,
  Share2,
  Star,
  Target,
  Trophy,
  Upload,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { gameAudio } from './game/audio';
import {
  ACHIEVEMENTS,
  CHARACTER_SKINS,
  GAME_MODES,
  LEVELS,
} from './game/constants';
import { RunnerGameEngine } from './game/engine';
import {
  signInWithGoogle,
  submitLeaderboardScore,
  subscribeAuth,
  syncPlayerCloudSummary,
  testConnection,
} from './game/firebase';
import {
  applyRunToProgress,
  getAchievementMetricValue,
  loadProgress,
  resetProgress,
  saveProgress,
} from './game/storage';
import type {
  GameMode,
  GameSettings,
  LiveHudState,
  ModalType,
  PlayerProgress,
  RunSummary,
  ScreenState,
  SkinId,
} from './game/types';

const INITIAL_HUD: LiveHudState = {
  score: 0,
  distance: 0,
  targetDistance: 0,
  timeLeft: 60,
  elapsed: 0,
  coins: 0,
  gems: 0,
  combo: 1,
  speedKmh: 62,
  lives: 3,
  maxLives: 3,
  shieldActive: false,
  startInvulnTimeLeft: 0,
  boostTimeLeft: 0,
  magnetTimeLeft: 0,
  coinStreak: 0,
  coinMultiplier: 1,
  challengeTitle: 'Endless Survival',
  challengeSubtitle: 'New challenge every 30 seconds!',
  challengeColor: '#2DD4BF',
  challengeCountdown: 30,
  floatingCallout: '',
  floatingCalloutColor: '#FACC15',
  floatingCalloutId: 0,
  biome: 'skyway',
  isWarningFlash: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerGameEngine | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [screen, setScreen] = useState<ScreenState>('menu');
  const [selectedMode, setSelectedMode] = useState<GameMode>('endless');
  const [selectedLevelId, setSelectedLevelId] = useState<number>(1);
  const [activeModal, setActiveModal] = useState<ModalType>('none');
  const [hud, setHud] = useState<LiveHudState>(INITIAL_HUD);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [scoreSubmitted, setScoreSubmitted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
  }, []);

  const showTouchControls =
    progress.settings.touchControls === 'on' ||
    (progress.settings.touchControls === 'auto' && isTouchDevice);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  // Keep refs fresh for callbacks created inside mount-only engine effect
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const userRef = useRef(user);
  userRef.current = user;

  // Test Firestore connection & subscribe to Firebase Auth
  useEffect(() => {
    testConnection();
    const unsub = subscribeAuth((u) => setUser(u));
    return unsub;
  }, []);

  // Sync audio settings whenever settings change
  useEffect(() => {
    gameAudio.setSettings(
      progress.settings.musicVolume,
      progress.settings.sfxVolume,
      progress.settings.muted
    );
  }, [progress.settings.musicVolume, progress.settings.sfxVolume, progress.settings.muted]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new RunnerGameEngine(
      mountRef.current,
      progressRef.current.equippedSkin,
      progressRef.current.settings.quality,
      {
        onHudUpdate: (nextHud) => setHud(nextHud),
        onContextLost: () => setContextLost(true),
        onContextRestored: () => setContextLost(false),
        onRunFinished: (runSummary, runStats) => {
          const { next, isNewBest, newlyUnlockedSkins } = applyRunToProgress(
            progressRef.current,
            runSummary,
            runStats
          );
          setProgress(next);
          setSummary({ ...runSummary, isNewBest });
          setScoreSubmitted(false);
          setScreen(runSummary.isVictory ? 'victory' : 'gameover');

          if (newlyUnlockedSkins.length > 0) {
            showToast('New rare skin unlocked: Prism Phantom!');
          }

          if (userRef.current) {
            syncPlayerCloudSummary(next).catch(() => {});
          }
        },
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Toggle 3D showcase orbit camera when opening/closing Skins or Hero modal
  useEffect(() => {
    engineRef.current?.setShowcaseMode(
      (activeModal === 'skins' || activeModal === 'hero') && screen === 'menu'
    );
  }, [activeModal, screen]);

  // Start / Pause / Resume / Menu helpers
  const startGame = useCallback((mode: GameMode, levelId?: number) => {
    const lvl = levelId ?? selectedLevelId;
    setSelectedMode(mode);
    if (levelId) setSelectedLevelId(levelId);
    setActiveModal('none');
    setSummary(null);
    setScoreSubmitted(false);
    setScreen('playing');
    gameAudio.playClick();
    engineRef.current?.startGame(mode, lvl);
  }, [selectedLevelId]);

  const handlePause = useCallback(() => {
    engineRef.current?.pause();
    setScreen('paused');
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
    setScreen('playing');
  }, []);

  const handleReturnMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
    setScreen('menu');
    setSummary(null);
    setActiveModal('none');
    gameAudio.playClick();
  }, []);

  // Keyboard Controls: WASD, Arrow Keys, Spacebar, P/Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      if (
        ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)
      ) {
        e.preventDefault();
      }

      if (key === 'escape' || key === 'p') {
        if (activeModal !== 'none') {
          setActiveModal('none');
          return;
        }
        if (screen === 'playing') handlePause();
        else if (screen === 'paused') handleResume();
        return;
      }

      if (screen !== 'playing') {
        if ((key === ' ' || key === 'enter') && (screen === 'gameover' || screen === 'victory')) {
          startGame(selectedMode, selectedLevelId);
        }
        return;
      }

      if (key === 'a' || key === 'arrowleft') engineRef.current?.moveLeft();
      else if (key === 'd' || key === 'arrowright') engineRef.current?.moveRight();
      else if (key === 'w' || key === 'arrowup' || key === ' ') engineRef.current?.jump();
      else if (key === 's' || key === 'arrowdown') engineRef.current?.slide();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, activeModal, selectedMode, selectedLevelId, handlePause, handleResume, startGame]);

  // Mobile Swipe Gestures on canvas wrapper
  const handleTouchStart = (e: React.TouchEvent) => {
    if (screen !== 'playing') return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (screen !== 'playing' || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) engineRef.current?.moveLeft();
      else engineRef.current?.moveRight();
    } else {
      if (dy < 0) engineRef.current?.jump();
      else engineRef.current?.slide();
    }
  };

  // Progression actions
  const handleEquipSkin = (skinId: SkinId) => {
    if (!progress.unlockedSkins.includes(skinId)) return;
    const next = { ...progress, equippedSkin: skinId };
    setProgress(next);
    saveProgress(next);
    engineRef.current?.setSkin(skinId);
    gameAudio.playClick();
  };

  const handleBuySkin = (skinId: SkinId) => {
    const skin = CHARACTER_SKINS.find((s) => s.id === skinId);
    if (!skin || progress.unlockedSkins.includes(skinId) || progress.coins < skin.price) return;
    const next: PlayerProgress = {
      ...progress,
      coins: progress.coins - skin.price,
      unlockedSkins: [...progress.unlockedSkins, skinId],
      equippedSkin: skinId,
    };
    setProgress(next);
    saveProgress(next);
    engineRef.current?.setSkin(skinId);
    gameAudio.playGem();
    showToast(`Unlocked ${skin.name}!`);
  };

  const handleClaimMission = (missionId: string) => {
    const mission = progress.dailyMissions.find((m) => m.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) return;
    const next: PlayerProgress = {
      ...progress,
      coins: progress.coins + mission.reward,
      totalCoinsEarned: progress.totalCoinsEarned + mission.reward,
      dailyMissions: progress.dailyMissions.map((m) =>
        m.id === missionId ? { ...m, claimed: true } : m
      ),
    };
    setProgress(next);
    saveProgress(next);
    gameAudio.playVictory();
    showToast(`+${mission.reward} coins claimed!`);
  };

  const handleClaimAchievement = (achievementId: string) => {
    const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
    if (!def || progress.claimedAchievements.includes(achievementId)) return;
    if (getAchievementMetricValue(progress, def.metric) < def.target) return;
    const unlockedSkins = [...progress.unlockedSkins];
    if (def.unlockSkin && !unlockedSkins.includes(def.unlockSkin)) {
      unlockedSkins.push(def.unlockSkin);
    }
    const next: PlayerProgress = {
      ...progress,
      coins: progress.coins + def.reward,
      totalCoinsEarned: progress.totalCoinsEarned + def.reward,
      claimedAchievements: [...progress.claimedAchievements, achievementId],
      unlockedSkins,
    };
    setProgress(next);
    saveProgress(next);
    gameAudio.playVictory();
    showToast(`Achievement claimed: +${def.reward} coins!`);
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    const next: PlayerProgress = {
      ...progress,
      settings: { ...progress.settings, ...patch },
    };
    setProgress(next);
    saveProgress(next);
    if (patch.quality) {
      engineRef.current?.setQuality(patch.quality);
    }
  };

  const handleUpdateNickname = (nickname: string) => {
    const next = { ...progress, nickname };
    setProgress(next);
    saveProgress(next);
    showToast(`Nickname saved as ${nickname}`);
  };

  const handleResetProgress = () => {
    const fresh = resetProgress();
    setProgress(fresh);
    engineRef.current?.setSkin(fresh.equippedSkin);
    showToast('Local progress reset.');
  };

  const handleShareScore = async () => {
    if (!summary) return;
    const modeLabel = GAME_MODES.find((m) => m.id === summary.mode)?.title ?? summary.mode;
    const text = `I just scored ${summary.score.toLocaleString()} pts (${summary.distance}m) in Skyline Sprint (${modeLabel})! Can you beat me?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Skyline Sprint', text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Score copied! Paste it to challenge friends.');
      } else {
        showToast(text);
      }
    } catch {
      showToast('Share cancelled.');
    }
  };

  const handleSubmitGlobalScore = async () => {
    if (!summary || submittingScore || scoreSubmitted) return;
    setSubmittingScore(true);
    try {
      let currentUser = user;
      if (!currentUser) {
        currentUser = await signInWithGoogle();
        setUser(currentUser);
      }
      await submitLeaderboardScore({
        displayName: progress.nickname,
        mode: summary.mode,
        score: summary.score,
        distance: summary.distance,
        coins: summary.coins,
        skinId: progress.equippedSkin,
      });
      setScoreSubmitted(true);
      showToast('Posted to Global Leaderboard!');
    } catch {
      showToast('Could not submit score. Check sign-in and try again.');
    } finally {
      setSubmittingScore(false);
    }
  };

  const claimableMissionsCount = progress.dailyMissions.filter(
    (m) => !m.claimed && m.progress >= m.target
  ).length;
  const claimableAchievementsCount = ACHIEVEMENTS.filter(
    (a) =>
      !progress.claimedAchievements.includes(a.id) &&
      getAchievementMetricValue(progress, a.metric) >= a.target
  ).length;

  const activeModeMeta = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-gradient-to-b from-[#312E81] via-[#BE185D] to-[#FB923C]"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm bg-slate-900 border border-white/15 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-xl font-extrabold text-amber-400">
              Graphics Context Paused
            </h2>
            <p className="text-sm text-slate-300">
              Your browser reset the 3D view. Reload to jump back in.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      )}

      {/* MAIN MENU */}
      {screen === 'menu' && (
        <div className="fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 pointer-events-auto">
            <div className="flex items-center gap-3 bg-slate-950/70 border border-white/15 rounded-xl px-3.5 py-2">
              <Coins className="w-5 h-5 text-amber-400 shrink-0" />
              <span className="font-display font-extrabold text-white tabular-nums">
                {progress.coins.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-slate-500">|</span>
              <span className="text-xs font-bold text-slate-200 truncate max-w-[120px]">
                {progress.nickname}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton compact />
              <button
                onClick={() => handleUpdateSettings({ muted: !progress.settings.muted })}
                aria-label="Toggle sound"
                className="w-11 h-11 rounded-xl bg-slate-950/70 hover:bg-slate-900 border border-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                {progress.settings.muted ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
              <button
                onClick={() => setActiveModal('settings')}
                aria-label="Open settings"
                className="w-11 h-11 rounded-xl bg-slate-950/70 hover:bg-slate-900 border border-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Hero Title + Primary Play CTA (hides when inspecting Hero/Skins so character shines!) */}
          {activeModal !== 'skins' && activeModal !== 'hero' && (
            <div className="flex flex-col items-center text-center gap-5 my-auto pointer-events-auto">
              <div>
                <h1 className="font-display text-5xl sm:text-7xl font-extrabold tracking-tight text-white arcade-text-shadow leading-[0.95]">
                  SKYLINE SPRINT
                </h1>
                <div className="font-display text-lg sm:text-2xl font-extrabold text-teal-300 arcade-text-shadow mt-2 tracking-wide">
                  SOLAR RUNNER
                </div>
              </div>

              <div className="flex flex-col items-center gap-2.5">
                <button
                  onClick={() => startGame(selectedMode, selectedLevelId)}
                  className="px-10 py-4 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-teal-400 hover:from-amber-200 hover:to-teal-300 text-slate-950 font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-3 arcade-btn-shadow cursor-pointer transition-colors"
                >
                  <Play className="w-7 h-7 fill-current" />
                  PLAY NOW
                </button>
                <button
                  onClick={() => setActiveModal('modes')}
                  className="px-4 py-1.5 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-xs font-bold text-white cursor-pointer"
                >
                  Mode: <span style={{ color: activeModeMeta.accent }}>{activeModeMeta.title}</span>
                  {' · '}Best {(progress.personalBests[selectedMode] ?? 0).toLocaleString()}
                </button>
              </div>
            </div>
          )}

          {/* Bottom Navigation Bar */}
          <div className="flex justify-center pointer-events-auto">
            <div className="flex flex-wrap items-center justify-center gap-2 bg-slate-950/75 border border-white/15 rounded-2xl p-2">
              <MenuNavBtn
                icon={<Trophy className="w-4 h-4 text-amber-400" />}
                label="Modes"
                onClick={() => setActiveModal('modes')}
              />
              <MenuNavBtn
                icon={<UserIcon className="w-4 h-4 text-orange-400" />}
                label="Hero"
                onClick={() => setActiveModal('hero')}
              />
              <MenuNavBtn
                icon={<Palette className="w-4 h-4 text-pink-400" />}
                label="Skins"
                onClick={() => setActiveModal('skins')}
              />
              <MenuNavBtn
                icon={<Globe className="w-4 h-4 text-cyan-400" />}
                label="Leaderboard"
                onClick={() => setActiveModal('leaderboard')}
              />
              <MenuNavBtn
                icon={<Target className="w-4 h-4 text-emerald-400" />}
                label={claimableMissionsCount > 0 ? `Missions (${claimableMissionsCount})` : 'Missions'}
                highlight={claimableMissionsCount > 0}
                onClick={() => setActiveModal('missions')}
              />
              <MenuNavBtn
                icon={<Award className="w-4 h-4 text-violet-400" />}
                label={
                  claimableAchievementsCount > 0
                    ? `Awards (${claimableAchievementsCount})`
                    : 'Awards'
                }
                highlight={claimableAchievementsCount > 0}
                onClick={() => setActiveModal('achievements')}
              />
            </div>
          </div>
        </div>
      )}

      {/* LIVE GAMEPLAY HUD */}
      {screen === 'playing' && (
        <GameHud
          hud={hud}
          mode={selectedMode}
          muted={progress.settings.muted}
          showTouchControls={showTouchControls}
          onPause={handlePause}
          onToggleMute={() => handleUpdateSettings({ muted: !progress.settings.muted })}
          onLeft={() => engineRef.current?.moveLeft()}
          onRight={() => engineRef.current?.moveRight()}
          onJump={() => engineRef.current?.jump()}
          onSlide={() => engineRef.current?.slide()}
        />
      )}

      {/* PAUSE MENU */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 bg-[#1E1B4B]/55 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#1E1B4B] border border-white/15 rounded-2xl p-6 text-center space-y-4">
            <h2 className="font-display text-3xl font-extrabold text-white">Paused</h2>
            <p className="text-xs text-indigo-200 tabular-nums">
              {hud.score.toLocaleString()} pts · {hud.distance}m · {hud.coins} coins
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={handleResume}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-extrabold cursor-pointer"
              >
                Resume
              </button>
              <button
                onClick={() => startGame(selectedMode, selectedLevelId)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Run
              </button>
              <button
                onClick={() => setActiveModal('settings')}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Settings
              </button>
              <button
                onClick={handleReturnMenu}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER / VICTORY SCREEN */}
      {(screen === 'gameover' || screen === 'victory') && summary && (
        <div className="fixed inset-0 z-30 bg-[#1E1B4B]/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#1E1B4B] border border-white/15 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <div>
              <div
                className={`text-xs font-extrabold ${
                  summary.isVictory ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {summary.isVictory ? 'COURSE CLEARED' : summary.deathReason ?? 'WIPEOUT!'}
              </div>
              <h2 className="font-display text-4xl font-extrabold text-white mt-1">
                {summary.isVictory ? 'VICTORY!' : 'TRY AGAIN!'}
              </h2>
              {summary.isNewBest && (
                <div className="text-xs font-extrabold text-amber-300 mt-1">
                  New Personal Best!
                </div>
              )}
            </div>

            {summary.starsEarned && (
              <div className="flex justify-center gap-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-8 h-8 ${
                      s <= summary.starsEarned!
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Stats grid */}
            <div className="grid grid-cols-2 gap-2.5 text-left">
              <StatCell label="Score" value={summary.score.toLocaleString()} accent />
              <StatCell
                label="Best"
                value={(progress.personalBests[summary.mode] ?? 0).toLocaleString()}
              />
              <StatCell label="Distance" value={`${summary.distance}m`} />
              <StatCell
                label="Coins Earned"
                value={`+${summary.coins + summary.bonusCoinsEarned}`}
              />
              <StatCell label="Max Combo" value={`${summary.maxCombo}x`} />
              <StatCell label="Near Misses" value={String(summary.nearMisses)} />
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2.5 pt-1">
              {summary.isVictory &&
              summary.mode === 'level' &&
              summary.levelId &&
              summary.levelId < LEVELS.length ? (
                <button
                  onClick={() => startGame('level', summary.levelId! + 1)}
                  className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xl font-extrabold flex items-center justify-center gap-2 arcade-btn-shadow cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Next Stage
                </button>
              ) : (
                <button
                  onClick={() => startGame(summary.mode, summary.levelId)}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-b from-amber-300 to-teal-400 hover:from-amber-200 hover:to-teal-300 text-slate-950 font-display text-xl font-extrabold flex items-center justify-center gap-2 arcade-btn-shadow cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                  Replay Now
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleSubmitGlobalScore}
                  disabled={submittingScore || scoreSubmitted}
                  className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                    scoreSubmitted
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  {scoreSubmitted
                    ? 'Posted!'
                    : submittingScore
                      ? 'Posting...'
                      : 'Post Score'}
                </button>
                <button
                  onClick={handleShareScore}
                  className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setActiveModal('leaderboard')}
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Leaderboard
                </button>
                <button
                  onClick={handleReturnMenu}
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      <GameModals
        activeModal={activeModal}
        progress={progress}
        selectedMode={selectedMode}
        selectedLevelId={selectedLevelId}
        user={user}
        onClose={() => setActiveModal('none')}
        onOpenSkins={() => setActiveModal('skins')}
        onSelectMode={(mode, lvl) => {
          setSelectedMode(mode);
          if (lvl) setSelectedLevelId(lvl);
        }}
        onStartMode={startGame}
        onEquipSkin={handleEquipSkin}
        onBuySkin={handleBuySkin}
        onClaimMission={handleClaimMission}
        onClaimAchievement={handleClaimAchievement}
        onUpdateSettings={handleUpdateSettings}
        onUpdateNickname={handleUpdateNickname}
        onResetProgress={handleResetProgress}
        onToast={showToast}
      />

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-950 border border-amber-400/60 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

function MenuNavBtn({
  icon,
  label,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  highlight?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
        highlight
          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
          : 'bg-slate-800/90 hover:bg-slate-700 text-white border border-white/10'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function StatCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="bg-slate-900/90 border border-white/10 rounded-xl px-3.5 py-2.5">
      <div className="text-[11px] font-semibold text-slate-400">{label}</div>
      <div
        className={`font-display text-xl font-extrabold tabular-nums ${
          accent ? 'text-amber-400' : 'text-white'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
