import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CarFront,
  Check,
  ChevronsRight,
  Coins,
  Crown,
  Flag,
  Gem,
  KeyRound,
  MapPin,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Settings,
  ShoppingBag,
  Trophy,
  UserRound,
} from 'lucide-react';
import { CAREER_LEVELS, getCareerLevel } from '../game/career';
import { CAR_SPECS, DRIVER_SPECS, DriverId, SaveData, TRACK_SPECS, TrackId } from '../game/types';
import { MultiplayerModeIcon } from './icons/MultiplayerIcons';
import { AudioMixerIcon } from './icons/AudioIcons';
import { ApexEmblemIcon, DriverHelmetAvatar, GarageCarIcon } from './icons/HomeIcons';

interface HomeFrontPageProps {
  save: SaveData;
  onOpenSettings: () => void;
  onOpenAudioMixer: () => void;
  onOpenStore: (tab: 'featured' | 'diamonds' | 'credits') => void;
  onOpenGarage: () => void;
  onOpenDrivers: () => void;
  onOpenCareer: () => void;
  onOpenMultiplayer: () => void;
  onSelectDriver: (driverId: DriverId) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onUpdatePlayerName: (name: string) => void;
  onDriveNow: () => void;
  onOrbitShowroom?: (deltaRadians: number) => void;
  onShowroomDragState?: (dragging: boolean) => void;
}

const SHORT_TRACK_NAMES: Record<TrackId, string> = {
  amalfi: 'Sunset Coastal',
  tokyo: 'Downtown Grand Prix',
  alpine: 'Mountain Ridge',
};

const GLASS_PANEL =
  'bg-[#0f141e]/[0.82] backdrop-blur-md border border-white/[0.12]';

export function HomeFrontPage({
  save,
  onOpenSettings,
  onOpenAudioMixer,
  onOpenStore,
  onOpenGarage,
  onOpenDrivers,
  onOpenCareer,
  onOpenMultiplayer,
  onSelectDriver,
  onSelectTrack,
  onUpdatePlayerName,
  onDriveNow,
  onOrbitShowroom,
  onShowroomDragState,
}: HomeFrontPageProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(save.playerName);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const lastDragXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!editingName) setDraftName(save.playerName);
  }, [editingName, save.playerName]);

  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }
  }, [editingName]);

  const commitName = useCallback(() => {
    const cleaned = draftName.trim().slice(0, 16);
    if (cleaned) {
      onUpdatePlayerName(cleaned);
    } else {
      setDraftName(save.playerName);
    }
    setEditingName(false);
  }, [draftName, onUpdatePlayerName, save.playerName]);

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
          // Ignore unsupported unlock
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
        try {
          await orientation?.lock?.('landscape');
        } catch {
          // Orientation lock may be restricted outside installed PWAs
        }
      }
    } catch {
      // Fullscreen denied or unsupported
    }
  }, []);

  const ownedCount = save.unlockedCars.length;
  const totalCars = CAR_SPECS.length;
  const activeDriver = DRIVER_SPECS.find((d) => d.id === save.selectedDriver) ?? DRIVER_SPECS[0];
  const activeTrack = TRACK_SPECS.find((t) => t.id === save.selectedTrack) ?? TRACK_SPECS[0];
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
      className="pointer-events-none fixed inset-0 z-10 grid h-dvh w-screen grid-rows-[auto_minmax(0,1fr)] gap-3.5 overflow-hidden"
      style={{
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))',
      }}
    >
      {/* Interactive 3D showroom orbit drag surface */}
      <div
        onPointerDown={handleShowroomPointerDown}
        onPointerMove={handleShowroomPointerMove}
        onPointerUp={handleShowroomPointerEnd}
        onPointerCancel={handleShowroomPointerEnd}
        aria-label="Drag horizontally to rotate showroom camera"
        className="pointer-events-auto fixed inset-0 -z-10 touch-none cursor-grab active:cursor-grabbing"
      />

      {/* REGION A — PROTECTED TOP HEADER BAR (Single clean horizontal row) */}
      <header className="pointer-events-auto mx-auto grid w-full max-w-[1440px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        {/* Left Group: Settings + Brand Emblem + Progress */}
        <div className="flex items-center gap-2.5 lg:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className={`${GLASS_PANEL} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-200 transition-all duration-150 hover:border-white/30 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer`}
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <div
            className={`${GLASS_PANEL} flex h-11 shrink-0 items-center gap-2 rounded-xl px-3`}
          >
            <ApexEmblemIcon className="h-7 w-7 shrink-0" />
            <span className="font-display italic text-sm sm:text-base font-extrabold tracking-wider text-white uppercase whitespace-nowrap">
              Apex Run
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenCareer}
            aria-label="Open Career Levels"
            className={`${GLASS_PANEL} flex h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-white transition-all duration-150 hover:border-amber-400/60 hover:bg-amber-950/50 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer`}
          >
            {save.championTrophy ? (
              <Trophy className="h-4 w-4 text-yellow-300 shrink-0" />
            ) : (
              <Flag className="h-4 w-4 text-amber-400 shrink-0" />
            )}
            <span className="font-display text-xs font-bold tabular-nums whitespace-nowrap">
              {completedCount}/10 Cleared
            </span>
          </button>
        </div>

        {/* Center: Driver Profile Pill */}
        <div className="flex min-w-0 justify-center">
          <div
            className={`${GLASS_PANEL} flex h-11 min-w-0 max-w-[240px] items-center gap-2.5 rounded-xl border-cyan-400/25 px-3 text-white`}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
              <UserRound className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 min-w-0">
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitName();
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      ref={nameInputRef}
                      type="text"
                      maxLength={16}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitName}
                      aria-label="Edit player name"
                      className="w-24 sm:w-28 rounded border border-cyan-400/70 bg-zinc-950 px-1.5 py-0.5 text-xs font-bold text-white outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save name"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-cyan-400 text-zinc-950 active:scale-95 cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    title="Click to edit player name"
                    className="group flex min-w-0 items-center gap-1.5 text-xs font-bold text-white hover:text-cyan-200 cursor-pointer"
                  >
                    <span className="truncate">{save.playerName}</span>
                    <Pencil className="h-3 w-3 shrink-0 text-zinc-400 group-hover:text-cyan-300" />
                  </button>
                )}
              </div>
              <div className="truncate font-mono text-[10px] font-medium tracking-wide text-cyan-300/90">
                {save.playerId} · Guest
              </div>
            </div>
          </div>
        </div>

        {/* Right Group: Unified Currency Pill + Audio Mixer + Fullscreen */}
        <div className="flex items-center gap-2.5 lg:gap-3 shrink-0">
          <div
            className={`${GLASS_PANEL} flex h-11 shrink-0 items-center gap-2 lg:gap-3 rounded-xl pl-3 pr-1.5 text-white tabular-nums`}
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap" title="Coins">
              <Coins className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="hidden lg:inline text-[10px] font-medium text-zinc-400">Coins</span>
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.credits.toLocaleString()}
              </span>
            </div>

            <div className="h-4 w-px bg-white/14 shrink-0" />

            <div className="flex items-center gap-1.5 whitespace-nowrap" title="Keys">
              <KeyRound className="h-3.5 w-3.5 text-zinc-300 shrink-0" />
              <span className="hidden lg:inline text-[10px] font-medium text-zinc-400">Keys</span>
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.wrenches.toLocaleString()}
              </span>
            </div>

            <div className="h-4 w-px bg-white/14 shrink-0" />

            <div className="flex items-center gap-1.5 whitespace-nowrap" title="Gems">
              <Gem className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="hidden lg:inline text-[10px] font-medium text-zinc-400">Gems</span>
              <span className="font-display text-xs sm:text-sm font-bold">
                {save.diamonds.toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenStore('diamonds')}
              aria-label="Top up currency"
              title="Open Store"
              className="ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-zinc-950 transition-all duration-150 hover:bg-amber-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAudioMixer}
            aria-label="Open audio mixer"
            title="Audio Mixer"
            className={`${GLASS_PANEL} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer ${
              save.muted
                ? 'border-rose-400/45 text-rose-300 hover:border-rose-300'
                : 'text-cyan-200 hover:border-cyan-400/50 hover:text-white'
            }`}
          >
            <AudioMixerIcon className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            className={`${GLASS_PANEL} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-200 transition-all duration-150 hover:border-amber-400/50 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer`}
          >
            {isFullscreen ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </header>

      {/* REGIONS B & C — STRICT 52% / 48% PROTECTED LANDSCAPE GRID */}
      <main className="mx-auto grid w-full max-w-[1440px] min-h-0 grid-cols-[minmax(0,52fr)_minmax(0,48fr)] items-end gap-3.5">
        {/* REGION B — PROTECTED LEFT CONTROL COLUMN (52%) */}
        <section
          aria-label="Store, circuit, and driver selection"
          className="pointer-events-auto flex min-w-0 flex-col gap-3.5"
        >
          {/* Card 1: Compact Shop & VIP Store Banner */}
          <button
            type="button"
            onClick={() => onOpenStore('featured')}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-sky-400/40 bg-gradient-to-r from-[#0e2642]/92 via-[#153966]/90 to-[#1d4ed8]/88 px-4 py-2.5 text-left backdrop-blur-md transition-all duration-150 hover:border-sky-300/70 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer"
          >
            <div className="min-w-0 leading-tight">
              <div className="text-[10px] font-semibold tracking-wider text-sky-200/95 uppercase truncate">
                {save.vipPass ? 'VIP Active' : 'Upgrades & Bundles'}
              </div>
              <div className="font-display italic text-sm sm:text-base font-extrabold tracking-wide text-white uppercase truncate">
                {save.vipPass ? 'Open VIP Shop' : 'Shop & VIP Store'}
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-300/40 bg-sky-500/20 text-white">
              {save.vipPass ? (
                <Crown className="h-[18px] w-[18px] text-amber-300" />
              ) : (
                <ShoppingBag className="h-[18px] w-[18px]" />
              )}
            </div>
          </button>

          {/* Card 2: Circuit Selector */}
          <div className={`${GLASS_PANEL} flex min-w-0 flex-col gap-2 rounded-2xl px-3.5 py-2.5 text-white`}>
            <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
              <div className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate font-bold uppercase tracking-wider text-amber-300">
                  Circuit · {activeTrack.timeOfDay} ({activeTrack.lengthLabel})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {TRACK_SPECS.map((track) => {
                const active = save.selectedTrack === track.id;
                const diffColor =
                  track.difficulty === 'easy'
                    ? 'text-emerald-300'
                    : track.difficulty === 'medium'
                      ? 'text-amber-300'
                      : 'text-rose-300';
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onSelectTrack(track.id)}
                    className={`flex min-h-[48px] min-w-0 flex-col items-start justify-center gap-0.5 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer ${
                      active
                        ? 'border-amber-400/85 bg-amber-400/15 text-white'
                        : 'border-white/[0.10] bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1 text-[10px] leading-none">
                      <span className={`font-bold uppercase tracking-wider ${diffColor}`}>
                        {track.difficultyLabel}
                      </span>
                      <span className="text-zinc-400 tabular-nums shrink-0">
                        {track.lengthLabel}
                      </span>
                    </div>
                    <span className="w-full text-[11px] font-semibold leading-tight text-current">
                      {SHORT_TRACK_NAMES[track.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Expanded 6-Driver Horizontal Scrollable Roster */}
          <div className={`${GLASS_PANEL} flex min-w-0 flex-col gap-2 rounded-2xl px-3.5 py-2.5 text-white`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <UserRound className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span className="truncate text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Driver · {activeDriver.role}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDrivers}
                className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-300 transition-colors hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer whitespace-nowrap"
              >
                All Drivers →
              </button>
            </div>

            <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5">
              {DRIVER_SPECS.map((d) => {
                const active = save.selectedDriver === d.id;
                const firstName = d.name.split(' ')[0];
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDriver(d.id)}
                    className={`flex min-h-[60px] w-[124px] sm:w-[134px] shrink-0 snap-start items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer ${
                      active
                        ? 'border-sky-400/90 bg-sky-500/18 text-white'
                        : 'border-white/[0.10] bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <DriverHelmetAvatar
                      driverId={d.id}
                      shellColor={d.helmetColor}
                      accentColor={d.accentColor}
                      visorColor={d.visorColor}
                      className="h-9 w-9 shrink-0"
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="truncate font-display text-xs sm:text-[13px] font-bold text-white">
                        {firstName}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] font-medium text-zinc-400">
                        {d.specialty}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* REGION C — PROTECTED RIGHT ACTION GRID (48%, bottom-aligned 2×2 grid) */}
        <section
          aria-label="Garage, career, multiplayer, and race start"
          className="pointer-events-auto flex min-w-0 flex-col justify-end"
        >
          <div className="grid grid-cols-2 gap-3.5">
            {/* Top-Left: COLLECTION — GARAGE */}
            <button
              type="button"
              onClick={onOpenGarage}
              className={`${GLASS_PANEL} group relative flex min-h-[104px] sm:min-h-[116px] flex-col justify-between rounded-2xl p-3.5 text-left transition-all duration-150 hover:border-white/35 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Collection
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-zinc-200 tabular-nums">
                  <CarFront className="h-3.5 w-3.5 text-zinc-400" />
                  {ownedCount}/{totalCars}
                </span>
              </div>

              <div className="my-0.5 flex items-center justify-center">
                <GarageCarIcon className="h-10 w-24 sm:h-11 sm:w-28 transition-transform duration-200 group-hover:scale-105" />
              </div>

              <div className="font-display italic text-base sm:text-lg font-extrabold tracking-wide text-white uppercase leading-none">
                Garage
              </div>
            </button>

            {/* Top-Right: CAREER (1–10) */}
            <button
              type="button"
              onClick={onOpenCareer}
              className={`${GLASS_PANEL} group relative flex min-h-[104px] sm:min-h-[116px] flex-col justify-between rounded-2xl border-amber-400/55 bg-gradient-to-br from-[#2a1f0a]/86 via-[#161310]/84 to-[#0f141e]/86 p-3.5 text-left transition-all duration-150 hover:border-amber-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 cursor-pointer`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/18 text-amber-300">
                  {save.championTrophy ? <Trophy className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                </span>
                <span className="font-display text-xs font-bold text-amber-200 tabular-nums">
                  {completedCount}/10
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display italic text-base sm:text-lg font-extrabold tracking-wide text-white uppercase leading-none">
                    Career (1–10)
                  </span>
                  <ChevronsRight className="h-4 w-4 shrink-0 text-amber-300 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
                <div className="mt-1 truncate text-[11px] font-medium text-zinc-300 tabular-nums">
                  Active: Lv.{activeLevel.id} · +{activeLevel.rewardCoins}
                </div>
              </div>
            </button>

            {/* Bottom-Left: ONLINE LIVE — PLAY WITH FRIENDS */}
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className={`${GLASS_PANEL} group flex min-h-[74px] sm:min-h-[82px] items-center justify-between gap-2.5 rounded-2xl border-cyan-400/55 bg-gradient-to-br from-[#0d1c2e]/88 via-[#0b2336]/86 to-[#0e3248]/86 px-3.5 py-2.5 text-left transition-all duration-150 hover:border-cyan-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer`}
            >
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Online Live
                </div>
                <div className="mt-0.5 font-display italic text-[13px] sm:text-[15px] lg:text-base font-extrabold tracking-wide text-white uppercase leading-[1.1]">
                  Play with Friends
                </div>
              </div>
              <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/14 text-cyan-200 transition-transform duration-150 group-hover:scale-105">
                <MultiplayerModeIcon className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
            </button>

            {/* Bottom-Right: DRIVE NOW (Clean primary yellow CTA, zero overlapping text/images) */}
            <button
              type="button"
              onClick={onDriveNow}
              className="group flex min-h-[74px] sm:min-h-[82px] items-center justify-between gap-2 rounded-2xl border-2 border-yellow-200/90 bg-gradient-to-r from-yellow-400 via-amber-400 to-yellow-300 px-3.5 sm:px-4 py-2.5 text-left text-zinc-950 transition-all duration-150 hover:brightness-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 cursor-pointer"
            >
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[10px] font-extrabold uppercase tracking-wide text-zinc-900/90">
                  Level {activeLevel.id}: {activeLevel.goalSummary}
                </div>
                <div className="mt-0.5 font-display italic text-lg sm:text-xl lg:text-2xl font-extrabold tracking-wide text-zinc-950 uppercase leading-none">
                  Drive Now
                </div>
              </div>
              <ChevronsRight className="h-6 w-6 sm:h-7 sm:w-7 shrink-0 text-zinc-950 transition-transform duration-150 group-hover:translate-x-1" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
