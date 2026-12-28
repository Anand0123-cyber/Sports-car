import { useEffect, useRef, useState } from 'react';

interface LoadingScreenProps {
  ready: boolean;
  onComplete: () => void;
}

const LOADING_ART = '/src/assets/images/apex_run_loading_hero_1798436989450.jpg';

const STAGES: Array<{ at: number; label: string }> = [
  { at: 0, label: 'Loading assets...' },
  { at: 26, label: 'Building 3D circuit...' },
  { at: 55, label: 'Preparing supercar shaders...' },
  { at: 82, label: 'Calibrating engine audio...' },
  { at: 100, label: 'Ready to race' },
];

export function LoadingScreen({ ready, onComplete }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);
  const [imgError, setImgError] = useState(false);
  const completedRef = useRef(false);
  const readyRef = useRef(ready);
  const onCompleteRef = useRef(onComplete);
  readyRef.current = ready;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const start = performance.now();
    const minDurationMs = 2400;
    const maxWaitMs = 4500;
    let rafId = 0;
    let timerId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setProgress(100);
      timerId = window.setTimeout(() => {
        setFading(true);
        timerId = window.setTimeout(() => {
          onCompleteRef.current();
        }, 420);
      }, 180);
    };

    const tick = (now: number) => {
      if (completedRef.current) return;
      const elapsed = now - start;
      const t = Math.min(1, elapsed / minDurationMs);
      const eased = 1 - Math.pow(1 - t, 2.0);
      const isReady = readyRef.current || elapsed >= maxWaitMs;
      const next = isReady ? eased * 100 : Math.min(92, eased * 94);

      setProgress(next);

      if (isReady && t >= 1) {
        finish();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, []);

  const handleSkip = () => {
    if (!ready || completedRef.current) return;
    completedRef.current = true;
    setProgress(100);
    setFading(true);
    window.setTimeout(onComplete, 320);
  };

  let stageLabel = STAGES[0].label;
  for (const stage of STAGES) {
    if (progress >= stage.at) stageLabel = stage.label;
  }

  const pct = Math.min(100, Math.round(progress));

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-50 overflow-hidden bg-[#090d12] select-none transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading Sports Car Rasing Simulator"
    >
      {/* Full-bleed original Sports Car Rasing Simulator key art */}
      <div className="absolute inset-0 overflow-hidden bg-gradient-to-br from-[#1b2238] via-[#0d121d] to-[#1a0f12]">
        {!imgError && (
          <img
            src={LOADING_ART}
            alt="Sports Car Rasing Simulator supercars drifting with sparks and launching off a ramp at twilight"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-[50%_52%] animate-loading-kenburns will-change-transform"
          />
        )}

        {/* Measured cinema edge scrims for strong foreground typography contrast */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090d12]/65 via-transparent to-[#090d12]/80" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090d12]/40 via-transparent to-[#090d12]/25" />

        {/* Subtle diagonal light sweep */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-loading-sheen absolute -inset-y-1/2 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
      </div>

      {/* Top angled obsidian cinema band with crisp amber hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[12vh] min-h-[72px] max-h-[112px] bg-[#090d12]"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 62%, 0 100%)' }}
      />
      <svg
        className="pointer-events-none absolute inset-x-0 top-0 h-[12vh] min-h-[72px] max-h-[112px] w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line x1="0" y1="99" x2="100" y2="61" stroke="rgba(245,158,11,0.55)" strokeWidth="0.65" />
      </svg>

      {/* Bespoke Sports Car Rasing Simulator Wordmark Lockup */}
      <div className="pointer-events-none absolute top-4 left-5 sm:top-5 sm:left-8 z-10 flex items-center gap-3">
        <svg
          width="32"
          height="24"
          viewBox="0 0 32 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M2 20L12.5 4H19L8.5 20H2Z" fill="#ef4444" />
          <path d="M13 20L23.5 4H30L19.5 20H13Z" fill="#f59e0b" />
        </svg>
        <div className="leading-none">
          <div className="font-display italic text-lg sm:text-2xl font-bold tracking-wider text-white">
            Sports Car Rasing Simulator
          </div>
          <div className="mt-0.5 text-[11px] font-medium tracking-wide text-zinc-400">
            Supercar Racing
          </div>
        </div>
      </div>

      {/* Quiet skip affordance once 3D engine is warmed up */}
      {ready && pct >= 60 && (
        <button
          type="button"
          onClick={handleSkip}
          className="absolute top-4 right-5 sm:top-5 sm:right-8 z-10 rounded-lg border border-white/15 bg-zinc-950/70 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/30 hover:text-white cursor-pointer"
        >
          Skip
        </button>
      )}

      {/* Bottom angled obsidian cinema band with crisp amber hairline + live progress bar */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[16vh] min-h-[104px] max-h-[148px] bg-[#090d12]"
        style={{ clipPath: 'polygon(0 0, 100% 34%, 100% 100%, 0 100%)' }}
      />
      <svg
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[16vh] min-h-[104px] max-h-[148px] w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line x1="0" y1="0.8" x2="100" y2="34.8" stroke="rgba(245,158,11,0.45)" strokeWidth="0.55" />
      </svg>

      {/* Progress Readout & Bar */}
      <div className="absolute inset-x-0 bottom-0 z-10 px-5 sm:px-8 pb-5 sm:pb-6">
        <div className="flex items-end justify-between gap-4 mb-2.5">
          <span className="font-display italic text-xs sm:text-sm md:text-[15px] font-semibold tracking-wide text-zinc-100 truncate">
            {stageLabel}
          </span>
          <span className="font-display italic text-sm sm:text-base font-bold text-amber-400 tabular-nums whitespace-nowrap shrink-0">
            {pct}%
          </span>
        </div>

        <div className="relative h-[5px] sm:h-[6px] w-full overflow-hidden rounded-full bg-white/14">
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-red-600 via-amber-500 to-yellow-300 transition-[width] duration-100 ease-out"
            style={{ width: `${Math.max(1.5, progress)}%` }}
          >
            <div className="absolute right-0 inset-y-0 w-4 rounded-full bg-white/90 blur-[2px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
