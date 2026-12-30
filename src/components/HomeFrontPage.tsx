import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  CarFront,
  ChevronsRight,
  Coins,
  Crown,
  Flag,
  Gem,
  Plus,
  Settings,
  Trophy,
  UserRound,
  Video,
  Wrench,
} from 'lucide-react';
import { CAREER_LEVELS, getCareerLevel } from '../game/career';
import { CAR_SPECS, DRIVER_SPECS, DriverId, SaveData } from '../game/types';
import { AdSlot } from './AdSlot';

interface HomeFrontPageProps {
  save: SaveData;
  onOpenSettings: () => void;
  onOpenStore: (tab: 'featured' | 'diamonds' | 'credits') => void;
  onOpenGarage: () => void;
  onOpenDrivers: () => void;
  onOpenCareer: () => void;
  onSelectDriver: (driverId: DriverId) => void;
  onClaimFreeReward: () => void;
  onDriveNow: () => void;
  onOrbitShowroom?: (deltaRadians: number) => void;
  onShowroomDragState?: (dragging: boolean) => void;
}

const GARAGE_ART = '/src/assets/images/home_card_garage_1798437191150.jpg';
const DRIVE_ART = '/src/assets/images/home_card_drive_1798437194339.jpg';
const BANNER_SLOT = import.meta.env.VITE_ADSENSE_SLOT_BANNER as string | undefined;

const REWARD_COOLDOWN_MS = 0;

export function HomeFrontPage({
  save,
  onOpenSettings,
  onOpenStore,
  onOpenGarage,
  onOpenDrivers,
  onOpenCareer,
  onSelectDriver,
  onClaimFreeReward,
  onDriveNow,
  onOrbitShowroom,
  onShowroomDragState,
}: HomeFrontPageProps) {
  const [now, setNow] = useState(() => Date.now());
  const lastDragXRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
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

  const activeLevelId = Math.min(save.unlockedCareerLevel, Math.max(1, save.selectedCareerLevel));
  const activeLevel = getCareerLevel(activeLevelId) ?? CAREER_LEVELS[0];
  const completedCount = save.completedCareerLevels.length;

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
    <div
      className="pointer-events-none fixed inset-0 z-10 flex h-dvh w-screen flex-col justify-between overflow-hidden"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
    >
      {/* Interactive touch/mouse drag surface behind UI controls to rotate camera around the Bugatti */}
      <div
        onPointerDown={handleShowroomPointerDown}
        onPointerMove={handleShowroomPointerMove}
        onPointerUp={handleShowroomPointerEnd}
        onPointerCancel={handleShowroomPointerEnd}
        aria-label="Drag horizontally to rotate showroom camera"
        className="pointer-events-auto fixed inset-0 -z-10 touch-none cursor-grab active:cursor-grabbing"
      />

      {/* TOP SECTION: Spacious Horizontal Header Bar */}
      <div className="mx-auto flex w-full max-w-[1440px] items-start justify-between gap-4 lg:gap-6">
        {/* Left Cluster: Home + Driver + Clickable 0/10 Career Badge + Watch-to-Earn */}
        <div className="flex flex-col items-start gap-4">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-xl bg-[#090d12]/88 border border-white/14 px-3 py-2 backdrop-blur-md">
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/12 hover:text-white cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex items-center gap-2.5 pr-1.5">
                <img
                  src="/app-logo.png"
                  alt="Apex Run Logo"
                  className="h-8 w-8 rounded-lg border border-red-500/75 object-cover shadow-[0_0_12px_rgba(239,68,68,0.6)] shrink-0"
                />
                <span className="font-display italic text-base sm:text-lg font-bold tracking-wider text-white uppercase">
                  Apex Run
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDrivers}
              className="flex items-center gap-2.5 rounded-xl border border-sky-400/45 bg-[#090d12]/88 backdrop-blur-md px-3.5 py-2 text-left text-white transition-colors hover:border-sky-300 hover:bg-sky-950/75 cursor-pointer"
            >
              <UserRound className="h-4 w-4 text-sky-400 shrink-0" />
              <div className="leading-tight hidden sm:block">
                <div className="text-[9px] font-bold tracking-wider text-sky-300 uppercase">Driver</div>
                <div className="font-display text-xs font-bold text-white">{activeDriver.role}</div>
              </div>
              <span className="sm:hidden font-display text-xs font-bold">Driver</span>
            </button>

            <button
              type="button"
              onClick={onOpenCareer}
              aria-label="Open Career Levels"
              className="flex items-center gap-2.5 rounded-xl border border-amber-400/60 bg-[#090d12]/90 backdrop-blur-md px-3.5 py-2 text-left text-white transition-colors hover:border-amber-300 hover:bg-amber-950/60 cursor-pointer"
            >
              {save.championTrophy ? (
                <Trophy className="h-4 w-4 text-yellow-300 shrink-0" />
              ) : (
                <Flag className="h-4 w-4 text-amber-400 shrink-0" />
              )}
              <div className="leading-tight">
                <div className="text-[9px] font-bold tracking-wider text-amber-300 uppercase">Career</div>
                <div className="font-display text-xs font-bold text-white tabular-nums">
                  {completedCount}/10 Cleared
                </div>
              </div>
            </button>
          </div>

          {/* Left Quick Action Cards: Watch & Earn + Go Ad-Free */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (rewardReady ? onClaimFreeReward() : undefined)}
              disabled={!rewardReady}
              className={`group flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left backdrop-blur-md transition-transform ${
                rewardReady
                  ? 'border-amber-400/75 bg-gradient-to-r from-[#2c254f]/95 via-[#3f316d]/90 to-[#1f2937]/92 hover:scale-[1.02] cursor-pointer'
                  : 'border-white/12 bg-zinc-950/75 opacity-80 cursor-default'
              }`}
            >
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                  <Video className="h-3.5 w-3.5 text-amber-300" />
                  <span>{rewardReady ? 'Watch & Earn' : 'Next Reward'}</span>
                </div>
                <div className="font-display italic text-lg font-bold leading-tight text-amber-300 tabular-nums">
                  {rewardReady ? '+500 Coins' : cooldownLabel}
                </div>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-300 shrink-0">
                <Coins className="h-4 w-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenStore('featured')}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left backdrop-blur-md transition-transform hover:scale-[1.02] cursor-pointer ${
                save.adFree
                  ? 'border-emerald-400/45 bg-emerald-950/85'
                  : 'border-sky-400/50 bg-gradient-to-r from-[#0f253c]/95 to-[#1d4ed8]/88'
              }`}
            >
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold tracking-wider text-zinc-200 uppercase">
                  {save.adFree ? 'Ads removed' : 'Store & Packs'}
                </span>
                <span className="font-display italic text-sm font-bold tracking-wide text-white uppercase">
                  {save.adFree ? 'Ad-Free' : 'Go Ad-Free'}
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
        </div>

        {/* Right Cluster: Currencies Bar + Compact XP Card */}
        <div className="flex flex-col items-end gap-3 shrink-0">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/14 bg-[#090d12]/88 backdrop-blur-md pl-3.5 pr-1.5 py-2 text-white tabular-nums">
            <div className="flex items-center gap-1.5" title="Coins">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.credits.toLocaleString()}
              </span>
            </div>
            <div className="h-4 w-px bg-white/15" />
            <div className="hidden sm:flex items-center gap-1.5" title="Wrenches">
              <Wrench className="h-3.5 w-3.5 text-zinc-300 shrink-0" />
              <span className="font-display text-sm font-bold">
                {save.wrenches.toLocaleString()}
              </span>
            </div>
            <div className="hidden sm:block h-4 w-px bg-white/15" />
            <div className="hidden sm:flex items-center gap-1.5" title="Diamonds">
              <Gem className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="font-display text-sm font-bold">
                {save.diamonds.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenStore('diamonds')}
              aria-label="Open store"
              className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-zinc-950 transition-colors hover:bg-amber-300 cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
            </button>
          </div>

          <div className="hidden md:flex items-center gap-3 rounded-xl border border-white/12 bg-[#090d12]/84 backdrop-blur-md px-3.5 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-sky-400/75 bg-zinc-950/90 font-display text-base font-bold text-white tabular-nums">
              {save.level}
            </div>
            <div className="w-[120px]">
              <div className="flex items-center justify-between text-[9px] font-bold tracking-wider text-zinc-300 uppercase">
                <span>Rank XP</span>
                <span className="text-amber-300 tabular-nums">{save.xp}/100</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-300"
                  style={{ width: `${Math.max(4, xpPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: Wide Landscape Horizontal 4-Card Grid (No cramped stacking!) */}
      <div className="mx-auto w-full max-w-[1440px] flex flex-col gap-3">
        {/* Clean single horizontal row of cards with generous spacing */}
        <div className="pointer-events-auto grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5 items-end">
          {/* Card 1: Driver Quick Select */}
          <div className="flex h-[132px] lg:h-[146px] flex-col justify-between rounded-2xl border border-white/15 bg-[#090d14]/86 backdrop-blur-md p-3.5 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-sky-400 shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Driver
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDrivers}
                className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white cursor-pointer"
              >
                All Drivers
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {DRIVER_SPECS.map((d) => {
                const active = save.selectedDriver === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDriver(d.id)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition-all cursor-pointer ${
                      active
                        ? 'border-sky-400 bg-sky-500/22 text-white'
                        : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/60 shrink-0"
                      style={{ backgroundColor: d.suitColor }}
                    />
                    <span className="text-[10px] font-bold leading-tight truncate w-full">
                      {d.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-300 tabular-nums">
              <span>{activeDriver.role}</span>
              <span className="text-sky-300">REF {activeDriver.stats.reflex} · CTL {activeDriver.stats.control}</span>
            </div>
          </div>

          {/* Card 2: Car Collection / Garage */}
          <button
            type="button"
            onClick={onOpenGarage}
            className="group relative h-[132px] lg:h-[146px] overflow-hidden rounded-2xl border border-white/18 bg-zinc-900 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-white cursor-pointer"
          >
            <img
              src={GARAGE_ART}
              alt="Car collection showroom"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d12]/85 via-[#090d12]/25 to-transparent" />

            <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-zinc-950/85 px-2.5 py-1 font-display text-[11px] font-bold text-white tabular-nums">
              <CarFront className="h-3.5 w-3.5 text-zinc-300" />
              {ownedCount}/{totalCars}
            </div>

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-r from-zinc-100/96 via-zinc-100/92 to-zinc-200/85 px-4 py-2.5">
              <div className="text-[10px] font-semibold tracking-wider text-zinc-700 uppercase">
                Car Collection
              </div>
              <div className="font-display italic text-base lg:text-lg font-bold tracking-wide text-zinc-950 uppercase leading-tight">
                Garage
              </div>
            </div>
          </button>

          {/* Card 3: LARGE PROMINENT CAREER LEVELS (1–10) Card */}
          <button
            type="button"
            onClick={onOpenCareer}
            className="group relative flex h-[132px] lg:h-[146px] flex-col justify-between overflow-hidden rounded-2xl border-2 border-amber-400/85 bg-gradient-to-br from-[#2a1f0a]/95 via-[#17120a]/95 to-[#090d14]/95 p-4 text-left backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-yellow-200 hover:shadow-[0_0_28px_rgba(251,191,36,0.28)] cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/60 bg-amber-400/20 text-amber-300 shrink-0">
                {save.championTrophy ? <Trophy className="h-5 w-5" /> : <Flag className="h-5 w-5" />}
              </div>
              <span className="rounded-lg border border-amber-300/45 bg-amber-500/20 px-2.5 py-1 font-display text-xs font-bold text-amber-200 tabular-nums">
                {completedCount}/10 Cleared
              </span>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {save.championTrophy ? 'Champion Complete' : `Unlocked: 1–${save.unlockedCareerLevel}`}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <span className="font-display italic text-lg lg:text-xl font-extrabold uppercase tracking-wide text-white leading-none">
                  Career Levels
                </span>
                <ChevronsRight className="h-5 w-5 text-amber-300 transition-transform group-hover:translate-x-1 shrink-0" />
              </div>
              <div className="mt-1 text-[11px] font-medium text-zinc-300 truncate">
                Select Missions (1–10)
              </div>
            </div>
          </button>

          {/* Card 4: Active Level Objective Banner + Bold DRIVE NOW Button */}
          <div className="flex flex-col gap-2">
            {/* Active Selected Level clearly shown right ABOVE Drive Now */}
            <div className="rounded-xl border border-amber-300/50 bg-[#090d14]/92 backdrop-blur-md px-3.5 py-2 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold uppercase tracking-wide text-amber-300 truncate">
                  Level {activeLevel.id} · {activeLevel.title}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200 tabular-nums shrink-0">
                  <Coins className="h-3 w-3" />+{activeLevel.rewardCoins}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-zinc-200 truncate">
                {activeLevel.goalSummary}
              </div>
            </div>

            <button
              type="button"
              onClick={onDriveNow}
              className="group relative h-[76px] lg:h-[84px] overflow-hidden rounded-2xl border-2 border-yellow-300 bg-zinc-900 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-yellow-200 cursor-pointer"
            >
              <img
                src={DRIVE_ART}
                alt="Drive now street racing"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-yellow-400/95 via-amber-400/90 to-amber-300/65" />
              <div className="absolute inset-0 flex items-center justify-between px-4">
                <div>
                  <div className="text-[9px] font-extrabold uppercase tracking-widest text-zinc-900">
                    Launch Level {activeLevel.id}
                  </div>
                  <span className="font-display italic text-xl lg:text-2xl font-extrabold tracking-wide text-zinc-950 uppercase leading-none">
                    Drive Now
                  </span>
                </div>
                <ChevronsRight className="h-7 w-7 text-zinc-950 transition-transform group-hover:translate-x-1 shrink-0" />
              </div>
            </button>
          </div>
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
