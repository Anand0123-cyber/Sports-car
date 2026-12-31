import {
  MultiplayerSession,
  VoiceStatusPayload,
  WebRtcAnswerPayload,
  WebRtcIcePayload,
  WebRtcOfferPayload,
} from './multiplayer';

export interface VoiceStateSnapshot {
  micOn: boolean;
  micBusy: boolean;
  micError: string | null;
  localSpeaking: boolean;
  mutedPeers: Record<string, boolean>;
  remoteSpeaking: Record<string, boolean>;
  remoteMicOn: Record<string, boolean>;
  connectedPeers: string[];
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

interface PeerEntry {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  remoteStream: MediaStream | null;
  remoteAnalyser: AnalyserNode | null;
  remoteSource: MediaStreamAudioSourceNode | null;
  remoteData: Uint8Array<ArrayBuffer> | null;
  audioSender: RTCRtpSender | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  connected: boolean;
}

const SPEAKING_THRESHOLD = 0.032;
const SPEAKING_HOLD_MS = 280;

export class VoiceChatManager {
  private readonly localPlayerId: string;
  private readonly session: MultiplayerSession;
  private readonly onStateChange: (state: VoiceStateSnapshot) => void;

  private peers = new Map<string, PeerEntry>();
  private knownPeerIds = new Set<string>();
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;
  private pollTimer: number | null = null;

  private micOn = false;
  private micBusy = false;
  private micError: string | null = null;
  private localSpeaking = false;
  private localLastLoudAt = 0;
  private mutedPeers: Record<string, boolean> = {};
  private remoteSpeaking: Record<string, boolean> = {};
  private remoteLastLoudAt = new Map<string, number>();
  private remoteMicOn: Record<string, boolean> = {};
  private outputVolume = 1.0;
  private destroyed = false;

  constructor(
    localPlayerId: string,
    session: MultiplayerSession,
    onStateChange: (state: VoiceStateSnapshot) => void
  ) {
    this.localPlayerId = localPlayerId;
    this.session = session;
    this.onStateChange = onStateChange;
    this.startAnalyserLoop();
  }

  private emitState(): void {
    if (this.destroyed) return;
    const connectedPeers: string[] = [];
    for (const [id, entry] of this.peers) {
      if (entry.connected) connectedPeers.push(id);
    }
    this.onStateChange({
      micOn: this.micOn,
      micBusy: this.micBusy,
      micError: this.micError,
      localSpeaking: this.localSpeaking,
      mutedPeers: { ...this.mutedPeers },
      remoteSpeaking: { ...this.remoteSpeaking },
      remoteMicOn: { ...this.remoteMicOn },
      connectedPeers,
    });
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.destroyed) return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.audioCtx = new Ctx();
      } catch {
        return null;
      }
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private startAnalyserLoop(): void {
    if (this.pollTimer !== null) return;
    this.pollTimer = window.setInterval(() => {
      if (this.destroyed) return;
      const now = performance.now();
      let changed = false;

      // Local microphone speaking detection
      if (this.micOn && this.localAnalyser && this.localData) {
        this.localAnalyser.getByteTimeDomainData(this.localData);
        const rms = this.computeRms(this.localData);
        if (rms > SPEAKING_THRESHOLD) {
          this.localLastLoudAt = now;
        }
        const speakingNow = now - this.localLastLoudAt < SPEAKING_HOLD_MS;
        if (speakingNow !== this.localSpeaking) {
          this.localSpeaking = speakingNow;
          changed = true;
          this.session.broadcastVoiceStatus({
            playerId: this.localPlayerId,
            micOn: this.micOn,
            speaking: this.localSpeaking,
          });
        }
      } else if (this.localSpeaking) {
        this.localSpeaking = false;
        changed = true;
        this.session.broadcastVoiceStatus({
          playerId: this.localPlayerId,
          micOn: this.micOn,
          speaking: false,
        });
      }

      // Remote peer audio-level speaking detection (real audio stream)
      for (const [peerId, entry] of this.peers) {
        if (this.mutedPeers[peerId]) {
          if (this.remoteSpeaking[peerId]) {
            this.remoteSpeaking[peerId] = false;
            changed = true;
          }
          continue;
        }
        if (entry.remoteAnalyser && entry.remoteData) {
          entry.remoteAnalyser.getByteTimeDomainData(entry.remoteData);
          const rms = this.computeRms(entry.remoteData);
          if (rms > SPEAKING_THRESHOLD) {
            this.remoteLastLoudAt.set(peerId, now);
          }
          const lastLoud = this.remoteLastLoudAt.get(peerId) ?? 0;
          const speakingNow = now - lastLoud < SPEAKING_HOLD_MS;
          if (Boolean(this.remoteSpeaking[peerId]) !== speakingNow) {
            this.remoteSpeaking[peerId] = speakingNow;
            changed = true;
          }
        }
      }

      if (changed) {
        this.emitState();
      }
    }, 90);
  }

  private computeRms(samples: Uint8Array<ArrayBuffer>): number {
    let sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const normalized = (samples[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    return Math.sqrt(sumSq / samples.length);
  }

  private isPolite(peerId: string): boolean {
    return this.localPlayerId.localeCompare(peerId) > 0;
  }

  private attachLocalStreamToAnalyser(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    this.detachLocalAnalyser();
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.35;
      source.connect(analyser);
      this.localSource = source;
      this.localAnalyser = analyser;
      this.localData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch {
      // Ignore analyser errors on restricted WebViews
    }
  }

  private detachLocalAnalyser(): void {
    try {
      this.localSource?.disconnect();
      this.localAnalyser?.disconnect();
    } catch {
      // Ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
    this.localData = null;
  }

  private attachRemoteStreamToAnalyser(entry: PeerEntry, stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      entry.remoteSource?.disconnect();
      entry.remoteAnalyser?.disconnect();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.35;
      source.connect(analyser);
      entry.remoteSource = source;
      entry.remoteAnalyser = analyser;
      entry.remoteData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch {
      // Ignore analyser errors
    }
  }

  private getOrCreatePeer(peerId: string): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.muted = Boolean(this.mutedPeers[peerId]);
    audioEl.volume = this.outputVolume;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      peerId,
      pc,
      audioEl,
      remoteStream: null,
      remoteAnalyser: null,
      remoteSource: null,
      remoteData: null,
      audioSender: null,
      makingOffer: false,
      ignoreOffer: false,
      pendingIce: [],
      connected: false,
    };
    this.peers.set(peerId, entry);

    // Prepare audio transceiver / attach existing local track if mic is already on
    const localTrack = this.localStream?.getAudioTracks()[0];
    if (localTrack && this.localStream) {
      entry.audioSender = pc.addTrack(localTrack, this.localStream);
    } else {
      const transceiver = pc.addTransceiver('audio', { direction: 'recvonly' });
      entry.audioSender = transceiver.sender;
    }

    pc.onicecandidate = (ev) => {
      if (this.destroyed || !ev.candidate) return;
      this.session.broadcastWebRtcIce({
        from: this.localPlayerId,
        to: peerId,
        candidate: ev.candidate.toJSON(),
      });
    };

    pc.ontrack = (ev) => {
      if (this.destroyed) return;
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      entry.remoteStream = stream;
      entry.audioEl.srcObject = stream;
      entry.audioEl.muted = Boolean(this.mutedPeers[peerId]);
      void entry.audioEl.play().catch(() => {});
      this.attachRemoteStreamToAnalyser(entry, stream);
    };

    pc.onconnectionstatechange = () => {
      if (this.destroyed) return;
      const isConnected = pc.connectionState === 'connected';
      if (isConnected !== entry.connected) {
        entry.connected = isConnected;
        this.emitState();
      }
      if (pc.connectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // Ignore
        }
      }
    };

    pc.onnegotiationneeded = async () => {
      if (this.destroyed) return;
      await this.sendOffer(entry);
    };

    return entry;
  }

  private async sendOffer(entry: PeerEntry): Promise<void> {
    if (this.destroyed || entry.pc.signalingState === 'closed') return;
    try {
      entry.makingOffer = true;
      await entry.pc.setLocalDescription();
      if (entry.pc.localDescription) {
        this.session.broadcastWebRtcOffer({
          from: this.localPlayerId,
          to: entry.peerId,
          sdp: entry.pc.localDescription.toJSON(),
        });
      }
    } catch {
      // Ignore transient signaling race
    } finally {
      entry.makingOffer = false;
    }
  }

  public syncPeers(peerIds: string[]): void {
    if (this.destroyed) return;
    const remoteIds = new Set(peerIds.filter((id) => id && id !== this.localPlayerId));

    // Remove peers who left the room
    for (const prevId of this.knownPeerIds) {
      if (!remoteIds.has(prevId)) {
        this.removePeer(prevId);
      }
    }

    // Create connections for new peers (only initiate offer if local ID sorts first to avoid duplicate offers)
    for (const peerId of remoteIds) {
      const isNew = !this.knownPeerIds.has(peerId);
      if (isNew) {
        const entry = this.getOrCreatePeer(peerId);
        // Only the peer with smaller ID sends the initial offer if not already triggered by mic
        if (this.localPlayerId.localeCompare(peerId) < 0 && entry.pc.signalingState === 'stable') {
          void this.sendOffer(entry);
        }
      }
    }

    this.knownPeerIds = remoteIds;
  }

  public removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (entry) {
      try {
        entry.remoteSource?.disconnect();
        entry.remoteAnalyser?.disconnect();
      } catch {
        // Ignore
      }
      try {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onnegotiationneeded = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.close();
      } catch {
        // Ignore
      }
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch {
        // Ignore
      }
      this.peers.delete(peerId);
    }
    this.knownPeerIds.delete(peerId);
    this.remoteLastLoudAt.delete(peerId);
    delete this.remoteSpeaking[peerId];
    delete this.remoteMicOn[peerId];
    delete this.mutedPeers[peerId];
    this.emitState();
  }

  public async handleOffer(payload: WebRtcOfferPayload): Promise<void> {
    if (this.destroyed || payload.to !== this.localPlayerId) return;
    const entry = this.getOrCreatePeer(payload.from);
    const polite = this.isPolite(payload.from);
    const offerCollision = entry.makingOffer || entry.pc.signalingState !== 'stable';
    entry.ignoreOffer = !polite && offerCollision;
    if (entry.ignoreOffer) return;

    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      // Flush buffered ICE candidates
      while (entry.pendingIce.length > 0) {
        const cand = entry.pendingIce.shift();
        if (cand) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      }
      // If we have an active local mic track, ensure transceiver sends it in the answer
      const localTrack = this.localStream?.getAudioTracks()[0];
      if (localTrack && entry.audioSender) {
        const trans = entry.pc.getTransceivers().find((t) => t.sender === entry.audioSender);
        if (trans && trans.direction === 'recvonly') {
          trans.direction = 'sendrecv';
        }
        await entry.audioSender.replaceTrack(localTrack).catch(() => {});
      }
      await entry.pc.setLocalDescription();
      if (entry.pc.localDescription) {
        this.session.broadcastWebRtcAnswer({
          from: this.localPlayerId,
          to: payload.from,
          sdp: entry.pc.localDescription.toJSON(),
        });
      }
    } catch {
      // Ignore transient signaling error
    }
  }

  public async handleAnswer(payload: WebRtcAnswerPayload): Promise<void> {
    if (this.destroyed || payload.to !== this.localPlayerId) return;
    const entry = this.peers.get(payload.from);
    if (!entry || entry.pc.signalingState === 'closed') return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      while (entry.pendingIce.length > 0) {
        const cand = entry.pendingIce.shift();
        if (cand) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      }
    } catch {
      // Ignore transient signaling error
    }
  }

  public async handleIce(payload: WebRtcIcePayload): Promise<void> {
    if (this.destroyed || payload.to !== this.localPlayerId) return;
    const entry = this.getOrCreatePeer(payload.from);
    if (entry.ignoreOffer) return;
    try {
      if (entry.pc.remoteDescription && entry.pc.remoteDescription.type) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } else {
        entry.pendingIce.push(payload.candidate);
      }
    } catch {
      // Ignore transient ICE errors
    }
  }

  public handleRemoteVoiceStatus(payload: VoiceStatusPayload): void {
    if (this.destroyed || payload.playerId === this.localPlayerId) return;
    let changed = false;
    if (Boolean(this.remoteMicOn[payload.playerId]) !== payload.micOn) {
      this.remoteMicOn[payload.playerId] = payload.micOn;
      changed = true;
    }
    if (!this.mutedPeers[payload.playerId] && Boolean(this.remoteSpeaking[payload.playerId]) !== payload.speaking) {
      if (payload.speaking) {
        this.remoteLastLoudAt.set(payload.playerId, performance.now());
      }
      this.remoteSpeaking[payload.playerId] = payload.speaking;
      changed = true;
    }
    if (changed) {
      this.emitState();
    }
  }

  public async toggleMic(): Promise<void> {
    if (this.destroyed || this.micBusy) return;
    if (this.micOn) {
      this.muteLocalMic();
    } else {
      await this.unmuteLocalMic();
    }
  }

  public async unmuteLocalMic(): Promise<void> {
    if (this.destroyed || this.micBusy || this.micOn) return;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micError = 'Microphone is unavailable on this browser or device.';
      this.emitState();
      return;
    }
    if (typeof RTCPeerConnection === 'undefined') {
      this.micError = 'Live voice chat is not supported on this device.';
      this.emitState();
      return;
    }

    this.micBusy = true;
    this.micError = null;
    this.emitState();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      if (this.destroyed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.localStream = stream;
      this.micOn = true;
      this.micError = null;
      this.attachLocalStreamToAnalyser(stream);

      const localTrack = stream.getAudioTracks()[0];
      if (localTrack) {
        for (const entry of this.peers.values()) {
          try {
            const trans = entry.pc.getTransceivers().find((t) => t.sender === entry.audioSender);
            if (trans) {
              trans.direction = 'sendrecv';
              await trans.sender.replaceTrack(localTrack);
            } else {
              entry.audioSender = entry.pc.addTrack(localTrack, stream);
            }
            // Trigger fresh offer so peers start receiving our mic audio immediately
            await this.sendOffer(entry);
          } catch {
            // Ignore per-peer renegotiation error
          }
        }
      }

      this.session.broadcastVoiceStatus({
        playerId: this.localPlayerId,
        micOn: true,
        speaking: false,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.micError = 'Mic permission denied. Allow microphone access to talk.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.micError = 'No microphone found on this device.';
      } else {
        this.micError = 'Could not start microphone. Please try again.';
      }
      this.micOn = false;
    } finally {
      this.micBusy = false;
      this.emitState();
    }
  }

  public muteLocalMic(): void {
    this.micOn = false;
    this.localSpeaking = false;
    this.localLastLoudAt = 0;
    this.detachLocalAnalyser();

    // Stop and release hardware mic tracks immediately so Android/browser mic indicator turns off
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      this.localStream = null;
    }

    for (const entry of this.peers.values()) {
      if (entry.audioSender) {
        void entry.audioSender.replaceTrack(null).catch(() => {});
      }
    }

    if (!this.destroyed) {
      this.session.broadcastVoiceStatus({
        playerId: this.localPlayerId,
        micOn: false,
        speaking: false,
      });
      this.emitState();
    }
  }

  public togglePeerMute(peerId: string): void {
    const nextMuted = !this.mutedPeers[peerId];
    this.mutedPeers[peerId] = nextMuted;
    const entry = this.peers.get(peerId);
    if (entry) {
      entry.audioEl.muted = nextMuted;
    }
    if (nextMuted) {
      this.remoteSpeaking[peerId] = false;
    }
    this.emitState();
  }

  public setOutputVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    this.outputVolume = clamped;
    for (const entry of this.peers.values()) {
      try {
        entry.audioEl.volume = clamped;
      } catch {
        // Ignore volume assignment issues on restricted WebViews
      }
    }
  }

  public clearError(): void {
    if (!this.micError) return;
    this.micError = null;
    this.emitState();
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    // Broadcast mic off before shutting down
    this.session.broadcastVoiceStatus({
      playerId: this.localPlayerId,
      micOn: false,
      speaking: false,
    });

    this.detachLocalAnalyser();

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      this.localStream = null;
    }

    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
    this.knownPeerIds.clear();
    this.remoteLastLoudAt.clear();

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

export const INITIAL_VOICE_STATE: VoiceStateSnapshot = {
  micOn: false,
  micBusy: false,
  micError: null,
  localSpeaking: false,
  mutedPeers: {},
  remoteSpeaking: {},
  remoteMicOn: {},
  connectedPeers: [],
};
