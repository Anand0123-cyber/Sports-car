import { ChevronsRight, Lock, X } from 'lucide-react';
import {
  CAR_SPECS,
  CarId,
  GameMode,
  PAINT_SWATCHES,
  SaveData,
  TRACK_SPECS,
  TrackId,
} from '../game/types';

interface GarageModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectCar: (carId: CarId) => void;
  onUnlockCar: (carId: CarId) => void;
  onSelectPaint: (paintId: string) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onDriveNow: () => void;
}

export function GarageModal({
  save,
  onClose,
  onSelectMode,
  onSelectCar,
  onUnlockCar,
  onSelectPaint,
  onSelectTrack,
  onDriveNow,
}: GarageModalProps) {
  const selectedCar = CAR_SPECS.find((c) => c.id === save.selectedCar) ?? CAR_SPECS[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-center p-3 sm:p-5">
      {/* Keep top half completely clear so the live 3D car & paint changes are visible! */}
      <div className="pointer-events-auto w-full max-w-[1040px] rounded-2xl border border-white/15 bg-[#0c1018]/92 p-4 sm:p-5 text-white">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <h2 className="font-display italic text-xl font-bold tracking-wide">Garage</h2>
            <span className="text-xs text-zinc-400 tabular-nums">
              Cars {save.unlockedCars.length}/{CAR_SPECS.length} · {save.credits.toLocaleString()} credits
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close garage"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[1.25fr_1fr_auto] gap-4 lg:items-end">
          {/* Cars + Paint */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-white/10 bg-zinc-950 p-1">
                <button
                  type="button"
                  onClick={() => onSelectMode('circuit')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    save.selectedMode === 'circuit'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Grand Circuit
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('highway')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    save.selectedMode === 'highway'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Endless Highway
                </button>
              </div>

              <div className="flex items-center gap-1.5" role="group" aria-label="Paint finish">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    title={sw.label}
                    aria-label={sw.label}
                    onClick={() => onSelectPaint(sw.id)}
                    className={`h-6 w-6 rounded-full border transition-transform cursor-pointer ${
                      save.selectedPaint === sw.id
                        ? 'scale-110 border-white ring-2 ring-white/40'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CAR_SPECS.map((car) => {
                const unlocked = save.unlockedCars.includes(car.id);
                const active = save.selectedCar === car.id;
                const affordable = save.credits >= car.unlockCost;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => (unlocked ? onSelectCar(car.id) : affordable ? onUnlockCar(car.id) : undefined)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-white cursor-pointer'
                        : unlocked
                          ? 'border-white/12 bg-zinc-900 text-zinc-200 hover:border-white/30 cursor-pointer'
                          : affordable
                            ? 'border-amber-400/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                            : 'border-white/10 bg-zinc-900/50 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-xs sm:text-sm font-bold truncate">{car.name}</span>
                      {!unlocked && <Lock className="h-3 w-3 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-zinc-400 tabular-nums truncate">
                      {unlocked ? `${car.topSpeedKmh} km/h` : `${car.unlockCost.toLocaleString()} cr`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tracks + Specs */}
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {TRACK_SPECS.map((track) => {
                const active = save.selectedTrack === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onSelectTrack(track.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-white bg-zinc-100 text-zinc-950'
                        : 'border-white/12 bg-zinc-900 text-zinc-200 hover:border-white/30'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{track.name}</div>
                    <div className={`text-[10px] truncate ${active ? 'text-zinc-600' : 'text-zinc-400'}`}>
                      {track.timeOfDay}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 tabular-nums">
              <span>Speed {selectedCar.stats.speed}</span>
              <span className="text-zinc-600">·</span>
              <span>Accel {selectedCar.stats.accel}</span>
              <span className="text-zinc-600">·</span>
              <span>Grip {selectedCar.stats.grip}</span>
              <span className="text-zinc-600">·</span>
              <span>Nitro {selectedCar.stats.nitro}</span>
            </div>
          </div>

          {/* Launch Race */}
          <button
            type="button"
            onClick={onDriveNow}
            className="inline-flex h-12 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-400 px-6 font-display italic text-base font-bold text-zinc-950 uppercase transition-colors hover:from-yellow-300 hover:to-amber-300 cursor-pointer whitespace-nowrap"
          >
            Drive Now
            <ChevronsRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
