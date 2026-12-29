// @ts-check

/**
 * Dynamic Web Audio API + HTML5 Audio sound engine for Sports Car Rasing Simulator.
 *
 * Features:
 * - Clean first-interaction AudioContext unlock (mobile autoplay compliant)
 * - Loads `/sounds/engine_loop.mp3` with automatic sawtooth/lowpass synth fallback
 * - Realistic 6-speed automatic gearbox simulation (1000–8000 RPM) with shift drop
 * - Smooth `playbackRate` (0.75–2.2) & `BiquadFilterNode` modulation (+25% pitch on Nitro)
 * - Turbo blow-off flutter & exhaust backfire pops on high-RPM upshift / throttle lift-off
 * - Nitro boost ignition whoosh + continuous jet roar & deep bass rumble loop
 * - Filtered dual-band tire screech for drifting & rapid high-speed lane changes
 * - Metallic impact + glass shatter crash SFX, crisp coin chime, and pneumatic air-wrench Garage SFX
 * - Immediate loop silence when paused, in Garage, or on background tab hide
 */

const ENGINE_MP3_URL = '/sounds/engine_loop.mp3';
const RPM_MIN = 1000;
const RPM_MAX = 8000;

/**
 * @typedef {Object} EngineTelemetry
 * @property {boolean} active - Whether looping engine sound should be audible
 * @property {number} speedKmh - Current car speed in km/h
 * @property {number} topSpeedKmh - Car's top speed in km/h
 * @property {boolean} throttle - Whether gas pedal is pressed
 * @property {boolean} [drifting] - Whether the car is actively drifting
 * @property {boolean} [nitroActive] - Whether Nitro boost is firing
 * @property {number} [lateralVel] - Current lateral speed (m/s) for rapid lane-change screech
 * @property {number} [screechIntensity] - Optional override intensity (0–1)
 */

/**
 * @typedef {Object} GearboxState
 * @property {number} gear - 1..6
 * @property {number} rpm - 1000..8000
 * @property {number} rpmRatio - 0..1 normalized between RPM_MIN and RPM_MAX
 * @property {boolean} shiftedUp - True on the frame an upshift occurred
 * @property {boolean} shiftedDown - True on the frame a downshift occurred
 */

export class AudioManager {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.masterGain = null;
    /** @type {GainNode | null} */
    this.sfxGain = null;

    // Sample-based engine loop (/sounds/engine_loop.mp3)
    /** @type {AudioBuffer | null} */
    this.engineBuffer = null;
    /** @type {AudioBufferSourceNode | null} */
    this.engineBufferSrc = null;
    this.mp3LoadAttempted = false;
    this.usingMp3Engine = false;
    /** @type {HTMLAudioElement | null} */
    this.htmlEngineAudio = null;

    // Web Audio API sawtooth/lowpass synthesizer fallback
    /** @type {OscillatorNode | null} */
    this.synthOsc1 = null;
    /** @type {OscillatorNode | null} */
    this.synthOsc2 = null;
    /** @type {OscillatorNode | null} */
    this.synthOsc3 = null;
    /** @type {OscillatorNode | null} */
    this.synthSubOsc = null;
    /** @type {BiquadFilterNode | null} */
    this.engineFilter = null;
    /** @type {GainNode | null} */
    this.engineGain = null;

    // Shared noise buffer for screech, nitro jet, turbo BOV, crash, glass, wrench
    /** @type {AudioBuffer | null} */
    this.noiseBuffer = null;

    // Tire screech loop (dual-band squeal)
    /** @type {AudioBufferSourceNode | null} */
    this.screechSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.screechFilter = null;
    /** @type {BiquadFilterNode | null} */
    this.screechPeakFilter = null;
    /** @type {GainNode | null} */
    this.screechGain = null;

    // Nitro jet whoosh + deep bass rumble loop
    /** @type {AudioBufferSourceNode | null} */
    this.nitroNoiseSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroFilter = null;
    /** @type {GainNode | null} */
    this.nitroNoiseGain = null;
    /** @type {OscillatorNode | null} */
    this.nitroRumbleOsc = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroRumbleFilter = null;
    /** @type {GainNode | null} */
    this.nitroRumbleGain = null;

    // Mixer state
    this.initialized = false;
    this.muted = false;
    this.volume = 0.72; // 0..1
    this.loopsPaused = false;
    this.lastActive = false;

    // 6-speed automatic gearbox simulation state
    this.gear = 1;
    this.rpm = RPM_MIN;
    this.targetRpm = RPM_MIN;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.lastUpdateMs = 0;
    this.prevThrottle = false;
    this.prevNitroActive = false;
    this.bovCooldown = 0;
    this.backfireCooldown = 0;

    /** @type {() => void} */
    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.pauseLoops();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
  }

  /**
   * Unlocks the Web Audio API context on the first user click/touch gesture.
   * Safe to call repeatedly across buttons, keyboard presses, and touch events.
   */
  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      /** @type {{ webkitAudioContext?: typeof AudioContext }} */ (window).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      // Master bus with gentle limiter-like headroom
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume * 0.58;
      master.connect(ctx.destination);
      this.masterGain = master;

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 1.0;
      sfxGain.connect(master);
      this.sfxGain = sfxGain;

      // Shared white-noise buffer (2s)
      const noiseLen = Math.floor(ctx.sampleRate * 2.0);
      const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Engine filter + gain bus (shared by MP3 sample source OR synth fallback)
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 360;
      engineFilter.Q.value = 2.6;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Built-in Web Audio sawtooth/lowpass synthesizer fallback
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 62;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 124;

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 93;

      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.32;

      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 31;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.42;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      osc3.connect(osc3Gain);
      osc3Gain.connect(engineFilter);
      subOsc.connect(subGain);
      subGain.connect(engineFilter);

      osc1.start();
      osc2.start();
      osc3.start();
      subOsc.start();

      this.synthOsc1 = osc1;
      this.synthOsc2 = osc2;
      this.synthOsc3 = osc3;
      this.synthSubOsc = subOsc;

      // Tire screech loop (resonant bandpass + high squeal peak)
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuffer;
      screechSrc.loop = true;

      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1580;
      screechFilter.Q.value = 4.6;

      const screechPeak = ctx.createBiquadFilter();
      screechPeak.type = 'peaking';
      screechPeak.frequency.value = 2650;
      screechPeak.Q.value = 6.0;
      screechPeak.gain.value = 7;

      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;

      screechSrc.connect(screechFilter);
      screechFilter.connect(screechPeak);
      screechPeak.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();

      this.screechSrc = screechSrc;
      this.screechFilter = screechFilter;
      this.screechPeakFilter = screechPeak;
      this.screechGain = screechGain;

      // Nitro jet / nitrous whoosh loop + deep bass flame rumble
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;

      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 540;
      nitroFilter.Q.value = 1.0;

      const nitroNoiseGain = ctx.createGain();
      nitroNoiseGain.gain.value = 0;

      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroNoiseGain);
      nitroNoiseGain.connect(master);
      nitroSrc.start();

      const rumbleOsc = ctx.createOscillator();
      rumbleOsc.type = 'sawtooth';
      rumbleOsc.frequency.value = 52;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 145;
      rumbleFilter.Q.value = 2.0;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0;

      rumbleOsc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(master);
      rumbleOsc.start();

      this.nitroNoiseSrc = nitroSrc;
      this.nitroFilter = nitroFilter;
      this.nitroNoiseGain = nitroNoiseGain;
      this.nitroRumbleOsc = rumbleOsc;
      this.nitroRumbleFilter = rumbleFilter;
      this.nitroRumbleGain = rumbleGain;

      this.initialized = true;
      this.lastUpdateMs = performance.now();

      // Quietly attempt to load /sounds/engine_loop.mp3 (falls back to synth if absent)
      this._loadEngineSample();
    } catch {
      // Fail gracefully on restricted audio devices
    }
  }

  /**
   * Attempts to fetch and decode `/sounds/engine_loop.mp3`.
   * If unavailable, keeps the built-in sawtooth/lowpass synthesizer seamlessly active.
   */
  async _loadEngineSample() {
    if (this.mp3LoadAttempted || !this.ctx) return;
    this.mp3LoadAttempted = true;

    try {
      const res = await fetch(ENGINE_MP3_URL, { method: 'GET' });
      if (!res.ok) return;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // Skip SPA HTML fallback responses
      if (contentType.includes('text/html')) return;

      const arrayBuf = await res.arrayBuffer();
      if (!this.ctx || arrayBuf.byteLength < 512) return;

      const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
      if (!this.ctx || !this.engineFilter) return;

      this.engineBuffer = decoded;
      this._startEngineBufferLoop();
      this.usingMp3Engine = true;

      // Silence synth oscillators cleanly once real sample loop is active
      if (this.synthOsc1 && this.synthOsc2 && this.synthOsc3 && this.synthSubOsc) {
        try {
          this.synthOsc1.stop();
          this.synthOsc2.stop();
          this.synthOsc3.stop();
          this.synthSubOsc.stop();
        } catch {
          // ignore
        }
        this.synthOsc1 = null;
        this.synthOsc2 = null;
        this.synthOsc3 = null;
        this.synthSubOsc = null;
      }
    } catch {
      // Keep synth fallback active; also prepare optional HTML5 Audio probe only if explicitly needed
      this.usingMp3Engine = false;
    }
  }

  _startEngineBufferLoop() {
    if (!this.ctx || !this.engineBuffer || !this.engineFilter) return;
    if (this.engineBufferSrc) {
      try {
        this.engineBufferSrc.stop();
      } catch {
        // ignore
      }
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.engineBuffer;
    src.loop = true;
    src.playbackRate.value = 0.85;
    src.connect(this.engineFilter);
    src.start();
    this.engineBufferSrc = src;
  }

  /**
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyMasterGain();
  }

  /**
   * @returns {boolean}
   */
  isMuted() {
    return this.muted;
  }

  /**
   * @returns {boolean}
   */
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Sets master output volume (0.0 to 1.0). Setting above 0 automatically unmutes.
   * @param {number} value
   */
  setVolume(value) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.72));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
    }
    this._applyMasterGain();
  }

  /**
   * @returns {number}
   */
  getVolume() {
    return this.volume;
  }

  _applyMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume * 0.58;
    this.masterGain.gain.setTargetAtTime(target, t, 0.035);
    if (this.htmlEngineAudio) {
      this.htmlEngineAudio.volume = this.muted ? 0 : this.volume;
    }
  }

  /**
   * Immediately fades out all looping engine, nitro, and tire screech channels.
   * Call when the game is paused, in the Garage, in Menu, or Finished.
   */
  pauseLoops() {
    this.loopsPaused = true;
    this.lastActive = false;
    this.prevNitroActive = false;
    this.prevThrottle = false;

    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.04);
    if (this.screechGain) this.screechGain.gain.setTargetAtTime(0, t, 0.04);
    if (this.nitroNoiseGain) this.nitroNoiseGain.gain.setTargetAtTime(0, t, 0.04);
    if (this.nitroRumbleGain) this.nitroRumbleGain.gain.setTargetAtTime(0, t, 0.04);

    if (this.htmlEngineAudio && !this.htmlEngineAudio.paused) {
      this.htmlEngineAudio.pause();
    }
  }

  /**
   * Resumes looping engine processing once returning to active gameplay.
   */
  resumeLoops() {
    this.loopsPaused = false;
    this.lastUpdateMs = performance.now();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Resets gearbox to neutral/1st idle state (e.g. on race restart).
   */
  resetGearbox() {
    this.gear = 1;
    this.rpm = RPM_MIN;
    this.targetRpm = RPM_MIN;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.prevThrottle = false;
    this.prevNitroActive = false;
  }

  /**
   * Simulates a 6-speed automatic gearbox returning RPM (1000–8000), gear (1–6),
   * and shift events with brief RPM drop on upshift.
   *
   * @param {number} speedKmh
   * @param {number} topSpeedKmh
   * @param {boolean} throttle
   * @param {number} dt
   * @returns {GearboxState}
   */
  computeGearbox(speedKmh, topSpeedKmh, throttle, dt) {
    // Realistic 6-speed ratios mapped as top speed fractions
    const gearMaxSpeeds = [
      topSpeedKmh * 0.21, // 1st
      topSpeedKmh * 0.37, // 2nd
      topSpeedKmh * 0.54, // 3rd
      topSpeedKmh * 0.72, // 4th
      topSpeedKmh * 0.90, // 5th
      topSpeedKmh * 1.18, // 6th (allows Nitro overspeed)
    ];
    const gearMinSpeeds = [
      0,
      topSpeedKmh * 0.12,
      topSpeedKmh * 0.24,
      topSpeedKmh * 0.39,
      topSpeedKmh * 0.55,
      topSpeedKmh * 0.73,
    ];

    if (this.shiftCooldown > 0) this.shiftCooldown -= dt;
    if (this.shiftTimer > 0) this.shiftTimer -= dt;

    const clampedSpeed = Math.max(0, speedKmh);
    const maxG = gearMaxSpeeds[this.gear - 1];
    const minG = gearMinSpeeds[this.gear - 1];
    const span = Math.max(maxG - minG, 18);
    const rawRatio = Math.max(0, Math.min(1.06, (clampedSpeed - minG) / span));

    let rawRpm = RPM_MIN + rawRatio * (RPM_MAX - RPM_MIN);
    if (clampedSpeed < 3) {
      rawRpm = throttle ? 2900 : RPM_MIN + 150;
    }

    let shiftedUp = false;
    let shiftedDown = false;

    if (this.shiftCooldown <= 0) {
      // Upshift near redline (earlier if lifting throttle)
      const upshiftRpm = throttle ? 7520 : 6200;
      if (this.gear < 6 && (rawRpm >= upshiftRpm || clampedSpeed > maxG * 0.98)) {
        this.gear += 1;
        this.shiftTimer = 0.16;
        this.shiftCooldown = 0.26;
        shiftedUp = true;
      } else if (this.gear > 1 && (rawRpm <= 2850 || clampedSpeed < minG * 0.92)) {
        this.gear -= 1;
        this.shiftTimer = 0.09;
        this.shiftCooldown = 0.22;
        shiftedDown = true;
      }
    }

    // Recompute target RPM for the active gear
    const nMax = gearMaxSpeeds[this.gear - 1];
    const nMin = gearMinSpeeds[this.gear - 1];
    const nSpan = Math.max(nMax - nMin, 18);
    const nRatio = Math.max(0, Math.min(1.04, (clampedSpeed - nMin) / nSpan));
    let nextTarget = RPM_MIN + nRatio * (RPM_MAX - RPM_MIN);
    if (clampedSpeed < 3) {
      nextTarget = throttle ? 3100 : RPM_MIN;
    }

    // Brief RPM drop simulation on upshift / subtle blip on downshift
    if (shiftedUp) {
      this.rpm = Math.max(RPM_MIN + 1400, this.rpm - 2200);
    } else if (shiftedDown) {
      this.rpm = Math.min(RPM_MAX - 350, this.rpm + 900);
    }

    this.targetRpm = Math.max(RPM_MIN, Math.min(RPM_MAX, nextTarget));
    const lerpRate = this.shiftTimer > 0 ? 7.5 : throttle ? 12.0 : 8.5;
    this.rpm += (this.targetRpm - this.rpm) * Math.min(1, dt * lerpRate);
    this.rpm = Math.max(RPM_MIN, Math.min(RPM_MAX, this.rpm));

    const rpmRatio = (this.rpm - RPM_MIN) / (RPM_MAX - RPM_MIN);
    return { gear: this.gear, rpm: this.rpm, rpmRatio, shiftedUp, shiftedDown };
  }

  /**
   * Main per-frame audio update. Call from the game loop.
   *
   * @param {EngineTelemetry} telemetry
   * @returns {GearboxState}
   */
  updateEngine(telemetry) {
    const nowMs = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastUpdateMs) / 1000));
    this.lastUpdateMs = nowMs;

    if (this.bovCooldown > 0) this.bovCooldown -= dt;
    if (this.backfireCooldown > 0) this.backfireCooldown -= dt;

    const {
      active,
      speedKmh,
      topSpeedKmh,
      throttle,
      drifting = false,
      nitroActive = false,
      lateralVel = 0,
      screechIntensity = 0,
    } = telemetry;

    if (!active || this.loopsPaused) {
      if (this.lastActive) {
        this.pauseLoops();
      }
      return {
        gear: this.gear,
        rpm: this.rpm,
        rpmRatio: (this.rpm - RPM_MIN) / (RPM_MAX - RPM_MIN),
        shiftedUp: false,
        shiftedDown: false,
      };
    }

    this.lastActive = true;
    const gearbox = this.computeGearbox(speedKmh, Math.max(topSpeedKmh, 120), throttle, dt);

    if (!this.initialized || !this.ctx || !this.engineFilter || !this.engineGain) {
      this.prevThrottle = throttle;
      this.prevNitroActive = nitroActive;
      return gearbox;
    }

    const t = this.ctx.currentTime;
    const rpmNorm = gearbox.rpmRatio; // 0..1 (1000..8000 RPM)
    const speedRatio = Math.max(0, Math.min(1.2, speedKmh / Math.max(topSpeedKmh, 1)));

    // Upshift turbo blow-off + crisp exhaust backfire pop
    if (gearbox.shiftedUp && !this.muted) {
      if (this.rpm > 4100 || throttle) {
        this.playTurboBlowOff(0.55 + rpmNorm * 0.45);
        this.playExhaustPop(0.75);
      }
      // Subtle brief torque-cut dip during gear change
      this.engineGain.gain.setTargetAtTime(0.11, t, 0.025);
    }

    // Throttle lift-off at high RPM → turbo flutter/whoosh + occasional exhaust crackle
    if (this.prevThrottle && !throttle && (speedKmh > 90 || rpmNorm > 0.45) && !this.muted) {
      if (this.bovCooldown <= 0) {
        this.playTurboBlowOff(0.42 + rpmNorm * 0.5);
        this.bovCooldown = 0.55;
      }
      if (rpmNorm > 0.5 && this.backfireCooldown <= 0) {
        this.playExhaustPop(0.6);
        this.backfireCooldown = 0.48;
      }
    }
    this.prevThrottle = throttle;

    // Nitro boost ignition burst when transitioning ON
    if (nitroActive && !this.prevNitroActive && !this.muted) {
      this.playNitroIgnition();
    }
    this.prevNitroActive = nitroActive;

    // +25% engine pitch boost while Nitro is active
    const nitroPitchMult = nitroActive ? 1.25 : 1.0;

    // Smooth playbackRate (0.75 to 2.2) mapped from RPM (1000..8000) + Nitro +25%
    const baseRate = 0.75 + rpmNorm * (2.2 - 0.75);
    const playbackRate = Math.min(2.75, baseRate * nitroPitchMult);

    if (this.usingMp3Engine && this.engineBufferSrc) {
      this.engineBufferSrc.playbackRate.setTargetAtTime(playbackRate, t, 0.04);
    } else if (this.synthOsc1 && this.synthOsc2 && this.synthOsc3 && this.synthSubOsc) {
      // Built-in sawtooth/lowpass synthesizer mirrors exact RPM & 6-speed gearbox curve
      const baseFreq = (52 + rpmNorm * 148 + (gearbox.gear - 1) * 10 + speedRatio * 26) * nitroPitchMult;
      this.synthOsc1.frequency.setTargetAtTime(baseFreq, t, 0.035);
      this.synthOsc2.frequency.setTargetAtTime(baseFreq * 1.996, t, 0.035);
      this.synthOsc3.frequency.setTargetAtTime(baseFreq * 1.498, t, 0.035);
      this.synthSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);
    }

    // Dynamic BiquadFilter cutoff frequency driven by RPM, throttle load & Nitro
    const cutoff =
      300 +
      rpmNorm * 1650 +
      (throttle ? 380 : -90) +
      speedRatio * 520 +
      (nitroActive ? 820 : 0);
    this.engineFilter.frequency.setTargetAtTime(Math.max(220, Math.min(4800, cutoff)), t, 0.045);

    const targetEngineGain = this.shiftTimer > 0.09
      ? 0.14
      : throttle
        ? 0.28 + rpmNorm * 0.12 + (nitroActive ? 0.06 : 0)
        : 0.14 + rpmNorm * 0.06;
    this.engineGain.gain.setTargetAtTime(targetEngineGain, t, 0.05);

    // Nitro continuous jet/nitrous whoosh + deep bass flame rumble loop
    if (this.nitroNoiseGain && this.nitroFilter && this.nitroRumbleGain && this.nitroRumbleOsc) {
      this.nitroNoiseGain.gain.setTargetAtTime(nitroActive ? 0.34 : 0, t, 0.055);
      this.nitroRumbleGain.gain.setTargetAtTime(nitroActive ? 0.28 : 0, t, 0.065);
      if (nitroActive) {
        this.nitroFilter.frequency.setTargetAtTime(720 + rpmNorm * 580, t, 0.08);
        this.nitroRumbleOsc.frequency.setTargetAtTime(48 + rpmNorm * 22, t, 0.08);
      }
    }

    // Tire screech & rapid high-speed lane-switch squeal
    const rapidLaneSwitch =
      speedKmh > 105 ? Math.max(0, Math.min(1, (Math.abs(lateralVel) - 4.2) / 5.5)) : 0;
    const combinedScreech = Math.max(
      drifting ? 0.85 : 0,
      screechIntensity,
      rapidLaneSwitch * 0.9
    );

    if (this.screechGain && this.screechFilter && this.screechPeakFilter) {
      this.screechGain.gain.setTargetAtTime(combinedScreech * 0.17, t, 0.045);
      this.screechFilter.frequency.setTargetAtTime(1450 + combinedScreech * 520 + rpmNorm * 240, t, 0.05);
      this.screechPeakFilter.frequency.setTargetAtTime(2480 + combinedScreech * 380, t, 0.05);
    }

    return gearbox;
  }

  /**
   * Subtle turbo blow-off valve flutter / whoosh on upshift or throttle lift-off.
   * @param {number} [intensity=0.7]
   */
  playTurboBlowOff(intensity = 0.7) {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = Math.max(0.15, Math.min(1, intensity)) * 0.16;

    // 3 rapid flutter pulses mimicking a turbo BOV
    const pulses = [0, 0.075, 0.145];
    pulses.forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2700 - idx * 420, t + offset);
      filter.frequency.exponentialRampToValueAtTime(1150, t + offset + 0.085);
      filter.Q.value = 3.2;

      const gain = this.ctx.createGain();
      const pulseAmp = vol * (idx === 0 ? 1.0 : idx === 1 ? 0.58 : 0.32);
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(pulseAmp, t + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.09);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t + offset);
      src.stop(t + offset + 0.11);
    });
  }

  /**
   * Crisp exhaust backfire crackle pop on high-RPM upshift or lift-off.
   * @param {number} [intensity=0.7]
   */
  playExhaustPop(intensity = 0.7) {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1, intensity)) * 0.22;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.09);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.12);

    // Subtle low thump body
    this.playTone(108, 0.08, amp * 0.55, 'sawtooth');
  }

  /**
   * High-energy Nitrous ignition burst + sub flame punch when Nitro activates.
   */
  playNitroIgnition() {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // Rising jet ignition sweep
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.16);
    filter.frequency.exponentialRampToValueAtTime(760, t + 0.55);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.42, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.6);

    // Sub punch thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    og.gain.setValueAtTime(0.42, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  /**
   * Realistic metallic impact crunch + glass shatter on traffic/wall collision.
   * @param {boolean} [heavy=true] - True for traffic/car crash (adds glass shatter), false for guardrail scrape
   */
  playImpact(heavy = true) {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Low chassis thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(heavy ? 145 : 115, t);
    thud.frequency.exponentialRampToValueAtTime(28, t + (heavy ? 0.28 : 0.16));
    thudGain.gain.setValueAtTime(heavy ? 0.44 : 0.26, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.32 : 0.18));
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.34);

    // 2. Metallic crunch noise burst
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const crunchFilter = this.ctx.createBiquadFilter();
    crunchFilter.type = 'bandpass';
    crunchFilter.frequency.setValueAtTime(heavy ? 980 : 1400, t);
    crunchFilter.Q.value = heavy ? 1.8 : 3.2;
    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(heavy ? 0.42 : 0.22, t);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.26 : 0.14));
    crunch.connect(crunchFilter);
    crunchFilter.connect(crunchGain);
    crunchGain.connect(this.sfxGain);
    crunch.start(t);
    crunch.stop(t + 0.28);

    // 3. Inharmonic metallic ring clang
    const clangFreqs = heavy ? [312, 467, 718] : [540, 890];
    clangFreqs.forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.19);
      g.gain.setValueAtTime(heavy ? 0.11 : 0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.23);
    });

    // 4. Glass shatter shards (on traffic/car collision)
    if (heavy) {
      const shards = 7;
      for (let i = 0; i < shards; i++) {
        const delay = 0.02 + Math.random() * 0.16;
        const shardSrc = this.ctx.createBufferSource();
        shardSrc.buffer = this.noiseBuffer;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3400 + Math.random() * 2800, t + delay);

        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.001, t + delay);
        sg.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.07, t + delay + 0.005);
        sg.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.055 + Math.random() * 0.06);

        shardSrc.connect(hp);
        hp.connect(sg);
        sg.connect(this.sfxGain);
        shardSrc.start(t + delay);
        shardSrc.stop(t + delay + 0.13);

        // Tiny bright glass tinkles
        if (i < 4) {
          const tink = this.ctx.createOscillator();
          const tg = this.ctx.createGain();
          tink.type = 'sine';
          tink.frequency.setValueAtTime(2600 + Math.random() * 3200, t + delay);
          tg.gain.setValueAtTime(0.045, t + delay);
          tg.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.07);
          tink.connect(tg);
          tg.connect(this.sfxGain);
          tink.start(t + delay);
          tink.stop(t + delay + 0.08);
        }
      }
    }
  }

  /**
   * Convenience alias for traffic collisions.
   */
  playCrash() {
    this.playImpact(true);
  }

  /**
   * Crisp bright dual-note chime on coin pickup or reward claim.
   */
  playCoin() {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [
      { freq: 987.77, delay: 0, dur: 0.11, vol: 0.22 },   // B5
      { freq: 1318.51, delay: 0.058, dur: 0.24, vol: 0.24 }, // E6
      { freq: 1975.53, delay: 0.062, dur: 0.18, vol: 0.08 }, // sparkle overtone
    ];
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t + n.delay);
      g.gain.setValueAtTime(n.vol, t + n.delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.delay + n.dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + n.delay);
      osc.stop(t + n.delay + n.dur + 0.02);
    }
  }

  /**
   * Mechanical pneumatic air-wrench ("zzzt-zzzt!") SFX for equipping parts / upgrades in the Garage.
   */
  playAirWrench() {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // Two short pneumatic ratchet bursts
    const bursts = [
      { start: 0, dur: 0.16, baseHz: 245 },
      { start: 0.19, dur: 0.13, baseHz: 295 },
    ];
    for (const b of bursts) {
      // Buzzing impact ratchet tone modulated by LFO
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.baseHz, t + b.start);
      osc.frequency.exponentialRampToValueAtTime(b.baseHz * 1.48, t + b.start + b.dur);

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'square';
      lfo.frequency.value = 38; // rapid pneumatic hammer impacts
      lfoGain.gain.value = 0.09;

      const oscGain = this.ctx.createGain();
      oscGain.gain.setValueAtTime(0.11, t + b.start);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + b.start + b.dur);

      lfo.connect(lfoGain);
      lfoGain.connect(oscGain.gain);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 2.1;

      osc.connect(bp);
      bp.connect(oscGain);
      oscGain.connect(this.sfxGain);

      osc.start(t + b.start);
      lfo.start(t + b.start);
      osc.stop(t + b.start + b.dur + 0.02);
      lfo.stop(t + b.start + b.dur + 0.02);

      // Compressed air hiss layer
      const hiss = this.ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2200;
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(0.12, t + b.start);
      hg.gain.exponentialRampToValueAtTime(0.001, t + b.start + b.dur + 0.04);
      hiss.connect(hp);
      hp.connect(hg);
      hg.connect(this.sfxGain);
      hiss.start(t + b.start);
      hiss.stop(t + b.start + b.dur + 0.05);
    }
  }

  /**
   * Subtle mechanical click for UI tabs and camera presets.
   */
  playUiClick() {
    this.playTone(540, 0.045, 0.08, 'triangle');
  }

  /**
   * Realistic metallic supercar door latch click (open) or cushioned door thud + latch (close).
   * @param {boolean} opening
   */
  playDoorLatch(opening = true) {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    if (opening) {
      // Crisp metallic handle click + unlatch release
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, t);
      bp.Q.value = 3.2;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.18, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(this.sfxGain);
      click.start(t);
      click.stop(t + 0.07);

      const clunk = this.ctx.createOscillator();
      clunk.type = 'triangle';
      clunk.frequency.setValueAtTime(165, t + 0.025);
      clunk.frequency.exponentialRampToValueAtTime(72, t + 0.11);
      const clg = this.ctx.createGain();
      clg.gain.setValueAtTime(0.16, t + 0.025);
      clg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      clunk.connect(clg);
      clg.connect(this.sfxGain);
      clunk.start(t + 0.025);
      clunk.stop(t + 0.13);
    } else {
      // Solid cushioned supercar door slam thud + double latch click
      const thud = this.ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(110, t);
      thud.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.32, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(t);
      thud.stop(t + 0.19);

      const latch = this.ctx.createBufferSource();
      latch.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, t);
      bp.Q.value = 2.4;
      const lg = this.ctx.createGain();
      lg.gain.setValueAtTime(0.14, t);
      lg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      latch.connect(bp);
      bp.connect(lg);
      lg.connect(this.sfxGain);
      latch.start(t);
      latch.stop(t + 0.08);
    }
  }

  /**
   * @param {number} freq
   * @param {number} duration
   * @param {number} [volume=0.22]
   * @param {OscillatorType} [type='triangle']
   */
  playTone(freq, duration, volume = 0.22, type = 'triangle') {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /**
   * @param {boolean} go
   */
  playCountdown(go) {
    if (go) {
      this.playTone(880, 0.42, 0.28, 'triangle');
      this.playTone(1174.66, 0.45, 0.16, 'sine');
    } else {
      this.playTone(440, 0.16, 0.22, 'triangle');
    }
  }

  playNearMiss() {
    this.playCoin();
  }

  playBoostPad() {
    this.playTurboBlowOff(0.85);
    this.playTone(320, 0.22, 0.14, 'sawtooth');
    window.setTimeout(() => this.playTone(640, 0.2, 0.13, 'triangle'), 40);
  }

  playFinish() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, 0.34, 0.18, 'triangle'), i * 110);
    });
  }

  dispose() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    this.pauseLoops();
    try {
      this.engineBufferSrc?.stop();
      this.synthOsc1?.stop();
      this.synthOsc2?.stop();
      this.synthOsc3?.stop();
      this.synthSubOsc?.stop();
      this.screechSrc?.stop();
      this.nitroNoiseSrc?.stop();
      this.nitroRumbleOsc?.stop();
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

export const audioManager = new AudioManager();
export default audioManager;
