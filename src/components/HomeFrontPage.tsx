import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CarFront,
  Check,
  ChevronsRight,
  Coins,
  Crown,
  Flag,
  Gem,
  MapPin,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Settings,
  ShoppingBag,
  Trophy,
  UserRound,
  Users,
  Wrench,
} from 'lucide-react';
import { CAREER_LEVELS, getCareerLevel } from '../game/career';
import { CAR_SPECS, DRIVER_SPECS, DriverId, SaveData, TRACK_SPECS, TrackId } from '../game/types';

interface HomeFrontPageProps {
  save: SaveData;
  onOpenSettings: () => void;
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

const GARAGE_ART = '/src/assets/images/home_card_garage_1798437191150.jpg';
const DRIVE_ART = '/src/assets/images/home_card_drive_1798437194339.jpg';

export function HomeFrontPage({
  save,
  onOpenSettings,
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
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(20px, env(safe-area-inset-left))',
        paddingRight: 'max(20px, env(safe-area-inset-right))',
      }}
    >
      {/* Interactive showroom orbit drag surface */}
      <div
        onPointerDown={handleShowroomPointerDown}
        onPointerMove={handleShowroomPointerMove}
        onPointerUp={handleShowroomPointerEnd}
        onPointerCancel={handleShowroomPointerEnd}
        aria-label="Drag horizontally to rotate showroom camera"
        className="pointer-events-auto fixed inset-0 -z-10 touch-none cursor-grab active:cursor-grabbing"
      />

      {/* TOP BAR: Brand Logo + Quick Buttons (left) & Currencies + Full-Screen Toggle (right) */}
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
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
            onClick={onOpenCareer}
            aria-label="Open Career Levels"
            className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#090d12]/90 backdrop-blur-md px-3.5 py-2 text-left text-white transition-colors hover:border-amber-300 hover:bg-amber-950/60 cursor-pointer"
          >
            {save.championTrophy ? (
              <Trophy className="h-4 w-4 text-yellow-300 shrink-0" />
            ) : (
              <Flag className="h-4 w-4 text-amber-400 shrink-0" />
            )}
            <span className="font-display text-xs font-bold text-white tabular-nums whitespace-nowrap">
              {completedCount}/10 Cleared
            </span>
          </button>

          {/* Guest Profile Badge (Generated Guest ID + Inline Editable Name) */}
          <div className="flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-[#090d12]/90 backdrop-blur-md px-3 py-1.5 text-white">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shrink-0">
              <UserRound className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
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
                      className="flex h-5 w-5 items-center justify-center rounded bg-cyan-400 text-zinc-950 cursor-pointer shrink-0"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    title="Click to edit player name"
                    className="group flex items-center gap-1 text-xs font-bold text-white hover:text-cyan-200 cursor-pointer max-w-[120px]"
                  >
                    <span className="truncate">{save.playerName}</span>
                    <Pencil className="h-2.5 w-2.5 text-zinc-400 group-hover:text-cyan-300 shrink-0" />
                  </button>
                )}
              </div>
              <div className="font-mono text-[9px] font-semibold tracking-wider text-cyan-300/90">
                {save.playerId} · Guest
              </div>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-2.5 rounded-xl border border-white/12 bg-[#090d12]/84 backdrop-blur-md px-3 py-1.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-sky-400/75 bg-zinc-950/90 font-display text-xs font-bold text-white tabular-nums">
              {save.level}
            </div>
            <div className="w-[88px]">
              <div className="flex items-center justify-between text-[9px] font-bold tracking-wider text-zinc-300 uppercase">
                <span>Rank XP</span>
                <span className="text-amber-300 tabular-nums">{save.xp}/100</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-300"
                  style={{ width: `${Math.max(4, xpPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/14 bg-[#090d12]/88 backdrop-blur-md pl-3 pr-1.5 py-1.5 text-white tabular-nums">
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

          {/* Full-Screen Toggle Button */}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/18 bg-[#090d12]/88 backdrop-blur-md text-zinc-200 transition-colors hover:border-amber-400/60 hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* WIDE LANDSCAPE 2-COLUMN SIDE-BY-SIDE GRID (padding: 20px, gap: 20px, zero scrolling) */}
      <div className="mx-auto w-full max-w-[1440px] flex flex-col gap-3">
        <div className="pointer-events-auto grid grid-cols-2 gap-[20px] items-end">
          {/* LEFT COLUMN: Shop & VIP + Track Selector + Driver Quick-Select */}
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onOpenStore('featured')}
              className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/50 bg-gradient-to-r from-[#0f253c]/95 via-[#17365d]/90 to-[#1d4ed8]/88 px-4 py-2.5 text-left backdrop-blur-md transition-transform hover:scale-[1.01] cursor-pointer"
            >
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-[10px] font-semibold tracking-wider text-sky-200 uppercase truncate">
                  {save.vipPass ? 'VIP Active' : 'Upgrades & Bundles'}
                </span>
                <span className="font-display italic text-sm sm:text-base font-bold tracking-wide text-white uppercase truncate">
                  {save.vipPass ? 'Open VIP Shop' : 'Shop & VIP Store'}
                </span>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-300/45 bg-sky-500/25 text-white shrink-0">
                {save.vipPass ? <Crown className="h-4 w-4 text-amber-300" /> : <ShoppingBag className="h-4 w-4" />}
              </div>
            </button>

            {/* Compact Track & Difficulty Selector (Easy / Medium / Hard) */}
            <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-[#090d14]/88 backdrop-blur-md px-3.5 py-2.5 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                    Circuit · {(TRACK_SPECS.find((t) => t.id === save.selectedTrack) ?? TRACK_SPECS[0]).timeOfDay}
                  </span>
                </div>
                <span className="text-[10px] font-bold text-zinc-400 tabular-nums shrink-0">
                  {(TRACK_SPECS.find((t) => t.id === save.selectedTrack) ?? TRACK_SPECS[0]).lengthLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {TRACK_SPECS.map((track) => {
                  const active = save.selectedTrack === track.id;
                  const diffTone =
                    track.difficulty === 'easy'
                      ? 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15'
                      : track.difficulty === 'medium'
                        ? 'text-amber-300 border-amber-400/50 bg-amber-500/15'
                        : 'text-rose-300 border-rose-400/50 bg-rose-500/15';
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onSelectTrack(track.id)}
                      className={`flex flex-col items-start gap-0.5 rounded-xl border px-2 py-1.5 text-left transition-all cursor-pointer min-w-0 ${
                        active
                          ? 'border-amber-400 bg-amber-400/18 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span
                          className={`rounded border px-1 py-px text-[8px] font-extrabold uppercase tracking-wider leading-tight ${diffTone}`}
                        >
                          {track.difficultyLabel}
                        </span>
                        <span className="text-[8px] font-semibold text-zinc-400 tabular-nums">
                          {track.lengthLabel}
                        </span>
                      </div>
                      <span className="w-full truncate text-[10px] font-bold leading-tight">
                        {track.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Driver Quick Select Card */}
            <div className="flex flex-col justify-between gap-1.5 rounded-2xl border border-white/15 bg-[#090d14]/88 backdrop-blur-md px-3.5 py-2.5 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserRound className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Driver · {activeDriver.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenDrivers}
                  className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white cursor-pointer"
                >
                  All Drivers →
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
                      className={`flex items-center justify-center gap-2 rounded-xl border px-2 py-1.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/22 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/60 shrink-0"
                        style={{ backgroundColor: d.suitColor }}
                      />
                      <span className="text-[11px] font-bold leading-tight truncate">
                        {d.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Garage + Career Levels (1–10) + Active Level + Bold DRIVE NOW */}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {/* Garage */}
              <button
                type="button"
                onClick={onOpenGarage}
                className="group relative h-[96px] overflow-hidden rounded-2xl border border-white/18 bg-zinc-900 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-white cursor-pointer"
              >
                <img
                  src={GARAGE_ART}
                  alt="Car collection showroom"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090d12]/88 via-[#090d12]/25 to-transparent" />
                <div className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md border border-white/20 bg-zinc-950/85 px-2 py-0.5 font-display text-[10px] font-bold text-white tabular-nums">
                  <CarFront className="h-3 w-3 text-zinc-300" />
                  {ownedCount}/{totalCars}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-r from-zinc-100/95 via-zinc-100/90 to-zinc-200/80 px-3 py-1.5">
                  <div className="text-[9px] font-semibold tracking-wider text-zinc-700 uppercase">
                    Collection
                  </div>
                  <div className="font-display italic text-sm sm:text-base font-bold tracking-wide text-zinc-950 uppercase leading-tight">
                    Garage
                  </div>
                </div>
              </button>

              {/* Career Levels (1–10) */}
              <button
                type="button"
                onClick={onOpenCareer}
                className="group relative flex h-[96px] flex-col justify-between overflow-hidden rounded-2xl border-2 border-amber-400/85 bg-gradient-to-br from-[#2a1f0a]/95 via-[#17120a]/95 to-[#090d14]/95 p-3 text-left backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-yellow-200 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-300/60 bg-amber-400/20 text-amber-300 shrink-0">
                    {save.championTrophy ? <Trophy className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                  </span>
                  <span className="rounded-md border border-amber-300/45 bg-amber-500/20 px-2 py-0.5 font-display text-[10px] font-bold text-amber-200 tabular-nums">
                    {completedCount}/10
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display italic text-sm sm:text-base font-extrabold uppercase tracking-wide text-white leading-none truncate">
                      Career (1–10)
                    </span>
                    <ChevronsRight className="h-4 w-4 text-amber-300 shrink-0" />
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-zinc-300 truncate">
                    Active: Lv.{activeLevel.id} · +{activeLevel.rewardCoins}
                  </div>
                </div>
              </button>
            </div>

            {/* Active Level + DRIVE NOW & PLAY WITH FRIENDS CTAs */}
            <div className="grid grid-cols-12 gap-3">
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="group relative col-span-5 flex h-[64px] sm:h-[70px] items-center justify-between gap-2 overflow-hidden rounded-2xl border-2 border-cyan-300/90 bg-gradient-to-br from-[#0c2d48]/95 via-[#0e4a6f]/92 to-[#155e75]/92 px-3.5 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-cyan-200 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-cyan-200 truncate">
                    Online Live
                  </div>
                  <span className="font-display italic text-sm sm:text-base font-extrabold tracking-wide text-white uppercase leading-none block truncate">
                    Play with Friends
                  </span>
                </div>
                <Users className="h-5 w-5 sm:h-6 sm:w-6 text-cyan-200 shrink-0 transition-transform group-hover:scale-110" />
              </button>

              <button
                type="button"
                onClick={onDriveNow}
                className="group relative col-span-7 h-[64px] sm:h-[70px] overflow-hidden rounded-2xl border-2 border-yellow-300 bg-zinc-900 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-yellow-200 cursor-pointer"
              >
                <img
                  src={DRIVE_ART}
                  alt="Drive now street racing"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-yellow-400/95 via-amber-400/90 to-amber-300/65" />
                <div className="absolute inset-0 flex items-center justify-between px-4">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-900 truncate">
                      Level {activeLevel.id}: {activeLevel.goalSummary}
                    </div>
                    <span className="font-display italic text-xl sm:text-2xl font-extrabold tracking-wide text-zinc-950 uppercase leading-none">
                      Drive Now
                    </span>
                  </div>
                  <ChevronsRight className="h-7 w-7 text-zinc-950 transition-transform group-hover:translate-x-1 shrink-0" />
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
