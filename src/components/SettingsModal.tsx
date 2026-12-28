import { useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { SaveData } from '../game/types';

interface SettingsModalProps {
  save: SaveData;
  onToggleMute: () => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsModal({ save, onToggleMute, onResetProgress, onClose }: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/75 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0c1018] p-5 text-white">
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
          <button
            type="button"
            onClick={onToggleMute}
            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-zinc-900 px-4 py-3 text-sm hover:bg-zinc-800 cursor-pointer"
          >
            <span className="font-medium">Sound effects & engine audio</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              {save.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {save.muted ? 'Off' : 'On'}
            </span>
          </button>

          <div className="rounded-xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-300 space-y-1">
            <div className="font-semibold text-white">Controls</div>
            <div>W / A / S / D or Arrow keys to drive</div>
            <div>Hold S while turning to drift & charge nitro</div>
            <div>Space or Shift for nitro boost · C to switch camera</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-400 tabular-nums">
            Level {save.level} · Nitro Lv.{save.nitroLevel} · {save.wins} {save.wins === 1 ? 'win' : 'wins'} ·{' '}
            {save.vipPass ? 'VIP active' : save.adFree ? 'Ad-Free active' : 'Standard'}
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
              Reset saved progress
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
                Confirm reset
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
