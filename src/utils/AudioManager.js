// @ts-check

/**
 * Clean, warm, relaxing Web Audio API sound engine for Apex Run / Sports Car Rasing Simulator.
 *
 * Design philosophy:
 * - Pure `sine` and soft `triangle` waves ONLY (zero harsh sawtooth, zero square, zero white noise hiss).
 * - Smooth 1.0s fade-in on first user gesture so audio never clicks or pops.
 * - Warm, rich grand-tourer engine purr (110–380 Hz) through a smooth 900 Hz low-pass filter.
 * - Clear, full low-end thump & smooth pitch dip on automatic or manual gear shifts.
 * - Airy warm brown-noise breeze + sub-bass swell for Nitro boost (no turbine screams).
 * - Very soft rubber-on-asphalt low hum during turns & gentle cushioned low thud on impacts.
 * - Optional slow lo-fi ambient synth chord pad (pure sine waves, slow attack/release) for menus & night cruising.
 * - Smooth mute/unmute fade to zero.
 */

const RPM_MIN = 1000;
const RPM_MAX = 8000;

// Warm, slow ambient chord progression (Hz) — Fmaj7 -> Em7 -> Dm9 -> Cmaj7
const AMBIENT_CHORDS = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.0, 329.63], // Dm9
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
];

/**
 * @typedef {Object} EngineTelemetry
 * @property {boolean} active - Whether engine purr should be audible
 * @property {number} speedKmh - Current car speed in km/h
 * @property {number} topSpeedKmh - Car's top speed in km/h
 * @property {boolean} throttle - Whether gas pedal is pressed
 * @property {boolean} [drifting] - Whether the car is turning hard / drifting
 * @property {boolean} [nitroActive] - Whether Nitro boost is active
 * @property {number} [lateralVel] - Current lateral speed (m/s)
 * @property {number} [screechIntensity] - Optional override grip hum intensity (0–1)
 */

/**
 * @typedef {Object} GearboxState
 * @property {number} gear - 1..6
 * @property {number} rpm - 1000..8000
 * @property {number} rpmRatio - 0..1 normalized between RPM_MIN and RPM_MAX
 * @property {boolean} shiftedUp
 * @property {boolean} shiftedDown
 */

export class AudioManager {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.masterGain = null;
    /** @type {DynamicsCompressorNode | null} */
    this.compressor = null;
    /** @type {GainNode | null} */
    this.sfxGain = null;

    // Warm deep purring engine (pure sine + soft triangle through 250–450 Hz lowpass)
    /** @type {OscillatorNode | null} */
    this.engineSubOsc = null;
    /** @type {OscillatorNode | null} */
    this.engineCoreOsc = null;
    /** @type {OscillatorNode | null} */
    this.engineWarmOsc = null;
    /** @type {OscillatorNode | null} */
    this.engineAirOsc = null;
    /** @type {BiquadFilterNode | null} */
    this.engineFilter = null;
    /** @type {GainNode | null} */
    this.engineGain = null;

    // Deep smooth brown-noise buffer (used for breeze boost & muffled asphalt hum — never harsh white noise)
    /** @type {AudioBuffer | null} */
    this.brownNoiseBuffer = null;

    // Soft muffled rubber-on-asphalt hum during turns
    /** @type {AudioBufferSourceNode | null} */
    this.gripHumSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.gripHumFilter = null;
    /** @type {GainNode | null} */
    this.gripHumGain = null;

    // Airy warm breeze + sub-bass swell for Nitro boost
    /** @type {AudioBufferSourceNode | null} */
    this.nitroBreezeSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroBreezeFilter = null;
    /** @type {GainNode | null} */
    this.nitroBreezeGain = null;
    /** @type {OscillatorNode | null} */
    this.nitroSwellOsc = null;
    /** @type {GainNode | null} */
    this.nitroSwellGain = null;

    // Relaxing ambient lo-fi synth chord pad (pure sine waves, slow attack & release)
    /** @type {GainNode | null} */
    this.ambientGain = null;
    /** @type {BiquadFilterNode | null} */
    this.ambientFilter = null;
    this.ambientChordIndex = 0;
    /** @type {number | null} */
    this.ambientTimer = null;
    this.ambientEnabled = true;
    this.ambientTargetGain = 0.25; // clear, comfortable ambient presence

    // Mixer state (starts strictly paused & silent until active racing begins)
    this.initialized = false;
    this.muted = false;
    this.volume = 1.0; // 0..1 (default 100% for clear phone speaker playback)
    this.loopsPaused = true;
    this.lastActive = false;
    this.hasFadedIn = false;
    /** @type {number | null} */
    this._suspendTimer = null;

    // 6-speed gearbox simulation state
    this.gear = 1;
    this.rpm = RPM_MIN;
    this.targetRpm = RPM_MIN;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.shiftDip = 0;
    this.lastUpdateMs = 0;
    this.prevNitroActive = false;

    /** @type {() => void} */
    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.pauseLoops();
      } else if (typeof document !== 'undefined' && !document.hidden && !this.muted) {
        this._scheduleAmbientLoop();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
  }

  /**
   * Unlocks the Web Audio API context on the first user gesture and fades audio in smoothly over 1.0s.
   */
  unlock() {
    if (this.initialized) {
      if (!this.loopsPaused && !this.muted && this.ctx && this.ctx.state === 'suspended') {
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

      const t = ctx.currentTime;

      // DynamicsCompressorNode (-18dB threshold, 4:1 ratio) so output projects loudly & cleanly on phone speakers without clipping
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-18, t);
      compressor.knee.setValueAtTime(24, t);
      compressor.ratio.setValueAtTime(4, t);
      compressor.attack.setValueAtTime(0.008, t);
      compressor.release.setValueAtTime(0.16, t);
      compressor.connect(ctx.destination);
      this.compressor = compressor;

      // Master bus ALWAYS starts at 0 so Menu, Garage, Countdown, Pause & Finish stay 100% silent
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, t);
      master.connect(compressor);
      this.masterGain = master;

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 1.0;
      sfxGain.connect(master);
      this.sfxGain = sfxGain;

      // Warm deep Brownian noise buffer (3s) for soft breeze & muffled asphalt texture
      const noiseLen = Math.floor(ctx.sampleRate * 3.0);
      const brownBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const brownData = brownBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < noiseLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.024 * white) / 1.024;
        brownData[i] = lastOut * 2.8;
      }
      // Subtle crossfade at loop seam so looping is completely seamless
      const fadeSamples = Math.min(2048, Math.floor(noiseLen * 0.05));
      for (let i = 0; i < fadeSamples; i++) {
        const w = i / fadeSamples;
        brownData[noiseLen - fadeSamples + i] =
          brownData[noiseLen - fadeSamples + i] * (1 - w) + brownData[i] * w;
      }
      this.brownNoiseBuffer = brownBuffer;

      // --- 1. Warm, Clear Supercar Purring Engine (layered sine + triangle, 110–380 Hz, 900 Hz LPF) ---
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineFilter.Q.value = 0.7;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      engineFilter.connect(engineGain);
      engineGain.connect(master);

      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Deep velvet sub fundamental (sine)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 55;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.32;

      // Warm triangle core body (110–380 Hz, projects clearly on phone speakers)
      const coreOsc = ctx.createOscillator();
      coreOsc.type = 'triangle';
      coreOsc.frequency.value = 110;
      const coreGain = ctx.createGain();
      coreGain.gain.value = 0.42;

      // Smooth warm fifth (sine) for rich luxury supercar fullness
      const warmOsc = ctx.createOscillator();
      warmOsc.type = 'sine';
      warmOsc.frequency.value = 165;
      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.24;

      // Subtle upper octave shimmer (triangle) rolled off cleanly by 900 Hz LPF
      const airOsc = ctx.createOscillator();
      airOsc.type = 'triangle';
      airOsc.frequency.value = 220;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.14;

      subOsc.connect(subGain);
      subGain.connect(engineFilter);
      coreOsc.connect(coreGain);
      coreGain.connect(engineFilter);
      warmOsc.connect(warmGain);
      warmGain.connect(engineFilter);
      airOsc.connect(airGain);
      airGain.connect(engineFilter);

      subOsc.start();
      coreOsc.start();
      warmOsc.start();
      airOsc.start();

      this.engineSubOsc = subOsc;
      this.engineCoreOsc = coreOsc;
      this.engineWarmOsc = warmOsc;
      this.engineAirOsc = airOsc;

      // --- 2. Very Soft Muffled Rubber-on-Asphalt Hum during turns ---
      const gripSrc = ctx.createBufferSource();
      gripSrc.buffer = brownBuffer;
      gripSrc.loop = true;

      const gripFilter = ctx.createBiquadFilter();
      gripFilter.type = 'lowpass';
      gripFilter.frequency.value = 320;
      gripFilter.Q.value = 0.7;

      const gripGain = ctx.createGain();
      gripGain.gain.value = 0;

      gripSrc.connect(gripFilter);
      gripFilter.connect(gripGain);
      gripGain.connect(master);
      gripSrc.start();

      this.gripHumSrc = gripSrc;
      this.gripHumFilter = gripFilter;
      this.gripHumGain = gripGain;

      // --- 3. Soft Airy Breeze Whoosh + Warm Sub-Bass Swell for Nitro ---
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = brownBuffer;
      nitroSrc.loop = true;

      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 340;
      nitroFilter.Q.value = 0.8;

      const nitroBreezeGain = ctx.createGain();
      nitroBreezeGain.gain.value = 0;

      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroBreezeGain);
      nitroBreezeGain.connect(master);
      nitroSrc.start();

      const swellOsc = ctx.createOscillator();
      swellOsc.type = 'sine';
      swellOsc.frequency.value = 54;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0;

      swellOsc.connect(swellGain);
      swellGain.connect(master);
      swellOsc.start();

      this.nitroBreezeSrc = nitroSrc;
      this.nitroBreezeFilter = nitroFilter;
      this.nitroBreezeGain = nitroBreezeGain;
      this.nitroSwellOsc = swellOsc;
      this.nitroSwellGain = swellGain;

      // --- 4. Relaxing Ambient Lo-Fi Synth Chord Pad (Menu & Open-Road/Night Cruise) ---
      const ambientFilter = ctx.createBiquadFilter();
      ambientFilter.type = 'lowpass';
      ambientFilter.frequency.value = 820;
      ambientFilter.Q.value = 0.5;

      const ambientGain = ctx.createGain();
      ambientGain.gain.setValueAtTime(0, t);

      ambientFilter.connect(ambientGain);
      ambientGain.connect(master);

      this.ambientFilter = ambientFilter;
      this.ambientGain = ambientGain;

      this.initialized = true;
      this.lastUpdateMs = performance.now();

      // Keep AudioContext suspended & completely silent until active racing calls resumeLoops()
      if (this.loopsPaused && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    } catch {
      // Fail gracefully on restricted audio devices
    }
  }

  _scheduleAmbientLoop() {
    if (typeof window === 'undefined' || this.ambientTimer !== null || this.loopsPaused) return;
    this.ambientTimer = window.setInterval(() => {
      if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
      if (this.muted || this.loopsPaused || !this.ambientEnabled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      this._playNextAmbientChord();
    }, 6800);
  }

  _stopAmbientLoop() {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  _playNextAmbientChord() {
    if (!this.ctx || !this.ambientFilter || this.muted || this.loopsPaused || !this.ambientEnabled) return;
    const t = this.ctx.currentTime;
    const chord = AMBIENT_CHORDS[this.ambientChordIndex % AMBIENT_CHORDS.length];
    this.ambientChordIndex = (this.ambientChordIndex + 1) % AMBIENT_CHORDS.length;

    const attack = 2.4;
    const hold = 3.2;
    const release = 3.6;
    const total = attack + hold + release;

    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.ambientFilter) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      // Very subtle gentle analog warmth detune
      osc.frequency.setValueAtTime(freq * (1 + (idx - 1.5) * 0.0012), t);

      const g = this.ctx.createGain();
      const peak = idx === 0 ? 0.34 : 0.21;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak * 0.92, t + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + total);

      osc.connect(g);
      g.connect(this.ambientFilter);
      osc.start(t);
      osc.stop(t + total + 0.1);
    });
  }

  /**
   * Adjusts ambient pad softness based on scene context ('menu' | 'cruise' | 'night' | 'race' | 'paused').
   * Strictly stays silent (0) on menu, pause, and finish screens.
   * @param {'menu' | 'cruise' | 'night' | 'race' | 'paused'} mode
   */
  setAmbientContext(mode) {
    if (mode === 'paused' || mode === 'menu') {
      this.ambientTargetGain = 0;
    } else if (mode === 'night') {
      this.ambientTargetGain = 0.25;
    } else if (mode === 'cruise') {
      this.ambientTargetGain = 0.22;
    } else {
      this.ambientTargetGain = 0.16;
    }

    if (this.ctx && this.ambientGain) {
      const target = this.muted || this.loopsPaused ? 0 : this.ambientTargetGain;
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
    }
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
   * @param {number} value
   */
  setVolume(value) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1.0));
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
    const shouldSound = !this.muted && !this.loopsPaused;
    const target = shouldSound ? this.volume : 0;
    // Smooth click-free fade to zero on mute/pause or warm fade back in when racing resumes
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setTargetAtTime(target, t, shouldSound ? 0.16 : 0.08);
    if (shouldSound && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Immediately zeroes ALL audio gains (master, engine, grip, nitro, ambient) and suspends AudioContext
   * so Menu, Garage, Countdown, Pause, and Race Finish are 100% silent.
   */
  pauseLoops() {
    this.loopsPaused = true;
    this.lastActive = false;
    this.prevNitroActive = false;
    this._stopAmbientLoop();

    if (this._suspendTimer !== null) {
      window.clearTimeout(this._suspendTimer);
      this._suspendTimer = null;
    }

    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(0, t, 0.03);
    }
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.025);
    if (this.gripHumGain) this.gripHumGain.gain.setTargetAtTime(0, t, 0.025);
    if (this.nitroBreezeGain) this.nitroBreezeGain.gain.setTargetAtTime(0, t, 0.025);
    if (this.nitroSwellGain) this.nitroSwellGain.gain.setTargetAtTime(0, t, 0.025);
    if (this.ambientGain) this.ambientGain.gain.setTargetAtTime(0, t, 0.025);

    if (this.ctx.state === 'running' && typeof window !== 'undefined') {
      this._suspendTimer = window.setTimeout(() => {
        this._suspendTimer = null;
        if (this.loopsPaused && this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      }, 90);
    }
  }

  /**
   * Resumes AudioContext and smoothly fades master audio in ONLY when active racing starts.
   */
  resumeLoops() {
    if (this._suspendTimer !== null) {
      window.clearTimeout(this._suspendTimer);
      this._suspendTimer = null;
    }
    this.loopsPaused = false;
    this.lastUpdateMs = performance.now();

    if (!this.initialized) {
      this.unlock();
    }
    if (!this.ctx) return;

    if (!this.muted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const t = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(t);
      const target = this.muted ? 0 : this.volume;
      if (!this.hasFadedIn) {
        this.hasFadedIn = true;
        this.masterGain.gain.setValueAtTime(0, t);
        if (target > 0) {
          this.masterGain.gain.linearRampToValueAtTime(target, t + 1.0);
        }
      } else {
        this.masterGain.gain.setTargetAtTime(target, t, 0.14);
      }
    }

    if (this.ambientGain && this.ambientEnabled && !this.muted && this.ambientTargetGain > 0) {
      this.ambientGain.gain.setTargetAtTime(this.ambientTargetGain, t, 0.6);
      this._playNextAmbientChord();
      this._scheduleAmbientLoop();
    }
  }

  resetGearbox() {
    this.gear = 1;
    this.rpm = RPM_MIN;
    this.targetRpm = RPM_MIN;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.shiftDip = 0;
    this.prevNitroActive = false;
  }

  /**
   * Simulates a smooth 6-speed grand-tourer automatic gearbox (1000–8000 RPM).
   *
   * @param {number} speedKmh
   * @param {number} topSpeedKmh
   * @param {boolean} throttle
   * @param {number} dt
   * @returns {GearboxState}
   */
  computeGearbox(speedKmh, topSpeedKmh, throttle, dt) {
    const gearMaxSpeeds = [
      topSpeedKmh * 0.17,
      topSpeedKmh * 0.34,
      topSpeedKmh * 0.5,
      topSpeedKmh * 0.67,
      topSpeedKmh * 0.84,
      topSpeedKmh * 1.68,
    ];
    const gearMinSpeeds = [
      0,
      topSpeedKmh * 0.12,
      topSpeedKmh * 0.28,
      topSpeedKmh * 0.44,
      topSpeedKmh * 0.6,
      topSpeedKmh * 0.77,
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
      rawRpm = throttle ? 2600 : RPM_MIN + 100;
    }

    let shiftedUp = false;
    let shiftedDown = false;

    if (this.shiftCooldown <= 0) {
      const upshiftRpm = throttle ? 7300 : 5900;
      if (this.gear < 6 && (rawRpm >= upshiftRpm || clampedSpeed > maxG * 0.98)) {
        this.gear += 1;
        this.shiftTimer = 0.22;
        this.shiftCooldown = 0.32;
        shiftedUp = true;
      } else if (this.gear > 1 && (rawRpm <= 2700 || clampedSpeed < minG * 0.92)) {
        this.gear -= 1;
        this.shiftTimer = 0.14;
        this.shiftCooldown = 0.26;
        shiftedDown = true;
      }
    }

    const nMax = gearMaxSpeeds[this.gear - 1];
    const nMin = gearMinSpeeds[this.gear - 1];
    const nSpan = Math.max(nMax - nMin, 18);
    const nRatio = Math.max(0, Math.min(1.04, (clampedSpeed - nMin) / nSpan));
    let nextTarget = RPM_MIN + nRatio * (RPM_MAX - RPM_MIN);
    if (clampedSpeed < 3) {
      nextTarget = throttle ? 2700 : RPM_MIN;
    }

    if (shiftedUp) {
      this.rpm = Math.max(RPM_MIN + 1200, this.rpm - 2100);
    } else if (shiftedDown) {
      this.rpm = Math.min(RPM_MAX - 400, this.rpm + 700);
    }

    this.targetRpm = Math.max(RPM_MIN, Math.min(RPM_MAX, nextTarget));
    const lerpRate = this.shiftTimer > 0 ? 5.2 : throttle ? 8.2 : 5.6;
    this.rpm += (this.targetRpm - this.rpm) * Math.min(1, dt * lerpRate);
    this.rpm = Math.max(RPM_MIN, Math.min(RPM_MAX, this.rpm));

    const rpmRatio = (this.rpm - RPM_MIN) / (RPM_MAX - RPM_MIN);
    return { gear: this.gear, rpm: this.rpm, rpmRatio, shiftedUp, shiftedDown };
  }

  /**
   * Gentle per-frame modulation of the warm engine purr, soft asphalt grip hum, and airy nitro breeze.
   *
   * @param {EngineTelemetry} telemetry
   * @returns {GearboxState}
   */
  updateEngine(telemetry) {
    const nowMs = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastUpdateMs) / 1000));
    this.lastUpdateMs = nowMs;

    if (this.shiftDip > 0) {
      this.shiftDip = Math.max(0, this.shiftDip - dt * 2.8);
    }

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
      this.prevNitroActive = nitroActive;
      return gearbox;
    }

    const t = this.ctx.currentTime;
    const rpmNorm = gearbox.rpmRatio;
    const speedRatio = Math.max(0, Math.min(1.15, speedKmh / Math.max(topSpeedKmh, 1)));

    // Gentle muffled shift thump + smooth pitch dip (never harsh pops or metallic clanks)
    if (gearbox.shiftedUp) {
      this.triggerSoftGearShift(true);
    } else if (gearbox.shiftedDown && speedKmh > 60) {
      this.triggerSoftGearShift(false);
    }

    // Soft nitro breeze ignition swell when transitioning ON
    if (nitroActive && !this.prevNitroActive) {
      this.playNitroIgnition();
    }
    this.prevNitroActive = nitroActive;

    // Smooth supercar pitch curve (110 Hz – 380 Hz base pitch for clear phone speaker projection)
    const dipFactor = 1.0 - this.shiftDip * 0.16;
    const nitroLift = nitroActive ? 1.08 : 1.0;
    const baseFreq = (110 + speedRatio * 170 + rpmNorm * 100) * dipFactor * nitroLift;

    if (this.engineSubOsc && this.engineCoreOsc && this.engineWarmOsc && this.engineAirOsc) {
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.07);
      this.engineCoreOsc.frequency.setTargetAtTime(baseFreq, t, 0.07);
      this.engineWarmOsc.frequency.setTargetAtTime(baseFreq * 1.5, t, 0.08);
      this.engineAirOsc.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.09);
    }

    // Warm 900 Hz low-pass filter so the supercar purr is full and strong without buzz
    const cutoff = 680 + speedRatio * 140 + rpmNorm * 80 + (throttle ? 40 : -30) + (nitroActive ? 35 : 0);
    this.engineFilter.frequency.setTargetAtTime(Math.max(620, Math.min(900, cutoff)), t, 0.09);

    // Clearly audible engine gain: 0.65 on GAS/Nitro, 0.25 coasting, 0 when parked at 0 KM/H with no gas
    const isParkedSilent = speedKmh < 1.5 && !throttle && !nitroActive;
    const rawEngineGain = throttle || nitroActive ? 0.65 : 0.25;
    const targetEngineGain = isParkedSilent ? 0 : rawEngineGain * (1.0 - this.shiftDip * 0.22);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : targetEngineGain, t, throttle ? 0.1 : 0.14);

    // Clear, satisfying boost whoosh + warm sub-bass swell (0.65 gain, rolled off cleanly below 1100 Hz)
    if (this.nitroBreezeGain && this.nitroBreezeFilter && this.nitroSwellGain && this.nitroSwellOsc) {
      this.nitroBreezeGain.gain.setTargetAtTime(nitroActive && !this.muted ? 0.65 : 0, t, 0.12);
      this.nitroSwellGain.gain.setTargetAtTime(nitroActive && !this.muted ? 0.65 : 0, t, 0.16);
      if (nitroActive) {
        this.nitroBreezeFilter.frequency.setTargetAtTime(520 + speedRatio * 340, t, 0.16);
        this.nitroSwellOsc.frequency.setTargetAtTime(84 + speedRatio * 36, t, 0.16);
      }
    }

    // Moderately audible muffled rubber-on-asphalt tire hum (0.30 max gain, rolled off below 1200 Hz)
    const turnIntensity =
      speedKmh > 65 ? Math.max(0, Math.min(1, (Math.abs(lateralVel) - 2.4) / 6.0)) : 0;
    const gripAmount = Math.max(drifting ? 0.85 : 0, screechIntensity * 0.8, turnIntensity * 0.78);

    if (this.gripHumGain && this.gripHumFilter) {
      this.gripHumGain.gain.setTargetAtTime(this.muted ? 0 : gripAmount * 0.3, t, 0.1);
      this.gripHumFilter.frequency.setTargetAtTime(Math.min(1150, 260 + gripAmount * 420), t, 0.12);
    }

    return gearbox;
  }

  /**
   * Gentle, muffled low-end thump with smooth pitch dip on gear shifts.
   * @param {boolean} [isUp=true]
   */
  triggerSoftGearShift(isUp = true) {
    this.shiftDip = isUp ? 0.85 : 0.45;
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const startHz = isUp ? 148 : 122;
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(64, t + 0.16);

    lp.type = 'lowpass';
    lp.frequency.value = 680;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(isUp ? 0.65 : 0.52, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  /**
   * Soft airy breeze puff (replaces loud turbo blow-off valves).
   * @param {number} [intensity=0.5]
   */
  playTurboBlowOff(intensity = 0.5) {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.brownNoiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const amp = Math.max(0.1, Math.min(1, intensity)) * 0.09;

    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(220, t + 0.26);
    bp.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.3);
  }

  /**
   * Soft muffled low shift thump (never loud backfire pops).
   * @param {number} [_intensity=0.5]
   * @param {boolean} [_doublePop=false]
   */
  playExhaustPop(_intensity = 0.5, _doublePop = false) {
    this.triggerSoftGearShift(true);
  }

  /**
   * Warm airy breeze swell when activating Nitro boost.
   */
  playNitroIgnition() {
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.brownNoiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(860, t + 0.28);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.65);
    bp.Q.value = 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.65, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.74);

    // Clear warm sub-bass swell (tuned to project cleanly on mobile speakers)
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(84, t);
    sub.frequency.exponentialRampToValueAtTime(124, t + 0.34);
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.65, t + 0.1);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.55);
  }

  /**
   * Gentle cushioned low-frequency thud on collisions (velocity-scaled, zero metallic clang or glass shatter).
   * @param {boolean} [heavy=true]
   * @param {number} [intensity=1]
   */
  playImpact(heavy = true, intensity = 1) {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const scale = Math.max(0.25, Math.min(1, Number.isFinite(intensity) ? intensity : 1));

    const thud = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    thud.type = 'sine';
    thud.frequency.setValueAtTime((heavy ? 88 : 74) * (0.9 + scale * 0.15), t);
    thud.frequency.exponentialRampToValueAtTime(30, t + (heavy ? 0.24 : 0.16));

    lp.type = 'lowpass';
    lp.frequency.value = 260;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((heavy ? 0.38 : 0.26) * scale, t + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.28 : 0.18));

    thud.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.3);
  }

  /**
   * @param {number} [intensity=1]
   */
  playCrash(intensity = 1) {
    this.playImpact(true, intensity);
  }

  /**
   * Soft warm bell-like sine chime for coin rewards & near misses.
   */
  playCoin() {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.28, vol: 0.11 }, // C5
      { freq: 659.25, delay: 0.09, dur: 0.38, vol: 0.12 }, // E5
    ];
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t + n.delay);
      g.gain.setValueAtTime(0.0001, t + n.delay);
      g.gain.linearRampToValueAtTime(n.vol, t + n.delay + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.delay + n.dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + n.delay);
      osc.stop(t + n.delay + n.dur + 0.04);
    }
  }

  /**
   * Soft tactile confirmation pulse for garage upgrades.
   */
  playAirWrench() {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(196, t);
    osc.frequency.exponentialRampToValueAtTime(294, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  /**
   * Soft warm tap sound for UI buttons.
   */
  playUiClick() {
    this.playTone(360, 0.08, 0.18, 'sine');
  }

  /**
   * Soft cushioned luxury car door latch / close thud.
   * @param {boolean} [opening=true]
   */
  playDoorLatch(opening = true) {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 130 : 94, t);
    osc.frequency.exponentialRampToValueAtTime(opening ? 68 : 40, t + (opening ? 0.11 : 0.18));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opening ? 0.09 : 0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opening ? 0.14 : 0.22));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  /**
   * @param {number} freq
   * @param {number} duration
   * @param {number} [volume=0.1]
   * @param {OscillatorType} [type='sine']
   */
  playTone(freq, duration, volume = 0.1, type = 'sine') {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted) return;
    const safeType = type === 'sawtooth' || type === 'square' ? 'sine' : type;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = safeType;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  /**
   * Gentle mellow countdown chimes.
   * @param {boolean} go
   */
  playCountdown(go) {
    if (go) {
      this.playTone(523.25, 0.45, 0.13, 'sine');
      this.playTone(659.25, 0.52, 0.09, 'sine');
    } else {
      this.playTone(329.63, 0.22, 0.1, 'sine');
    }
  }

  playNearMiss() {
    this.playCoin();
  }

  playBoostPad() {
    this.playNitroIgnition();
  }

  /**
   * Relaxing warm resolving chord on race finish.
   */
  playFinish() {
    const notes = [261.63, 329.63, 392.0, 493.88]; // Cmaj7
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, 0.9, 0.09, 'sine'), i * 140);
    });
  }

  dispose() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    this.pauseLoops();
    try {
      this.engineSubOsc?.stop();
      this.engineCoreOsc?.stop();
      this.engineWarmOsc?.stop();
      this.engineAirOsc?.stop();
      this.gripHumSrc?.stop();
      this.nitroBreezeSrc?.stop();
      this.nitroSwellOsc?.stop();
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
