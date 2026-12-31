import { useEffect, useState } from 'react';
import { Loader2, Play, UserRound, Wifi, WifiOff, X } from 'lucide-react';
import {
  MultiplayerConnectionStatus,
  MultiplayerPlayerPresence,
  MultiplayerRole,
  sanitizeRoomCode,
} from '../game/multiplayer';
import { TRACK_SPECS, TrackId } from '../game/types';
import { VoiceStateSnapshot } from '../game/voiceChat';
import {
  CopyCodeIcon,
  CreateRoomIcon,
  HostCrownIcon,
  JoinRoomIcon,
  LeaveRoomIcon,
  MicActiveIcon,
  MicMutedIcon,
  MultiplayerModeIcon,
  ReadyFlagIcon,
  SpeakerWaveIcon,
  SpeakingBars,
} from './icons/MultiplayerIcons';
import { audioManager } from '../utils/AudioManager.js';

interface MultiplayerLobbyModalProps {
  localPlayerId: string;
  localUserId: string;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  roomCode: string;
  role: MultiplayerRole | null;
  status: MultiplayerConnectionStatus;
  statusMessage: string;
  players: MultiplayerPlayerPresence[];
  selectedTrackId: TrackId;
  onSelectTrack: (trackId: TrackId) => void;
  selectedLaps: number;
  onSelectLaps: (laps: number) => void;
  voiceState: VoiceStateSnapshot;
  onToggleMic: () => void;
  onTogglePeerMute: (peerId: string) => void;
  onClearVoiceError: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRace: () => void;
  onClose: () => void;
}

const LAP_OPTIONS = [1, 2, 3, 5];

export function MultiplayerLobbyModal({
  localPlayerId,
  localUserId,
  playerName,
  onChangePlayerName,
  roomCode,
  role,
  status,
  statusMessage,
  players,
  selectedTrackId,
  onSelectTrack,
  selectedLaps,
  onSelectLaps,
  voiceState,
  onToggleMic,
  onTogglePeerMute,
  onClearVoiceError,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartRace,
  onClose,
}: MultiplayerLobbyModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(role === 'guest' ? 'join' : 'create');
  const [joinInput, setJoinInput] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (role === 'host') setTab('create');
    if (role === 'guest') setTab('join');
  }, [role]);

  const inRoom = role !== null && (status === 'connecting' || status === 'connected');
  const isHost = role === 'host';
  const canStart = isHost && status === 'connected' && players.length >= 2;
  const activeTrack = TRACK_SPECS.find((t) => t.id === selectedTrackId) ?? TRACK_SPECS[0];

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      audioManager.playCopySuccess();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const input = document.createElement('input');
      input.value = roomCode;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        audioManager.playCopySuccess();
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        // Ignore fallback failure
      }
      document.body.removeChild(input);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(joinInput);
    if (cleaned.length !== 5) return;
    onJoinRoom(cleaned);
  };

  const connectionTone =
    status === 'connected'
      ? {
          wrap: 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200',
          dot: 'bg-emerald-400 animate-mp-online shadow-[0_0_8px_rgba(52,211,153,0.9)]',
          label: 'ONLINE',
        }
      : status === 'connecting'
        ? {
            wrap: 'border-sky-400/40 bg-sky-950/55 text-sky-200',
            dot: 'bg-sky-400',
            label: 'CONNECTING',
          }
        : status === 'error'
          ? {
              wrap: 'border-rose-400/45 bg-rose-950/60 text-rose-200',
              dot: 'bg-rose-400',
              label: 'OFFLINE',
            }
          : {
              wrap: 'border-white/15 bg-white/5 text-zinc-300',
              dot: 'bg-zinc-400',
              label: 'STANDBY',
            };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/80 backdrop-blur-sm p-2.5 sm:p-5">
      {/* Main AAA Carbon Glass Panel */}
      <div className="mp-carbon-bg relative flex w-full max-w-4xl max-h-[94dvh] flex-col overflow-hidden rounded-3xl border border-slate-300/20 text-white shadow-[0_28px_90px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
        {/* Top metallic sheen hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-400/75 to-transparent"
        />

        {/* Copied! Toast Notification */}
        {copied && (
          <div
            role="status"
            aria-live="polite"
            className="animate-mp-toast pointer-events-none fixed left-1/2 top-5 z-50 flex items-center gap-2 rounded-full border border-emerald-400/70 bg-emerald-950/95 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-100 shadow-[0_12px_36px_rgba(16,185,129,0.4)]"
          >
            <CopyCodeIcon copied className="h-4 w-4 text-emerald-300" />
            Copied! Room code {roomCode}
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/20 to-slate-900/90 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.18)]">
              <MultiplayerModeIcon className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display italic text-lg sm:text-xl font-extrabold uppercase tracking-wider text-white truncate">
                Play with Friends
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                <span className="truncate">Live Racing Lobby</span>
                {inRoom && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                      Room {roomCode}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Connection Status Pill */}
            <div
              className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] tabular-nums ${connectionTone.wrap}`}
            >
              <span className={`h-2 w-2 rounded-full shrink-0 ${connectionTone.dot}`} />
              <span>{connectionTone.label}</span>
              {status === 'connected' && (
                <>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span>{players.length} in room</span>
                </>
              )}
            </div>

            {inRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/12 px-3.5 text-xs font-bold uppercase tracking-wider text-rose-200 transition-all hover:border-rose-300/65 hover:bg-rose-500/24 active:scale-95 cursor-pointer"
              >
                <LeaveRoomIcon className="h-4 w-4" />
                <span>Leave</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close multiplayer lobby"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 transition-all hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-95 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Landscape Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-12 sm:gap-5 sm:p-5">
          {/* LEFT COLUMN (5 cols): Racer Profile, Room Code & Mode Controls */}
          <div className="flex flex-col gap-3.5 sm:col-span-5">
            {/* Racer Identity Input */}
            <div className="rounded-2xl border border-white/12 bg-slate-950/60 px-4 py-3 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="mp-player-name"
                  className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400"
                >
                  <UserRound className="h-3.5 w-3.5 text-cyan-300" />
                  Driver Name
                </label>
                <span className="font-mono text-[11px] font-semibold tracking-wider text-cyan-300">
                  {localUserId}
                </span>
              </div>
              <input
                id="mp-player-name"
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Enter display name"
                disabled={inRoom}
                className="mt-2 min-h-[44px] w-full rounded-xl border border-white/14 bg-slate-900/90 px-3.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
              />
            </div>

            {/* Segmented Mode Switch: Create / Join */}
            {!inRoom && (
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/12 bg-slate-950/75 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playUiClick();
                    setTab('create');
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                    tab === 'create'
                      ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.35)]'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <CreateRoomIcon className="h-4 w-4 shrink-0" />
                  Create Room
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playUiClick();
                    setTab('join');
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                    tab === 'join'
                      ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.35)]'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <JoinRoomIcon className="h-4 w-4 shrink-0" />
                  Join Room
                </button>
              </div>
            )}

            {/* CREATE ROOM PANEL */}
            {tab === 'create' && (
              <div className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-slate-950/55 p-4 backdrop-blur-md">
                {inRoom && isHost ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      <span>Share Room Code</span>
                      <span className="text-cyan-300">Invite Friends</span>
                    </div>
                    <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-cyan-300/60 bg-slate-950/95 px-4 py-2.5 shadow-[0_0_24px_rgba(34,211,238,0.16)]">
                      <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.26em] text-cyan-200 select-all">
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 cursor-pointer shrink-0 ${
                          copied
                            ? 'bg-emerald-400 text-slate-950 shadow-[0_0_18px_rgba(52,211,153,0.5)]'
                            : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                        }`}
                      >
                        <CopyCodeIcon copied={copied} className="h-4 w-4" />
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-xs leading-relaxed text-slate-300">
                      Select a circuit and lap count, then generate a private 5-character room code for your squad.
                    </p>
                    <button
                      type="button"
                      onClick={onCreateRoom}
                      disabled={status === 'connecting'}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-cyan-300 px-4 font-display italic text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.38)] transition-all hover:brightness-110 active:scale-95 disabled:opacity-60 cursor-pointer"
                    >
                      {status === 'connecting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CreateRoomIcon className="h-5 w-5" />
                      )}
                      Create Private Room
                    </button>
                  </div>
                )}

                {/* Track & Laps selector */}
                {(!inRoom || isHost) && (
                  <div className="flex flex-col gap-3 pt-1">
                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Circuit &amp; Difficulty
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {TRACK_SPECS.map((t) => {
                          const selected = selectedTrackId === t.id;
                          const diffColor =
                            t.difficulty === 'easy'
                              ? 'text-emerald-300'
                              : t.difficulty === 'medium'
                                ? 'text-amber-300'
                                : 'text-rose-300';
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => onSelectTrack(t.id)}
                              className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98] cursor-pointer ${
                                selected
                                  ? 'border-amber-300/80 bg-amber-400/16 text-white shadow-[0_0_16px_rgba(251,191,36,0.16)]'
                                  : 'border-white/10 bg-slate-900/75 text-slate-300 hover:border-white/25 hover:bg-slate-900'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-bold">
                                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${diffColor}`}>
                                    {t.difficultyLabel}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-500">
                                    ·
                                  </span>
                                  <span className="truncate">{t.name}</span>
                                </div>
                                <div className="mt-0.5 truncate text-[10px] text-slate-400">
                                  {t.summary}
                                </div>
                              </div>
                              <span className="font-mono text-[10px] font-semibold text-slate-300 tabular-nums shrink-0">
                                {t.lengthLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Laps
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {LAP_OPTIONS.map((laps) => (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => onSelectLaps(laps)}
                            className={`min-h-[44px] rounded-xl border font-display text-sm font-extrabold tabular-nums transition-all active:scale-95 cursor-pointer ${
                              selectedLaps === laps
                                ? 'border-amber-300 bg-amber-400/22 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                                : 'border-white/12 bg-slate-900/75 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {laps}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* JOIN ROOM PANEL */}
            {tab === 'join' && (
              <div className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-slate-950/55 p-4 backdrop-blur-md">
                {inRoom && !isHost ? (
                  <>
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      <span>Connected Room</span>
                      <span className="text-emerald-300">Joined</span>
                    </div>
                    <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-emerald-400/55 bg-slate-950/95 px-4 py-2.5 shadow-[0_0_22px_rgba(52,211,153,0.16)]">
                      <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.26em] text-emerald-200">
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 cursor-pointer shrink-0 ${
                          copied
                            ? 'bg-emerald-400 text-slate-950'
                            : 'border border-emerald-400/45 bg-emerald-500/18 text-emerald-200 hover:bg-emerald-500/28'
                        }`}
                      >
                        <CopyCodeIcon copied={copied} className="h-4 w-4" />
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Connected to the grid. When the host launches the race, everyone drops into the 3-2-1 countdown together.
                    </p>
                  </>
                ) : (
                  <form onSubmit={handleJoinSubmit} className="flex flex-col gap-3">
                    <div>
                      <label
                        htmlFor="mp-join-code"
                        className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400"
                      >
                        Enter 5-Character Room Code
                      </label>
                      <input
                        id="mp-join-code"
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        maxLength={5}
                        value={joinInput}
                        onChange={(e) => setJoinInput(sanitizeRoomCode(e.target.value))}
                        placeholder="APEX7"
                        className="mt-2 min-h-[54px] w-full rounded-2xl border border-white/20 bg-slate-950 px-4 text-center font-mono text-2xl font-extrabold uppercase tracking-[0.28em] text-cyan-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none focus:shadow-[0_0_20px_rgba(34,211,238,0.2)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sanitizeRoomCode(joinInput).length !== 5 || status === 'connecting'}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-cyan-300 px-4 font-display italic text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_22px_rgba(34,211,238,0.34)] transition-all hover:brightness-110 active:scale-95 disabled:opacity-45 disabled:shadow-none cursor-pointer"
                    >
                      {status === 'connecting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <JoinRoomIcon className="h-5 w-5" />
                      )}
                      Join Room
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Connection Status Feedback */}
            {statusMessage && (
              <div
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  status === 'connected'
                    ? 'border-emerald-400/35 bg-emerald-950/45 text-emerald-200'
                    : status === 'connecting'
                      ? 'border-sky-400/35 bg-sky-950/45 text-sky-200'
                      : status === 'error'
                        ? 'border-rose-400/45 bg-rose-950/55 text-rose-200'
                        : 'border-white/12 bg-white/5 text-slate-300'
                }`}
              >
                {status === 'connecting' ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                ) : status === 'error' || status === 'closed' ? (
                  <WifiOff className="h-4 w-4 shrink-0" />
                ) : (
                  <Wifi className="h-4 w-4 shrink-0" />
                )}
                <span>{statusMessage}</span>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN (7 cols): Voice Chat Control + Driver Roster + Action CTAs */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/12 bg-slate-950/55 p-4 backdrop-blur-md sm:col-span-7">
            <div className="flex flex-col gap-3">
              {/* Roster Header + Live Voice Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display italic text-base font-extrabold uppercase tracking-wider text-white">
                    Driver Roster
                  </h3>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {players.length} {players.length === 1 ? 'driver' : 'drivers'} connected · {activeTrack.name} · {selectedLaps} {selectedLaps === 1 ? 'lap' : 'laps'}
                  </div>
                </div>

                {inRoom && (
                  <button
                    type="button"
                    onClick={onToggleMic}
                    disabled={voiceState.micBusy}
                    aria-label={voiceState.micOn ? 'Mute microphone' : 'Unmute microphone'}
                    className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                      voiceState.micOn
                        ? voiceState.localSpeaking
                          ? 'border-emerald-300 bg-emerald-500/28 text-emerald-100 shadow-[0_0_24px_rgba(52,211,153,0.48)]'
                          : 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200 hover:bg-emerald-500/28'
                        : 'border-rose-400/45 bg-rose-500/12 text-rose-200 hover:border-rose-300/65 hover:bg-rose-500/20'
                    }`}
                  >
                    {voiceState.micOn && voiceState.localSpeaking && (
                      <span
                        aria-hidden="true"
                        className="animate-mp-ring pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-300/75"
                      />
                    )}
                    {voiceState.micBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : voiceState.micOn ? (
                      <MicActiveIcon speaking={voiceState.localSpeaking} className="h-5 w-5 text-emerald-300" />
                    ) : (
                      <MicMutedIcon className="h-5 w-5 text-rose-300" />
                    )}
                    <span>{voiceState.micOn ? (voiceState.localSpeaking ? 'Speaking' : 'Mic Live') : 'Mic Muted'}</span>
                    {voiceState.micOn && <SpeakingBars active={voiceState.localSpeaking} />}
                  </button>
                )}
              </div>

              {voiceState.micError && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/45 bg-rose-950/65 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                  <span>{voiceState.micError}</span>
                  <button
                    type="button"
                    onClick={onClearVoiceError}
                    aria-label="Dismiss microphone error"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/20 hover:text-white active:scale-95 cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Driver Cards */}
              {players.length === 0 ? (
                <div className="flex min-h-[210px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-slate-950/40 p-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/25 bg-cyan-500/10 text-cyan-300">
                    <MultiplayerModeIcon className="h-8 w-8" />
                  </div>
                  <p className="mt-3 font-display text-sm font-bold uppercase tracking-wider text-slate-200">
                    Grid is open
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-400">
                    Create a private room or enter a friend&apos;s 5-character code to race live with voice chat.
                  </p>
                </div>
              ) : (
                <div className="flex max-h-[280px] flex-col gap-2.5 overflow-y-auto pr-0.5">
                  {players.map((p) => {
                    const isSelf = p.playerId === localPlayerId;
                    const peerMuted = !isSelf && Boolean(voiceState.mutedPeers[p.playerId]);
                    const isSpeaking = isSelf
                      ? voiceState.micOn && voiceState.localSpeaking
                      : !peerMuted && Boolean(voiceState.remoteSpeaking[p.playerId]);
                    const isReady = status === 'connected';
                    const displayUserId = p.userId || (isSelf ? localUserId : p.playerId.split('-').slice(0, 2).join('-'));
                    const initials = (p.name || 'R').slice(0, 2).toUpperCase();

                    return (
                      <div
                        key={p.playerId}
                        className={`flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-all duration-150 ${
                          isSpeaking
                            ? 'border-emerald-400/80 bg-gradient-to-r from-emerald-500/16 via-slate-900/90 to-slate-900/90 shadow-[0_0_22px_rgba(52,211,153,0.28)]'
                            : isSelf
                              ? 'border-cyan-400/45 bg-gradient-to-r from-cyan-500/14 via-slate-900/85 to-slate-900/85'
                              : 'border-white/12 bg-slate-900/80 hover:border-white/22'
                        }`}
                      >
                        {/* Left: Avatar / Car Color Swatch + Driver Info */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                            {isSpeaking && (
                              <span
                                aria-hidden="true"
                                className="animate-mp-ring pointer-events-none absolute inset-0 rounded-xl border-2 border-emerald-300"
                              />
                            )}
                            <div
                              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 font-display text-xs font-extrabold text-white shadow-inner ${
                                isSpeaking ? 'border-emerald-300' : 'border-white/55'
                              }`}
                              style={{
                                background: `linear-gradient(135deg, ${p.paintHex || '#38bdf8'} 0%, rgba(15,23,42,0.92) 100%)`,
                              }}
                            >
                              {initials}
                            </div>
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-white">
                                {p.name}
                              </span>
                              <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-400 shrink-0">
                                {displayUserId}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                                  You
                                </span>
                              )}
                              {p.isHost && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-gradient-to-r from-amber-500/25 to-yellow-500/18 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)] shrink-0">
                                  <HostCrownIcon className="h-3 w-3 text-amber-300" />
                                  Host
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] font-medium text-slate-400">
                              {p.carName} · {p.driverName}
                            </div>
                          </div>
                        </div>

                        {/* Right: Individual Mic/Mute + Speaking Ring + Ready/Waiting LED Badge */}
                        <div className="flex items-center gap-2 shrink-0">
                          {isSelf ? (
                            <div
                              className={`relative flex h-10 w-10 items-center justify-center rounded-xl border ${
                                voiceState.micOn
                                  ? isSpeaking
                                    ? 'border-emerald-300 bg-emerald-500/25 text-emerald-200'
                                    : 'border-emerald-400/45 bg-emerald-500/14 text-emerald-300'
                                  : 'border-white/12 bg-white/5 text-slate-400'
                              }`}
                              title={voiceState.micOn ? 'Your mic is live' : 'Your mic is muted'}
                            >
                              {isSpeaking && (
                                <span
                                  aria-hidden="true"
                                  className="animate-mp-ring pointer-events-none absolute inset-0 rounded-xl border border-emerald-300/80"
                                />
                              )}
                              {voiceState.micOn ? (
                                <MicActiveIcon speaking={isSpeaking} className="h-4 w-4" />
                              ) : (
                                <MicMutedIcon className="h-4 w-4" />
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onTogglePeerMute(p.playerId)}
                              title={peerMuted ? `Unmute ${p.name}` : `Mute ${p.name}`}
                              aria-label={peerMuted ? `Unmute ${p.name}` : `Mute ${p.name}`}
                              className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-all active:scale-95 cursor-pointer ${
                                peerMuted
                                  ? 'border-rose-400/50 bg-rose-500/16 text-rose-200 hover:bg-rose-500/26'
                                  : isSpeaking
                                    ? 'border-emerald-300 bg-emerald-500/24 text-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
                                    : 'border-white/14 bg-white/6 text-slate-300 hover:border-cyan-400/45 hover:text-white'
                              }`}
                            >
                              {isSpeaking && (
                                <span
                                  aria-hidden="true"
                                  className="animate-mp-ring pointer-events-none absolute inset-0 rounded-xl border border-emerald-300/80"
                                />
                              )}
                              <SpeakerWaveIcon muted={peerMuted} className="h-4 w-4" />
                            </button>
                          )}

                          {/* READY (emerald glow) vs WAITING (amber) */}
                          <span
                            className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] shrink-0 ${
                              isReady
                                ? 'border-emerald-400/55 bg-emerald-500/18 text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                                : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                            }`}
                          >
                            <ReadyFlagIcon ready={isReady} className="h-3.5 w-3.5" />
                            <span>{isReady ? 'Ready' : 'Waiting'}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom CTA Hierarchy (min 44–48px mobile touch targets) */}
            <div className="flex flex-col gap-2 border-t border-white/10 pt-3.5">
              {isHost ? (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={inRoom ? onLeaveRoom : onClose}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/18 bg-white/5 px-5 text-xs font-bold uppercase tracking-wider text-slate-200 transition-all hover:border-white/30 hover:bg-white/12 active:scale-95 cursor-pointer"
                  >
                    {inRoom ? 'Leave' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={onStartRace}
                    disabled={!canStart}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-300 px-5 font-display italic text-base font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_26px_rgba(251,191,36,0.42)] transition-all hover:brightness-105 active:scale-95 disabled:bg-none disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Start Race
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={inRoom ? onLeaveRoom : onClose}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/18 bg-white/5 px-5 text-xs font-bold uppercase tracking-wider text-slate-200 transition-all hover:border-white/30 hover:bg-white/12 active:scale-95 cursor-pointer"
                  >
                    {inRoom ? 'Leave' : 'Back'}
                  </button>
                  <div className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-4 text-center text-xs font-semibold text-slate-300">
                    <ReadyFlagIcon ready={inRoom && status === 'connected'} className="h-4 w-4 text-amber-300 shrink-0" />
                    <span>
                      {inRoom
                        ? 'Ready on grid · Waiting for Host to start'
                        : 'Create or join a room to race live'}
                    </span>
                  </div>
                </div>
              )}

              {isHost && !canStart && (
                <p className="text-center text-[11px] font-medium text-amber-200/90">
                  Waiting for at least 2 drivers to join before starting the race.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
