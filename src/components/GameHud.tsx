import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Heart,
  Magnet,
  Pause,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { GameMode, LiveHudState } from '../game/types';

interface GameHudProps {
  hud: LiveHudState;
  mode: GameMode;
  muted: boolean;
  showTouchControls: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onLeft: () => void;
  onRight: () => void;
  onJump: () => void;
  onSlide: () => void;
}

export function GameHud({
  hud,
  mode,
  muted,
  showTouchControls,
  onPause,
  onToggleMute,
  onLeft,
  onRight,
  onJump,
  onSlide,
}: GameHudProps) {
  const progressPct =
    hud.targetDistance > 0 ? Math.min(100, Math.round((hud.distance / hud.targetDistance) * 100)) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Screen-edge challenge flash */}
      {hud.isWarningFlash && (
        <div className="fixed inset-0 border-4 sm:border-8 border-amber-400/80 pointer-events-none" />
      )}

      {/* Screen-edge cyan Turbo Booster glow */}
      {hud.boostTimeLeft > 0 && (
        <div
          className="fixed inset-0 border-4 sm:border-8 border-cyan-300/75 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(34, 211, 238, 0.35)',
          }}
        />
      )}

      {/* Top HUD Bar */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Score & Combo */}
        <div className="flex flex-col gap-1.5">
          <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2 flex items-baseline gap-3">
            <div>
              <div className="text-[11px] font-semibold text-slate-300 leading-none">Score</div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-tight">
                {hud.score.toLocaleString()}
              </div>
            </div>
            {hud.combo > 1 && (
              <div className="font-display text-lg font-extrabold text-amber-400 tabular-nums">
                {hud.combo}x
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-white tabular-nums flex-wrap">
            <span
              className="bg-slate-950/75 border border-white/15 rounded-lg px-2 py-1 flex items-center gap-1"
              aria-label={`${hud.lives} of ${hud.maxLives} lives remaining`}
            >
              {Array.from({ length: hud.maxLives }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 transition-transform duration-150 ${
                    i < hud.lives
                      ? 'text-rose-500 fill-rose-500 scale-100'
                      : 'text-slate-600 scale-90'
                  }`}
                />
              ))}
            </span>
            <span
              className={`border rounded-lg px-2.5 py-1 flex items-center gap-1.5 transition-colors ${
                hud.coinMultiplier >= 3
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                  : hud.coinMultiplier === 2
                    ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                    : 'bg-slate-950/75 border-white/15'
              }`}
            >
              <Coins
                className={`w-3.5 h-3.5 ${
                  hud.coinMultiplier >= 3 ? 'text-cyan-300' : 'text-amber-400'
                }`}
              />
              {hud.coins}
              {hud.coinMultiplier > 1 && (
                <span
                  className={`font-display font-extrabold text-[11px] flex items-center gap-0.5 ${
                    hud.coinMultiplier >= 3 ? 'text-cyan-300' : 'text-amber-300'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  {hud.coinMultiplier}x
                </span>
              )}
            </span>
            <span className="bg-slate-950/75 border border-white/15 rounded-lg px-2.5 py-1">
              {hud.distance}m
              {hud.targetDistance > 0 && (
                <span className="text-slate-300"> / {hud.targetDistance}m</span>
              )}
            </span>
            {hud.speedKmh > 0 && (
              <span className="hidden sm:inline bg-slate-950/75 border border-white/15 rounded-lg px-2.5 py-1 text-cyan-300">
                {hud.speedKmh} km/h
              </span>
            )}
          </div>
        </div>

        {/* Center: Mode Target / 30s Challenge */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          {mode === 'time_attack' && (
            <div className="bg-amber-500 border border-amber-200/60 text-slate-950 rounded-xl px-4 py-1.5 font-display text-2xl font-extrabold tabular-nums arcade-btn-shadow">
              {hud.timeLeft}s
            </div>
          )}

          {mode === 'endless' && (
            <div className="hidden sm:flex flex-col items-center bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-1.5">
              <div className="text-xs font-bold" style={{ color: hud.challengeColor }}>
                {hud.challengeTitle}
              </div>
              <div className="text-[11px] text-slate-200 tabular-nums">
                Next event in {hud.challengeCountdown}s
              </div>
            </div>
          )}

          {hud.targetDistance > 0 && (
            <div className="w-36 sm:w-52 bg-slate-950/75 border border-white/15 rounded-xl p-1.5">
              <div className="h-2.5 w-full bg-slate-800 rounded-md overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-slate-200 tabular-nums">
                {progressPct}% to finish
              </div>
            </div>
          )}

          {/* Power-up active indicators */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {hud.boostTimeLeft > 0 && (
              <div className="bg-cyan-400 text-slate-950 rounded-lg px-2.5 py-1 text-xs font-extrabold flex items-center gap-1.5 tabular-nums">
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>Turbo</span>
                <div className="w-14 h-1.5 bg-slate-950/25 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-950 transition-all duration-100"
                    style={{ width: `${Math.min(100, (hud.boostTimeLeft / 2.6) * 100)}%` }}
                  />
                </div>
                <span>{hud.boostTimeLeft.toFixed(1)}s</span>
              </div>
            )}
            {hud.coinStreak >= 3 && (
              <div
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold flex items-center gap-1 tabular-nums ${
                  hud.coinMultiplier >= 3
                    ? 'bg-cyan-300 text-slate-950'
                    : hud.coinMultiplier === 2
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-500/80 text-slate-950'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {hud.coinStreak} Streak
                {hud.coinMultiplier > 1 ? ` · ${hud.coinMultiplier}x` : ''}
              </div>
            )}
            {hud.shieldActive && (
              <div className="bg-cyan-500/90 text-slate-950 rounded-lg px-2.5 py-1 text-xs font-extrabold flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" />
                Shield
              </div>
            )}
            {hud.magnetTimeLeft > 0 && (
              <div className="bg-rose-500/90 text-white rounded-lg px-2.5 py-1 text-xs font-extrabold flex items-center gap-1 tabular-nums">
                <Magnet className="w-3.5 h-3.5" />
                {hud.magnetTimeLeft}s
              </div>
            )}
          </div>
        </div>

        {/* Right: Pause & Audio */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-11 h-11 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <button
            onClick={onPause}
            aria-label="Pause game"
            className="w-11 h-11 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Floating event/callout text */}
      {hud.floatingCallout && (
        <div
          key={hud.floatingCalloutId}
          className="self-center -mt-20 sm:-mt-28 font-display text-2xl sm:text-4xl font-extrabold arcade-text-shadow text-center px-3"
          style={{ color: hud.floatingCalloutColor }}
        >
          {hud.floatingCallout}
        </div>
      )}

      {/* Bottom: Touch Controls or subtle desktop hint */}
      {showTouchControls ? (
        <div className="pointer-events-auto flex items-end justify-between gap-4 pb-1 px-1">
          <div className="flex items-center gap-3">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onLeft();
              }}
              aria-label="Move left"
              className="w-16 h-16 rounded-2xl bg-slate-950/65 active:bg-orange-500/90 border border-white/25 flex items-center justify-center text-white"
            >
              <ChevronLeft className="w-8 h-8" />
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onRight();
              }}
              aria-label="Move right"
              className="w-16 h-16 rounded-2xl bg-slate-950/65 active:bg-orange-500/90 border border-white/25 flex items-center justify-center text-white"
            >
              <ChevronRight className="w-8 h-8" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onSlide();
              }}
              aria-label="Slide"
              className="w-16 h-16 rounded-2xl bg-slate-950/65 active:bg-cyan-500/90 border border-white/25 flex items-center justify-center text-white"
            >
              <ChevronDown className="w-8 h-8" />
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onJump();
              }}
              aria-label="Jump"
              className="w-16 h-16 rounded-2xl bg-orange-500/85 active:bg-orange-400 border border-white/40 flex items-center justify-center text-white"
            >
              <ChevronUp className="w-9 h-9" />
            </button>
          </div>
        </div>
      ) : (
        <div className="hidden sm:flex justify-center text-xs font-semibold text-white/85">
          <div className="bg-slate-950/60 border border-white/10 rounded-xl px-4 py-1.5 flex items-center gap-3">
            <span>A/D or Left/Right: Lane</span>
            <span aria-hidden="true">·</span>
            <span>W/Up/Space: Jump</span>
            <span aria-hidden="true">·</span>
            <span>S/Down: Slide</span>
            <span aria-hidden="true">·</span>
            <span>Esc: Pause</span>
          </div>
        </div>
      )}
    </div>
  );
}
