import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  ChevronsRight,
  Coins,
  Crown,
  Gem,
  Play,
  Plus,
  Settings,
  UserRound,
  Wrench,
} from 'lucide-react';
import { CAR_SPECS, DRIVER_SPECS, DriverId, SaveData } from '../game/types';
import { AdSlot } from './AdSlot';

interface HomeFrontPageProps {
  save: SaveData;
  onOpenSettings: () => void;
  onOpenStore: (tab: 'featured' | 'diamonds' | 'credits') => void;
  onOpenGarage: () => void;
  onOpenDrivers: () => void;
  onSelectDriver: (driverId: DriverId) => void;
  onClaimFreeReward: () => void;
  onDriveNow: () => void;
  onOrbitShowroom?: (deltaRadians: number) => void;
  onShowroomDragState?: (dragging: boolean) => void;
}

const VIP_ART = '/src/assets/images/home_card_vip_1798437193872.jpg';
const GARAGE_ART = '/src/assets/images/home_card_garage_1798437191150.jpg';
const DRIVE_ART = '/src/assets/images/home_card_drive_1798437194339.jpg';
const BANNER_SLOT = import.meta.env.VITE_ADSENSE_SLOT_BANNER as string | undefined;

const REWARD_COOLDOWN_MS = 2 * 60 * 1000; // 2 min demo cooldown

export function HomeFrontPage({
  save,
  onOpenSettings,
  onOpenStore,
  onOpenGarage,
  onOpenDrivers,
  onSelectDriver,
  onClaimFreeReward,
  onDriveNow,
  onOrbitShowroom,
  onShowroomDragState,
}: HomeFrontPageProps) {
  const [now, setNow] = useState(() => Date.now());
  const [vipSlide, setVipSlide] = useState(0);
  const lastDragXRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const s = window.setInterval(() => setVipSlide((v) => (v + 1) % 3), 4200);
    return () => window.clearInterval(s);
  }, []);

  const remainingMs = Math.max(0, save.lastRewardAt + REWARD_COOLDOWN_MS - now);
  const rewardReady = remainingMs <= 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const cooldownLabel = `${Math.floor(remainingSec / 60)}:${(remainingSec % 60)
    .toString()
    .padStart(2, '0')}`;

  const ownedCount = save.unlockedCars.length;
  const totalCars = CAR_SPECS.length;
  const activeDriver = DRIVER_SPECS.find((d) => d.id === save.selectedDriver) ?? DRIVER_SPECS[0];
  const xpPct = Math.min(100, Math.max(0, (save.xp / 100) * 100));

  const vipSlides = [
    { kicker: 'Unlock pack', title: save.vipPass ? 'VIP Active' : 'Become VIP Now' },
    { kicker: 'Limited bundle', title: 'Diamond Vault' },
    { kicker: 'Upgrade boost', title: 'Starter Pack' },
  ];
  const currentVip = vipSlides[vipSlide];

  const handleShowroomPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lastDragXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    onShowroomDragState?.(true);
  };

  const handleShowroomPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastDragXRef.current === null) return;
    const dx = e.clientX - lastDragXRef.current;
    lastDragXRef.current = e.clientX;
    onOrbitShowroom?.(-dx * 0.0085);
  };

  const handleShowroomPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastDragXRef.current === null) return;
    lastDragXRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    onShowroomDragState?.(false);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Interactive touch/mouse drag surface behind UI controls to rotate camera around the Bugatti */}
      <div
        onPointerDown={handleShowroomPointerDown}
        onPointerMove={handleShowroomPointerMove}
        onPointerUp={handleShowroomPointerEnd}
        onPointerCancel={handleShowroomPointerEnd}
        aria-label="Drag horizontally to rotate showroom camera"
        className="pointer-events-auto fixed inset-0 -z-10 touch-none cursor-grab active:cursor-grabbing"
      />

      {/* TOP BAR: Settings + HOME (Left) | Currencies + Progress (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Left Column: Header bar + Free Reward + Go Ad-Free */}
        <div className="flex flex-col items-start gap-2.5 sm:gap-3">
          {/* Angled top-left HOME bar + Drivers quick trigger */}
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="flex items-center gap-2.5 rounded-lg bg-[#090d12]/88 border border-white/12 px-2.5 py-1.5">
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Settings"
                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
              <div className="h-4 w-px bg-white/15" />
              <span className="font-display italic text-base sm:text-lg font-bold tracking-wider text-white pr-2">
                Home
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenDrivers}
              className="flex items-center gap-2 rounded-lg border border-sky-400/40 bg-[#090d12]/88 px-3 py-2 text-left text-white transition-colors hover:border-sky-300 hover:bg-sky-950/80 cursor-pointer"
            >
              <UserRound className="h-4 w-4 text-sky-400 shrink-0" />
              <div className="leading-tight hidden sm:block">
                <div className="text-[9px] font-bold tracking-wider text-sky-300 uppercase">Driver</div>
                <div className="font-display text-xs font-bold text-white">{activeDriver.role}</div>
              </div>
              <span className="sm:hidden font-display text-xs font-bold">Driver</span>
            </button>
          </div>

          {/* Free Reward Banner */}
          <button
            type="button"
            onClick={() => (rewardReady ? onClaimFreeReward() : undefined)}
            disabled={!rewardReady}
            className={`pointer-events-auto group relative flex items-center gap-3 overflow-hidden rounded-lg border px-3 py-2 text-left transition-transform ${
              rewardReady
                ? 'border-amber-400/70 bg-gradient-to-r from-[#2c254f]/95 via-[#3f316d]/92 to-[#1f2937]/92 hover:scale-[1.02] cursor-pointer'
                : 'border-white/12 bg-zinc-950/75 opacity-80 cursor-default'
            }`}
          >
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                <Play className="h-2.5 w-2.5 fill-amber-300" />
                <span>{rewardReady ? 'Watch Ad · Coins' : 'Next Reward'}</span>
              </div>
              <div className="font-display italic text-xl font-bold leading-tight text-amber-400 tabular-nums">
                {rewardReady ? '+500' : cooldownLabel}
              </div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-300 shrink-0">
              <Coins className="h-5 w-5" />
            </div>
          </button>

          {/* Go Ad-Free Banner */}
          <button
            type="button"
            onClick={() => onOpenStore('featured')}
            className={`pointer-events-auto group flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-transform hover:scale-[1.02] cursor-pointer ${
              save.adFree
                ? 'border-emerald-400/45 bg-emerald-950/85'
                : 'border-sky-400/50 bg-gradient-to-r from-[#0f253c]/95 to-[#1d4ed8]/88'
            }`}
          >
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] font-semibold tracking-wider text-zinc-200 uppercase">
                {save.adFree ? 'Ads removed' : 'No more ads'}
              </span>
              <span className="font-display italic text-sm font-bold tracking-wide text-white uppercase">
                {save.adFree ? 'Ad-Free Active' : 'Go Ad-Free'}
              </span>
            </div>
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full border shrink-0 ${
                save.adFree
                  ? 'border-emerald-300/50 bg-emerald-500/25 text-emerald-300'
                  : 'border-red-300/60 bg-red-600/90 text-white'
              }`}
            >
              {save.adFree ? <Crown className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
            </div>
          </button>
        </div>

        {/* Right Column: Currencies Bar + My Progress XP Widget */}
        <div className="flex flex-col items-end gap-2.5">
          {/* Currencies Strip + Store '+' Trigger */}
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-lg border border-white/12 bg-[#090d12]/88 pl-3 pr-1.5 py-1.5 text-white tabular-nums">
            <div className="flex items-center gap-1.5" title="Credits">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.credits.toLocaleString()}
              </span>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1.5" title="Wrenches">
              <Wrench className="h-3.5 w-3.5 text-zinc-300 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.wrenches.toLocaleString()}
              </span>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1.5" title="Diamonds">
              <Gem className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.diamonds.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenStore('diamonds')}
              aria-label="Open store"
              className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-md bg-amber-400 text-zinc-950 transition-colors hover:bg-amber-300 cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
            </button>
          </div>

          {/* My Progress XP Card */}
          <div className="hidden sm:flex flex-col items-end gap-1">
            <span className="font-display italic text-[11px] font-bold tracking-wider text-zinc-100 uppercase drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              My Progress
            </span>
            <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/12 bg-gradient-to-r from-[#090d12]/88 via-[#10203a]/88 to-[#172554]/85 px-3 py-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-sky-400/75 bg-zinc-950/90 font-display text-lg font-bold text-white tabular-nums">
                {save.level}
              </div>
              <div className="w-[116px]">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-zinc-200 uppercase">
                  <span>Next Reward</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-300"
                    style={{ width: `${Math.max(4, xpPct)}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-amber-300 tabular-nums">
                  <span>{save.xp}/100 XP</span>
                  <span className="text-zinc-300">+500 cr</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: Live Front-Page Driver Selector + Iconic 3-Card Action Row */}
      <div className="mx-auto w-full max-w-[1280px] flex flex-col gap-2">
        {/* Sleek Front-Page Driver Selector Panel (updates live 3D driver beside the car door!) */}
        <div className="pointer-events-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#090d14]/86 px-3 py-2 text-white">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 pr-1 shrink-0">
              <UserRound className="h-3.5 w-3.5" />
              Driver
            </span>
            {DRIVER_SPECS.map((d) => {
              const active = save.selectedDriver === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDriver(d.id)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    active
                      ? 'border-sky-400 bg-sky-500/22 text-white'
                      : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/50 shrink-0"
                    style={{ backgroundColor: d.suitColor }}
                  />
                  <div className="leading-tight">
                    <div className="text-[11px] font-bold">{d.name}</div>
                    <div className="text-[9px] text-zinc-400">{d.role}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-3 text-[10px] font-semibold shrink-0 pr-1">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">REF</span>
              <span className="font-display text-xs text-sky-300 tabular-nums">{activeDriver.stats.reflex}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">CTL</span>
              <span className="font-display text-xs text-amber-300 tabular-nums">{activeDriver.stats.control}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">FCS</span>
              <span className="font-display text-xs text-emerald-300 tabular-nums">{activeDriver.stats.focus}</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
          {/* Card 1: Unlock Pack / VIP Pass */}
          <button
            type="button"
            onClick={() => onOpenStore('featured')}
            className="group relative h-[112px] sm:h-[138px] overflow-hidden rounded-xl border border-white/18 bg-[#0c1220] text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-amber-400/70 cursor-pointer"
          >
            <img
              src={VIP_ART}
              alt="VIP Pass hypercars"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d12]/80 via-transparent to-[#090d12]/25" />

            {/* Slide indicator bars */}
            <div className="absolute top-2.5 right-3 flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1 rounded-full transition-all ${
                    i === vipSlide ? 'w-5 bg-white' : 'w-2.5 bg-white/40'
                  }`}
                />
              ))}
            </div>

            {/* Light bottom title bar matching reference rhythm */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-r from-zinc-100/95 via-zinc-100/90 to-zinc-200/80 px-3.5 py-2">
              <div className="text-[10px] font-semibold tracking-wider text-zinc-700 uppercase">
                {currentVip.kicker}
              </div>
              <div className="font-display italic text-sm sm:text-base font-bold tracking-wide text-zinc-950 uppercase leading-tight">
                {currentVip.title}
              </div>
            </div>
          </button>

          {/* Card 2: Car Collection / Garage */}
          <button
            type="button"
            onClick={onOpenGarage}
            className="group relative h-[112px] sm:h-[138px] overflow-hidden rounded-xl border border-white/18 bg-zinc-200 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-white cursor-pointer"
          >
            <img
              src={GARAGE_ART}
              alt="Car collection showroom"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d12]/45 via-transparent to-transparent" />

            {/* Exact owned car count chip */}
            <div className="absolute right-0 bottom-[42px] sm:bottom-[46px] bg-zinc-950/90 px-2.5 py-0.5 font-display italic text-[11px] font-bold tracking-wider text-white tabular-nums">
              Cars: {ownedCount}/{totalCars}
            </div>

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-r from-zinc-100/95 via-zinc-100/92 to-zinc-200/85 px-3.5 py-2">
              <div className="text-[10px] font-semibold tracking-wider text-zinc-700 uppercase">
                Car Collection
              </div>
              <div className="font-display italic text-sm sm:text-base font-bold tracking-wide text-zinc-950 uppercase leading-tight">
                Garage
              </div>
            </div>
          </button>

          {/* Card 3: Bold Yellow DRIVE NOW >>> Primary Action */}
          <button
            type="button"
            onClick={onDriveNow}
            className="group relative h-[112px] sm:h-[138px] overflow-hidden rounded-xl border-2 border-amber-300/90 bg-zinc-900 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-yellow-200 cursor-pointer"
          >
            <img
              src={DRIVE_ART}
              alt="Drive now street racing"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-r from-yellow-400 via-amber-400 to-amber-300 px-3.5 py-2.5">
              <span className="font-display italic text-lg sm:text-xl font-bold tracking-wide text-zinc-950 uppercase leading-none">
                Drive Now
              </span>
              <ChevronsRight className="h-6 w-6 text-zinc-950 transition-transform group-hover:translate-x-1" />
            </div>
          </button>
        </div>

        {/* Non-intrusive ad slot on Home only when user has NOT gone Ad-Free */}
        {!save.adFree && (
          <div className="pointer-events-auto">
            <AdSlot placement="menu" slotId={BANNER_SLOT} />
          </div>
        )}
      </div>
    </div>
  );
}
