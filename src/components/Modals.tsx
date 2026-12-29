import { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ACHIEVEMENTS,
  CHARACTER_SKINS,
  GAME_MODES,
  getSkinById,
  getTodayUtcKey,
  LEVELS,
} from '../game/constants';
import {
  fetchLeaderboard,
  signInWithGoogle,
  signOutUser,
} from '../game/firebase';
import { getAchievementMetricValue, sanitizeNickname } from '../game/storage';
import type {
  GameMode,
  GameSettings,
  LeaderboardEntry,
  ModalType,
  PlayerProgress,
  SkinId,
} from '../game/types';

interface ModalWrapperProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  compactRight?: boolean;
}

function ModalShell({ title, subtitle, onClose, children, compactRight }: ModalWrapperProps) {
  return (
    <div
      className={`fixed inset-0 z-40 flex items-center p-3 sm:p-6 ${
        compactRight
          ? 'justify-end pointer-events-none'
          : 'justify-center bg-slate-950/70'
      }`}
    >
      <div
        className={`pointer-events-auto bg-[#131D31]/95 border border-white/15 rounded-2xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden ${
          compactRight ? 'w-full max-w-md' : 'w-full max-w-3xl'
        }`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
              {title}
            </h2>
            {subtitle && <p className="text-xs sm:text-sm text-slate-300 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto thin-scroll flex-1">{children}</div>
      </div>
    </div>
  );
}

interface ModalsProps {
  activeModal: ModalType;
  progress: PlayerProgress;
  selectedMode: GameMode;
  selectedLevelId: number;
  user: User | null;
  onClose: () => void;
  onOpenSkins: () => void;
  onSelectMode: (mode: GameMode, levelId?: number) => void;
  onStartMode: (mode: GameMode, levelId?: number) => void;
  onEquipSkin: (skinId: SkinId) => void;
  onBuySkin: (skinId: SkinId) => void;
  onClaimMission: (missionId: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUpdateNickname: (nickname: string) => void;
  onResetProgress: () => void;
  onToast: (msg: string) => void;
}

export function GameModals({
  activeModal,
  progress,
  selectedMode,
  selectedLevelId,
  user,
  onClose,
  onOpenSkins,
  onSelectMode,
  onStartMode,
  onEquipSkin,
  onBuySkin,
  onClaimMission,
  onClaimAchievement,
  onUpdateSettings,
  onUpdateNickname,
  onResetProgress,
  onToast,
}: ModalsProps) {
  if (activeModal === 'none') return null;

  if (activeModal === 'modes') {
    return (
      <ModalShell
        title="Game Modes & Stages"
        subtitle="Pick a challenge and press Play to jump right in."
        onClose={onClose}
      >
        <div className="grid sm:grid-cols-2 gap-3 mb-6">
          {GAME_MODES.map((m) => {
            const active = selectedMode === m.id;
            const best = progress.personalBests[m.id] ?? 0;
            return (
              <div
                key={m.id}
                onClick={() => onSelectMode(m.id)}
                className={`rounded-xl p-4 border cursor-pointer transition-colors flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-slate-800/95 border-amber-400'
                    : 'bg-slate-900/80 border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span style={{ color: m.accent }}>{m.badgeText}</span>
                    <span className="text-slate-300 tabular-nums">
                      Best {best.toLocaleString()}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-white mt-1">
                    {m.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{m.tagline}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {m.id === 'daily' ? `Seed ${getTodayUtcKey()}` : active ? 'Selected' : 'Click to select'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartMode(m.id, m.id === 'level' ? selectedLevelId : undefined);
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: m.accent }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* 8 Hand-Crafted Level Challenge Stages */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-extrabold text-white">
              Level Challenge Stages
            </h3>
            <span className="text-xs text-slate-300 tabular-nums">
              {Object.values(progress.levelStars).reduce((a, b) => a + b, 0)} / {LEVELS.length * 3} Stars
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {LEVELS.map((lvl, idx) => {
              const unlocked = idx === 0 || (progress.levelStars[lvl.id - 1] ?? 0) > 0;
              const stars = progress.levelStars[lvl.id] ?? 0;
              return (
                <button
                  key={lvl.id}
                  disabled={!unlocked}
                  onClick={() => onStartMode('level', lvl.id)}
                  className={`rounded-xl p-3 border text-left transition-colors ${
                    unlocked
                      ? 'bg-slate-900/90 border-white/15 hover:border-cyan-400 cursor-pointer'
                      : 'bg-slate-900/40 border-white/5 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-cyan-300">Stage {lvl.id}</span>
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                  </div>
                  <div className="font-bold text-sm text-white truncate mt-1">{lvl.name}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {lvl.distance}m · +{lvl.rewardCoins} coins
                  </div>
                  <div className="flex items-center gap-0.5 mt-2">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </ModalShell>
    );
  }

  if (activeModal === 'skins') {
    return (
      <ModalShell
        title="Character Skins"
        subtitle={`Preview rotates live on the left · ${progress.coins.toLocaleString()} coins`}
        onClose={onClose}
        compactRight
      >
        <div className="space-y-2.5">
          {CHARACTER_SKINS.map((skin) => {
            const unlocked = progress.unlockedSkins.includes(skin.id);
            const equipped = progress.equippedSkin === skin.id;
            const canAfford = progress.coins >= skin.price;
            return (
              <div
                key={skin.id}
                onClick={() => unlocked && onEquipSkin(skin.id)}
                className={`rounded-xl p-3 border flex items-center gap-3 transition-colors ${
                  equipped
                    ? 'bg-slate-800 border-amber-400'
                    : unlocked
                      ? 'bg-slate-900/90 border-white/10 hover:border-white/30 cursor-pointer'
                      : 'bg-slate-900/70 border-white/10'
                }`}
              >
                <div
                  className="w-12 h-12 rounded-xl border border-white/20 shrink-0 flex items-center justify-center font-display font-extrabold text-white text-sm"
                  style={{
                    background: `linear-gradient(135deg, ${skin.primary}, ${skin.accent})`,
                  }}
                >
                  {skin.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="font-semibold">{skin.rarity}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{skin.accessory.replace('_', ' ')}</span>
                  </div>
                  <div className="font-display font-bold text-white truncate">{skin.name}</div>
                  <div className="text-[11px] text-slate-300 truncate mt-0.5">{skin.tagline}</div>
                  {!unlocked && skin.unlockHint && (
                    <div className="text-[11px] text-amber-300 leading-tight mt-0.5">
                      {skin.unlockHint}
                    </div>
                  )}
                </div>
                <div className="shrink-0">
                  {equipped ? (
                    <span className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      Active
                    </span>
                  ) : unlocked ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEquipSkin(skin.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                    >
                      Equip
                    </button>
                  ) : (
                    <button
                      disabled={!canAfford}
                      onClick={(e) => {
                        e.stopPropagation();
                        onBuySkin(skin.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-extrabold text-xs flex items-center gap-1 tabular-nums ${
                        canAfford
                          ? 'bg-orange-500 hover:bg-orange-400 text-white cursor-pointer'
                          : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5 text-amber-300" />
                      {skin.price.toLocaleString()}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  if (activeModal === 'hero') {
    const hero = getSkinById(progress.equippedSkin);
    const bestScore = Math.max(...Object.values(progress.personalBests), 0);
    return (
      <ModalShell
        title="Meet Your Hero"
        subtitle="Say hi! Your runner waves live on the left."
        onClose={onClose}
        compactRight
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-16 h-16 rounded-2xl border-2 border-white/25 shrink-0 flex items-center justify-center font-display font-extrabold text-white text-xl shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${hero.primary}, ${hero.accent})`,
              }}
            >
              {hero.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-300">{hero.rarity} Runner</div>
              <h3 className="font-display text-2xl font-extrabold text-white truncate">
                {hero.name}
              </h3>
              <p className="text-xs font-semibold text-cyan-300 mt-0.5">{hero.tagline}</p>
            </div>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed bg-slate-900/75 border border-white/10 rounded-xl p-3.5">
            {hero.bio}
          </p>

          <div className="bg-slate-900/75 border border-white/10 rounded-xl p-3.5 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-bold text-slate-400">Signature Trait</div>
              <div className="text-sm font-bold text-white">{hero.signatureTrait}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-400">Top Score</div>
              <div className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                {bestScore.toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-900/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-400">Coin Bank</div>
              <div className="font-display text-lg font-extrabold text-white tabular-nums flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                {progress.coins.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              onClick={() => onStartMode(selectedMode, selectedLevelId)}
              className="w-full py-3 rounded-xl bg-gradient-to-b from-orange-400 to-orange-600 hover:from-orange-300 hover:to-orange-500 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2 arcade-btn-shadow cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              Play as {hero.name}
            </button>
            <button
              onClick={onOpenSkins}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Palette className="w-4 h-4 text-pink-400" />
              Switch Skin ({progress.unlockedSkins.length}/{CHARACTER_SKINS.length})
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  if (activeModal === 'leaderboard') {
    return (
      <LeaderboardModal
        progress={progress}
        user={user}
        initialMode={selectedMode === 'level' ? 'endless' : selectedMode}
        onClose={onClose}
        onToast={onToast}
      />
    );
  }

  if (activeModal === 'missions') {
    return (
      <ModalShell
        title="Daily Missions"
        subtitle={`Fresh quests every day (${progress.dailyKey})`}
        onClose={onClose}
      >
        <div className="space-y-3">
          {progress.dailyMissions.map((m) => {
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            const done = m.progress >= m.target;
            return (
              <div
                key={m.id}
                className="bg-slate-900/90 border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-white">{m.title}</div>
                  <div className="mt-2 h-2.5 w-full bg-slate-800 rounded-md overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        done ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-300 tabular-nums">
                    {m.progress.toLocaleString()} / {m.target.toLocaleString()} · Reward {m.reward} coins
                  </div>
                </div>
                <button
                  disabled={!done || m.claimed}
                  onClick={() => onClaimMission(m.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 ${
                    m.claimed
                      ? 'bg-slate-800 text-slate-400 cursor-default'
                      : done
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {m.claimed ? 'Claimed' : done ? `Claim +${m.reward}` : `${pct}%`}
                </button>
              </div>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  if (activeModal === 'achievements') {
    return (
      <ModalShell
        title="Achievements"
        subtitle={`${progress.claimedAchievements.length} of ${ACHIEVEMENTS.length} claimed`}
        onClose={onClose}
      >
        <div className="grid sm:grid-cols-2 gap-3">
          {ACHIEVEMENTS.map((a) => {
            const val = getAchievementMetricValue(progress, a.metric);
            const pct = Math.min(100, Math.round((val / a.target) * 100));
            const done = val >= a.target;
            const claimed = progress.claimedAchievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                  claimed
                    ? 'bg-slate-900/60 border-emerald-500/35'
                    : done
                      ? 'bg-slate-800 border-amber-400'
                      : 'bg-slate-900/90 border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-white">{a.title}</h3>
                    <span className="text-xs font-bold text-amber-300 tabular-nums">
                      +{a.reward}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{a.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="h-2 bg-slate-800 rounded-md overflow-hidden">
                      <div
                        className={`h-full ${done ? 'bg-emerald-400' : 'bg-cyan-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      {Math.min(val, a.target).toLocaleString()} / {a.target.toLocaleString()}
                    </div>
                  </div>
                  <button
                    disabled={!done || claimed}
                    onClick={() => onClaimAchievement(a.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold shrink-0 ${
                      claimed
                        ? 'bg-slate-800 text-emerald-400'
                        : done
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {claimed ? 'Done' : done ? 'Claim' : 'Locked'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  return (
    <SettingsModal
      progress={progress}
      onClose={onClose}
      onUpdateSettings={onUpdateSettings}
      onUpdateNickname={onUpdateNickname}
      onResetProgress={onResetProgress}
    />
  );
}

function LeaderboardModal({
  progress,
  user,
  initialMode,
  onClose,
  onToast,
}: {
  progress: PlayerProgress;
  user: User | null;
  initialMode: GameMode;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const tabs: { id: GameMode; label: string }[] = [
    { id: 'endless', label: 'Endless' },
    { id: 'impossible', label: 'Impossible' },
    { id: 'time_attack', label: 'Time Attack' },
    { id: 'daily', label: 'Daily' },
  ];
  const [tab, setTab] = useState<GameMode>(initialMode);
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchLeaderboard(tab, 25)
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setError('Could not load global scores right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const handleAuth = async () => {
    try {
      if (user) {
        await signOutUser();
        onToast('Signed out.');
      } else {
        await signInWithGoogle();
        onToast('Signed in! You can now post scores globally.');
      }
    } catch {
      onToast('Sign-in was cancelled or blocked.');
    }
  };

  return (
    <ModalShell
      title="Global Leaderboard"
      subtitle="Live server-backed scores across all players"
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-xl border border-white/10">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          onClick={handleAuth}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          {user ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
          {user ? 'Sign Out' : 'Sign in to Post'}
        </button>
      </div>

      {/* Player's personal best strip */}
      <div className="mb-4 bg-slate-900/90 border border-amber-400/40 rounded-xl px-4 py-3 flex items-center justify-between text-sm">
        <div className="flex items-center gap-2 font-bold text-amber-300">
          <Trophy className="w-4 h-4" />
          <span>Your Best ({progress.nickname})</span>
        </div>
        <div className="font-display font-extrabold text-white tabular-nums">
          {(progress.personalBests[tab] ?? 0).toLocaleString()} pts
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-300">Loading global rankings...</div>
      ) : error ? (
        <div className="py-10 text-center text-sm text-rose-300">{error}</div>
      ) : rows.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <Globe className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-bold text-white">No scores posted yet for this mode.</div>
          <p className="text-xs text-slate-400">
            Finish a run and submit your score to claim the #1 spot!
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden bg-slate-900/60">
          {rows.map((r, i) => {
            const skin = getSkinById(r.skinId);
            const isMe = user && r.playerId === user.uid;
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${
                  isMe ? 'bg-amber-400/10' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 font-display font-extrabold tabular-nums text-center ${
                      i === 0
                        ? 'text-amber-400'
                        : i === 1
                          ? 'text-slate-200'
                          : i === 2
                            ? 'text-orange-400'
                            : 'text-slate-400'
                    }`}
                  >
                    #{i + 1}
                  </span>
                  <div
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                    style={{ backgroundColor: skin.primary }}
                  />
                  <span className="font-bold text-white truncate">{r.displayName}</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums shrink-0 text-xs sm:text-sm">
                  <span className="hidden sm:inline text-slate-400">{r.distance}m</span>
                  <span className="font-display font-extrabold text-amber-300">
                    {r.score.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
}

function SettingsModal({
  progress,
  onClose,
  onUpdateSettings,
  onUpdateNickname,
  onResetProgress,
}: {
  progress: PlayerProgress;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUpdateNickname: (nickname: string) => void;
  onResetProgress: () => void;
}) {
  const [nameDraft, setNameDraft] = useState(progress.nickname);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalShell title="Settings" subtitle="Tune audio, controls, and graphics." onClose={onClose}>
      <div className="space-y-5">
        {/* Nickname */}
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">
            Arcade Nickname (shown on leaderboard)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={24}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="flex-1 bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
            />
            <button
              onClick={() => onUpdateNickname(sanitizeNickname(nameDraft))}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>

        {/* Audio Sliders */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4">
            <div className="flex justify-between text-xs font-bold text-slate-200 mb-2">
              <span>Music Volume</span>
              <span className="tabular-nums">{Math.round(progress.settings.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={progress.settings.musicVolume}
              onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
              className="w-full accent-orange-500"
            />
          </div>
          <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4">
            <div className="flex justify-between text-xs font-bold text-slate-200 mb-2">
              <span>SFX Volume</span>
              <span className="tabular-nums">{Math.round(progress.settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={progress.settings.sfxVolume}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-200 mb-2">On-Screen Touch Buttons</div>
            <div className="flex gap-1 p-1 bg-slate-950 rounded-lg">
              {(['auto', 'on', 'off'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => onUpdateSettings({ touchControls: opt })}
                  className={`flex-1 py-1.5 rounded-md text-xs font-bold capitalize cursor-pointer ${
                    progress.settings.touchControls === opt
                      ? 'bg-orange-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-200 mb-2">Graphics Quality</div>
            <div className="flex gap-1 p-1 bg-slate-950 rounded-lg">
              {(['high', 'low'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => onUpdateSettings({ quality: opt })}
                  className={`flex-1 py-1.5 rounded-md text-xs font-bold capitalize cursor-pointer ${
                    progress.settings.quality === opt
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Install App / Android APK Guide */}
        <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-200">Play Fullscreen as a Mobile App</div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Install directly onto your Android or iPhone home screen with offline play, or package the published link as a signed APK via PWABuilder.
          </p>
          <PWAInstallButton />
        </div>

        {/* Reset Local Progress */}
        <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            Progress is saved automatically in your browser.
          </span>
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
