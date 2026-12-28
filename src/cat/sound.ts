/**
 * Procedural Web Audio sound engine for Cat Cursor 3D.
 * Generates cute synthesized meow, purr, paw boop, wake chirp, and dizzy chimes
 * with zero external audio files.
 */
export class CatSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;
  private purrTimer = 0;
  private lastMeowTime = 0;

  public setConfig(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.001) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Soft playful paw tap / boop on click */
  public playBoop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const base = 290 + Math.random() * 60;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(this.volume * 0.24, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Cute synthesized kitten meow (formant-filtered pitch contour) */
  public playMeow(highPitch = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const nowMs = performance.now();
    if (nowMs - this.lastMeowTime < 350) return;
    this.lastMeowTime = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const pitchScale = (highPitch ? 1.18 : 1.0) * (0.94 + Math.random() * 0.14);
    const dur = 0.26 + Math.random() * 0.1;

    osc.type = 'triangle';
    osc2.type = 'sine';

    osc.frequency.setValueAtTime(520 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(760 * pitchScale, now + dur * 0.32);
    osc.frequency.exponentialRampToValueAtTime(610 * pitchScale, now + dur * 0.72);
    osc.frequency.exponentialRampToValueAtTime(460 * pitchScale, now + dur);

    osc2.frequency.setValueAtTime(1040 * pitchScale, now);
    osc2.frequency.exponentialRampToValueAtTime(1480 * pitchScale, now + dur * 0.35);
    osc2.frequency.exponentialRampToValueAtTime(920 * pitchScale, now + dur);

    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(900 * pitchScale, now);
    filter.frequency.exponentialRampToValueAtTime(1750 * pitchScale, now + dur * 0.35);
    filter.frequency.exponentialRampToValueAtTime(1100 * pitchScale, now + dur);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.28, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(this.volume * 0.28, now + 0.035);
    gain.gain.setValueAtTime(this.volume * 0.24, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  /** Soft wake-up / scroll trill ("prrrt!") */
  public playTrill(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(430, now);
    osc.frequency.exponentialRampToValueAtTime(690, now + 0.16);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(34, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(this.volume * 0.2, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.18);
    lfo.stop(now + 0.18);
  }

  /** Playful dizzy wobble chime */
  public playDizzy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [660, 587, 740, 523];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.075;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.07);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(this.volume * 0.16, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  /** Cozy soft purr pulse called periodically while sleeping */
  public tickPurr(dt: number, isSleeping: boolean): void {
    if (!isSleeping || !this.enabled || this.volume <= 0.01) {
      this.purrTimer = 0;
      return;
    }
    this.purrTimer += dt;
    if (this.purrTimer >= 2.2) {
      this.purrTimer = 0;
      this.playPurrPulse();
    }
  }

  private playPurrPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(0.04 * this.volume, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(this.volume * 0.08, now + 0.28);
    gain.gain.linearRampToValueAtTime(this.volume * 0.06, now + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.1);
    lfo.stop(now + 1.1);
  }
}
