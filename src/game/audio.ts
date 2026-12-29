// Procedural Web Audio API music & SFX engine (zero external audio files)

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  private isMusicPlaying = false;
  private speedFactor = 1;
  private musicVolume = 0.42;
  private sfxVolume = 0.72;
  private muted = false;
  private coinPitchStep = 0;
  private lastCoinTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setSettings(musicVolume: number, sfxVolume: number, muted: boolean): void {
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.34, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.55, now, 0.02);
  }

  public setSpeedFactor(factor: number): void {
    this.speedFactor = Math.max(0.85, Math.min(1.5, factor));
  }

  public startMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.isMusicPlaying) return;
    this.isMusicPlaying = true;
    this.step = 0;

    const scheduleNext = () => {
      if (!this.isMusicPlaying || !this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const baseTempoMs = 132 / this.speedFactor; // energetic ~114-165 BPM 16th feel
      this.playMusicStep(this.step, now);
      this.step = (this.step + 1) % 32;
      this.musicTimer = window.setTimeout(scheduleNext, Math.max(76, baseTempoMs));
    };
    scheduleNext();
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain || this.muted || this.musicVolume <= 0.01) return;

    // Punchy chord progression: F - G - Em - Am (in Hz)
    const bassRoots = [87.31, 98.0, 82.41, 110.0];
    const bar = Math.floor(step / 8);
    const localStep = step % 8;
    const root = bassRoots[bar];

    // Kick drum on 0, 4
    if (localStep === 0 || localStep === 4) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(0.6, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.14);
    }

    // Crisp offbeat hi-hat noise on 2, 6
    if (localStep % 2 === 1) {
      const dur = 0.03;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(6200 + (step % 3) * 800, time);
      gain.gain.setValueAtTime(0.045, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.01);
    }

    // Driving octave bassline
    if (localStep % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const freq = localStep === 6 ? root * 2 : root;
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, time);
      filter.frequency.exponentialRampToValueAtTime(180, time + 0.11);
      gain.gain.setValueAtTime(0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.13);
    }

    // Catchy arcade synth arpeggio
    const arpPatterns = [
      [349.23, 440, 523.25, 698.46, 523.25, 440, 523.25, 659.25],
      [392.0, 493.88, 587.33, 783.99, 587.33, 493.88, 587.33, 659.25],
      [329.63, 392.0, 493.88, 659.25, 493.88, 392.0, 523.25, 587.33],
      [440.0, 523.25, 659.25, 880.0, 659.25, 523.25, 659.25, 783.99],
    ];
    const arpFreq = arpPatterns[bar][localStep];
    const arpOsc = this.ctx.createOscillator();
    const arpGain = this.ctx.createGain();
    arpOsc.type = 'triangle';
    arpOsc.frequency.setValueAtTime(arpFreq, time);
    arpGain.gain.setValueAtTime(0.14, time);
    arpGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    arpOsc.connect(arpGain);
    arpGain.connect(this.musicGain);
    arpOsc.start(time);
    arpOsc.stop(time + 0.12);
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.13);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playSlide(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playLaneShift(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.05);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCoin(tier: 'gold' | 'ruby' | 'mega' = 'gold'): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    if (now - this.lastCoinTime < 0.85) {
      this.coinPitchStep = Math.min(10, this.coinPitchStep + 1);
    } else {
      this.coinPitchStep = 0;
    }
    this.lastCoinTime = now;
    const mult = Math.pow(1.06, this.coinPitchStep);

    if (tier === 'mega') {
      const notes = [987.77, 1318.51, 1567.98, 2093.0];
      notes.forEach((n, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = i % 2 === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(n, now + i * 0.04);
        g.gain.setValueAtTime(0.22, now + i * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.28);
        o.connect(g);
        g.connect(sfxGain);
        o.start(now + i * 0.04);
        o.stop(now + i * 0.04 + 0.29);
      });
      return;
    }

    const base = tier === 'ruby' ? 1046.5 : 880;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base * mult, now);
    osc.frequency.setValueAtTime(base * 1.335 * mult, now + 0.05);
    gain.gain.setValueAtTime(tier === 'ruby' ? 0.26 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);

    // Subtle crisp metallic shimmer harmonic
    const spark = ctx.createOscillator();
    const sGain = ctx.createGain();
    spark.type = 'triangle';
    spark.frequency.setValueAtTime(base * 2.0 * mult, now + 0.03);
    sGain.gain.setValueAtTime(0.09, now + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    spark.connect(sGain);
    sGain.connect(sfxGain);
    spark.start(now + 0.03);
    spark.stop(now + 0.15);
  }

  public playCoinFever(): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66, 1567.98, 1975.53];
    notes.forEach((n, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(n, now + i * 0.05);
      g.gain.setValueAtTime(0.2, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.3);
      o.connect(g);
      g.connect(sfxGain);
      o.start(now + i * 0.05);
      o.stop(now + i * 0.05 + 0.31);
    });
  }

  public playGem(): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1567.98, 2093];
    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, now + i * 0.045);
      gain.gain.setValueAtTime(0.18, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.23);
    });
  }

  public playBoost(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.28);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.28);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playNearMiss(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.11);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playShieldBreak(): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    [720, 520, 310].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      gain.gain.setValueAtTime(0.18, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.14);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.15);
    });
  }

  public playChallengeAlert(): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.13, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.18);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.19);
    });
  }

  public playFunnyCrash(variant: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;

    if (variant % 3 === 0) {
      // Cartoon slide whistle + bonk
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.45);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (variant % 3 === 1) {
      // Boing spring wobble
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.5);
      lfo.frequency.setValueAtTime(22, now);
      lfoGain.gain.setValueAtTime(40, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.54);
      lfo.stop(now + 0.54);
    } else {
      // Comical crunch bonk + sad trombone dip
      const bonk = ctx.createOscillator();
      const bGain = ctx.createGain();
      bonk.type = 'square';
      bonk.frequency.setValueAtTime(160, now);
      bonk.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      bGain.gain.setValueAtTime(0.35, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      bonk.connect(bGain);
      bGain.connect(this.sfxGain);
      bonk.start(now);
      bonk.stop(now + 0.23);

      const wah = ctx.createOscillator();
      const wGain = ctx.createGain();
      wah.type = 'triangle';
      wah.frequency.setValueAtTime(293, now + 0.18);
      wah.frequency.linearRampToValueAtTime(261, now + 0.36);
      wah.frequency.linearRampToValueAtTime(220, now + 0.62);
      wGain.gain.setValueAtTime(0.22, now + 0.18);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      wah.connect(wGain);
      wGain.connect(this.sfxGain);
      wah.start(now + 0.18);
      wah.stop(now + 0.7);
    }
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, now + times[i]);
      gain.gain.setValueAtTime(0.28, now + times[i]);
      gain.gain.exponentialRampToValueAtTime(0.001, now + times[i] + 0.36);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + times[i]);
      osc.stop(now + times[i] + 0.38);
    });
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const gameAudio = new GameAudioEngine();
