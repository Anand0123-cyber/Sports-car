export class RacingAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineOsc3: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private prevGear = 1;
  private prevNitroActive = false;
  private muted = false;
  private initialized = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Multi-oscillator supercar engine synth (growl + harmonic + detuned rasp)
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineFilter.Q.value = 3.4;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 65;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 130;

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 97;

      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.34;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      osc3.connect(osc3Gain);
      osc3Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();
      osc3.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineOsc3 = osc3;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Shared white noise buffer for tire screech & nitro turbo whoosh
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      // Tire screech chain
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuffer;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1650;
      screechFilter.Q.value = 5.2;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();

      this.noiseFilter = screechFilter;
      this.noiseGain = screechGain;

      // Nitro turbo whoosh + jet rush chain
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 480;
      nitroFilter.Q.value = 1.1;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();

      this.nitroFilter = nitroFilter;
      this.nitroGain = nitroGain;
      this.initialized = true;
    } catch {
      // Ignore Web Audio init errors on locked browsers
    }
  }

  public updateEngine(
    active: boolean,
    rpmRatio: number,
    throttle: boolean,
    drifting: boolean,
    nitroActive: boolean,
    gear = 1,
    speedRatio = 0,
    screechIntensity = 0
  ): void {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineOsc3 || !this.engineFilter || !this.engineGain || !this.noiseGain || !this.nitroGain) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.noiseGain.gain.setTargetAtTime(0, t, 0.06);
      this.nitroGain.gain.setTargetAtTime(0, t, 0.06);
      this.prevNitroActive = false;
      this.prevGear = 1;
      return;
    }

    // Subtle crisp exhaust pop on upshift
    if (gear > this.prevGear && throttle && !this.muted) {
      this.engineGain.gain.setValueAtTime(0.08, t);
      this.playTone(92 + gear * 14, 0.075, 0.12, 'sawtooth');
    }
    this.prevGear = gear;

    // Turbo spool whoosh burst when Nitro activates
    if (nitroActive && !this.prevNitroActive && this.nitroFilter && !this.muted) {
      this.nitroFilter.frequency.cancelScheduledValues(t);
      this.nitroFilter.frequency.setValueAtTime(320, t);
      this.nitroFilter.frequency.exponentialRampToValueAtTime(1850, t + 0.18);
      this.nitroFilter.frequency.exponentialRampToValueAtTime(680, t + 0.65);
    }
    this.prevNitroActive = nitroActive;

    const gearBoost = (gear - 1) * 9 + speedRatio * 34;
    const baseFreq = 56 + rpmRatio * 138 + gearBoost + (nitroActive ? 30 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, t, 0.04);
    this.engineOsc3.frequency.setTargetAtTime(baseFreq * 1.495, t, 0.04);
    this.engineFilter.frequency.setTargetAtTime(290 + rpmRatio * 1280 + speedRatio * 560 + (nitroActive ? 720 : 0), t, 0.05);
    this.engineGain.gain.setTargetAtTime(throttle ? 0.2 : 0.1, t, 0.05);

    const screech = drifting ? Math.max(0.75, screechIntensity) : screechIntensity;
    this.noiseGain.gain.setTargetAtTime(screech * 0.13, t, 0.045);
    if (this.noiseFilter) {
      this.noiseFilter.frequency.setTargetAtTime(1380 + rpmRatio * 480 + screech * 260, t, 0.05);
    }
    this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.26 : 0, t, 0.05);
  }

  public playTone(freq: number, duration: number, volume = 0.22, type: OscillatorType = 'triangle'): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  public playCountdown(go: boolean): void {
    if (go) {
      this.playTone(880, 0.42, 0.28, 'triangle');
      this.playTone(1174.66, 0.45, 0.16, 'sine');
    } else {
      this.playTone(440, 0.16, 0.22, 'triangle');
    }
  }

  public playImpact(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playNearMiss(): void {
    this.playTone(620, 0.11, 0.12, 'sine');
    window.setTimeout(() => this.playTone(880, 0.14, 0.1, 'sine'), 65);
  }

  public playBoostPad(): void {
    this.playTone(320, 0.25, 0.16, 'sawtooth');
    window.setTimeout(() => this.playTone(640, 0.22, 0.14, 'triangle'), 40);
  }

  public playFinish(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, 0.34, 0.18, 'triangle'), i * 110);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineOsc3?.stop();
      if (this.ctx) {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
    this.ctx = null;
  }
}
