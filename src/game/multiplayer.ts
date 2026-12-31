import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { CarId, DriverId, TrackId } from './types';

// Hardcoded Supabase project credentials (no env variable prompts required)
export const SUPABASE_URL = 'https://tijazpqsjvouhhkahfud.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_sX8mxsy1IgF6ylOTEeQ9Hg_MsQQmriU';

let cachedSupabase: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!cachedSupabase) {
    cachedSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 25,
        },
      },
    });
  }
  return cachedSupabase;
}

export type MultiplayerRole = 'host' | 'guest';
export type MultiplayerConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';

export interface MultiplayerPlayerPresence {
  playerId: string;
  userId?: string;
  name: string;
  carId: CarId;
  carName: string;
  driverId: DriverId;
  driverName: string;
  paintId: string;
  paintHex: string;
  isHost: boolean;
  joinedAt: number;
}

export interface RaceStartPayload {
  roomCode: string;
  trackId: TrackId;
  laps: number;
  startedAt: number;
  hostId: string;
  gridOrder: string[];
  players: MultiplayerPlayerPresence[];
}

export interface PlayerTelemetryPayload {
  playerId: string;
  name: string;
  carId: CarId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steer: number;
  speedKmh: number;
  boost: boolean;
  braking?: boolean;
  lap: number;
  s: number;
  lateral: number;
  totalProgress: number;
  ts: number;
}

export interface PlayerFinishPayload {
  playerId: string;
  userId?: string;
  name: string;
  carId: CarId;
  carName: string;
  driverName: string;
  paintHex: string;
  raceTimeMs: number;
  finishedAt: number;
}

export interface MultiplayerStanding {
  rank: number;
  playerId: string;
  userId?: string;
  name: string;
  carName: string;
  driverName: string;
  paintHex: string;
  raceTimeMs: number | null;
  rewardCoins: number;
  isLocal: boolean;
  finished: boolean;
}

export interface WebRtcOfferPayload {
  from: string;
  to: string;
  sdp: RTCSessionDescriptionInit;
}

export interface WebRtcAnswerPayload {
  from: string;
  to: string;
  sdp: RTCSessionDescriptionInit;
}

export interface WebRtcIcePayload {
  from: string;
  to: string;
  candidate: RTCIceCandidateInit;
}

export interface VoiceStatusPayload {
  playerId: string;
  micOn: boolean;
  speaking: boolean;
}

export const MP_NAME_STORAGE_KEY = 'apex_mp_player_name';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  const bytes = new Uint8Array(5);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 5; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

export function getMultiplayerRewardCoins(rank: number): number {
  if (rank === 1) return 1200;
  if (rank === 2) return 750;
  if (rank === 3) return 450;
  return 250;
}

export function loadSavedPlayerName(fallback: string): string {
  try {
    const raw = localStorage.getItem(MP_NAME_STORAGE_KEY);
    const cleaned = raw?.trim().slice(0, 16);
    if (cleaned) return cleaned;
  } catch {
    // Ignore storage errors
  }
  return fallback.slice(0, 16);
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(MP_NAME_STORAGE_KEY, name.trim().slice(0, 16));
  } catch {
    // Ignore storage errors
  }
}

export function buildMultiplayerLeaderboard(
  players: MultiplayerPlayerPresence[],
  finishRecords: Record<string, PlayerFinishPayload>,
  localPlayerId: string
): MultiplayerStanding[] {
  const merged = new Map<string, MultiplayerPlayerPresence>();
  for (const p of players) {
    merged.set(p.playerId, p);
  }
  for (const rec of Object.values(finishRecords)) {
    if (!merged.has(rec.playerId)) {
      merged.set(rec.playerId, {
        playerId: rec.playerId,
        userId: rec.userId,
        name: rec.name,
        carId: rec.carId,
        carName: rec.carName,
        driverId: 'pro_racer',
        driverName: rec.driverName,
        paintId: 'custom',
        paintHex: rec.paintHex,
        isHost: false,
        joinedAt: rec.finishedAt,
      });
    }
  }

  const list = Array.from(merged.values());
  list.sort((a, b) => {
    const fa = finishRecords[a.playerId];
    const fb = finishRecords[b.playerId];
    if (fa && fb) {
      if (fa.raceTimeMs !== fb.raceTimeMs) return fa.raceTimeMs - fb.raceTimeMs;
      return fa.finishedAt - fb.finishedAt;
    }
    if (fa && !fb) return -1;
    if (!fa && fb) return 1;
    if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });

  return list.map((p, idx) => {
    const rank = idx + 1;
    const rec = finishRecords[p.playerId];
    return {
      rank,
      playerId: p.playerId,
      userId: rec?.userId ?? p.userId,
      name: p.name,
      carName: rec?.carName ?? p.carName,
      driverName: rec?.driverName ?? p.driverName,
      paintHex: rec?.paintHex ?? p.paintHex,
      raceTimeMs: rec ? rec.raceTimeMs : null,
      rewardCoins: rec ? getMultiplayerRewardCoins(rank) : 0,
      isLocal: p.playerId === localPlayerId,
      finished: Boolean(rec),
    };
  });
}

export interface MultiplayerSessionCallbacks {
  onStatusChange: (status: MultiplayerConnectionStatus, message?: string) => void;
  onPlayersChange: (players: MultiplayerPlayerPresence[]) => void;
  onPlayerLeave?: (playerId: string) => void;
  onRaceStart: (payload: RaceStartPayload) => void;
  onTelemetry: (payload: PlayerTelemetryPayload) => void;
  onPlayerFinish: (payload: PlayerFinishPayload) => void;
  onReturnToLobby?: () => void;
  onWebRtcOffer?: (payload: WebRtcOfferPayload) => void;
  onWebRtcAnswer?: (payload: WebRtcAnswerPayload) => void;
  onWebRtcIce?: (payload: WebRtcIcePayload) => void;
  onVoiceStatus?: (payload: VoiceStatusPayload) => void;
}

export class MultiplayerSession {
  public readonly roomCode: string;
  public readonly role: MultiplayerRole;
  private readonly callbacks: MultiplayerSessionCallbacks;
  private readonly supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private localPresence: MultiplayerPlayerPresence;
  private knownPlayerIds = new Set<string>();
  private closed = false;

  constructor(
    roomCode: string,
    role: MultiplayerRole,
    localPresence: MultiplayerPlayerPresence,
    callbacks: MultiplayerSessionCallbacks
  ) {
    this.roomCode = sanitizeRoomCode(roomCode);
    this.role = role;
    this.localPresence = localPresence;
    this.callbacks = callbacks;
    this.supabase = getSupabaseClient();
  }

  public get channelName(): string {
    return `apex-room-${this.roomCode.toUpperCase()}`;
  }

  public async connect(): Promise<void> {
    if (this.closed) return;
    if (this.roomCode.length !== 5) {
      this.callbacks.onStatusChange('error', 'Enter a valid 5-character room code.');
      return;
    }

    this.callbacks.onStatusChange('connecting', `Connecting to ${this.roomCode}...`);

    const channel = this.supabase.channel(this.channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: this.localPresence.playerId },
      },
    });
    this.channel = channel;

    const syncPresencePlayers = () => {
      if (this.closed || !this.channel) return;
      const state = this.channel.presenceState<MultiplayerPlayerPresence>();
      const deduped = new Map<string, MultiplayerPlayerPresence>();
      for (const entries of Object.values(state)) {
        for (const raw of entries) {
          if (!raw || !raw.playerId) continue;
          const existing = deduped.get(raw.playerId);
          if (!existing || raw.joinedAt >= existing.joinedAt) {
            deduped.set(raw.playerId, raw);
          }
        }
      }

      const sorted = Array.from(deduped.values()).sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return a.joinedAt - b.joinedAt;
      });

      const nextIds = new Set(sorted.map((p) => p.playerId));
      for (const prevId of this.knownPlayerIds) {
        if (!nextIds.has(prevId) && prevId !== this.localPresence.playerId) {
          this.callbacks.onPlayerLeave?.(prevId);
        }
      }
      this.knownPlayerIds = nextIds;
      this.callbacks.onPlayersChange(sorted);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresencePlayers)
      .on('presence', { event: 'join' }, syncPresencePlayers)
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (key && key !== this.localPresence.playerId) {
          this.callbacks.onPlayerLeave?.(key);
        }
        syncPresencePlayers();
      })
      .on('broadcast', { event: 'race_start' }, ({ payload }) => {
        if (this.closed || !payload) return;
        this.callbacks.onRaceStart(payload as RaceStartPayload);
      })
      .on('broadcast', { event: 'telemetry' }, ({ payload }) => {
        if (this.closed || !payload) return;
        const tel = payload as PlayerTelemetryPayload;
        if (tel.playerId === this.localPresence.playerId) return;
        this.callbacks.onTelemetry(tel);
      })
      .on('broadcast', { event: 'player_finish' }, ({ payload }) => {
        if (this.closed || !payload) return;
        this.callbacks.onPlayerFinish(payload as PlayerFinishPayload);
      })
      .on('broadcast', { event: 'return_lobby' }, () => {
        if (this.closed) return;
        this.callbacks.onReturnToLobby?.();
      })
      .on('broadcast', { event: 'webrtc_offer' }, ({ payload }) => {
        if (this.closed || !payload) return;
        const msg = payload as WebRtcOfferPayload;
        if (msg.to !== this.localPresence.playerId || msg.from === this.localPresence.playerId) return;
        this.callbacks.onWebRtcOffer?.(msg);
      })
      .on('broadcast', { event: 'webrtc_answer' }, ({ payload }) => {
        if (this.closed || !payload) return;
        const msg = payload as WebRtcAnswerPayload;
        if (msg.to !== this.localPresence.playerId || msg.from === this.localPresence.playerId) return;
        this.callbacks.onWebRtcAnswer?.(msg);
      })
      .on('broadcast', { event: 'webrtc_ice' }, ({ payload }) => {
        if (this.closed || !payload) return;
        const msg = payload as WebRtcIcePayload;
        if (msg.to !== this.localPresence.playerId || msg.from === this.localPresence.playerId) return;
        this.callbacks.onWebRtcIce?.(msg);
      })
      .on('broadcast', { event: 'voice_status' }, ({ payload }) => {
        if (this.closed || !payload) return;
        const msg = payload as VoiceStatusPayload;
        if (!msg.playerId || msg.playerId === this.localPresence.playerId) return;
        this.callbacks.onVoiceStatus?.(msg);
      });

    channel.subscribe(async (status, err) => {
      if (this.closed) return;
      if (status === 'SUBSCRIBED') {
        try {
          const trackRes = await channel.track(this.localPresence);
          if (trackRes === 'ok') {
            this.callbacks.onStatusChange(
              'connected',
              this.role === 'host'
                ? `Room ${this.roomCode} ready. Share the code with friends!`
                : `Joined room ${this.roomCode}! Waiting for Host to start...`
            );
          } else {
            this.callbacks.onStatusChange('connected', `Connected to room ${this.roomCode}.`);
          }
          syncPresencePlayers();
        } catch (trackErr) {
          const msg = trackErr instanceof Error ? trackErr.message : 'Unable to sync room presence.';
          this.callbacks.onStatusChange('error', msg);
        }
      } else if (status === 'CHANNEL_ERROR') {
        this.callbacks.onStatusChange(
          'error',
          err?.message || 'Unable to connect to multiplayer server. Check internet and try again.'
        );
      } else if (status === 'TIMED_OUT') {
        this.callbacks.onStatusChange('error', 'Connection timed out. Please try again.');
      } else if (status === 'CLOSED') {
        if (!this.closed) {
          this.callbacks.onStatusChange('closed', 'Disconnected from room.');
        }
      }
    });
  }

  public async updatePresence(patch: Partial<MultiplayerPlayerPresence>): Promise<void> {
    this.localPresence = { ...this.localPresence, ...patch };
    if (this.closed || !this.channel) return;
    try {
      await this.channel.track(this.localPresence);
    } catch {
      // Ignore transient track error
    }
  }

  public broadcastRaceStart(payload: RaceStartPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'race_start',
      payload,
    });
  }

  public broadcastTelemetry(payload: PlayerTelemetryPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'telemetry',
      payload,
    });
  }

  public broadcastPlayerFinish(payload: PlayerFinishPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'player_finish',
      payload,
    });
  }

  public broadcastReturnToLobby(): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'return_lobby',
      payload: { by: this.localPresence.playerId, ts: Date.now() },
    });
  }

  public broadcastWebRtcOffer(payload: WebRtcOfferPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'webrtc_offer',
      payload,
    });
  }

  public broadcastWebRtcAnswer(payload: WebRtcAnswerPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'webrtc_answer',
      payload,
    });
  }

  public broadcastWebRtcIce(payload: WebRtcIcePayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'webrtc_ice',
      payload,
    });
  }

  public broadcastVoiceStatus(payload: VoiceStatusPayload): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'voice_status',
      payload,
    });
  }

  public async leave(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    const ch = this.channel;
    this.channel = null;
    this.knownPlayerIds.clear();
    if (ch) {
      try {
        await ch.untrack();
      } catch {
        // Ignore untrack errors
      }
      try {
        await this.supabase.removeChannel(ch);
      } catch {
        // Ignore remove errors
      }
    }
    this.callbacks.onStatusChange('closed');
  }
}
