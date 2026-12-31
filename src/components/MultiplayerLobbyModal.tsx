import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Loader2,
  LogOut,
  Play,
  RefreshCw,
  UserRound,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MultiplayerConnectionStatus,
  MultiplayerPlayerPresence,
  MultiplayerRole,
  sanitizeRoomCode,
} from '../game/multiplayer';
import { TRACK_SPECS, TrackId } from '../game/types';

interface MultiplayerLobbyModalProps {
  localPlayerId: string;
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
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRace: () => void;
  onClose: () => void;
}

const LAP_OPTIONS = [1, 2, 3, 5];

export function MultiplayerLobbyModal({
  localPlayerId,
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

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy method for restricted WebViews
      const input = document.createElement('input');
      input.value = roomCode;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        // Ignore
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

  const statusTone =
    status === 'connected'
      ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200'
      : status === 'connecting'
        ? 'border-sky-400/45 bg-sky-950/60 text-sky-200'
        : status === 'error'
          ? 'border-rose-400/50 bg-rose-950/65 text-rose-200'
          : 'border-white/12 bg-white/5 text-zinc-300';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/82 p-3 sm:p-5">
      <div className="flex w-full max-w-3xl max-h-[94dvh] flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#0a0f18]/98 text-white shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/12 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/45 bg-cyan-500/15 text-cyan-300 shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display italic text-lg sm:text-xl font-extrabold uppercase tracking-wide text-white truncate">
                Play with Friends
              </h2>
              <p className="text-[11px] font-medium text-zinc-400 truncate">
                Real-time online multiplayer lobby
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {inRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/28 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Leave
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close multiplayer lobby"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body (2-column landscape layout) */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-2 sm:p-5">
          {/* LEFT COLUMN: Controls & Room Code */}
          <div className="flex flex-col gap-3.5">
            {/* Player Name */}
            <div className="rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-2.5">
              <label
                htmlFor="mp-player-name"
                className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400"
              >
                <UserRound className="h-3.5 w-3.5 text-cyan-300" />
                Your Racer Name
              </label>
              <input
                id="mp-player-name"
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Enter display name"
                disabled={inRoom}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-zinc-950/90 px-3 py-2 text-sm font-semibold text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none disabled:opacity-65"
              />
            </div>

            {/* Create / Join Mode Switch */}
            {!inRoom && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/12 bg-zinc-950/70 p-1">
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  className={`rounded-lg py-2 text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                    tab === 'create'
                      ? 'bg-cyan-400 text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  Create Room
                </button>
                <button
                  type="button"
                  onClick={() => setTab('join')}
                  className={`rounded-lg py-2 text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                    tab === 'join'
                      ? 'bg-cyan-400 text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  Join Room
                </button>
              </div>
            )}

            {/* CREATE ROOM PANEL */}
            {tab === 'create' && (
              <div className="flex flex-col gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5">
                {inRoom && isHost ? (
                  <>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Share Room Code
                    </div>
                    <div className="flex items-center justify-between gap-2.5 rounded-xl border-2 border-cyan-400/65 bg-zinc-950 px-4 py-3">
                      <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.22em] text-cyan-300 select-all">
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-zinc-950 transition-colors hover:bg-cyan-300 cursor-pointer shrink-0"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy Code'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs leading-relaxed text-zinc-300">
                      Pick a track and lap count, then open a private 5-character room code to invite friends.
                    </div>
                    <button
                      type="button"
                      onClick={onCreateRoom}
                      disabled={status === 'connecting'}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-display italic text-sm font-extrabold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-cyan-300 disabled:opacity-60 cursor-pointer"
                    >
                      {status === 'connecting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      Create Room
                    </button>
                  </>
                )}

                {/* Track & Laps selector (Host can adjust anytime before race start) */}
                {(!inRoom || isHost) && (
                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Track
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {TRACK_SPECS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onSelectTrack(t.id)}
                            className={`rounded-lg border px-2 py-2 text-[11px] font-bold leading-tight transition-colors cursor-pointer ${
                              selectedTrackId === t.id
                                ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                : 'border-white/12 bg-zinc-950/70 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {t.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Laps
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {LAP_OPTIONS.map((laps) => (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => onSelectLaps(laps)}
                            className={`rounded-lg border py-1.5 text-xs font-extrabold tabular-nums transition-colors cursor-pointer ${
                              selectedLaps === laps
                                ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                : 'border-white/12 bg-zinc-950/70 text-zinc-300 hover:border-white/25'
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
              <div className="flex flex-col gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5">
                {inRoom && !isHost ? (
                  <>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Connected Room
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-emerald-400/50 bg-zinc-950 px-4 py-3">
                      <span className="font-mono text-2xl font-extrabold tracking-[0.22em] text-emerald-300">
                        {roomCode}
                      </span>
                      <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                        Guest
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300">
                      Waiting for the Host to click Start Race. Your car will launch into the 3-2-1 countdown together.
                    </p>
                  </>
                ) : (
                  <form onSubmit={handleJoinSubmit} className="flex flex-col gap-3">
                    <div>
                      <label
                        htmlFor="mp-join-code"
                        className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                        className="mt-1.5 w-full rounded-xl border-2 border-white/18 bg-zinc-950 px-4 py-3 text-center font-mono text-2xl font-extrabold uppercase tracking-[0.24em] text-white placeholder:text-zinc-600 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sanitizeRoomCode(joinInput).length !== 5 || status === 'connecting'}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-display italic text-sm font-extrabold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
                    >
                      {status === 'connecting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Wifi className="h-4 w-4" />
                      )}
                      Join Room
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Connection Feedback */}
            {statusMessage && (
              <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${statusTone}`}>
                {status === 'connecting' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : status === 'error' || status === 'closed' ? (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Wifi className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{statusMessage}</span>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Connected Players + START RACE */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5">
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                  Connected Players
                </span>
                <span className="rounded-md border border-white/15 bg-zinc-950 px-2 py-0.5 font-display text-[11px] font-bold text-cyan-300 tabular-nums">
                  {players.length} Online
                </span>
              </div>

              {players.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-zinc-950/50 p-4 text-center">
                  <Users className="h-7 w-7 text-zinc-500" />
                  <p className="mt-2 text-xs font-semibold text-zinc-300">
                    No active room yet
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Create a room or enter a friend&apos;s 5-character code to race live.
                  </p>
                </div>
              ) : (
                <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-0.5">
                  {players.map((p) => {
                    const isSelf = p.playerId === localPlayerId;
                    return (
                      <div
                        key={p.playerId}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 ${
                          isSelf
                            ? 'border-cyan-400/50 bg-cyan-500/12'
                            : 'border-white/12 bg-zinc-950/75'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-4 w-4 rounded-full border border-white/75 shrink-0"
                            style={{ backgroundColor: p.paintHex || '#38bdf8' }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-white">
                                {p.name}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-bold uppercase text-cyan-300">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-zinc-400">
                              {p.carName} · {p.driverName}
                            </div>
                          </div>
                        </div>

                        {p.isHost ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/18 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 shrink-0">
                            <Crown className="h-3 w-3" />
                            Host
                          </span>
                        ) : (
                          <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300 shrink-0">
                            Ready
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
              {isHost ? (
                <>
                  <button
                    type="button"
                    onClick={onStartRace}
                    disabled={!canStart}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-display italic text-base font-extrabold uppercase tracking-wide text-zinc-950 transition-colors hover:bg-amber-300 disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Start Race
                  </button>
                  {!canStart && (
                    <p className="text-center text-[11px] text-zinc-400">
                      Need at least 2 connected players in the room to start.
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-white/10 bg-zinc-950/75 px-3.5 py-2.5 text-center text-xs text-zinc-300">
                  {inRoom
                    ? 'Waiting for the Host to start the race...'
                    : 'Share a room code with friends to unlock Start Race.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
