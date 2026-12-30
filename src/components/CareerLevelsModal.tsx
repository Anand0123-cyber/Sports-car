import { CheckCircle2, ChevronsRight, Coins, Flag, Lock, Play, Trophy, X } from 'lucide-react';
import { CAREER_LEVELS, CareerLevelSpec, getCareerLevel } from '../game/career';
import { SaveData, TRACK_SPECS } from '../game/types';

interface CareerLevelsModalProps {
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onPlayLevel: (levelId: number) => void;
  onClose: () => void;
}

const DIFFICULTY_STYLES: Record<CareerLevelSpec['difficultyLabel'], string> = {
  Easy: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
  Medium: 'border-sky-400/45 bg-sky-500/15 text-sky-300',
  Hard: 'border-amber-400/45 bg-amber-500/15 text-amber-300',
  Pro: 'border-orange-400/45 bg-orange-500/15 text-orange-300',
  Legend: 'border-yellow-300/65 bg-yellow-500/20 text-yellow-200',
};

export function CareerLevelsModal({
  save,
  onSelectLevel,
  onPlayLevel,
  onClose,
}: CareerLevelsModalProps) {
  const completedCount = save.completedCareerLevels.length;
  const activeLevelId = Math.min(save.unlockedCareerLevel, Math.max(1, save.selectedCareerLevel));
  const activeLevel = getCareerLevel(activeLevelId) ?? CAREER_LEVELS[0];

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col justify-between bg-[#070a0f]/94 backdrop-blur-md text-white overflow-hidden"
      style={{
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top Header */}
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300 shrink-0">
            {save.championTrophy ? <Trophy className="h-6 w-6" /> : <Flag className="h-6 w-6" />}
          </div>
          <div>
            <h2 className="font-display italic text-2xl sm:text-3xl font-bold uppercase tracking-wide leading-none text-white">
              Career Levels (1–10)
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs sm:text-sm text-zinc-400">
              <span className="font-semibold text-zinc-200 tabular-nums">
                {completedCount}/10 Completed
              </span>
              <span className="text-zinc-600">·</span>
              <span className="tabular-nums text-amber-300 font-semibold">
                Unlocked up to Level {save.unlockedCareerLevel}
              </span>
              {save.championTrophy && (
                <span className="inline-flex items-center gap-1 rounded-md border border-yellow-300/50 bg-yellow-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-200">
                  <Trophy className="h-3 w-3" />
                  Champion Trophy
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-white/12 bg-zinc-900/90 px-3.5 py-2 text-amber-300 tabular-nums">
            <Coins className="h-4 w-4 shrink-0" />
            <span className="font-display text-sm font-bold">{save.credits.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Career Levels"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-zinc-200 transition-colors hover:bg-white/16 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Spacious Full-Screen 10-Level Grid (5 × 2 in wide landscape) */}
      <div className="mx-auto my-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 overflow-y-auto py-5 sm:grid-cols-2 lg:grid-cols-5 lg:content-center lg:gap-5">
        {CAREER_LEVELS.map((lvl) => {
          const isUnlocked = lvl.id <= save.unlockedCareerLevel;
          const isCompleted = save.completedCareerLevels.includes(lvl.id);
          const isSelected = isUnlocked && lvl.id === activeLevelId;
          const trackName = TRACK_SPECS.find((t) => t.id === lvl.trackId)?.name ?? lvl.trackId;

          return (
            <button
              key={lvl.id}
              type="button"
              disabled={!isUnlocked}
              onClick={() => {
                if (!isUnlocked) return;
                onSelectLevel(lvl.id);
              }}
              className={`group relative flex min-h-[168px] flex-col justify-between gap-3 rounded-2xl border p-4 sm:p-5 text-left transition-all duration-150 ${
                !isUnlocked
                  ? 'border-white/8 bg-zinc-900/45 opacity-65 cursor-not-allowed'
                  : isSelected
                    ? 'border-2 border-amber-300 bg-gradient-to-br from-amber-500/20 via-zinc-900/95 to-zinc-950 shadow-[0_0_28px_rgba(251,191,36,0.22)] cursor-pointer'
                    : isCompleted
                      ? 'border-emerald-400/45 bg-gradient-to-br from-emerald-500/12 via-zinc-900/90 to-zinc-950 hover:border-emerald-300/75 cursor-pointer'
                      : 'border-white/15 bg-zinc-900/80 hover:border-amber-400/55 hover:bg-zinc-800/85 cursor-pointer'
              }`}
            >
              {/* Top Row: Number / Lock + Difficulty */}
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border font-display text-xl font-extrabold tabular-nums shrink-0 ${
                    !isUnlocked
                      ? 'border-white/10 bg-zinc-950/85 text-zinc-500'
                      : isSelected
                        ? 'border-amber-300 bg-amber-400 text-zinc-950'
                        : isCompleted
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/20 bg-white/10 text-white'
                  }`}
                >
                  {!isUnlocked ? <Lock className="h-4 w-4" /> : lvl.id}
                </div>

                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    DIFFICULTY_STYLES[lvl.difficultyLabel]
                  }`}
                >
                  {lvl.difficultyLabel}
                </span>
              </div>

              {/* Middle: Title + Track + Objective */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-base font-bold leading-tight text-white">
                    {lvl.title}
                  </h3>
                  {isCompleted && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
                  {lvl.awardsTrophy && <Trophy className="h-4 w-4 text-yellow-300 shrink-0" />}
                </div>
                <div className="text-[11px] font-medium text-zinc-400">
                  {trackName} · {lvl.laps} Laps
                </div>
                <div className="mt-1 text-xs font-semibold leading-snug text-zinc-100">
                  {lvl.goalSummary}
                </div>
              </div>

              {/* Bottom: Reward + Status / Unlock Requirement */}
              <div className="flex flex-col gap-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 tabular-nums">
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    +{lvl.rewardCoins.toLocaleString()}
                  </span>
                  {isUnlocked ? (
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isSelected
                          ? 'text-amber-300'
                          : isCompleted
                            ? 'text-emerald-300'
                            : 'text-zinc-300'
                      }`}
                    >
                      {isSelected ? 'Selected' : isCompleted ? 'Completed' : 'Unlocked'}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Locked
                    </span>
                  )}
                </div>

                {!isUnlocked && (
                  <div className="text-[10px] font-medium text-zinc-400">
                    Complete Level {lvl.id - 1} to Unlock
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Bar: Selected Level Summary + Play Selected Level Action */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-t border-white/10 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Flag className="h-4 w-4" />
            Active Selection
          </div>
          <div className="font-display text-lg font-bold text-white">
            Level {activeLevel.id} — {activeLevel.title}
          </div>
          <div className="text-xs sm:text-sm text-zinc-300">
            {activeLevel.goalSummary}
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 tabular-nums">
            <Coins className="h-3.5 w-3.5" />
            +{activeLevel.rewardCoins.toLocaleString()} Coins
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => onPlayLevel(activeLevel.id)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-400 via-amber-400 to-amber-300 px-6 py-3 font-display italic text-base font-bold uppercase tracking-wide text-zinc-950 transition-transform hover:scale-[1.02] cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Play Level {activeLevel.id}
            <ChevronsRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
