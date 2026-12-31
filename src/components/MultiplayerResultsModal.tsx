import { Coins, Medal, RotateCcw, Trophy } from 'lucide-react';
import { MultiplayerStanding } from '../game/multiplayer';
import {
  HostCrownIcon,
  LeaveRoomIcon,
  MultiplayerModeIcon,
} from './icons/MultiplayerIcons';

interface MultiplayerResultsModalProps {
  roomCode: string;
  standings: MultiplayerStanding[];
  localRewardCoins: number;
  canReturnToLobby: boolean;
  onBackToLobby: () => void;
  onHome: () => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((totalSec * 100) % 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function driverInitials(name: string): string {
  const parts = name.trim().split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function MultiplayerResultsModal({
  roomCode,
  standings,
  localRewardCoins,
  canReturnToLobby,
  onBackToLobby,
  onHome,
}: MultiplayerResultsModalProps) {
  const localRow = standings.find((s) => s.isLocal);
  const localRank = localRow?.rank ?? 1;

  const badgeClassForRank = (rank: number) => {
    if (rank === 1)
      return 'border-amber-300/75 bg-gradient-to-br from-amber-400/25 to-orange-500/20 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.28)]';
    if (rank === 2)
      return 'border-slate-300/60 bg-slate-300/18 text-slate-100';
    if (rank === 3)
      return 'border-orange-500/60 bg-orange-600/20 text-orange-200';
    return 'border-white/14 bg-white/5 text-zinc-300';
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/72 backdrop-blur-sm p-3 sm:p-5">
      <div className="mp-carbon-bg relative w-full max-w-xl max-h-full overflow-hidden rounded-[26px] border border-cyan-400/30 text-white shadow-[0_32px_90px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.06)_inset]">
        {/* Top metallic hairline accent */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-400/90 to-transparent"
        />

        <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200">
                <MultiplayerModeIcon className="h-3.5 w-3.5 text-cyan-300" />
                <span>Multiplayer</span>
                <span className="h-1 w-1 rounded-full bg-cyan-400/70" />
                <span className="font-mono tracking-[0.18em] text-white">{roomCode}</span>
              </div>
              <h2 className="mt-2 font-display italic text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white leading-none">
                {ordinal(localRank)} Place
              </h2>
            </div>

            <div
              className={`flex h-13 w-13 items-center justify-center rounded-2xl border shrink-0 ${
                localRank === 1
                  ? 'border-amber-300/60 bg-gradient-to-br from-amber-400/25 to-orange-500/15 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
                  : 'border-cyan-400/35 bg-cyan-500/12 text-cyan-200'
              }`}
            >
              {localRank === 1 ? (
                <HostCrownIcon className="h-7 w-7" />
              ) : (
                <Trophy className="h-6 w-6" />
              )}
            </div>
          </div>

          {/* Reward Summary */}
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/14 via-amber-500/10 to-orange-500/14 px-4 py-3 shadow-[0_0_22px_rgba(245,158,11,0.12)]">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
              Your Race Reward
            </span>
            <span className="inline-flex items-center gap-1.5 font-display text-2xl font-extrabold text-amber-300 tabular-nums leading-none">
              <Coins className="h-5 w-5" />
              +{localRewardCoins.toLocaleString()}
            </span>
          </div>

          {/* Driver Standings Roster */}
          <div className="mt-4 flex flex-col gap-2">
            {standings.map((row) => {
              const swatchHex = row.paintHex || '#38bdf8';
              return (
                <div
                  key={row.playerId}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-colors ${
                    row.isLocal
                      ? 'border-cyan-400/55 bg-cyan-500/12 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                      : 'border-white/10 bg-slate-950/65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-9 w-12 items-center justify-center rounded-xl border font-display text-xs font-extrabold tabular-nums shrink-0 ${badgeClassForRank(
                        row.rank
                      )}`}
                    >
                      {row.rank <= 3 ? (
                        <span className="inline-flex items-center gap-1">
                          <Medal className="h-3.5 w-3.5" />
                          {ordinal(row.rank)}
                        </span>
                      ) : (
                        ordinal(row.rank)
                      )}
                    </span>

                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 font-display text-xs font-extrabold text-white shadow-inner"
                      style={{
                        background: `linear-gradient(145deg, ${swatchHex}, #0f172a)`,
                      }}
                    >
                      {driverInitials(row.name)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">
                          {row.name}
                        </span>
                        {row.rank === 1 && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300/60 bg-amber-400/20 px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-wider text-amber-200 shrink-0">
                            <HostCrownIcon className="h-2.5 w-2.5" />
                            Win
                          </span>
                        )}
                        {row.isLocal && (
                          <span className="rounded-full border border-cyan-400/45 bg-cyan-500/20 px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-wider text-cyan-200 shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-zinc-400">
                        <span className="truncate">{row.carName}</span>
                        {row.userId && (
                          <span className="rounded border border-white/10 bg-slate-900/90 px-1.5 py-[1px] font-mono text-[9px] font-semibold tracking-wider text-zinc-300 shrink-0">
                            {row.userId}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    {row.finished && row.raceTimeMs !== null ? (
                      <>
                        <div className="font-mono text-sm font-bold text-white">
                          {formatTime(row.raceTimeMs)}
                        </div>
                        <div className="text-[11px] font-bold text-amber-300">
                          +{row.rewardCoins.toLocaleString()} coins
                        </div>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                        Racing…
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="mt-5 flex items-center gap-2.5">
            {canReturnToLobby && (
              <button
                type="button"
                onClick={onBackToLobby}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-300 px-5 py-3 font-display italic text-sm font-extrabold uppercase tracking-wide text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.38)] transition-all hover:from-cyan-300 hover:to-sky-200 active:scale-95 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Back to Lobby
              </button>
            )}
            <button
              type="button"
              onClick={onHome}
              className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-white/18 bg-slate-900/75 px-5 py-3 text-sm font-semibold text-zinc-100 backdrop-blur-md transition-all hover:bg-slate-800/90 active:scale-95 cursor-pointer ${
                canReturnToLobby ? '' : 'flex-1'
              }`}
            >
              <LeaveRoomIcon className="h-4 w-4 text-zinc-300" />
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
