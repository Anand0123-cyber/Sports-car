import { Check, ChevronsRight, UserRound, X } from 'lucide-react';
import { DRIVER_SPECS, DriverId } from '../game/types';
import { DriverPreviewCanvas } from './DriverPreviewCanvas';
import { DriverHelmetAvatar } from './icons/HomeIcons';

interface DriverSelectModalProps {
  selectedDriver: DriverId;
  onSelectDriver: (driverId: DriverId) => void;
  onClose: () => void;
  onDriveNow: () => void;
}

export function DriverSelectModal({
  selectedDriver,
  onSelectDriver,
  onClose,
  onDriveNow,
}: DriverSelectModalProps) {
  const current = DRIVER_SPECS.find((d) => d.id === selectedDriver) ?? DRIVER_SPECS[0];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090f]/82 p-3 sm:p-5">
      <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#090d14]/94 p-4 sm:p-5 text-white shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display italic text-lg sm:text-xl font-bold tracking-wide uppercase leading-none">
                Driver Selection
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Choose your 3D cockpit driver before hitting the highway
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close driver selection"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Rotating 3D Driver Showcase */}
          <div className="md:col-span-6 flex flex-col gap-2">
            <DriverPreviewCanvas driverId={selectedDriver} className="h-[280px] sm:h-[340px] w-full" />
          </div>

          {/* Driver Roster Cards & Stats */}
          <div className="md:col-span-6 flex flex-col justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-0.5">
              {DRIVER_SPECS.map((d) => {
                const active = d.id === selectedDriver;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDriver(d.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-colors active:scale-95 cursor-pointer ${
                      active
                        ? 'border-sky-400 bg-sky-500/18 text-white'
                        : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <DriverHelmetAvatar
                          driverId={d.id}
                          shellColor={d.helmetColor}
                          accentColor={d.accentColor}
                          visorColor={d.visorColor}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="truncate font-display text-xs font-bold text-white">
                            {d.name.split(' ')[0]} · {d.role}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] font-medium text-sky-300/90">
                            {d.specialty}
                          </div>
                        </div>
                      </div>
                      {active && (
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white">
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Driver Performance Attributes */}
            <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
              {(
                [
                  { label: 'Reflex', val: current.stats.reflex, color: 'bg-sky-400' },
                  { label: 'Control', val: current.stats.control, color: 'bg-amber-400' },
                  { label: 'Focus', val: current.stats.focus, color: 'bg-emerald-400' },
                ] as const
              ).map((s) => (
                <div key={s.label} className="flex items-center gap-2.5 text-[11px]">
                  <span className="w-14 font-medium text-zinc-400">{s.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                    <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.val}%` }} />
                  </div>
                  <span className="w-7 text-right font-display font-bold text-white tabular-nums">
                    {s.val}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/12 cursor-pointer"
              >
                Save Driver
              </button>
              <button
                type="button"
                onClick={onDriveNow}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-400 px-4 py-2.5 font-display italic text-sm font-bold text-zinc-950 uppercase hover:from-yellow-300 hover:to-amber-300 cursor-pointer"
              >
                Drive Now
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
