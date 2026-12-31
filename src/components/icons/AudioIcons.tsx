interface IconProps {
  className?: string;
}

/** Crisp custom SVG speaker/mute quick-toggle icon for HUD & mixer */
export function SpeakerQuickIcon({
  muted = false,
  low = false,
  className = 'h-4 w-4',
}: IconProps & { muted?: boolean; low?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 9.5H7.8L12.8 5.2V18.8L7.8 14.5H4C3.4 14.5 3 14.1 3 13.5V10.5C3 9.9 3.4 9.5 4 9.5Z"
        fill="currentColor"
        fillOpacity={muted ? '0.1' : '0.22'}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16.2 9.4L21 14.6M21 9.4L16.2 14.6"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M16 9.3C17.2 10.7 17.2 13.3 16 14.7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {!low && (
            <path
              d="M18.8 6.8C21.2 9.6 21.2 14.4 18.8 17.2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
}

/** Motorsport audio mixer sliders icon */
export function AudioMixerIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 4V20M12 4V20M19 4V20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.55" />
      <circle cx="5" cy="9" r="2.2" fill="#090d16" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="14.5" r="2.2" fill="#090d16" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="19" cy="7.5" r="2.2" fill="#090d16" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

/** Tachometer / engine wave icon for Engine & Car SFX channel */
export function EngineSfxIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.2 16.8A8.5 8.5 0 1 1 19.8 16.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <path
        d="M12 14.5L16.4 9.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="12" cy="14.5" r="1.8" fill="currentColor" />
      <path d="M8.5 18.5H15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.5" />
    </svg>
  );
}

/** Dual wave + chat icon for UI & Voice Chat Balance channel */
export function VoiceUiIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 6.2C4 5 5 4 6.2 4H17.8C19 4 20 5 20 6.2V14.2C20 15.4 19 16.4 17.8 16.4H10L5.8 19.8V16.4H6.2C5 16.4 4 15.4 4 14.2V6.2Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M9 10.2V10.2M12 8.2V12.2M15 9.4V11"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
