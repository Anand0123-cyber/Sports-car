import { useEffect, useState } from 'react';
import { Coins, Sparkles, Video, X } from 'lucide-react';
import { AD_CONFIG } from '../utils/AdManager';

interface RewardedAdPreviewModalProps {
  onComplete: () => void;
  onCancel: () => void;
}

const DURATION_SEC = 3;

/**
 * Browser preview fallback for AdMob Rewarded Video Ads.
 * Simulates a 3-second rewarded ad modal so +500 Coins can be tested directly in web preview.
 */
export function RewardedAdPreviewModal({ onComplete, onCancel }: RewardedAdPreviewModalProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const next = performance.now() - start;
      if (next >= DURATION_SEC * 1000) {
        setElapsedMs(DURATION_SEC * 1000);
        window.clearInterval(timer);
      } else {
        setElapsedMs(next);
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  const progressPct = Math.min(100, (elapsedMs / (DURATION_SEC * 1000)) * 100);
  const secondsLeft = Math.max(0, Math.ceil(DURATION_SEC - elapsedMs / 1000));
  const finished = elapsedMs >= DURATION_SEC * 1000;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rewarded Ad Preview"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/50 bg-[#0d121c] text-white shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-zinc-950/90 px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-zinc-950">
              AdMob Preview
            </span>
            <span>{finished ? 'Reward Ready!' : `Reward in ${secondsLeft}s`}</span>
          </div>
          <button
            type="button"
            onClick={finished ? onComplete : onCancel}
            aria-label={finished ? 'Claim reward and close' : 'Close ad early'}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Simulated video frame */}
        <div className="flex flex-col items-center justify-center bg-gradient-to-br from-[#1d1735] via-[#0e1526] to-[#1a1118] px-6 py-10 text-center">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl border transition-colors ${
              finished
                ? 'border-amber-300 bg-amber-400/25 text-amber-300'
                : 'border-sky-400/40 bg-sky-500/15 text-sky-300'
            }`}
          >
            {finished ? <Sparkles className="h-8 w-8" /> : <Video className="h-8 w-8 animate-pulse" />}
          </div>

          <h3 className="mt-4 font-display italic text-2xl font-bold tracking-wide text-white">
            {finished ? 'Reward Unlocked!' : 'Playing Rewarded Ad…'}
          </h3>
          <p className="mt-1.5 text-sm font-semibold text-amber-300 flex items-center gap-1.5">
            <Coins className="h-4 w-4" />
            +{AD_CONFIG.rewardCoins} Coins
          </p>
          <p className="mt-2 font-mono text-[10px] text-zinc-500">
            Unit: {AD_CONFIG.rewardedAdUnitId}
          </p>
        </div>

        {/* Progress bar + claim button */}
        <div className="border-t border-white/10 bg-zinc-950/90 px-5 py-4 space-y-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {finished ? (
            <button
              type="button"
              onClick={onComplete}
              className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold uppercase tracking-wider text-zinc-950 hover:bg-amber-300 cursor-pointer"
            >
              Claim +{AD_CONFIG.rewardCoins} Coins
            </button>
          ) : (
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Watch {secondsLeft}s remaining to earn coins</span>
              <button
                type="button"
                onClick={onCancel}
                className="font-semibold text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
