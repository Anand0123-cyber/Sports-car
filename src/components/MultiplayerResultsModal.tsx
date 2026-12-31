import { Coins, Medal, RotateCcw, Trophy, Users, Video } from 'lucide-react';
import { MultiplayerStanding } from '../game/multiplayer';

interface MultiplayerResultsModalProps {
  roomCode: string;
  standings: MultiplayerStanding[];
  localRewardCoins: number;
  adFree: boolean;
  adBusy?: boolean;
  canReturnToLobby: boolean;
  onWatchAdCoins: () => void;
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

export function MultiplayerResultsModal({
  roomCode,
  standings,
  localRewardCoins,
  adFree,
  adBusy = false,
  canReturnToLobby,
  onWatchAdCoins,
  onBackToLobby,
  onHome,
}: MultiplayerResultsModalProps) {
  const localRow = standings.find((s) => s.isLocal);
  const localRank = localRow?.rank ?? 1;

  const badgeClassForRank = (rank: number) => {
    if (rank === 1) return 'border-yellow-300/70 bg-yellow-400/20 text-yellow-200';
    if (rank === 2) return 'border-zinc-300/60 bg-zinc-300/18 text-zinc-100';
    if (rank === 3) return 'border-amber-500/60 bg-amber-600/20 text-amber-200';
    return 'border-white/15 bg-white/5 text-zinc-300';
  };

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/78 p-4 ${
        !adFree ? 'pb-[68px]' : ''
      }`}
    >
      <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#0a0f18]/98 p-5 sm:p-6 text-white shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              <Users className="h-3.5 w-3.5" />
              Multiplayer · Room {roomCode}
            </div>
            <h2 className="mt-1 font-display italic text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none">
              {ordinal(localRank)} Place
            </h2>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shrink-0">
            <Trophy className="h-6 w-6" />
          </div>
        </div>

        {/* Reward Summary */}
        <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
            Your Race Reward
          </span>
          <span className="inline-flex items-center gap-1.5 font-display text-xl font-extrabold text-amber-300 tabular-nums">
            <Coins className="h-4 w-4" />
            +{localRewardCoins.toLocaleString()}
          </span>
        </div>

        {/* Live Leaderboard */}
        <div className="mt-4 flex flex-col gap-2">
          {standings.map((row) => (
            <div
              key={row.playerId}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                row.isLocal
                  ? 'border-cyan-400/55 bg-cyan-500/14'
                  : 'border-white/12 bg-zinc-950/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-9 w-11 items-center justify-center rounded-lg border font-display text-xs font-extrabold tabular-nums shrink-0 ${badgeClassForRank(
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

                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/75 shrink-0"
                  style={{ backgroundColor: row.paintHex || '#38bdf8' }}
                />

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-white">{row.name}</span>
                    {row.isLocal && (
                      <span className="text-[10px] font-bold uppercase text-cyan-300">You</span>
                    )}
                  </div>
                  <div className="truncate text-[11px] text-zinc-400">
                    {row.carName}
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
                  <div className="text-xs font-semibold text-zinc-400">Racing…</div>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onWatchAdCoins}
          disabled={adBusy}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-orange-500/25 px-4 py-2.5 text-sm font-bold text-amber-200 transition-colors hover:from-amber-500/35 hover:to-orange-500/35 disabled:opacity-60 cursor-pointer"
        >
          <Video className="h-4 w-4 text-amber-300" />
          <Coins className="h-4 w-4 text-amber-300" />
          {adBusy ? 'Loading Ad...' : 'Watch Ad & Earn 500 Coins'}
        </button>

        <div className="mt-3 flex items-center gap-2.5">
          {canReturnToLobby && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-display italic text-sm font-extrabold uppercase text-zinc-950 transition-colors hover:bg-cyan-300 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Back to Lobby
            </button>
          )}
          <button
            type="button"
            onClick={onHome}
            className={`rounded-xl border border-white/15 bg-zinc-900 px-4 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:bg-zinc-800 cursor-pointer ${
              canReturnToLobby ? '' : 'flex-1'
            }`}
          >
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
