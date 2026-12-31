import { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Coins,
  Flag,
  Flame,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { ControlInput, HudSnapshot } from '../game/types';
import { VoiceStateSnapshot } from '../game/voiceChat';
import {
  MicActiveIcon,
  MicMutedIcon,
  SpeakingBars,
} from './icons/MultiplayerIcons';
import { AudioMixerIcon, SpeakerQuickIcon } from './icons/AudioIcons';

interface HudProps {
  hud: HudSnapshot;
  coins: number;
  isTouch: boolean;
  isMultiplayer?: boolean;
  mpRoomCode?: string;
  voiceState?: VoiceStateSnapshot;
  activeSpeakers?: string[];
  onToggleMic?: () => void;
  onOpenAudioMixer?: () => void;
  onPauseToggle: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onRestart: () => void;
  onMenu: () => void;
  onTouchInput: (patch: Partial<ControlInput>) => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onToggleTransmission: () => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((totalSec * 100) % 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

export function Hud({
  hud,
  coins,
  isTouch,
  isMultiplayer = false,
  mpRoomCode,
  voiceState,
  activeSpeakers = [],
  onToggleMic,
  onOpenAudioMixer,
  onPauseToggle,
  onCycleCamera,
  onToggleMute,
  onChangeVolume,
  onRestart,
  onMenu,
  onTouchInput,
  onShiftUp,
  onShiftDown,
  onToggleTransmission,
}: HudProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Local visual pressed states so tactile feedback feels instant under multi-touch
  const [pressed, setPressed] = useState({
    left: false,
    right: false,
    brake: false,
    gas: false,
    nitro: false,
  });

  // Reset held controls if paused or unmounted
  useEffect(() => {
    if (hud.phase === 'paused') {
      setPressed({ left: false, right: false, brake: false, gas: false, nitro: false });
      onTouchInput({ left: false, right: false, brake: false, throttle: false, nitro: false });
    }
  }, [hud.phase, onTouchInput]);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const orientation = screen.orientation as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void })
      | undefined;

    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        try {
          orientation?.unlock?.();
        } catch {
          // Orientation unlock unsupported
        }
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
        if (isTouch) {
          try {
            await orientation?.lock?.('landscape');
          } catch {
            // Orientation lock may be blocked outside installed PWAs
          }
        }
      }
    } catch {
      // Fullscreen denied or unsupported
    }
  }, [isTouch]);

  // Multi-touch + mouse binding helper (independent flags so Gas + Boost + Steer all work together)
  const makeHoldHandlers = useCallback(
    (
      key: 'left' | 'right' | 'brake' | 'gas' | 'nitro',
      inputKey: keyof ControlInput,
      alsoSet?: Partial<ControlInput>
    ) => {
      const setState = (active: boolean) => {
        setPressed((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
        if (active && alsoSet) {
          onTouchInput({ [inputKey]: true, ...alsoSet });
        } else {
          onTouchInput({ [inputKey]: active });
        }
      };

      return {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on older WebViews
          }
          setState(true);
        },
        onPointerUp: (e: React.PointerEvent) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
          setState(false);
        },
        onPointerCancel: (e: React.PointerEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setState(false);
        },
        onTouchStart: (e: React.TouchEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setState(true);
        },
        onTouchEnd: (e: React.TouchEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setState(false);
        },
        onTouchCancel: (e: React.TouchEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setState(false);
        },
        onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      };
    },
    [onTouchInput]
  );

  // Instant tap handler supporting both touch and click without 300ms delay or text selection
  const makeTapHandlers = useCallback((action: () => void) => {
    return {
      onTouchStart: (e: React.TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        action();
      },
      onMouseDown: (e: React.MouseEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        action();
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  }, []);

  const pathData =
    hud.minimapPoints.length > 0
      ? hud.minimapPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z'
      : '';

  const rpmColor =
    hud.rpmRatio > 0.88 ? '#ef4444' : hud.rpmRatio > 0.68 ? '#f59e0b' : '#38bdf8';

  const gearBadgeColor =
    hud.gearLabel === 'R'
      ? 'text-red-400 border-red-400/50 bg-red-500/15'
      : hud.gearLabel === 'N'
        ? 'text-zinc-200 border-white/25 bg-white/10'
        : hud.rpmRatio > 0.88
          ? 'text-red-300 border-red-400/60 bg-red-500/20'
          : 'text-amber-300 border-amber-400/45 bg-amber-500/12';

  // Radial progress ring + horizontal bar synced to nitroFuel (0–100)
  const nitroRingRadius = 32;
  const nitroCircumference = 2 * Math.PI * nitroRingRadius;
  const nitroFuelPct = Math.max(0, Math.min(100, Number.isFinite(hud.nitroFuel) ? hud.nitroFuel : hud.nitro * 100));
  const nitroFraction = nitroFuelPct / 100;
  const nitroDashOffset = nitroCircumference * (1 - nitroFraction);
  const nitroIsActive = hud.nitroActive;
  const nitroEmpty = nitroFuelPct <= 1;
  const nitroRingColor = nitroIsActive ? '#f59e0b' : nitroEmpty ? '#52525b' : '#22d3ee';

  const glassCard =
    'border border-white/15 bg-zinc-950/60 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.45)]';
  const glassBtn =
    'border border-white/15 bg-zinc-950/60 backdrop-blur-md text-zinc-100 shadow-[0_6px_20px_rgba(0,0,0,0.4)]';

  const speedLineOpacity =
    hud.phase === 'racing' && hud.speedKmh > 115
      ? Math.min(0.6, ((hud.speedKmh - 115) / 185) * (hud.nitroActive ? 0.65 : 0.42))
      : 0;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex h-dvh w-screen flex-col justify-between overflow-hidden select-none touch-manipulation"
      style={{
        paddingTop: 'max(0.875rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Subtle radial edge speed lines at 115–300 KM/H */}
      {speedLineOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-150"
          style={{
            opacity: speedLineOpacity,
            background: hud.nitroActive
              ? 'repeating-conic-gradient(from 0deg at 50% 52%, transparent 0deg 5deg, rgba(56,189,248,0.45) 5.2deg 5.6deg, transparent 5.8deg 14deg)'
              : 'repeating-conic-gradient(from 0deg at 50% 52%, transparent 0deg 6deg, rgba(255,255,255,0.28) 6.2deg 6.5deg, transparent 6.7deg 15deg)',
            WebkitMaskImage:
              'radial-gradient(ellipse 56% 52% at 50% 52%, transparent 55%, rgba(0,0,0,0.85) 100%)',
            maskImage:
              'radial-gradient(ellipse 56% 52% at 50% 52%, transparent 55%, rgba(0,0,0,0.85) 100%)',
          }}
        />
      )}

      {/* Top Row: Race Standings + Persistent Coins (left), Career Goal Badge (center) & Utility Controls + Minimap (right) */}
      <div className="flex items-start justify-between gap-4 lg:gap-6">
        <div className="flex flex-wrap items-start gap-3">
          <div className={`${glassCard} rounded-xl px-3 py-1.5 sm:px-4 sm:py-2.5 text-white min-w-[126px] sm:min-w-[164px]`}>
          {hud.mode === 'circuit' ? (
            <div className="flex items-baseline gap-4 sm:gap-5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Pos</div>
                <div className="font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums">
                  {hud.position}
                  <span className="text-sm sm:text-base font-medium text-zinc-500">/{hud.totalRacers}</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Lap</div>
                <div className="font-display text-xl sm:text-2xl font-semibold leading-none tabular-nums">
                  {hud.lap}
                  <span className="text-xs sm:text-sm font-medium text-zinc-500">/{hud.totalLaps}</span>
                </div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Time</div>
                <div className="font-display text-lg font-medium leading-tight tabular-nums text-zinc-200">
                  {formatTime(hud.raceTimeMs)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-baseline gap-4 sm:gap-5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Score</div>
                <div className="font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Combo</div>
                <div className="font-display text-lg sm:text-xl font-semibold leading-none tabular-nums text-amber-400">
                  {hud.combo}x
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Time</div>
                <div
                  className={`font-display text-xl sm:text-2xl font-semibold leading-none tabular-nums ${
                    hud.timeLeftSec < 12 ? 'text-red-400' : 'text-zinc-100'
                  }`}
                >
                  {Math.ceil(hud.timeLeftSec)}s
                </div>
              </div>
            </div>
          )}
          </div>

          {/* Persistent Coins Counter */}
          <div
            title="Coins balance"
            className={`${glassCard} flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-white tabular-nums`}
          >
            <Coins className="h-4 w-4 text-amber-400 shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold text-amber-300 leading-none">
              {coins.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Compact Top-Center Career Mission Objective Badge */}
        {hud.careerLevelId !== null && hud.careerGoalLabel && (
          <div
            className={`${glassCard} hidden sm:flex items-center gap-2 rounded-xl px-3 py-1.5 text-white transition-colors ${
              hud.careerGoalStatus === 'done'
                ? 'border-emerald-400/55 bg-emerald-950/60'
                : hud.careerGoalStatus === 'failed'
                  ? 'border-red-400/55 bg-red-950/60'
                  : 'border-amber-400/40'
            }`}
          >
            <Flag
              className={`h-3.5 w-3.5 shrink-0 ${
                hud.careerGoalStatus === 'done'
                  ? 'text-emerald-300'
                  : hud.careerGoalStatus === 'failed'
                    ? 'text-red-300'
                    : 'text-amber-300'
              }`}
            />
            <div className="leading-tight">
              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-300">
                {hud.careerTitle}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <span className="text-white">{hud.careerGoalLabel}</span>
                {hud.careerGoalProgress && (
                  <span
                    className={`rounded-md px-1.5 py-[1px] text-[10px] font-bold tabular-nums ${
                      hud.careerGoalStatus === 'done'
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : hud.careerGoalStatus === 'failed'
                          ? 'bg-red-500/25 text-red-200'
                          : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {hud.careerGoalProgress}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Compact Live Multiplayer Position / Room / Speaker Pill Bar */}
        {isMultiplayer && (
          <div className="flex flex-col items-center gap-1.5">
            <div className={`${glassCard} hidden sm:flex items-center gap-2.5 rounded-full border-cyan-400/35 bg-slate-950/72 px-3.5 py-1.5 text-white shadow-[0_6px_24px_rgba(0,0,0,0.45)]`}>
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-mp-online shrink-0" />
              <span className="font-display text-xs font-extrabold tracking-wide text-white tabular-nums">
                P{hud.position}
                <span className="text-zinc-400 font-semibold">/{hud.totalRacers}</span>
              </span>
              {mpRoomCode && (
                <>
                  <span className="h-3 w-px bg-white/15" />
                  <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-cyan-200">
                    {mpRoomCode}
                  </span>
                </>
              )}
              {activeSpeakers.length > 0 && (
                <>
                  <span className="h-3 w-px bg-white/15" />
                  <span className="inline-flex items-center gap-1.5 text-emerald-200">
                    <MicActiveIcon speaking className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <SpeakingBars active className="text-emerald-300" />
                    <span className="max-w-[140px] truncate text-[11px] font-bold">
                      {activeSpeakers.join(', ')}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Right corner: Utility buttons + Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {isMultiplayer && onToggleMic && voiceState && (
              <button
                type="button"
                onClick={onToggleMic}
                disabled={voiceState.micBusy}
                title={voiceState.micOn ? 'Mute microphone' : 'Unmute microphone'}
                aria-label={voiceState.micOn ? 'Mute microphone' : 'Unmute microphone'}
                className={`relative flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-full border px-3 backdrop-blur-md text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                  voiceState.micOn
                    ? voiceState.localSpeaking
                      ? 'border-emerald-300 bg-emerald-500/32 text-emerald-50 shadow-[0_0_22px_rgba(52,211,153,0.55)]'
                      : 'border-emerald-400/65 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    : 'border-rose-400/35 bg-slate-950/70 text-rose-200 hover:bg-rose-500/15'
                }`}
              >
                {voiceState.micOn && voiceState.localSpeaking && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full border border-emerald-300/80 animate-mp-ring"
                  />
                )}
                {voiceState.micBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : voiceState.micOn ? (
                  <MicActiveIcon speaking={voiceState.localSpeaking} className="h-4 w-4 text-emerald-300" />
                ) : (
                  <MicMutedIcon className="h-4 w-4 text-rose-400" />
                )}
                {voiceState.micOn && !voiceState.micBusy && (
                  <SpeakingBars active={voiceState.localSpeaking} className="hidden sm:inline-flex" />
                )}
                <span className="hidden sm:inline">
                  {voiceState.micOn ? 'Live' : 'Mic Off'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onCycleCamera}
              title={`Camera: ${hud.cameraMode} (C)`}
              aria-label="Switch camera view"
              className={`${glassBtn} flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl transition-colors hover:bg-zinc-800/80 hover:text-white active:scale-95 cursor-pointer`}
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className={`${glassBtn} flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl transition-all hover:bg-zinc-800/80 hover:text-white active:scale-95 cursor-pointer ${
                hud.muted ? 'border-rose-400/45 text-rose-300' : 'text-zinc-100'
              }`}
            >
              <SpeakerQuickIcon
                muted={hud.muted || hud.volume <= 0}
                low={!hud.muted && hud.volume > 0 && hud.volume < 0.45}
                className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
              />
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen Landscape'}
              aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              className={`${glassBtn} flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl transition-colors hover:bg-zinc-800/80 hover:text-white active:scale-95 cursor-pointer`}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onPauseToggle}
              title="Pause (P / Esc)"
              aria-label={hud.phase === 'paused' ? 'Resume race' : 'Pause race'}
              className={`${glassBtn} flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl transition-colors hover:bg-zinc-800/80 hover:text-white active:scale-95 cursor-pointer`}
            >
              {hud.phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>

          {pathData && (
            <div className={`${glassCard} hidden sm:block landscape:hidden md:landscape:block rounded-xl p-1.5`}>
              <svg viewBox="0 0 100 100" className="h-20 w-20 lg:h-24 lg:w-24" aria-label="Track minimap">
                <path d={pathData} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" strokeLinejoin="round" />
                <path d={pathData} fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="2" strokeLinejoin="round" />
                {hud.minimapDots.map((dot, idx) => (
                  <circle
                    key={idx}
                    cx={dot.x}
                    cy={dot.y}
                    r={dot.isPlayer ? 5.2 : 3.2}
                    fill={dot.color}
                    stroke={dot.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)'}
                    strokeWidth={dot.isPlayer ? 1.5 : 0.8}
                  />
                ))}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Compact Multiplayer Live Speaker Pill */}
      {isMultiplayer && activeSpeakers.length > 0 && (
        <div className={`${glassCard} sm:hidden mt-1 self-center inline-flex items-center gap-1.5 rounded-full border-emerald-400/55 bg-emerald-950/75 px-3 py-1 text-[10px] font-bold text-emerald-100 shadow-[0_0_16px_rgba(52,211,153,0.3)]`}>
          <MicActiveIcon speaking className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
          <SpeakingBars active />
          <span className="max-w-[160px] truncate">{activeSpeakers.join(', ')}</span>
        </div>
      )}

      {/* Mobile Compact Career Mission Objective Badge */}
      {hud.careerLevelId !== null && hud.careerGoalLabel && (
        <div
          className={`${glassCard} sm:hidden mt-1.5 self-center inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
            hud.careerGoalStatus === 'done'
              ? 'border-emerald-400/55 bg-emerald-950/65 text-emerald-200'
              : hud.careerGoalStatus === 'failed'
                ? 'border-red-400/55 bg-red-950/65 text-red-200'
                : 'border-amber-400/45 text-amber-200'
          }`}
        >
          <Flag className="h-3 w-3 shrink-0" />
          <span className="text-white">L{hud.careerLevelId}:</span>
          <span className="tabular-nums">{hud.careerGoalProgress ?? hud.careerGoalLabel}</span>
        </div>
      )}

      {/* Center Transient Overlays (Countdown / Callouts) */}
      {hud.phase === 'countdown' && hud.countdownValue > 0 && (
        <div className="fixed left-1/2 top-[36%] -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="font-display text-8xl font-bold text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] tabular-nums">
            {hud.countdownValue}
          </div>
        </div>
      )}

      {hud.calloutText && hud.phase === 'racing' && (
        <div
          key={hud.calloutKey}
          className="animate-callout fixed left-1/2 top-[22%] -translate-x-1/2 whitespace-nowrap font-display text-3xl sm:text-4xl font-bold text-amber-300 drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)]"
        >
          {hud.calloutText}
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-zinc-950/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-zinc-950/90 backdrop-blur-md p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {hud.mode === 'circuit' ? `Lap ${hud.lap} of ${hud.totalLaps}` : `Score ${hud.score.toLocaleString()}`}
            </p>
            <div className="mt-4 rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 text-left">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-300">
                <span className="inline-flex items-center gap-1.5">
                  <SpeakerQuickIcon
                    muted={hud.muted || hud.volume <= 0}
                    low={!hud.muted && hud.volume > 0 && hud.volume < 0.45}
                    className={`h-3.5 w-3.5 ${hud.muted || hud.volume <= 0 ? 'text-rose-400' : 'text-amber-400'}`}
                  />
                  Master Volume
                </span>
                <span className="tabular-nums text-amber-300">
                  {hud.muted ? 'OFF' : `${Math.round(hud.volume * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={hud.muted ? 0 : Math.round(hud.volume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                aria-label="Master volume"
                className="mt-2 h-1.5 w-full cursor-pointer accent-amber-400"
              />
              {onOpenAudioMixer && (
                <button
                  type="button"
                  onClick={onOpenAudioMixer}
                  className="mt-2.5 w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-500/12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-200 transition-all hover:bg-cyan-500/22 active:scale-95 cursor-pointer"
                >
                  <AudioMixerIcon className="h-3.5 w-3.5" />
                  Audio Mixer
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-2.5">
              {isMultiplayer && onToggleMic && voiceState && (
                <button
                  type="button"
                  onClick={onToggleMic}
                  disabled={voiceState.micBusy}
                  className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                    voiceState.micOn
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'border-rose-400/35 bg-white/5 text-rose-200 hover:bg-rose-500/15'
                  }`}
                >
                  {voiceState.micOn ? (
                    <MicActiveIcon speaking={voiceState.localSpeaking} className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <MicMutedIcon className="h-4 w-4 text-rose-400" />
                  )}
                  {voiceState.micOn ? 'Mute Voice Chat' : 'Unmute Voice Chat'}
                </button>
              )}
              <button
                type="button"
                onClick={onPauseToggle}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 active:scale-[0.98] cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900/90 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={onMenu}
                className="w-full rounded-xl px-4 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white cursor-pointer"
              >
                Back to garage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Row: Ergonomic Steering (left) & Gear / Speedometer / Nitro / Pedals (right) */}
      <div className="flex w-full items-end justify-between gap-4 lg:gap-6">
        {/* Bottom-Left: Touch Steering Pads OR compact desktop key hints */}
        {isTouch ? (
          <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              {...makeHoldHandlers('left', 'left')}
              aria-label="Steer left"
              className={`${glassBtn} flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl touch-none select-none transition-all duration-75 ${
                pressed.left
                  ? 'scale-95 border-white/45 bg-white/20 text-white'
                  : 'hover:bg-zinc-800/70'
              }`}
            >
              <ArrowLeft className="h-6 w-6 sm:h-7 sm:w-7 pointer-events-none" />
            </button>
            <button
              type="button"
              {...makeHoldHandlers('right', 'right')}
              aria-label="Steer right"
              className={`${glassBtn} flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl touch-none select-none transition-all duration-75 ${
                pressed.right
                  ? 'scale-95 border-white/45 bg-white/20 text-white'
                  : 'hover:bg-zinc-800/70'
              }`}
            >
              <ArrowRight className="h-6 w-6 sm:h-7 sm:w-7 pointer-events-none" />
            </button>
          </div>
        ) : (
          <div className={`${glassCard} hidden md:flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-medium text-zinc-300`}>
            <span>WASD / Arrows</span>
            <span className="text-zinc-600">·</span>
            <span>S / Down Rev</span>
            <span className="text-zinc-600">·</span>
            <span>Space / Shift Nitro</span>
            <span className="text-zinc-600">·</span>
            <span>Q / E Gear</span>
            <span className="text-zinc-600">·</span>
            <span>C Cam</span>
          </div>
        )}

        {/* Bottom-Right Cluster: Speedometer + Gear/Shift Module + Circular Nitro Button + Pedals */}
        <div className="flex flex-col items-end gap-2 shrink-0 min-w-0">
          {/* Speedometer & Gear/Shift Module (glassmorphic dark dashboard) */}
          <div className={`${glassCard} flex items-center gap-2.5 sm:gap-3 rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 text-white`}>
            {/* Speed + RPM bar */}
            <div className="min-w-[82px] sm:min-w-[104px]">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-3xl sm:text-4xl landscape:text-3xl font-bold leading-none tabular-nums">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] font-semibold tracking-wider text-zinc-400">KM/H</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full transition-transform duration-75 origin-left rounded-full"
                  style={{
                    transform: `scaleX(${Math.max(0.03, hud.rpmRatio)})`,
                    backgroundColor: rpmColor,
                  }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>RPM</span>
                <span className={hud.rpmRatio > 0.88 ? 'text-red-400' : 'text-zinc-300'}>
                  {Math.round(1 + hud.rpmRatio * 7)}.{Math.round((hud.rpmRatio * 70) % 10)}K
                </span>
              </div>
            </div>

            {/* Vertical divider */}
            <div className="h-12 w-px bg-white/12" />

            {/* Modern Gear Indicator (R/N/1–6) + Tactile Shift +/- + Auto/Man Toggle */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {/* Gear Down (-) */}
              <button
                type="button"
                {...makeTapHandlers(onShiftDown)}
                title="Shift Down (Q)"
                aria-label="Shift down"
                className="flex h-10 w-8 sm:h-11 sm:w-9 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-zinc-100 hover:bg-white/16 active:scale-90 active:bg-white/25 transition-all duration-75 touch-none select-none cursor-pointer"
              >
                <Minus className="h-4 w-4 pointer-events-none" />
              </button>

              {/* Center Gear Badge + Auto/Manual toggle pill */}
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border font-display text-2xl font-extrabold leading-none tabular-nums transition-colors duration-100 ${gearBadgeColor}`}
                  aria-label={`Gear ${hud.gearLabel}`}
                >
                  {hud.gearLabel}
                </div>
                <button
                  type="button"
                  {...makeTapHandlers(onToggleTransmission)}
                  title="Toggle Auto / Manual transmission (G)"
                  aria-label="Toggle automatic or manual gears"
                  className={`rounded-md border px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wider transition-all duration-100 active:scale-90 touch-none select-none cursor-pointer ${
                    hud.transmissionMode === 'manual'
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                      : 'border-white/15 bg-white/8 text-zinc-300 hover:bg-white/14'
                  }`}
                >
                  {hud.transmissionMode === 'manual' ? 'MAN' : 'AUTO'}
                </button>
              </div>

              {/* Gear Up (+) */}
              <button
                type="button"
                {...makeTapHandlers(onShiftUp)}
                title="Shift Up (E)"
                aria-label="Shift up"
                className="flex h-10 w-8 sm:h-11 sm:w-9 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-zinc-100 hover:bg-white/16 active:scale-90 active:bg-white/25 transition-all duration-75 touch-none select-none cursor-pointer"
              >
                <Plus className="h-4 w-4 pointer-events-none" />
              </button>
            </div>
          </div>

          {/* Sleek Horizontal NITRO Fuel Progress Bar (0–100) */}
          <div
            className={`${glassCard} flex w-full max-w-[238px] items-center gap-2 rounded-xl px-2.5 py-1.5 transition-opacity duration-150 ${
              nitroEmpty ? 'opacity-60' : 'opacity-100'
            }`}
            aria-label={`Nitro fuel ${Math.round(nitroFuelPct)} percent`}
          >
            <Flame
              className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                nitroIsActive
                  ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                  : nitroEmpty
                    ? 'text-zinc-500'
                    : 'text-cyan-300'
              }`}
            />
            <span
              className={`text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${
                nitroIsActive ? 'text-amber-200' : nitroEmpty ? 'text-zinc-500' : 'text-cyan-200'
              }`}
            >
              Nitro
            </span>
            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/12">
              <div
                className={`h-full rounded-full transition-[width] duration-75 ${
                  nitroIsActive
                    ? 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 shadow-[0_0_10px_rgba(251,146,60,0.9)]'
                    : nitroEmpty
                      ? 'bg-zinc-600'
                      : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-300 shadow-[0_0_8px_rgba(34,211,238,0.65)]'
                }`}
                style={{ width: `${nitroFuelPct}%` }}
              />
            </div>
            <span
              className={`w-7 text-right font-display text-[10px] font-bold tabular-nums leading-none shrink-0 ${
                nitroIsActive ? 'text-amber-200' : nitroEmpty ? 'text-zinc-500' : 'text-cyan-200'
              }`}
            >
              {Math.round(nitroFuelPct)}%
            </span>
          </div>

          {/* Primary Action Row: Circular Nitro Boost Button (+ Brake & Gas pedals on touch) */}
          <div className="pointer-events-auto flex items-end gap-2.5 sm:gap-3">
            {/* Sleek Circular NITRO / BOOST button with glowing radial energy ring */}
            <button
              type="button"
              {...makeHoldHandlers('nitro', 'nitro')}
              title="Nitro Boost (Hold Space / Shift)"
              aria-label="Nitro boost"
              className={`relative flex h-[72px] w-[72px] sm:h-[78px] sm:w-[78px] items-center justify-center rounded-full border backdrop-blur-md transition-all duration-100 touch-none select-none cursor-pointer ${
                nitroIsActive
                  ? 'scale-95 border-amber-300/85 bg-orange-500/30 shadow-[0_0_26px_rgba(251,146,60,0.7),inset_0_0_18px_rgba(251,191,60,0.35)]'
                  : !nitroEmpty
                    ? 'border-cyan-400/50 bg-zinc-950/65 hover:bg-zinc-900/75 shadow-[0_8px_24px_rgba(0,0,0,0.45),0_0_16px_rgba(34,211,238,0.22)]'
                    : 'border-white/12 bg-zinc-950/55 opacity-60'
              }`}
            >
              {/* Radial Boost Energy Ring */}
              <svg
                viewBox="0 0 76 76"
                className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
              >
                <circle
                  cx="38"
                  cy="38"
                  r={nitroRingRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="38"
                  cy="38"
                  r={nitroRingRadius}
                  fill="none"
                  stroke={nitroRingColor}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={nitroCircumference}
                  strokeDashoffset={nitroDashOffset}
                  style={{
                    transition: 'stroke-dashoffset 80ms linear, stroke 150ms ease',
                    filter: nitroIsActive
                      ? 'drop-shadow(0 0 6px rgba(251,191,36,0.95))'
                      : !nitroEmpty
                        ? 'drop-shadow(0 0 5px rgba(34,211,238,0.75))'
                        : 'none',
                  }}
                />
              </svg>

              {/* Icon + Label */}
              <div className="pointer-events-none flex flex-col items-center justify-center leading-none">
                <Flame
                  className={`h-5 w-5 sm:h-6 sm:w-6 transition-colors ${
                    nitroIsActive
                      ? 'text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.95)]'
                      : !nitroEmpty
                        ? 'text-cyan-300'
                        : 'text-zinc-500'
                  }`}
                />
                <span
                  className={`mt-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                    nitroIsActive
                      ? 'text-amber-100'
                      : !nitroEmpty
                        ? 'text-cyan-100'
                        : 'text-zinc-500'
                  }`}
                >
                  Nitro
                </span>
              </div>
            </button>

            {/* Dedicated Thumb-Friendly Brake & Reverse ("REV") Pedal */}
            <button
              type="button"
              {...makeHoldHandlers('brake', 'brake')}
              title="Brake / Reverse (Hold S or Down Arrow)"
              aria-label="Brake or reverse"
              className={`flex min-h-[58px] min-w-[66px] sm:h-[66px] sm:w-[74px] flex-col items-center justify-center gap-0.5 rounded-2xl border backdrop-blur-md transition-all duration-75 touch-none select-none cursor-pointer ${
                pressed.brake || hud.gearLabel === 'R'
                  ? 'scale-95 border-amber-300/90 bg-gradient-to-b from-red-600/60 to-amber-600/45 text-amber-50 shadow-[0_0_24px_rgba(239,68,68,0.6),0_0_12px_rgba(245,158,11,0.4)]'
                  : 'border-red-400/45 bg-zinc-950/70 text-red-100 shadow-[0_6px_22px_rgba(0,0,0,0.45)] hover:border-red-300/70 hover:bg-red-950/40'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none h-5 w-5 sm:h-[22px] sm:w-[22px]"
              >
                {/* Downward double-chevron reverse / brake symbol */}
                <path
                  d="M7 6.5L12 11.5L17 6.5"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7 12.2L12 17.2L17 12.2"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.82"
                />
                <path
                  d="M6.5 19.5H17.5"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="pointer-events-none font-display text-[10px] sm:text-[11px] font-extrabold uppercase tracking-widest leading-none">
                REV
              </span>
            </button>

            {isTouch && (
              <button
                type="button"
                {...makeHoldHandlers('gas', 'throttle')}
                aria-label="Accelerate"
                className={`flex h-[68px] w-[72px] sm:h-[74px] sm:w-[78px] flex-col items-center justify-center rounded-2xl border backdrop-blur-md text-xs font-extrabold uppercase tracking-wider transition-all duration-75 touch-none select-none ${
                  pressed.gas
                    ? 'scale-95 border-emerald-300/85 bg-emerald-500/45 text-white shadow-[0_0_22px_rgba(16,185,129,0.45)]'
                    : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 shadow-[0_6px_20px_rgba(0,0,0,0.4)]'
                }`}
              >
                Gas
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
