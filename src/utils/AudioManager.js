// @ts-check

/**
 * Zero-latency procedural Web Audio API synthesizer engine for Apex Run.
 *
 * Works 100% offline inside browsers and Android WebView / Capacitor with zero
 * external audio file dependencies.
 *
 * Architecture:
 *   - masterGain -> DynamicsCompressorNode -> destination
 *   - engineBus  -> duckGain -> masterGain  (engine + turbo + nitro + screech + scrape)
 *   - raceSfxBus -> duckGain -> masterGain  (impacts, exhaust pops, blow-off)
 *   - uiVoiceBus -> masterGain              (UI clicks, whooshes, copy, mic, countdown, chimes)
 *
 * Speed calibration:
 *   - Normal cruising / driving band: 50 to 150 km/h
 *   - Nitro boost top speed: up to 300 km/h
 */

const RPM_MIN = 1000;
const RPM_MAX = 8200;

/**
 * @typedef {Object} EngineTelemetry
 * @property {boolean} active - Whether engine synth should be audible
 * @property {number} speedKmh - Current car speed in km/h
 * @property {number} topSpeedKmh - Car's normal top speed (typically ~145-150 km/h)
 * @property {boolean} throttle - Whether gas pedal is pressed
 * @property {boolean} [drifting] - Whether the car is drifting / sliding
 * @property {boolean} [nitroActive] - Whether Nitro boost is active
 * @property {number} [lateralVel] - Current lateral speed (m/s)
 * @property {number} [steerAngle] - Normalized steering input (-1..1)
 * @property {number} [screechIntensity] - Optional override screech intensity (0..1)
 * @property {number} [scrapeIntensity] - Continuous barrier brush scrape intensity (0..1)
 * @property {number} [reverseSpeedKmh] - Current reverse speed magnitude (0..40 km/h)
 * @property {boolean} [braking] - Whether Brake/Reverse pedal is currently held
 */

/**
 * @typedef {Object} GearboxState
 * @property {number} gear - 1..6
 * @property {number} rpm - 1000..8200
 * @property {number} rpmRatio - 0..1 normalized
 * @property {boolean} shiftedUp
 * @property {boolean} shiftedDown
 */

/**
 * @typedef {Object} AudioMixerState
 * @property {number} masterVolume
 * @property {boolean} masterMuted
 * @property {number} engineVolume
 * @property {boolean} engineMuted
 * @property {number} uiVoiceVolume
 * @property {boolean} uiVoiceMuted
 * @property {boolean} voiceDucking
 */

/**
 * Creates a smooth soft-clipping waveshaper curve for warm harmonic exhaust saturation.
 * @param {number} amount
 * @returns {Float32Array<ArrayBuffer>}
 */
function makeWarmDriveCurve(amount = 2.4) {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const norm = Math.tanh(amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * amount) / norm;
  }
  return curve;
}

/**
 * @param {number} v
 * @param {number} [fallback=1]
 */
function clamp01(v, fallback = 1) {
  const n = Number.isFinite(v) ? v : fallback;
  return Math.max(0, Math.min(1, n));
}

export class AudioManager {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {DynamicsCompressorNode | null} */
    this.compressor = null;
    /** @type {GainNode | null} */
    this.masterGain = null;
    /** @type {GainNode | null} */
    this.duckGain = null;
    /** @type {GainNode | null} */
    this.engineBus = null;
    /** @type {GainNode | null} */
    this.raceSfxBus = null;
    /** @type {GainNode | null} */
    this.uiVoiceBus = null;

    // Multi-layer sports car engine nodes
    /** @type {OscillatorNode | null} */
    this.engineSubOsc = null;
    /** @type {OscillatorNode | null} */
    this.engineSawA = null;
    /** @type {OscillatorNode | null} */
    this.engineSawB = null;
    /** @type {OscillatorNode | null} */
    this.engineTriOsc = null;
    /** @type {WaveShaperNode | null} */
    this.engineDrive = null;
    /** @type {BiquadFilterNode | null} */
    this.engineFilter = null;
    /** @type {GainNode | null} */
    this.engineGain = null;

    // Procedural noise buffers (seamless loops)
    /** @type {AudioBuffer | null} */
    this.whiteNoiseBuffer = null;
    /** @type {AudioBuffer | null} */
    this.pinkNoiseBuffer = null;
    /** @type {AudioBuffer | null} */
    this.brownNoiseBuffer = null;

    // Tire screech / drift dual-bandpass modulated loop
    /** @type {AudioBufferSourceNode | null} */
    this.screechSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.screechBpLow = null;
    /** @type {BiquadFilterNode | null} */
    this.screechBpHigh = null;
    /** @type {GainNode | null} */
    this.screechGain = null;

    // Subtle straight-cut reverse gear whine
    /** @type {OscillatorNode | null} */
    this.reverseWhineOsc = null;
    /** @type {BiquadFilterNode | null} */
    this.reverseWhineBp = null;
    /** @type {GainNode | null} */
    this.reverseWhineGain = null;

    // Continuous barrier brush / metallic scrape loop
    /** @type {AudioBufferSourceNode | null} */
    this.scrapeSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.scrapeBp = null;
    /** @type {GainNode | null} */
    this.scrapeGain = null;

    // Nitro boost multi-layer synthesizer (turbo whistle + rushing whoosh + roaring afterburner)
    /** @type {AudioBufferSourceNode | null} */
    this.nitroWhooshSrc = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroWhooshBp = null;
    /** @type {GainNode | null} */
    this.nitroWhooshGain = null;
    /** @type {OscillatorNode | null} */
    this.nitroTurboOsc = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroTurboBp = null;
    /** @type {GainNode | null} */
    this.nitroTurboGain = null;
    /** @type {OscillatorNode | null} */
    this.nitroBurnerSub = null;
    /** @type {OscillatorNode | null} */
    this.nitroBurnerSaw = null;
    /** @type {BiquadFilterNode | null} */
    this.nitroBurnerLp = null;
    /** @type {GainNode | null} */
    this.nitroBurnerGain = null;

    // Mixer state
    this.initialized = false;
    this.masterVolume = 1.0;
    this.masterMuted = false;
    this.engineVolume = 1.0;
    this.engineMuted = false;
    this.uiVoiceVolume = 1.0;
    this.uiVoiceMuted = false;
    this.voiceDucking = false;

    this.loopsPaused = true;
    this.lastActive = false;
    this.autoUnlockBound = false;

    // 6-speed gearbox simulation state
    this.gear = 1;
    this.rpm = RPM_MIN;
    this.targetRpm = RPM_MIN;
    this.shiftTimer = 0;
    this.shiftCooldown = 0;
    this.shiftDip = 0;
    this.lastUpdateMs = 0;
    this.prevNitroActive = false;
    this.nitroSpool = 0;
    this.prevScrapeAt = 0;
    this.lastScrapeBurstMs = 0;

    /** @type {() => void} */
    this._onVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        this._silenceContinuousLoops(0.03);
        if (this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      } else if (!this.masterMuted && this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    };

    /** @type {() => void} */
    this._onFirstGesture = () => {
      this.unlock();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.initialized && this.ctx && this.ctx.state === 'running') {
        this._unbindAutoUnlock();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
      this._bindAutoUnlock();
    }
  }

  _bindAutoUnlock() {
    if (this.autoUnlockBound || typeof document === 'undefined') return;
    this.autoUnlockBound = true;
    document.addEventListener('pointerdown', this._onFirstGesture, { passive: true, capture: true });
    document.addEventListener('touchstart', this._onFirstGesture, { passive: true, capture: true });
    document.addEventListener('keydown', this._onFirstGesture, { passive: true, capture: true });
  }

  _unbindAutoUnlock() {
    if (!this.autoUnlockBound || typeof document === 'undefined') return;
    this.autoUnlockBound = false;
    document.removeEventListener('pointerdown', this._onFirstGesture, true);
    document.removeEventListener('touchstart', this._onFirstGesture, true);
    document.removeEventListener('keydown', this._onFirstGesture, true);
  }

  /**
   * Generates seamless noise buffers for tire screech, scrape, impacts, and nitro afterburner.
   * @param {AudioContext} ctx
   */
  _buildNoiseBuffers(ctx) {
    const len = Math.floor(ctx.sampleRate * 2.5);
    const fade = Math.min(2048, Math.floor(len * 0.06));

    // White noise
    const whiteBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const wData = whiteBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // Pink noise (Paul Kellet's refined filter)
    const pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const pData = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
      b6 = white * 0.115926;
    }

    // Brown noise (deep warm afterburner & road rumble)
    const brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const brData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.026 * white) / 1.026;
      brData[i] = Math.max(-1, Math.min(1, lastOut * 2.9));
    }

    // Crossfade loop seams to prevent clicks
    for (const data of [wData, pData, brData]) {
      for (let i = 0; i < fade; i++) {
        const mix = i / fade;
        data[len - fade + i] = data[len - fade + i] * (1 - mix) + data[i] * mix;
      }
    }

    this.whiteNoiseBuffer = whiteBuf;
    this.pinkNoiseBuffer = pinkBuf;
    this.brownNoiseBuffer = brownBuf;
  }

  /**
   * Unlocks the Web Audio API context cleanly on the user's first gesture.
   * Safe to call repeatedly across UI events.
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
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const t = ctx.currentTime;

      // Master dynamics compressor for crisp console-grade punch on phone speakers
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, t);
      compressor.knee.setValueAtTime(18, t);
      compressor.ratio.setValueAtTime(3.6, t);
      compressor.attack.setValueAtTime(0.004, t);
      compressor.release.setValueAtTime(0.14, t);
      compressor.connect(ctx.destination);
      this.compressor = compressor;

      // Master gain bus
      const master = ctx.createGain();
      master.gain.setValueAtTime(this.masterMuted ? 0 : this.masterVolume, t);
      master.connect(compressor);
      this.masterGain = master;

      // Voice chat ducking bus (lowers engine/car SFX ~30% when a friend speaks)
      const duckGain = ctx.createGain();
      duckGain.gain.setValueAtTime(this.voiceDucking ? 0.68 : 1.0, t);
      duckGain.connect(master);
      this.duckGain = duckGain;

      // Engine & Car SFX bus
      const engineBus = ctx.createGain();
      engineBus.gain.setValueAtTime(this.engineMuted ? 0 : this.engineVolume, t);
      engineBus.connect(duckGain);
      this.engineBus = engineBus;

      // Transient Race SFX bus (impacts, pops, blow-off)
      const raceSfxBus = ctx.createGain();
      raceSfxBus.gain.setValueAtTime(this.engineMuted ? 0 : this.engineVolume, t);
      raceSfxBus.connect(duckGain);
      this.raceSfxBus = raceSfxBus;

      // UI & Race Event Chimes bus (independent from engine mute, stays responsive everywhere)
      const uiVoiceBus = ctx.createGain();
      uiVoiceBus.gain.setValueAtTime(this.uiVoiceMuted ? 0 : this.uiVoiceVolume, t);
      uiVoiceBus.connect(master);
      this.uiVoiceBus = uiVoiceBus;

      this._buildNoiseBuffers(ctx);

      // ------------------------------------------------------------------
      // 1. MULTI-LAYER SPORTS CAR ENGINE SYNTHESIZER
      //    Sawtooth A + detuned Sawtooth B + Triangle body + Sine sub-bass
      //    -> Soft saturation WaveShaper -> Dynamic Low-Pass Filter -> Gain
      // ------------------------------------------------------------------
      const engineDrive = ctx.createWaveShaper();
      engineDrive.curve = makeWarmDriveCurve(2.2);
      engineDrive.oversample = '2x';

      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.setValueAtTime(520, t);
      engineFilter.Q.setValueAtTime(1.5, t);

      const engineGain = ctx.createGain();
      engineGain.gain.setValueAtTime(0, t);

      engineDrive.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(engineBus);

      this.engineDrive = engineDrive;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Layer A: Sub-bass engine block rumble (sine, half fundamental)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(42, t);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.42, t);

      // Layer B: Primary firing sawtooth
      const sawA = ctx.createOscillator();
      sawA.type = 'sawtooth';
      sawA.frequency.setValueAtTime(84, t);
      const sawAGain = ctx.createGain();
      sawAGain.gain.setValueAtTime(0.24, t);

      // Layer C: Slightly detuned harmonic sawtooth (thickens into exotic V8/V12 growl)
      const sawB = ctx.createOscillator();
      sawB.type = 'sawtooth';
      sawB.frequency.setValueAtTime(126, t);
      sawB.detune.setValueAtTime(11, t);
      const sawBGain = ctx.createGain();
      sawBGain.gain.setValueAtTime(0.14, t);

      // Layer D: Midrange triangle intake body
      const triOsc = ctx.createOscillator();
      triOsc.type = 'triangle';
      triOsc.frequency.setValueAtTime(84, t);
      triOsc.detune.setValueAtTime(-5, t);
      const triGain = ctx.createGain();
      triGain.gain.setValueAtTime(0.32, t);

      subOsc.connect(subGain);
      subGain.connect(engineFilter); // Sub bypasses drive to stay tight and clean
      sawA.connect(sawAGain);
      sawAGain.connect(engineDrive);
      sawB.connect(sawBGain);
      sawBGain.connect(engineDrive);
      triOsc.connect(triGain);
      triGain.connect(engineDrive);

      subOsc.start();
      sawA.start();
      sawB.start();
      triOsc.start();

      this.engineSubOsc = subOsc;
      this.engineSawA = sawA;
      this.engineSawB = sawB;
      this.engineTriOsc = triOsc;

      // ------------------------------------------------------------------
      // 2. TIRE SCREECH / DRIFT LOOP (Dual-bandpass filtered pink noise)
      // ------------------------------------------------------------------
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = this.pinkNoiseBuffer;
      screechSrc.loop = true;

      const screechBpLow = ctx.createBiquadFilter();
      screechBpLow.type = 'bandpass';
      screechBpLow.frequency.setValueAtTime(1120, t);
      screechBpLow.Q.setValueAtTime(4.8, t);

      const screechBpHigh = ctx.createBiquadFilter();
      screechBpHigh.type = 'bandpass';
      screechBpHigh.frequency.setValueAtTime(2080, t);
      screechBpHigh.Q.setValueAtTime(5.4, t);

      const screechMixLow = ctx.createGain();
      screechMixLow.gain.setValueAtTime(0.65, t);
      const screechMixHigh = ctx.createGain();
      screechMixHigh.gain.setValueAtTime(0.45, t);

      const screechGain = ctx.createGain();
      screechGain.gain.setValueAtTime(0, t);

      screechSrc.connect(screechBpLow);
      screechSrc.connect(screechBpHigh);
      screechBpLow.connect(screechMixLow);
      screechBpHigh.connect(screechMixHigh);
      screechMixLow.connect(screechGain);
      screechMixHigh.connect(screechGain);
      screechGain.connect(engineBus);
      screechSrc.start();

      this.screechSrc = screechSrc;
      this.screechBpLow = screechBpLow;
      this.screechBpHigh = screechBpHigh;
      this.screechGain = screechGain;

      // ------------------------------------------------------------------
      // 2b. REVERSE GEAR WHINE (subtle straight-cut transmission hum)
      // ------------------------------------------------------------------
      const revOsc = ctx.createOscillator();
      revOsc.type = 'triangle';
      revOsc.frequency.setValueAtTime(380, t);

      const revBp = ctx.createBiquadFilter();
      revBp.type = 'bandpass';
      revBp.frequency.setValueAtTime(540, t);
      revBp.Q.setValueAtTime(2.6, t);

      const revGain = ctx.createGain();
      revGain.gain.setValueAtTime(0, t);

      revOsc.connect(revBp);
      revBp.connect(revGain);
      revGain.connect(engineBus);
      revOsc.start();

      this.reverseWhineOsc = revOsc;
      this.reverseWhineBp = revBp;
      this.reverseWhineGain = revGain;

      // ------------------------------------------------------------------
      // 3. CONTINUOUS BARRIER SCRAPE LOOP (Filtered white noise metallic hiss)
      // ------------------------------------------------------------------
      const scrapeSrc = ctx.createBufferSource();
      scrapeSrc.buffer = this.whiteNoiseBuffer;
      scrapeSrc.loop = true;

      const scrapeBp = ctx.createBiquadFilter();
      scrapeBp.type = 'bandpass';
      scrapeBp.frequency.setValueAtTime(1850, t);
      scrapeBp.Q.setValueAtTime(3.2, t);

      const scrapeGain = ctx.createGain();
      scrapeGain.gain.setValueAtTime(0, t);

      scrapeSrc.connect(scrapeBp);
      scrapeBp.connect(scrapeGain);
      scrapeGain.connect(engineBus);
      scrapeSrc.start();

      this.scrapeSrc = scrapeSrc;
      this.scrapeBp = scrapeBp;
      this.scrapeGain = scrapeGain;

      // ------------------------------------------------------------------
      // 4. NITRO BOOST MULTI-LAYER SYNTH
      //    (High-pressure turbo whistle + deep rushing whoosh + afterburner)
      // ------------------------------------------------------------------
      // 4a. Deep rushing air whoosh (brown+pink blend via white bandpass)
      const nitroWhooshSrc = ctx.createBufferSource();
      nitroWhooshSrc.buffer = this.brownNoiseBuffer;
      nitroWhooshSrc.loop = true;

      const nitroWhooshBp = ctx.createBiquadFilter();
      nitroWhooshBp.type = 'bandpass';
      nitroWhooshBp.frequency.setValueAtTime(480, t);
      nitroWhooshBp.Q.setValueAtTime(0.75, t);

      const nitroWhooshGain = ctx.createGain();
      nitroWhooshGain.gain.setValueAtTime(0, t);

      nitroWhooshSrc.connect(nitroWhooshBp);
      nitroWhooshBp.connect(nitroWhooshGain);
      nitroWhooshGain.connect(engineBus);
      nitroWhooshSrc.start();

      this.nitroWhooshSrc = nitroWhooshSrc;
      this.nitroWhooshBp = nitroWhooshBp;
      this.nitroWhooshGain = nitroWhooshGain;

      // 4b. High-pressure turbo spool-up whistle
      const nitroTurboOsc = ctx.createOscillator();
      nitroTurboOsc.type = 'sine';
      nitroTurboOsc.frequency.setValueAtTime(860, t);

      const nitroTurboBp = ctx.createBiquadFilter();
      nitroTurboBp.type = 'bandpass';
      nitroTurboBp.frequency.setValueAtTime(1100, t);
      nitroTurboBp.Q.setValueAtTime(2.5, t);

      const nitroTurboGain = ctx.createGain();
      nitroTurboGain.gain.setValueAtTime(0, t);

      nitroTurboOsc.connect(nitroTurboBp);
      nitroTurboBp.connect(nitroTurboGain);
      nitroTurboGain.connect(engineBus);
      nitroTurboOsc.start();

      this.nitroTurboOsc = nitroTurboOsc;
      this.nitroTurboBp = nitroTurboBp;
      this.nitroTurboGain = nitroTurboGain;

      // 4c. Roaring afterburner rumble (sub sine + low-passed saw)
      const nitroBurnerSub = ctx.createOscillator();
      nitroBurnerSub.type = 'sine';
      nitroBurnerSub.frequency.setValueAtTime(62, t);

      const nitroBurnerSaw = ctx.createOscillator();
      nitroBurnerSaw.type = 'sawtooth';
      nitroBurnerSaw.frequency.setValueAtTime(92, t);

      const nitroBurnerLp = ctx.createBiquadFilter();
      nitroBurnerLp.type = 'lowpass';
      nitroBurnerLp.frequency.setValueAtTime(340, t);
      nitroBurnerLp.Q.setValueAtTime(1.4, t);

      const nitroBurnerGain = ctx.createGain();
      nitroBurnerGain.gain.setValueAtTime(0, t);

      const burnerSawLevel = ctx.createGain();
      burnerSawLevel.gain.setValueAtTime(0.32, t);

      nitroBurnerSub.connect(nitroBurnerGain);
      nitroBurnerSaw.connect(burnerSawLevel);
      burnerSawLevel.connect(nitroBurnerLp);
      nitroBurnerLp.connect(nitroBurnerGain);
      nitroBurnerGain.connect(engineBus);

      nitroBurnerSub.start();
      nitroBurnerSaw.start();

      this.nitroBurnerSub = nitroBurnerSub;
      this.nitroBurnerSaw = nitroBurnerSaw;
      this.nitroBurnerLp = nitroBurnerLp;
      this.nitroBurnerGain = nitroBurnerGain;

      this.initialized = true;
      this.lastUpdateMs = performance.now();

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Fail gracefully on restricted audio devices
    }
  }

  // ====================================================================
  // MIXER CONTROLS (Master, Engine & Car SFX, UI & Voice Balance, Ducking)
  // ====================================================================

  /**
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.masterMuted = Boolean(muted);
    this._applyMixerGains();
  }

  /** @returns {boolean} */
  isMuted() {
    return this.masterMuted;
  }

  /** @returns {boolean} */
  toggleMute() {
    this.setMuted(!this.masterMuted);
    return this.masterMuted;
  }

  /** @param {number} value */
  setVolume(value) {
    const clamped = clamp01(value, 1);
    this.masterVolume = clamped;
    if (clamped > 0 && this.masterMuted) {
      this.masterMuted = false;
    }
    this._applyMixerGains();
  }

  /** @returns {number} */
  getVolume() {
    return this.masterVolume;
  }

  /** @param {number} value */
  setEngineVolume(value) {
    const clamped = clamp01(value, 1);
    this.engineVolume = clamped;
    if (clamped > 0 && this.engineMuted) {
      this.engineMuted = false;
    }
    this._applyMixerGains();
  }

  /** @returns {number} */
  getEngineVolume() {
    return this.engineVolume;
  }

  /** @param {boolean} muted */
  setEngineMuted(muted) {
    this.engineMuted = Boolean(muted);
    this._applyMixerGains();
  }

  /** @returns {boolean} */
  isEngineMuted() {
    return this.engineMuted;
  }

  /** @returns {boolean} */
  toggleEngineMute() {
    this.setEngineMuted(!this.engineMuted);
    return this.engineMuted;
  }

  /** @param {number} value */
  setUiVoiceVolume(value) {
    const clamped = clamp01(value, 1);
    this.uiVoiceVolume = clamped;
    if (clamped > 0 && this.uiVoiceMuted) {
      this.uiVoiceMuted = false;
    }
    this._applyMixerGains();
  }

  /** @returns {number} */
  getUiVoiceVolume() {
    return this.uiVoiceVolume;
  }

  /** @param {boolean} muted */
  setUiVoiceMuted(muted) {
    this.uiVoiceMuted = Boolean(muted);
    this._applyMixerGains();
  }

  /** @returns {boolean} */
  isUiVoiceMuted() {
    return this.uiVoiceMuted;
  }

  /** @returns {boolean} */
  toggleUiVoiceMute() {
    this.setUiVoiceMuted(!this.uiVoiceMuted);
    return this.uiVoiceMuted;
  }

  /**
   * Automatically ducks/lowers engine & car SFX by ~30% when a friend speaks
   * over multiplayer WebRTC voice chat so voices stay crisp and intelligible.
   * @param {boolean} active
   */
  setVoiceDucking(active) {
    const next = Boolean(active);
    if (this.voiceDucking === next) return;
    this.voiceDucking = next;
    if (!this.ctx || !this.duckGain) return;
    const t = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setTargetAtTime(next ? 0.68 : 1.0, t, next ? 0.08 : 0.32);
  }

  /** @returns {boolean} */
  isVoiceDucking() {
    return this.voiceDucking;
  }

  /** @returns {AudioMixerState} */
  getMixerState() {
    return {
      masterVolume: this.masterVolume,
      masterMuted: this.masterMuted,
      engineVolume: this.engineVolume,
      engineMuted: this.engineMuted,
      uiVoiceVolume: this.uiVoiceVolume,
      uiVoiceMuted: this.uiVoiceMuted,
      voiceDucking: this.voiceDucking,
    };
  }

  _applyMixerGains() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    if (this.masterGain) {
      const masterTarget = this.masterMuted ? 0 : this.masterVolume;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(masterTarget, t, this.masterMuted ? 0.04 : 0.08);
    }
    const engTarget = this.engineMuted ? 0 : this.engineVolume;
    if (this.engineBus) {
      this.engineBus.gain.cancelScheduledValues(t);
      this.engineBus.gain.setTargetAtTime(engTarget, t, 0.05);
    }
    if (this.raceSfxBus) {
      this.raceSfxBus.gain.cancelScheduledValues(t);
      this.raceSfxBus.gain.setTargetAtTime(engTarget, t, 0.05);
    }
    if (this.uiVoiceBus) {
      const uiTarget = this.uiVoiceMuted ? 0 : this.uiVoiceVolume;
      this.uiVoiceBus.gain.cancelScheduledValues(t);
      this.uiVoiceBus.gain.setTargetAtTime(uiTarget, t, 0.04);
    }
    if (!this.masterMuted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Kept for backwards compatibility with engine.ts scene-context calls.
   * @param {'menu' | 'cruise' | 'night' | 'race' | 'paused'} _mode
   */
  setAmbientContext(_mode) {
    // Console-focused mix prioritizes crystal-clear engine, surface SFX & voice chat clarity.
  }

  // ====================================================================
  // LOOP LIFECYCLE
  // ====================================================================

  /** @param {number} [tc=0.03] */
  _silenceContinuousLoops(tc = 0.03) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, tc);
    if (this.screechGain) this.screechGain.gain.setTargetAtTime(0, t, tc);
    if (this.reverseWhineGain) this.reverseWhineGain.gain.setTargetAtTime(0, t, tc);
    if (this.scrapeGain) this.scrapeGain.gain.setTargetAtTime(0, t, tc);
    if (this.nitroWhooshGain) this.nitroWhooshGain.gain.setTargetAtTime(0, t, tc);
    if (this.nitroTurboGain) this.nitroTurboGain.gain.setTargetAtTime(0, t, tc);
    if (this.nitroBurnerGain) this.nitroBurnerGain.gain.setTargetAtTime(0, t, tc);
  }

  /**
   * Silences continuous driving loops (engine, screech, scrape, nitro) while keeping
   * UI, countdown, and voice-chat audio crisp and ready.
   */
  pauseLoops() {
    this.loopsPaused = true;
    this.lastActive = false;
    this.prevNitroActive = false;
    this.nitroSpool = 0;
    this._silenceContinuousLoops(0.035);
  }

  /**
   * Activates continuous driving loops when racing begins.
   */
  resumeLoops() {
    this.loopsPaused = false;
    this.lastUpdateMs = performance.now();
    if (!this.initialized) {
      this.unlock();
    }
    if (this.ctx && !this.masterMuted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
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
    this.nitroSpool = 0;
  }

  // ====================================================================
  // 6-SPEED GEARBOX & REAL-TIME ENGINE / NITRO / SURFACE SYNTH
  // ====================================================================

  /**
   * Automatic 6-speed gearbox tuned smoothly across the 50–150 normal speed band
   * and stretching cleanly up to 300 km/h on Nitro.
   *
   * @param {number} speedKmh
   * @param {number} topSpeedKmh
   * @param {boolean} throttle
   * @param {number} dt
   * @returns {GearboxState}
   */
  computeGearbox(speedKmh, topSpeedKmh, throttle, dt) {
    const baseTop = Math.max(120, topSpeedKmh);
    const gearMaxSpeeds = [
      baseTop * 0.24, // ~36 km/h
      baseTop * 0.42, // ~63 km/h
      baseTop * 0.60, // ~90 km/h
      baseTop * 0.78, // ~117 km/h
      baseTop * 0.96, // ~144 km/h
      baseTop * 2.10, // up to 300+ km/h on Nitro
    ];
    const gearMinSpeeds = [
      0,
      baseTop * 0.17,
      baseTop * 0.34,
      baseTop * 0.51,
      baseTop * 0.68,
      baseTop * 0.86,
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
      rawRpm = throttle ? 3000 : RPM_MIN + 150;
    }

    let shiftedUp = false;
    let shiftedDown = false;

    if (this.shiftCooldown <= 0) {
      const upshiftRpm = throttle ? 7400 : 6000;
      if (this.gear < 6 && (rawRpm >= upshiftRpm || clampedSpeed > maxG * 0.97)) {
        this.gear += 1;
        this.shiftTimer = 0.20;
        this.shiftCooldown = 0.32;
        shiftedUp = true;
      } else if (this.gear > 1 && (rawRpm <= 2750 || clampedSpeed < minG * 0.90)) {
        this.gear -= 1;
        this.shiftTimer = 0.15;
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
      nextTarget = throttle ? 3100 : RPM_MIN;
    }

    if (shiftedUp) {
      this.rpm = Math.max(RPM_MIN + 1400, this.rpm - 2400);
    } else if (shiftedDown) {
      this.rpm = Math.min(RPM_MAX - 400, this.rpm + 900);
    }

    this.targetRpm = Math.max(RPM_MIN, Math.min(RPM_MAX, nextTarget));
    const lerpRate = this.shiftTimer > 0 ? 5.6 : throttle ? 8.8 : 5.8;
    this.rpm += (this.targetRpm - this.rpm) * Math.min(1, dt * lerpRate);
    this.rpm = Math.max(RPM_MIN, Math.min(RPM_MAX, this.rpm));

    const rpmRatio = (this.rpm - RPM_MIN) / (RPM_MAX - RPM_MIN);
    return { gear: this.gear, rpm: this.rpm, rpmRatio, shiftedUp, shiftedDown };
  }

  /**
   * Real-time per-frame modulation of engine oscillators, dynamic low-pass filter,
   * nitro turbo/whoosh/afterburner, tire screech, and barrier scrape loops.
   *
   * @param {EngineTelemetry} telemetry
   * @returns {GearboxState}
   */
  updateEngine(telemetry) {
    const nowMs = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastUpdateMs) / 1000));
    this.lastUpdateMs = nowMs;

    if (this.shiftDip > 0) {
      this.shiftDip = Math.max(0, this.shiftDip - dt * 3.8);
    }

    const {
      active,
      speedKmh,
      topSpeedKmh,
      throttle,
      drifting = false,
      nitroActive = false,
      lateralVel = 0,
      steerAngle = 0,
      screechIntensity = 0,
      scrapeIntensity = 0,
      reverseSpeedKmh = 0,
      braking = false,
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
    const normTop = Math.max(120, topSpeedKmh);
    const gearbox = this.computeGearbox(speedKmh, normTop, throttle, dt);

    if (!this.initialized || !this.ctx || !this.engineFilter || !this.engineGain) {
      this.prevNitroActive = nitroActive;
      return gearbox;
    }

    const t = this.ctx.currentTime;
    const rpmNorm = gearbox.rpmRatio;
    // Normalized 0..1 across the 50-150 driving band, up to 2.0 at 300 km/h Nitro
    const speed50to150 = Math.max(0, Math.min(1, (speedKmh - 50) / Math.max(50, normTop - 50)));
    const nitroSpeedNorm = Math.max(0, Math.min(1, (speedKmh - normTop) / 150));

    // Gear-shift dip + subtle exhaust pop / flutter
    if (gearbox.shiftedUp) {
      this.triggerGearShift(true);
    } else if (gearbox.shiftedDown && speedKmh > 40) {
      this.triggerGearShift(false);
    }

    // Nitro ignition / blow-off release transitions
    if (nitroActive && !this.prevNitroActive) {
      this.playNitroIgnition();
    } else if (!nitroActive && this.prevNitroActive && this.nitroSpool > 0.25) {
      this.playTurboBlowOff(Math.min(1, this.nitroSpool));
    }
    this.prevNitroActive = nitroActive;

    // Track turbo spool-up smoothly (0..1)
    this.nitroSpool = nitroActive
      ? Math.min(1, this.nitroSpool + dt * 2.1)
      : Math.max(0, this.nitroSpool - dt * 1.9);

    // 1. Multi-layer engine pitch curve
    const dipFactor = 1.0 - this.shiftDip * 0.20;
    const nitroPitchLift = 1.0 + nitroSpeedNorm * 0.24 + (nitroActive ? 0.06 : 0);
    const baseFreq = (68 + speed50to150 * 78 + rpmNorm * 118) * dipFactor * nitroPitchLift;

    if (this.engineSubOsc && this.engineSawA && this.engineSawB && this.engineTriOsc) {
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.045);
      this.engineSawA.frequency.setTargetAtTime(baseFreq, t, 0.045);
      this.engineSawB.frequency.setTargetAtTime(baseFreq * 1.498, t, 0.05);
      this.engineTriOsc.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.05);
    }

    // Dynamic low-pass filter opens dramatically as speed climbs from 50 to 150 -> 300
    const cutoffHz =
      390 +
      speed50to150 * 1450 +
      rpmNorm * 820 +
      (throttle ? 380 : -140) +
      nitroSpeedNorm * 1150 +
      (nitroActive ? 450 : 0);
    this.engineFilter.frequency.setTargetAtTime(Math.max(320, Math.min(4200, cutoffHz)), t, 0.06);
    this.engineFilter.Q.setTargetAtTime(1.2 + rpmNorm * 0.9 + (nitroActive ? 0.5 : 0), t, 0.08);

    // Engine gain envelope (briefly dips on gear shift cut)
    const parked = speedKmh < 1.5 && !throttle && !nitroActive;
    const rawLevel = parked ? 0 : throttle || nitroActive ? 0.42 + speed50to150 * 0.14 : 0.20 + speed50to150 * 0.06;
    const shiftCut = 1.0 - this.shiftDip * 0.42;
    this.engineGain.gain.setTargetAtTime(rawLevel * shiftCut, t, throttle ? 0.05 : 0.10);

    // 2. Aggressive Nitro Boost: turbo spool whistle + deep whoosh + roaring afterburner
    if (
      this.nitroWhooshGain &&
      this.nitroWhooshBp &&
      this.nitroTurboGain &&
      this.nitroTurboOsc &&
      this.nitroTurboBp &&
      this.nitroBurnerGain &&
      this.nitroBurnerSub &&
      this.nitroBurnerSaw &&
      this.nitroBurnerLp
    ) {
      const spool = this.nitroSpool;
      this.nitroWhooshGain.gain.setTargetAtTime(spool * 0.48, t, 0.07);
      this.nitroWhooshBp.frequency.setTargetAtTime(380 + spool * 520 + nitroSpeedNorm * 460, t, 0.09);

      // High-pressure turbo whistle
      const turboHz = 780 + spool * 1420 + nitroSpeedNorm * 580;
      this.nitroTurboOsc.frequency.setTargetAtTime(turboHz, t, 0.06);
      this.nitroTurboBp.frequency.setTargetAtTime(turboHz, t, 0.06);
      this.nitroTurboGain.gain.setTargetAtTime(spool * 0.13, t, 0.08);

      // Roaring low-end afterburner rumble
      this.nitroBurnerSub.frequency.setTargetAtTime(52 + spool * 32 + nitroSpeedNorm * 28, t, 0.08);
      this.nitroBurnerSaw.frequency.setTargetAtTime(78 + spool * 46 + nitroSpeedNorm * 38, t, 0.08);
      this.nitroBurnerLp.frequency.setTargetAtTime(280 + spool * 260 + nitroSpeedNorm * 240, t, 0.09);
      this.nitroBurnerGain.gain.setTargetAtTime(spool * 0.34, t, 0.07);
    }

    // 3. Tire Screech / Drift + Braking friction: filtered pink noise modulated by steering, speed & braking
    const absSteer = Math.abs(steerAngle);
    const speedFactor = Math.max(0, Math.min(1, (speedKmh - 42) / 110));
    const steerMod = absSteer > 0.32 ? Math.min(1, (absSteer - 0.32) / 0.68) : 0;
    const latMod = speedKmh > 40 ? Math.max(0, Math.min(1, (Math.abs(lateralVel) - 1.6) / 6.2)) : 0;
    const brakeScreech = braking && speedKmh > 14 ? Math.min(0.62, ((speedKmh - 14) / 110) * 0.62) : 0;
    const screechLvl = Math.max(
      drifting ? 0.68 * speedFactor + 0.2 : 0,
      screechIntensity * 0.85,
      steerMod * speedFactor * 0.62,
      latMod * 0.66,
      brakeScreech
    );
    if (this.screechGain && this.screechBpLow && this.screechBpHigh) {
      this.screechGain.gain.setTargetAtTime(Math.min(0.28, screechLvl * 0.26), t, 0.06);
      const pitchShift = speedFactor * 360 + absSteer * 180;
      this.screechBpLow.frequency.setTargetAtTime(980 + pitchShift, t, 0.07);
      this.screechBpHigh.frequency.setTargetAtTime(1920 + pitchShift * 1.15, t, 0.07);
    }

    // 3b. Subtle Reverse Gear Whine (scales smoothly from 0 to 40 km/h reverse)
    const revNorm = Math.max(0, Math.min(1, reverseSpeedKmh / 40));
    if (this.reverseWhineGain && this.reverseWhineOsc && this.reverseWhineBp) {
      this.reverseWhineGain.gain.setTargetAtTime(revNorm > 0.02 ? 0.05 + revNorm * 0.12 : 0, t, 0.06);
      if (revNorm > 0.01) {
        const revHz = 360 + revNorm * 580;
        this.reverseWhineOsc.frequency.setTargetAtTime(revHz, t, 0.06);
        this.reverseWhineBp.frequency.setTargetAtTime(revHz * 1.2, t, 0.06);
      }
    }

    // 4. Continuous Barrier Brush / Metallic Scrape loop
    const clampedScrape = Math.max(0, Math.min(1, scrapeIntensity));
    if (this.scrapeGain && this.scrapeBp) {
      this.scrapeGain.gain.setTargetAtTime(clampedScrape * 0.22, t, 0.04);
      if (clampedScrape > 0.02) {
        this.scrapeBp.frequency.setTargetAtTime(1450 + speed50to150 * 950 + Math.random() * 240, t, 0.04);
      }
    }

    return gearbox;
  }

  // ====================================================================
  // TRANSMISSION & NITRO ONE-SHOTS
  // ====================================================================

  /**
   * Brief RPM pitch dip + subtle exhaust pop / flutter on gear changes.
   * @param {boolean} [isUp=true]
   */
  triggerGearShift(isUp = true) {
    this.shiftDip = isUp ? 0.92 : 0.45;
    if (!this.initialized || !this.ctx || !this.raceSfxBus || this.masterMuted || this.engineMuted) return;
    const t = this.ctx.currentTime;

    // Mechanical low-end shift punch
    const thump = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(isUp ? 138 : 112, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(isUp ? 0.36 : 0.24, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    thump.connect(lp);
    lp.connect(g);
    g.connect(this.raceSfxBus);
    thump.start(t);
    thump.stop(t + 0.2);

    // Subtle exhaust pop / flutter burst
    if (this.pinkNoiseBuffer) {
      const pop = this.ctx.createBufferSource();
      pop.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isUp ? 420 : 320, t + 0.03);
      bp.Q.setValueAtTime(1.5, t + 0.03);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.0001, t + 0.03);
      pg.gain.linearRampToValueAtTime(isUp ? 0.24 : 0.14, t + 0.042);
      pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      pop.connect(bp);
      bp.connect(pg);
      pg.connect(this.raceSfxBus);
      pop.start(t + 0.025);
      pop.stop(t + 0.15);

      if (isUp) {
        // Quick secondary flutter crackle
        const fPop = this.ctx.createBufferSource();
        fPop.buffer = this.pinkNoiseBuffer;
        const fBp = this.ctx.createBiquadFilter();
        fBp.type = 'bandpass';
        fBp.frequency.setValueAtTime(580, t + 0.095);
        fBp.Q.setValueAtTime(2.0, t + 0.095);
        const fg = this.ctx.createGain();
        fg.gain.setValueAtTime(0.0001, t + 0.095);
        fg.gain.linearRampToValueAtTime(0.11, t + 0.105);
        fg.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        fPop.connect(fBp);
        fBp.connect(fg);
        fg.connect(this.raceSfxBus);
        fPop.start(t + 0.09);
        fPop.stop(t + 0.18);
      }
    }
  }

  /** @param {boolean} [isUp=true] */
  triggerSoftGearShift(isUp = true) {
    this.triggerGearShift(isUp);
  }

  /**
   * Aggressive turbo spool ignition punch when activating Nitro boost.
   */
  playNitroIgnition() {
    if (!this.initialized || !this.ctx || !this.raceSfxBus || this.masterMuted || this.engineMuted) return;
    const t = this.ctx.currentTime;

    // Deep jet ignition whoosh
    if (this.brownNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.brownNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, t);
      bp.frequency.exponentialRampToValueAtTime(1400, t + 0.24);
      bp.frequency.exponentialRampToValueAtTime(540, t + 0.65);
      bp.Q.setValueAtTime(0.95, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.55, t + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.raceSfxBus);
      src.start(t);
      src.stop(t + 0.72);
    }

    // Roaring sub-bass afterburner slam
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, t);
    sub.frequency.exponentialRampToValueAtTime(48, t + 0.36);
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.52, t + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    sub.connect(sg);
    sg.connect(this.raceSfxBus);
    sub.start(t);
    sub.stop(t + 0.48);

    // Rising turbo spool chirp
    const chirp = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chirp.type = 'triangle';
    chirp.frequency.setValueAtTime(620, t);
    chirp.frequency.exponentialRampToValueAtTime(2150, t + 0.30);
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.linearRampToValueAtTime(0.11, t + 0.08);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    chirp.connect(cg);
    cg.connect(this.raceSfxBus);
    chirp.start(t);
    chirp.stop(t + 0.36);
  }

  /**
   * Crisp turbo blow-off valve flutter when Nitro stops.
   * @param {number} [intensity=0.7]
   */
  playTurboBlowOff(intensity = 0.7) {
    if (!this.initialized || !this.ctx || !this.raceSfxBus || !this.whiteNoiseBuffer || this.masterMuted || this.engineMuted) return;
    const t = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, intensity)) * 0.2;

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200, t);
    bp.frequency.exponentialRampToValueAtTime(920, t + 0.32);
    bp.Q.setValueAtTime(2.6, t);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.02);
    g.gain.exponentialRampToValueAtTime(amp * 0.5, t + 0.11);
    g.gain.linearRampToValueAtTime(amp * 0.75, t + 0.145);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.raceSfxBus);
    src.start(t);
    src.stop(t + 0.36);
  }

  /**
   * @param {number} [intensity=0.5]
   */
  playExhaustPop(intensity = 0.5) {
    this.triggerGearShift(intensity >= 0.4);
  }

  // ====================================================================
  // COLLISIONS & METALLIC BARRIER SCRAPES
  // ====================================================================

  /**
   * Metallic crunch + velocity-scaled low-end thud for car/wall impacts.
   * @param {boolean} [heavy=true]
   * @param {number} [intensity=1]
   */
  playImpact(heavy = true, intensity = 1) {
    if (!this.initialized || !this.ctx || !this.raceSfxBus || this.masterMuted || this.engineMuted) return;
    const t = this.ctx.currentTime;
    const scale = Math.max(0.22, Math.min(1, Number.isFinite(intensity) ? intensity : 1));

    // Low-end impact thud
    const thud = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime((heavy ? 128 : 102) * (0.88 + scale * 0.2), t);
    thud.frequency.exponentialRampToValueAtTime(32, t + (heavy ? 0.26 : 0.16));
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((heavy ? 0.62 : 0.38) * scale, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.28 : 0.18));
    thud.connect(lp);
    lp.connect(g);
    g.connect(this.raceSfxBus);
    thud.start(t);
    thud.stop(t + 0.30);

    // Metallic crunch burst (band-passed noise)
    if (this.whiteNoiseBuffer) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 920 : 1480, t);
      bp.frequency.exponentialRampToValueAtTime(340, t + (heavy ? 0.24 : 0.15));
      bp.Q.setValueAtTime(1.1, t);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime((heavy ? 0.42 : 0.25) * scale, t + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.26 : 0.16));
      crunch.connect(bp);
      bp.connect(cg);
      cg.connect(this.raceSfxBus);
      crunch.start(t);
      crunch.stop(t + 0.28);
    }

    // Subtle metallic chassis ping
    if (scale > 0.32) {
      const clang = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      clang.type = 'triangle';
      clang.frequency.setValueAtTime(heavy ? 410 : 620, t);
      clang.frequency.exponentialRampToValueAtTime(heavy ? 185 : 290, t + 0.14);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.linearRampToValueAtTime((heavy ? 0.18 : 0.10) * scale, t + 0.005);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      clang.connect(hg);
      hg.connect(this.raceSfxBus);
      clang.start(t);
      clang.stop(t + 0.17);
    }
  }

  /**
   * Subtle metallic scrape burst when brushing a barrier.
   * @param {number} [intensity=0.5]
   */
  playWallScrape(intensity = 0.5) {
    const now = performance.now();
    if (now - this.lastScrapeBurstMs < 95) return;
    this.lastScrapeBurstMs = now;
    if (!this.initialized || !this.ctx || !this.raceSfxBus || !this.whiteNoiseBuffer || this.masterMuted || this.engineMuted) return;
    const t = this.ctx.currentTime;
    const scale = Math.max(0.15, Math.min(1, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600 + Math.random() * 800, t);
    bp.Q.setValueAtTime(3.6, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * scale, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.raceSfxBus);
    src.start(t);
    src.stop(t + 0.12);
  }

  /** @param {number} [intensity=1] */
  playCrash(intensity = 1) {
    this.playImpact(true, intensity);
  }

  // ====================================================================
  // RACE FEEDBACK & TACTILE UI SFX (Routed through uiVoiceBus)
  // ====================================================================

  /**
   * Crisp F1-style countdown tones: 3 low tones + high-pitch "GO!" tone.
   * @param {boolean} go
   */
  playCountdown(go) {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    if (go) {
      // High bright "GO!" chord hit
      const freqs = [880, 1318.51];
      for (let i = 0; i < freqs.length; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.24 : 0.14, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
        osc.connect(g);
        g.connect(this.uiVoiceBus);
        osc.start(t);
        osc.stop(t + 0.58);
      }
    } else {
      // Crisp F1 pre-start beep
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.008);
      g.gain.setValueAtTime(0.20, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(this.uiVoiceBus);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  /**
   * Uplifting console-grade lap completion chime.
   * @param {boolean} [isFinalLap=false]
   */
  playLapChime(isFinalLap = false) {
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const notes = isFinalLap ? [587.33, 739.99, 880.0, 1174.66] : [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.uiVoiceBus) return;
      const start = t + i * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
      osc.connect(g);
      g.connect(this.uiVoiceBus);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  /** Crisp checkpoint chime (highway mode). */
  playCheckpointChime() {
    this.playLapChime(false);
  }

  /** Sparkling coin / reward pickup chime. */
  playCoin() {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const notes = [
      { freq: 987.77, delay: 0, dur: 0.18, vol: 0.14 },   // B5
      { freq: 1318.51, delay: 0.065, dur: 0.32, vol: 0.16 }, // E6
    ];
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t + n.delay);
      g.gain.setValueAtTime(0.0001, t + n.delay);
      g.gain.linearRampToValueAtTime(n.vol, t + n.delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.delay + n.dur);
      osc.connect(g);
      g.connect(this.uiVoiceBus);
      osc.start(t + n.delay);
      osc.stop(t + n.delay + n.dur + 0.04);
    }
  }

  /** Crisp pneumatic garage wrench pulse. */
  playAirWrench() {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(this.uiVoiceBus);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  /** Tactile micro-click for buttons & lobby controls. */
  playUiClick() {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.045);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(g);
    g.connect(this.uiVoiceBus);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /** Subtle airy UI whoosh for modal opens, tab switches, or room transitions. */
  playUiWhoosh() {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || !this.pinkNoiseBuffer || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.exponentialRampToValueAtTime(1650, t + 0.13);
    bp.Q.setValueAtTime(1.2, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.uiVoiceBus);
    src.start(t);
    src.stop(t + 0.18);
  }

  /** Satisfying double-blip chime for room code copy confirmation. */
  playCopySuccess() {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    [783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.uiVoiceBus) return;
      const start = t + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(g);
      g.connect(this.uiVoiceBus);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  /**
   * Tactile cue when toggling multiplayer microphone ON or OFF.
   * @param {boolean} micOn
   */
  playMicToggle(micOn) {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(micOn ? 520 : 620, t);
    osc.frequency.exponentialRampToValueAtTime(micOn ? 780 : 390, t + 0.085);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(g);
    g.connect(this.uiVoiceBus);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  /** @param {boolean} [opening=true] */
  playDoorLatch(opening = true) {
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 130 : 94, t);
    osc.frequency.exponentialRampToValueAtTime(opening ? 68 : 40, t + (opening ? 0.11 : 0.18));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opening ? 0.1 : 0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opening ? 0.14 : 0.22));
    osc.connect(g);
    g.connect(this.uiVoiceBus);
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
    this.unlock();
    if (!this.ctx || !this.uiVoiceBus || this.masterMuted || this.uiVoiceMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.018, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.uiVoiceBus);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  playNearMiss() {
    this.playCoin();
  }

  playBoostPad() {
    this.playNitroIgnition();
  }

  /** Triumphant console finish fanfare chord. */
  playFinish() {
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, 0.72, 0.13, 'triangle'), i * 115);
    });
  }

  dispose() {
    this._unbindAutoUnlock();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    this.pauseLoops();
    try {
      this.engineSubOsc?.stop();
      this.engineSawA?.stop();
      this.engineSawB?.stop();
      this.engineTriOsc?.stop();
      this.screechSrc?.stop();
      this.reverseWhineOsc?.stop();
      this.scrapeSrc?.stop();
      this.nitroWhooshSrc?.stop();
      this.nitroTurboOsc?.stop();
      this.nitroBurnerSub?.stop();
      this.nitroBurnerSaw?.stop();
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
