import { useRef, useState } from 'react';
import { Building2, Loader2, RotateCcw, Trees, Upload, UserRound, Volume2, VolumeX, X } from 'lucide-react';
import { SaveData } from '../game/types';
import { CustomTreePackInfo } from '../game/foliage';
import { CustomBuildingPackInfo } from '../game/buildings';
import { AudioMixerIcon } from './icons/AudioIcons';

interface SettingsModalProps {
  save: SaveData;
  customTreePack: CustomTreePackInfo | null;
  onImportTreeGlb: (file: File) => Promise<CustomTreePackInfo>;
  onResetTrees: () => void;
  customBuildingPack: CustomBuildingPackInfo | null;
  onImportBuildingGlb: (file: File) => Promise<CustomBuildingPackInfo>;
  onResetBuildings: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onOpenAudioMixer?: () => void;
  onUpdatePlayerName: (name: string) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsModal({
  save,
  customTreePack,
  onImportTreeGlb,
  onResetTrees,
  customBuildingPack,
  onImportBuildingGlb,
  onResetBuildings,
  onToggleMute,
  onChangeVolume,
  onOpenAudioMixer,
  onUpdatePlayerName,
  onResetProgress,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [loadingTree, setLoadingTree] = useState(false);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [loadingBuilding, setLoadingBuilding] = useState(false);
  const [buildingError, setBuildingError] = useState<string | null>(null);
  const treeFileInputRef = useRef<HTMLInputElement>(null);
  const buildingFileInputRef = useRef<HTMLInputElement>(null);

  const handleTreeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setTreeError(null);
    setLoadingTree(true);
    try {
      await onImportTreeGlb(file);
    } catch (err) {
      setTreeError(
        err instanceof Error ? err.message : 'Could not parse the selected .GLB / .GLTF file.'
      );
    } finally {
      setLoadingTree(false);
    }
  };

  const handleBuildingFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBuildingError(null);
    setLoadingBuilding(true);
    try {
      await onImportBuildingGlb(file);
    } catch (err) {
      setBuildingError(
        err instanceof Error ? err.message : 'Could not parse the selected .GLB / .GLTF file.'
      );
    } finally {
      setLoadingBuilding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/75 p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1018] p-5 text-white">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h2 className="font-display italic text-xl font-bold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Guest Account Profile Card */}
          <div className="rounded-xl border border-cyan-400/30 bg-cyan-950/20 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <UserRound className="h-3.5 w-3.5" />
                Guest Account
              </span>
              <span className="rounded-md border border-cyan-400/35 bg-zinc-950/80 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                {save.playerId}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="settings-guest-name" className="text-[11px] font-medium text-zinc-400 shrink-0">
                Display Name
              </label>
              <input
                id="settings-guest-name"
                type="text"
                maxLength={16}
                value={save.playerName}
                onChange={(e) => onUpdatePlayerName(e.target.value)}
                placeholder="Racer name"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-900 px-4 py-3 space-y-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="flex w-full items-center justify-between text-sm cursor-pointer"
            >
              <span className="font-medium">Sound effects &amp; engine audio</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                {save.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {save.muted ? 'Off' : 'On'}
              </span>
            </button>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-medium text-zinc-400 shrink-0">Volume</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={save.muted ? 0 : Math.round(save.volume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                aria-label="Master volume"
                className="h-1.5 flex-1 cursor-pointer accent-amber-400"
              />
              <span className="w-9 text-right text-xs font-semibold text-amber-300 tabular-nums">
                {save.muted ? '0%' : `${Math.round(save.volume * 100)}%`}
              </span>
            </div>
            {onOpenAudioMixer && (
              <button
                type="button"
                onClick={onOpenAudioMixer}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-500/12 px-3 py-2 text-xs font-bold uppercase tracking-wider text-cyan-200 transition-all hover:bg-cyan-500/22 active:scale-95 cursor-pointer"
              >
                <AudioMixerIcon className="h-4 w-4" />
                Open Audio Mixer
              </button>
            )}
          </div>

          {/* Optional Runtime Custom Tree & Building .GLB Pack Importers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
                  <Trees className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>Tree .GLB</span>
                </div>
                {customTreePack && (
                  <button
                    type="button"
                    onClick={() => {
                      setTreeError(null);
                      onResetTrees();
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Reset
                  </button>
                )}
              </div>

              <input
                ref={treeFileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleTreeFileChange}
                className="sr-only"
                aria-label="Load custom tree GLB or GLTF file"
              />

              <button
                type="button"
                disabled={loadingTree}
                onClick={() => treeFileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/18 px-2.5 py-2 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/28 disabled:opacity-60 cursor-pointer"
              >
                {loadingTree ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading…
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    Load Tree .GLB
                  </>
                )}
              </button>

              {customTreePack ? (
                <div className="text-[10px] leading-snug text-emerald-300/90 tabular-nums">
                  <span className="font-semibold text-white break-all">{customTreePack.fileName}</span>{' '}
                  ({customTreePack.variantCount} · {customTreePack.instanceCount})
                </div>
              ) : (
                <div className="text-[10px] leading-snug text-zinc-400">
                  Built-in Pine, Oak &amp; Palm forest active.
                </div>
              )}

              {treeError && (
                <div className="rounded border border-red-500/35 bg-red-950/50 px-2 py-1 text-[10px] text-red-200">
                  {treeError}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-sky-500/25 bg-sky-950/25 p-3 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-200">
                  <Building2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span>Building .GLB</span>
                </div>
                {customBuildingPack && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuildingError(null);
                      onResetBuildings();
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Reset
                  </button>
                )}
              </div>

              <input
                ref={buildingFileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleBuildingFileChange}
                className="sr-only"
                aria-label="Load custom building GLB or GLTF file"
              />

              <button
                type="button"
                disabled={loadingBuilding}
                onClick={() => buildingFileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/18 px-2.5 py-2 text-[11px] font-bold text-sky-100 hover:bg-sky-500/28 disabled:opacity-60 cursor-pointer"
              >
                {loadingBuilding ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading…
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    Load Building .GLB
                  </>
                )}
              </button>

              {customBuildingPack ? (
                <div className="text-[10px] leading-snug text-sky-300/90 tabular-nums">
                  <span className="font-semibold text-white break-all">{customBuildingPack.fileName}</span>{' '}
                  ({customBuildingPack.variantCount} · {customBuildingPack.instanceCount})
                </div>
              ) : (
                <div className="text-[10px] leading-snug text-zinc-400">
                  Built-in Glass, Hotel &amp; Apt skyline active.
                </div>
              )}

              {buildingError && (
                <div className="rounded border border-red-500/35 bg-red-950/50 px-2 py-1 text-[10px] text-red-200">
                  {buildingError}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-300 space-y-1">
            <div className="font-semibold text-white">Controls</div>
            <div>W / A / S / D or Arrow keys to drive</div>
            <div>Hold S while turning to drift & charge nitro</div>
            <div>Space or Shift for nitro boost · C to switch camera</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-400 tabular-nums">
            Level {save.level} · Nitro Lv.{save.nitroLevel} · {save.wins} {save.wins === 1 ? 'win' : 'wins'} ·{' '}
            {save.vipPass ? 'VIP active' : 'Guest Profile'}
          </div>

          <a
            href="/standalone/index.html"
            download="sports-car-rasing-simulator.html"
            className="flex w-full items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/12 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
          >
            Download single-file index.html
          </a>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              Reset / New Guest Account
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  onClose();
                }}
                className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                Confirm New Guest
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
