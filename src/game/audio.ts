export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private coinStreak = 0;
  private lastCoinTime = 0;

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.initEngineDrone();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  private initEngineDrone(): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 62;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();

    this.engineOsc = osc;
    this.engineGain = gain;
  }

  updateEngine(active: boolean, speedRatio: number, danger: number): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    const t = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    const freq = 58 + speedRatio * 48 + danger * 34;
    const vol = 0.045 + danger * 0.065;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    this.engineGain.gain.setTargetAtTime(vol, t, 0.08);
  }

  playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.25,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playNoiseBurst(duration: number, freq: number, volume = 0.2, delay = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const sampleRate = this.ctx.sampleRate;
    const bufferSize = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  playLaneSwitch(): void {
    this.playNoiseBurst(0.09, 900, 0.14);
    this.playTone(220, 310, 0.08, 'triangle', 0.1);
  }

  playJump(): void {
    this.playTone(190, 520, 0.19, 'triangle', 0.2);
    this.playNoiseBurst(0.07, 1300, 0.08);
  }

  playSlide(): void {
    this.playNoiseBurst(0.24, 620, 0.18);
    this.playTone(280, 120, 0.18, 'sine', 0.1);
  }

  playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 650) {
      this.coinStreak = Math.min(10, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTime = now;
    const base = 660 * Math.pow(1.06, this.coinStreak);
    this.playTone(base, base * 1.48, 0.11, 'sine', 0.2);
    this.playTone(base * 1.5, base * 2, 0.09, 'triangle', 0.09, 0.045);
  }

  playBonusBell(): void {
    this.playTone(987, 987, 0.42, 'sine', 0.26);
    this.playTone(1974, 1974, 0.35, 'triangle', 0.16);
    this.playTone(1480, 1480, 0.38, 'sine', 0.18, 0.08);
  }

  playBoost(): void {
    this.playTone(240, 880, 0.36, 'sawtooth', 0.16);
    this.playTone(480, 1240, 0.3, 'triangle', 0.14, 0.06);
  }

  playRampLand(): void {
    this.playTone(140, 95, 0.14, 'square', 0.16);
    this.playNoiseBurst(0.12, 420, 0.18);
  }

  playStumble(): void {
    this.playTone(150, 62, 0.22, 'sawtooth', 0.24);
    this.playNoiseBurst(0.16, 360, 0.26);
  }

  playSplash(): void {
    this.playNoiseBurst(0.28, 760, 0.28);
    this.playTone(240, 90, 0.16, 'triangle', 0.16);
  }

  playCrashCaught(): void {
    this.playNoiseBurst(0.32, 320, 0.35);
    this.playTone(140, 48, 0.36, 'sawtooth', 0.32);
    // Teacher whistle!
    this.playTone(1850, 1960, 0.22, 'sine', 0.2, 0.14);
    this.playTone(1960, 1700, 0.28, 'sine', 0.22, 0.38);
  }

  playCycleBell(): void {
    this.playTone(2093, 2093, 0.22, 'sine', 0.18);
    this.playTone(2637, 2637, 0.2, 'sine', 0.14, 0.07);
    this.playTone(2093, 2093, 0.22, 'sine', 0.16, 0.15);
  }

  playDoorSlam(): void {
    this.playTone(98, 42, 0.24, 'square', 0.26);
    this.playNoiseBurst(0.2, 260, 0.32);
  }

  playWhoosh(): void {
    this.playNoiseBurst(0.26, 1100, 0.2);
    this.playTone(460, 170, 0.22, 'triangle', 0.12);
  }

  playChalkScratch(): void {
    this.playNoiseBurst(0.08, 2900, 0.07);
  }

  dispose(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
