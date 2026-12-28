import { useState } from 'react';
import { Camera, Pause, Play, Volume1, Volume2, VolumeX, Zap, ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { ControlInput, HudSnapshot } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  isTouch: boolean;
  onPauseToggle: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onRestart: () => void;
  onMenu: () => void;
  onTouchInput: (patch: Partial<ControlInput>) => void;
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
  isTouch,
  onPauseToggle,
  onCycleCamera,
  onToggleMute,
  onChangeVolume,
  onRestart,
  onMenu,
  onTouchInput,
}: HudProps) {
  const [volumeOpen, setVolumeOpen] = useState(false);
  const pathData =
    hud.minimapPoints.length > 0
      ? hud.minimapPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z'
      : '';

  const rpmColor =
    hud.rpmRatio > 0.88 ? '#ef4444' : hud.rpmRatio > 0.68 ? '#f59e0b' : '#e4e4e7';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-6 overflow-hidden"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top Row: Race Standings (left) & Minimap + Quick Controls (right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        <div className="rounded-xl border border-white/10 bg-zinc-950/78 px-3 py-2 sm:px-4 sm:py-3 text-white min-w-[132px] sm:min-w-[168px]">
          {hud.mode === 'circuit' ? (
            <div className="flex items-baseline gap-5">
              <div>
                <div className="text-[11px] font-medium text-zinc-400">Position</div>
                <div className="font-display text-3xl font-bold leading-none tabular-nums">
                  {hud.position}
                  <span className="text-base font-medium text-zinc-500">/{hud.totalRacers}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-400">Lap</div>
                <div className="font-display text-2xl font-semibold leading-none tabular-nums">
                  {hud.lap}
                  <span className="text-sm font-medium text-zinc-500">/{hud.totalLaps}</span>
                </div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[11px] font-medium text-zinc-400">Time</div>
                <div className="font-display text-lg font-medium leading-tight tabular-nums text-zinc-200">
                  {formatTime(hud.raceTimeMs)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-baseline gap-5">
              <div>
                <div className="text-[11px] font-medium text-zinc-400">Score</div>
                <div className="font-display text-3xl font-bold leading-none tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-400">Combo</div>
                <div className="font-display text-xl font-semibold leading-none tabular-nums text-amber-400">
                  {hud.combo}x
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-400">Time</div>
                <div
                  className={`font-display text-2xl font-semibold leading-none tabular-nums ${
                    hud.timeLeftSec < 12 ? 'text-red-400' : 'text-zinc-100'
                  }`}
                >
                  {Math.ceil(hud.timeLeftSec)}s
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right corner: Utility buttons + Minimap */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCycleCamera}
              title={`Camera: ${hud.cameraMode} (C)`}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-zinc-950/78 text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white cursor-pointer"
            >
              <Camera className="h-4 w-4" />
            </button>
            <div className="relative flex items-center">
              {volumeOpen && (
                <div className="mr-1.5 flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-zinc-950/90 px-2.5 backdrop-blur-md">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={hud.muted ? 0 : Math.round(hud.volume * 100)}
                    onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                    aria-label="Master volume"
                    className="h-1.5 w-16 sm:w-20 cursor-pointer accent-amber-400"
                  />
                  <span className="w-7 text-right text-[10px] font-semibold text-zinc-300 tabular-nums">
                    {hud.muted ? 'OFF' : `${Math.round(hud.volume * 100)}%`}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setVolumeOpen((prev) => !prev);
                }}
                title="Mute / Unmute (M)"
                aria-label="Mute or unmute audio"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-zinc-950/78 text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white cursor-pointer"
              >
                {hud.muted || hud.volume <= 0 ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : hud.volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setVolumeOpen((prev) => !prev)}
                title="Volume slider"
                aria-label="Toggle volume slider"
                className="ml-1 hidden sm:flex h-10 w-6 items-center justify-center rounded-lg border border-white/10 bg-zinc-950/78 text-[10px] font-bold text-zinc-300 transition-colors hover:bg-zinc-800/90 hover:text-white cursor-pointer"
              >
                {volumeOpen ? '×' : '⋮'}
              </button>
            </div>
            <button
              type="button"
              onClick={onPauseToggle}
              title="Pause (P / Esc)"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-zinc-950/78 text-zinc-200 transition-colors hover:bg-zinc-800/90 hover:text-white cursor-pointer"
            >
              {hud.phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>

          {pathData && (
            <div className="hidden sm:block rounded-xl border border-white/10 bg-zinc-950/70 p-1.5">
              <svg viewBox="0 0 100 100" className="h-24 w-24" aria-label="Track minimap">
                <path d={pathData} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" strokeLinejoin="round" />
                <path d={pathData} fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="2" strokeLinejoin="round" />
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
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-zinc-950/65 p-4">
          <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-zinc-950/95 p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {hud.mode === 'circuit' ? `Lap ${hud.lap} of ${hud.totalLaps}` : `Score ${hud.score.toLocaleString()}`}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onPauseToggle}
                className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={onMenu}
                className="w-full rounded-lg px-4 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white cursor-pointer"
              >
                Back to garage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Row: Controls hint / Touch buttons (left) & Speedometer (right, safe inside viewport) */}
      <div className="flex w-full items-end justify-between gap-2 sm:gap-4">
        {isTouch ? (
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onPointerDown={() => onTouchInput({ left: true, throttle: true })}
              onPointerUp={() => onTouchInput({ left: false })}
              onPointerLeave={() => onTouchInput({ left: false })}
              onPointerCancel={() => onTouchInput({ left: false })}
              className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl border border-white/15 bg-zinc-950/78 text-white active:bg-zinc-800 touch-none"
              aria-label="Steer left"
            >
              <ArrowLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchInput({ right: true, throttle: true })}
              onPointerUp={() => onTouchInput({ right: false })}
              onPointerLeave={() => onTouchInput({ right: false })}
              onPointerCancel={() => onTouchInput({ right: false })}
              className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl border border-white/15 bg-zinc-950/78 text-white active:bg-zinc-800 touch-none"
              aria-label="Steer right"
            >
              <ArrowRight className="h-6 w-6" />
            </button>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-950/65 px-3 py-1.5 text-xs text-zinc-300">
            <span>W/A/S/D or Arrows to drive</span>
            <span className="text-zinc-600">·</span>
            <span>S to drift</span>
            <span className="text-zinc-600">·</span>
            <span>Space Nitro</span>
            <span className="text-zinc-600">·</span>
            <span>C Camera</span>
          </div>
        )}

        {/* Right group: pedals stack neatly above speedometer on narrow phones so right-side gauge never clips */}
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-end sm:gap-2.5 shrink-0 min-w-0">
          {isTouch && (
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={() => onTouchInput({ brake: true, throttle: false })}
                onPointerUp={() => onTouchInput({ brake: false })}
                onPointerLeave={() => onTouchInput({ brake: false })}
                onPointerCancel={() => onTouchInput({ brake: false })}
                className="flex h-11 sm:h-14 px-2.5 sm:px-3.5 items-center justify-center rounded-xl border border-white/15 bg-zinc-950/78 text-[11px] sm:text-xs font-semibold text-zinc-200 active:bg-zinc-800 touch-none"
              >
                Brake
              </button>
              <button
                type="button"
                onPointerDown={() => onTouchInput({ throttle: true, brake: false })}
                onPointerUp={() => onTouchInput({ throttle: false })}
                onPointerLeave={() => onTouchInput({ throttle: false })}
                onPointerCancel={() => onTouchInput({ throttle: false })}
                className="flex h-11 sm:h-14 px-3 sm:px-4 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/20 text-[11px] sm:text-xs font-semibold text-emerald-200 active:bg-emerald-500/40 touch-none"
              >
                Gas
              </button>
              <button
                type="button"
                onPointerDown={() => onTouchInput({ nitro: true, throttle: true })}
                onPointerUp={() => onTouchInput({ nitro: false })}
                onPointerLeave={() => onTouchInput({ nitro: false })}
                onPointerCancel={() => onTouchInput({ nitro: false })}
                className="flex h-11 sm:h-14 px-2.5 sm:px-3.5 items-center justify-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/25 text-[11px] sm:text-xs font-semibold text-amber-200 active:bg-amber-500/45 touch-none"
              >
                <Zap className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Nitro
              </button>
            </div>
          )}

          {/* Speedometer & Nitro Gauge — anchored strictly inside right-3 bottom-3 safe area */}
          <div className="right-3 bottom-3 w-[148px] sm:w-[208px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-white/10 bg-zinc-950/82 px-3 py-2.5 sm:px-4 sm:py-3 text-white shrink-0">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-3xl sm:text-4xl font-bold leading-none tabular-nums">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium text-zinc-400">KM/H</span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] sm:text-[11px] text-zinc-400 mr-0.5">G</span>
                <span className="font-display text-lg sm:text-xl font-bold tabular-nums text-amber-400">
                  {hud.gear}
                </span>
              </div>
            </div>

            {/* RPM Bar */}
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full transition-transform duration-75 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.02, hud.rpmRatio)})`,
                  backgroundColor: rpmColor,
                }}
              />
            </div>

            {/* Nitro Bar */}
            <div className="mt-1.5 sm:mt-2 flex items-center gap-1.5 sm:gap-2">
              <span className="text-[10px] font-medium text-zinc-400 w-8 shrink-0">Nitro</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full transition-transform duration-75 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0.01, hud.nitro)})`,
                    backgroundColor: hud.nitroActive ? '#38bdf8' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
