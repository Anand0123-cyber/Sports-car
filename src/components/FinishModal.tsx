import { ChevronsRight, Coins, RotateCcw, Trophy, Video } from 'lucide-react';
import { FinishSummary } from '../game/types';
import { AdSlot } from './AdSlot';

interface FinishModalProps {
  summary: FinishSummary;
  adFree: boolean;
  adBusy?: boolean;
  onWatchAdCoins: () => void;
  onNextLevel?: (levelId: number) => void;
  onRaceAgain: () => void;
  onReturnToGarage: () => void;
}

const RESULTS_SLOT = import.meta.env.VITE_ADSENSE_SLOT_RESULTS as string | undefined;

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((totalSec * 100) % 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

export function FinishModal({
  summary,
  adFree,
  adBusy = false,
  onWatchAdCoins,
  onNextLevel,
  onRaceAgain,
  onReturnToGarage,
}: FinishModalProps) {
  const ordinal = (n: number) => {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return `${n}th`;
  };

  const isCareer = typeof summary.careerLevelId === 'number' && summary.careerLevelId > 0;
  const careerPassed = Boolean(summary.careerPassed);

  const headline = isCareer
    ? careerPassed
      ? `Level ${summary.careerLevelId} cleared!`
      : `Level ${summary.careerLevelId} failed`
    : summary.mode === 'circuit'
      ? `${ordinal(summary.position)} place`
      : 'Run complete';

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-zinc-950/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950/95 p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              {isCareer
                ? `${summary.careerTitle ?? ''} · ${summary.careerGoalLabel ?? ''}`
                : summary.mode === 'circuit'
                  ? 'Grand Circuit'
                  : 'Endless Highway'}
              {!isCareer && summary.newBest ? ' · New record' : ''}
            </p>
            <h2
              className={`mt-1 font-display text-3xl sm:text-4xl font-bold leading-tight ${
                isCareer ? (careerPassed ? 'text-emerald-300' : 'text-red-300') : 'text-white'
              }`}
            >
              {headline}
            </h2>
          </div>
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl border shrink-0 ${
              isCareer && !careerPassed
                ? 'border-red-400/35 bg-red-500/15 text-red-300'
                : 'border-amber-400/30 bg-amber-500/15 text-amber-400'
            }`}
          >
            <Trophy className="h-5 w-5" />
          </div>
        </div>

        {isCareer && !careerPassed && summary.careerFailReason && (
          <div className="mt-3 rounded-lg border border-red-400/35 bg-red-500/12 px-3.5 py-2 text-xs font-medium text-red-200">
            {summary.careerFailReason}
          </div>
        )}

        {summary.careerAwardedTrophy && (
          <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-yellow-300/60 bg-yellow-400/15 px-3.5 py-2.5 text-sm font-semibold text-yellow-200">
            <Trophy className="h-4 w-4 text-yellow-300 shrink-0" />
            Apex Champion Trophy unlocked!
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4 tabular-nums">
          {summary.mode === 'circuit' ? (
            <>
              <div>
                <div className="text-xs text-zinc-400">Total time</div>
                <div className="font-display text-xl font-semibold">{formatTime(summary.raceTimeMs)}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Best lap</div>
                <div className="font-display text-xl font-semibold">
                  {summary.bestLapMs ? formatTime(summary.bestLapMs) : '—'}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-xs text-zinc-400">Score</div>
                <div className="font-display text-xl font-semibold">{summary.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Near misses</div>
                <div className="font-display text-xl font-semibold">{summary.nearMisses}</div>
              </div>
            </>
          )}
          <div>
            <div className="text-xs text-zinc-400">Credits earned</div>
            <div className="font-display text-xl font-semibold text-amber-400">
              +{summary.creditsEarned.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-400">Wrenches · XP</div>
            <div className="font-display text-xl font-semibold text-sky-300">
              +{summary.wrenchesEarned} · +{summary.xpEarned}
            </div>
          </div>
        </div>

        {summary.leveledUp && (
          <div className="mt-4 rounded-lg border border-sky-400/40 bg-sky-500/12 px-3.5 py-2.5 text-sm text-sky-200">
            Reached <span className="font-semibold">Level {summary.newLevel}</span> — bonus +500 credits awarded.
          </div>
        )}

        {summary.unlockedCarName && (
          <div className="mt-3 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
            Unlocked <span className="font-semibold">{summary.unlockedCarName}</span> in your garage.
          </div>
        )}

        <button
          type="button"
          onClick={onWatchAdCoins}
          disabled={adBusy}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-orange-500/25 px-4 py-2.5 text-sm font-bold text-amber-200 transition-colors hover:from-amber-500/35 hover:to-orange-500/35 disabled:opacity-60 active:scale-[0.98] cursor-pointer"
        >
          <Video className="h-4 w-4 text-amber-300" />
          <Coins className="h-4 w-4 text-amber-300" />
          {adBusy ? 'Loading Ad...' : 'Watch & Earn +500 Coins'}
        </button>

        <div className="mt-3 flex items-center gap-2.5">
          {isCareer && careerPassed && summary.careerNextLevelId && onNextLevel && (
            <button
              type="button"
              onClick={() => onNextLevel(summary.careerNextLevelId!)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-3 font-display italic text-sm font-bold text-zinc-950 uppercase transition-colors hover:bg-emerald-300 cursor-pointer"
            >
              Next Level
              <ChevronsRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onRaceAgain}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-display italic text-sm font-bold uppercase transition-colors cursor-pointer ${
              isCareer && careerPassed && summary.careerNextLevelId && onNextLevel
                ? 'border border-amber-400/45 bg-amber-500/18 text-amber-200 hover:bg-amber-500/30'
                : 'flex-1 bg-amber-400 text-zinc-950 hover:bg-amber-300'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            {isCareer ? 'Retry' : 'Race again'}
          </button>
          <button
            type="button"
            onClick={onReturnToGarage}
            className="rounded-xl border border-white/15 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            Home
          </button>
        </div>

        {!adFree && <AdSlot placement="results" slotId={RESULTS_SLOT} className="mt-4" />}
      </div>
    </div>
  );
}
