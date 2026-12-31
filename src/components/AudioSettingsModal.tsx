import { X } from 'lucide-react';
import {
  AudioMixerIcon,
  EngineSfxIcon,
  SpeakerQuickIcon,
  VoiceUiIcon,
} from './icons/AudioIcons';
import { audioManager } from '../utils/AudioManager.js';

interface AudioSettingsModalProps {
  masterVolume: number;
  masterMuted: boolean;
  engineVolume: number;
  engineMuted: boolean;
  uiVoiceVolume: number;
  uiVoiceMuted: boolean;
  voiceDuckingActive?: boolean;
  onChangeMasterVolume: (value: number) => void;
  onToggleMasterMute: () => void;
  onChangeEngineVolume: (value: number) => void;
  onToggleEngineMute: () => void;
  onChangeUiVoiceVolume: (value: number) => void;
  onToggleUiVoiceMute: () => void;
  onClose: () => void;
}

interface MixerRowProps {
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  value: number;
  muted: boolean;
  accentClass: string;
  sliderAccent: string;
  badgeText?: string;
  onChange: (value: number) => void;
  onToggleMute: () => void;
  onRelease?: () => void;
}

function MixerRow({
  label,
  subtitle,
  icon,
  value,
  muted,
  accentClass,
  sliderAccent,
  badgeText,
  onChange,
  onToggleMute,
  onRelease,
}: MixerRowProps) {
  const pct = muted ? 0 : Math.round(value * 100);

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3.5 sm:p-4 backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accentClass}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-white truncate">{label}</span>
              {badgeText && (
                <span className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2 py-px text-[9px] font-extrabold uppercase tracking-wider text-emerald-200">
                  {badgeText}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 truncate">{subtitle}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onToggleMute();
            audioManager.playUiClick();
          }}
          aria-label={muted ? `Unmute ${label}` : `Mute ${label}`}
          className={`flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 cursor-pointer shrink-0 ${
            muted
              ? 'border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
              : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
          }`}
        >
          <SpeakerQuickIcon muted={muted} low={!muted && value < 0.45} className="h-4 w-4" />
          <span className="hidden sm:inline">{muted ? 'Muted' : 'On'}</span>
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          onPointerUp={onRelease}
          aria-label={label}
          className={`h-2 flex-1 cursor-pointer rounded-full ${sliderAccent}`}
        />
        <span className="w-11 text-right font-display text-sm font-extrabold text-white tabular-nums shrink-0">
          {pct}%
        </span>
      </div>
    </div>
  );
}

export function AudioSettingsModal({
  masterVolume,
  masterMuted,
  engineVolume,
  engineMuted,
  uiVoiceVolume,
  uiVoiceMuted,
  voiceDuckingActive = false,
  onChangeMasterVolume,
  onToggleMasterMute,
  onChangeEngineVolume,
  onToggleEngineMute,
  onChangeUiVoiceVolume,
  onToggleUiVoiceMute,
  onClose,
}: AudioSettingsModalProps) {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/78 backdrop-blur-sm p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          audioManager.playUiClick();
          onClose();
        }
      }}
    >
      <div className="mp-carbon-bg relative w-full max-w-md overflow-hidden rounded-[26px] border border-cyan-400/30 text-white shadow-[0_28px_90px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {/* Top metallic sheen */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-400/85 to-transparent"
        />

        <div className="p-5 sm:p-6">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.18)]">
                <AudioMixerIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display italic text-lg sm:text-xl font-extrabold uppercase tracking-wider text-white truncate">
                  Audio Mixer
                </h2>
                <p className="text-[11px] font-medium text-slate-400 truncate">
                  Real-time synthesized sound &amp; voice balance
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                audioManager.playUiClick();
                onClose();
              }}
              aria-label="Close audio mixer"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900/70 text-zinc-300 transition-all hover:bg-slate-800 hover:text-white active:scale-95 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Channel Sliders */}
          <div className="mt-4 flex flex-col gap-3">
            <MixerRow
              label="Master Volume"
              subtitle="Overall output level for all audio"
              icon={<SpeakerQuickIcon muted={masterMuted} low={!masterMuted && masterVolume < 0.45} className="h-5 w-5" />}
              value={masterVolume}
              muted={masterMuted}
              accentClass="border-amber-400/40 bg-amber-500/15 text-amber-300"
              sliderAccent="accent-amber-400"
              onChange={onChangeMasterVolume}
              onToggleMute={onToggleMasterMute}
              onRelease={() => audioManager.playUiClick()}
            />

            <MixerRow
              label="Engine & Car SFX"
              subtitle="Engine synth, gear shifts, nitro, tires & impacts"
              icon={<EngineSfxIcon className="h-5 w-5" />}
              value={engineVolume}
              muted={engineMuted}
              accentClass="border-rose-400/40 bg-rose-500/15 text-rose-300"
              sliderAccent="accent-rose-400"
              badgeText={voiceDuckingActive ? 'Auto-Ducked -30%' : undefined}
              onChange={onChangeEngineVolume}
              onToggleMute={onToggleEngineMute}
              onRelease={() => audioManager.playCountdown(false)}
            />

            <MixerRow
              label="UI & Voice Chat Balance"
              subtitle="Friends' voice chat, countdown beeps & UI cues"
              icon={<VoiceUiIcon className="h-5 w-5" />}
              value={uiVoiceVolume}
              muted={uiVoiceMuted}
              accentClass="border-cyan-400/40 bg-cyan-500/15 text-cyan-300"
              sliderAccent="accent-cyan-400"
              onChange={onChangeUiVoiceVolume}
              onToggleMute={onToggleUiVoiceMute}
              onRelease={() => audioManager.playCopySuccess()}
            />
          </div>

          {/* Auto-Duck Info Strip */}
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/30 px-3.5 py-2.5 text-[11px] text-emerald-200">
            <span className="font-semibold">
              Smart Voice Ducking automatically lowers engine audio ~30% when a friend speaks.
            </span>
          </div>

          {/* Done Button */}
          <button
            type="button"
            onClick={() => {
              audioManager.playUiClick();
              onClose();
            }}
            className="mt-4 min-h-[48px] w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-300 px-5 py-3 font-display italic text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] transition-all hover:from-cyan-300 hover:to-sky-200 active:scale-95 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
