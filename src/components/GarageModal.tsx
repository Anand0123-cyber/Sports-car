import { useState } from 'react';
import {
  Camera,
  ChevronsRight,
  Coins,
  Gauge,
  Lock,
  Paintbrush,
  Play,
  Settings,
  Sparkles,
  Star,
  Sticker,
  UserRound,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  CAR_SPECS,
  CarCustomization,
  CarId,
  CarUpgrades,
  DECAL_OPTIONS,
  DRIVER_SPECS,
  DriverId,
  GameMode,
  GarageCameraPreset,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  PaintFinish,
  RIM_FINISHES,
  SaveData,
  TRACK_SPECS,
  TrackId,
  UNDERGLOW_COLORS,
  UPGRADE_COSTS,
} from '../game/types';
import { DriverPreviewCanvas } from './DriverPreviewCanvas';

type GarageTab = 'paint' | 'stickers' | 'mods' | 'upgrades' | 'drivers';

interface GarageModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectCar: (carId: CarId) => void;
  onUnlockCar: (carId: CarId) => void;
  onSelectDriver: (driverId: DriverId) => void;
  onSelectPaint: (paintId: string) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onUpdateCustomization: (patch: Partial<CarCustomization>) => void;
  onPurchaseUpgrade: (stat: keyof CarUpgrades) => void;
  onCameraPreset: (preset: GarageCameraPreset) => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onWatchAdCoins: () => void;
  onDriveNow: () => void;
}

const CAMERA_PRESETS: Array<{ id: GarageCameraPreset; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'rear', label: 'Rear' },
];

const UPGRADE_ROWS: Array<{ key: keyof CarUpgrades; label: string; bonus: string }> = [
  { key: 'speed', label: 'Top Speed', bonus: '+4.5% / star' },
  { key: 'accel', label: 'Acceleration', bonus: '+7% / star' },
  { key: 'handling', label: 'Handling', bonus: '+6.5% / star' },
  { key: 'nitro', label: 'Nitro Capacity', bonus: '+Longer boost' },
];

export function GarageModal({
  save,
  onClose,
  onSelectMode,
  onSelectCar,
  onUnlockCar,
  onSelectDriver,
  onSelectPaint,
  onSelectTrack,
  onUpdateCustomization,
  onPurchaseUpgrade,
  onCameraPreset,
  onToggleMute,
  onOpenSettings,
  onWatchAdCoins,
  onDriveNow,
}: GarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('paint');
  const [activePreset, setActivePreset] = useState<GarageCameraPreset>('overview');
  const custom = save.customization;

  const handlePreset = (id: GarageCameraPreset) => {
    setActivePreset(id);
    onCameraPreset(id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Floating Bar: Car/Camera Presets (left) | Coins + Watch Ad + Close (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090d14]/75 backdrop-blur-xl px-2 py-1.5 text-white">
          <Camera className="h-3.5 w-3.5 text-sky-400 ml-1 shrink-0" />
          {CAMERA_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePreset(p.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activePreset === p.id
                  ? 'bg-sky-500 text-white'
                  : 'text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090d14]/78 backdrop-blur-xl px-3 py-1.5 text-white tabular-nums">
            <Coins className="h-4 w-4 text-amber-400 shrink-0" />
            <span className="font-display text-sm font-bold">{save.credits.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={onWatchAdCoins}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/20 backdrop-blur-xl px-3 py-1.5 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/35 cursor-pointer"
          >
            <Video className="h-3.5 w-3.5 text-amber-300" />
            Watch &amp; Earn +500 Coins
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings & Load Tree .GLB"
            aria-label="Open settings"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#090d14]/78 backdrop-blur-xl text-zinc-200 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title="Mute / Unmute"
            aria-label="Mute or unmute audio"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#090d14]/78 backdrop-blur-xl text-zinc-200 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            {save.muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close garage"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#090d14]/78 backdrop-blur-xl text-zinc-200 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Tabbed Glassmorphism Customization Dock — top 60%+ stays totally clear for OrbitControls */}
      <div className="pointer-events-auto mx-auto w-full max-w-[1060px] rounded-2xl border border-white/15 bg-[#090d14]/78 backdrop-blur-xl p-3 sm:p-4 text-white shadow-2xl">
        {/* Tabs + Car/Track quick strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
            {(
              [
                { id: 'paint', label: 'Paint', Icon: Paintbrush },
                { id: 'stickers', label: 'Stickers', Icon: Sticker },
                { id: 'mods', label: 'Mods', Icon: Wrench },
                { id: 'upgrades', label: 'Upgrades', Icon: Gauge },
                { id: 'drivers', label: 'Drivers', Icon: UserRound },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === id
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CAR_SPECS.map((car) => {
              const unlocked = save.unlockedCars.includes(car.id);
              const active = save.selectedCar === car.id;
              const affordable = save.credits >= car.unlockCost;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => (unlocked ? onSelectCar(car.id) : affordable ? onUnlockCar(car.id) : undefined)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200 cursor-pointer'
                      : unlocked
                        ? 'border-white/12 bg-white/5 text-zinc-200 hover:border-white/30 cursor-pointer'
                        : affordable
                          ? 'border-amber-400/40 bg-amber-500/10 text-amber-200 cursor-pointer'
                          : 'border-white/10 bg-zinc-900/40 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {!unlocked && <Lock className="h-3 w-3" />}
                  {car.name}
                  {!unlocked && ` · ${car.unlockCost}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Body + Launch Action */}
        <div className="mt-3 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            {tab === 'paint' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {PAINT_SWATCHES.map((sw) => {
                    const active = save.selectedPaint === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => onSelectPaint(sw.id)}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-white bg-white/15 text-white ring-1 ring-white/40'
                            : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: sw.hex }}
                        />
                        {sw.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-400 mr-1">Finish:</span>
                  {(['glossy', 'matte', 'chrome'] as PaintFinish[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onUpdateCustomization({ paintFinish: f })}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        custom.paintFinish === f
                          ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                          : 'border-white/12 bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {PAINT_FINISHES[f].label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'stickers' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {DECAL_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onUpdateCustomization({ decal: d.id })}
                      className={`rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        custom.decal === d.id
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{d.label}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{d.desc}</div>
                    </button>
                  ))}
                </div>
                {custom.decal === 'number' && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-zinc-400">Racing Number:</span>
                    <input
                      type="text"
                      maxLength={2}
                      value={custom.racingNumber}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                        onUpdateCustomization({ racingNumber: clean || '07' });
                      }}
                      className="w-16 rounded-lg border border-white/20 bg-black/50 px-2.5 py-1 text-center font-display text-sm font-bold text-white outline-none focus:border-sky-400"
                    />
                  </div>
                )}
              </div>
            )}

            {tab === 'mods' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-zinc-400">Rim Color</div>
                  <div className="flex flex-wrap gap-1.5">
                    {RIM_FINISHES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onUpdateCustomization({ rimFinish: r.id })}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          custom.rimFinish === r.id
                            ? 'border-white bg-white/15 text-white'
                            : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: r.hex }}
                        />
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateCustomization({ spoilerEnabled: !custom.spoilerEnabled })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        custom.spoilerEnabled
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      GT Rear Wing: {custom.spoilerEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateCustomization({ roofScoopEnabled: !custom.roofScoopEnabled })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        custom.roofScoopEnabled
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      Roof Scoop: {custom.roofScoopEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                      <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                      Neon Underglow
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateCustomization({ underglowEnabled: !custom.underglowEnabled })}
                      className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                        custom.underglowEnabled
                          ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
                          : 'border-white/12 bg-white/5 text-zinc-400'
                      }`}
                    >
                      {custom.underglowEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {UNDERGLOW_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() =>
                          onUpdateCustomization({ underglowColor: c.hex, underglowEnabled: true })
                        }
                        className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                          custom.underglowColor.toLowerCase() === c.hex.toLowerCase() && custom.underglowEnabled
                            ? 'scale-110 border-white ring-2 ring-white/40'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {UPGRADE_ROWS.map(({ key, label, bonus }) => {
                  const level = save.upgrades[key];
                  const isMax = level >= 5;
                  const cost = isMax ? 0 : UPGRADE_COSTS[level];
                  const canBuy = !isMax && save.credits >= cost;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white">{label}</span>
                          <span className="text-[10px] text-emerald-300">{bonus}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${
                                star <= level
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'fill-transparent text-zinc-600'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onPurchaseUpgrade(key)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold tabular-nums whitespace-nowrap transition-colors ${
                          isMax
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : canBuy
                              ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'MAX' : `${cost.toLocaleString()} cr`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'drivers' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                <div className="sm:col-span-5">
                  <DriverPreviewCanvas
                    driverId={save.selectedDriver}
                    className="h-[190px] sm:h-[210px] w-full"
                  />
                </div>
                <div className="sm:col-span-7 flex flex-col justify-between gap-2">
                  <div className="grid grid-cols-1 gap-1.5">
                    {DRIVER_SPECS.map((d) => {
                      const active = save.selectedDriver === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onSelectDriver(d.id)}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-sky-400 bg-sky-500/20 text-white'
                              : 'border-white/12 bg-white/5 text-zinc-300 hover:border-white/30'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-full border border-white/40 shrink-0"
                                style={{ backgroundColor: d.suitColor }}
                              />
                              <span className="text-xs font-bold text-white">{d.role}</span>
                              <span className="text-[11px] text-zinc-400 truncate">· {d.name}</span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-zinc-400 truncate">
                              {d.tagline}
                            </div>
                          </div>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                              active ? 'bg-sky-500 text-white' : 'bg-white/10 text-zinc-300'
                            }`}
                          >
                            {active ? 'Active' : 'Select'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Action Column: Mode/Track mini picker + DRIVE NOW */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectMode(save.selectedMode === 'circuit' ? 'highway' : 'circuit')}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                {save.selectedMode === 'circuit' ? 'Grand Circuit' : 'Endless Highway'}
              </button>
              <select
                value={save.selectedTrack}
                onChange={(e) => onSelectTrack(e.target.value as TrackId)}
                className="rounded-lg border border-white/15 bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-zinc-100 outline-none cursor-pointer"
              >
                {TRACK_SPECS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={onDriveNow}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-400 px-6 font-display italic text-base font-bold text-zinc-950 uppercase transition-colors hover:from-yellow-300 hover:to-amber-300 cursor-pointer whitespace-nowrap"
            >
              Drive Now
              <ChevronsRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
