interface IconProps {
  className?: string;
}

/** Two sleek racing car silhouettes with a live network link arc */
export function MultiplayerModeIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Network speed link arc */}
      <path
        d="M8 7.5C11.5 4.8 16.5 4.8 20 7.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <circle cx="14" cy="5.5" r="1.4" fill="currentColor" />
      {/* Rear left racing car */}
      <path
        d="M3.5 18.5L5.2 13.5C5.5 12.6 6.3 12 7.3 12H11.2C12 12 12.7 12.5 13 13.2L14 16H14.5V19.2C14.5 19.6 14.2 20 13.7 20H4.3C3.8 20 3.5 19.6 3.5 19.2V18.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      {/* Lead right racing car */}
      <path
        d="M12.5 21L14.4 15.2C14.7 14.3 15.6 13.6 16.6 13.6H21.2C22.1 13.6 22.9 14.1 23.3 15L24.5 18.1V21.7C24.5 22.2 24.1 22.6 23.6 22.6H13.4C12.9 22.6 12.5 22.2 12.5 21.7V21Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.22"
      />
      {/* Wheels */}
      <circle cx="6.8" cy="20.4" r="1.5" fill="#090d16" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16.2" cy="22.8" r="1.7" fill="#090d16" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="21.6" cy="22.8" r="1.7" fill="#090d16" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Plus inside a hexagonal racing shield */
export function CreateRoomIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.4L20.3 7.2V16.8L12 21.6L3.7 16.8V7.2L12 2.4Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M12 8.2V15.8M8.2 12H15.8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Racing arrow entering a lobby gate bracket */
export function JoinRoomIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M13.5 4.2H18.2C19.2 4.2 20 5 20 6V18C20 19 19.2 19.8 18.2 19.8H13.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.8 12H14.2M14.2 12L10.3 8.1M14.2 12L10.3 15.9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Overlapping clipboard cards with crisp green checkmark state */
export function CopyCodeIcon({
  copied = false,
  className = 'h-4 w-4',
}: IconProps & { copied?: boolean }) {
  if (copied) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <rect
          x="4"
          y="4"
          width="16"
          height="16"
          rx="4"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M8.2 12.4L10.8 15L16 9.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="8.5"
        y="8.5"
        width="11"
        height="12"
        rx="2.4"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M15.5 8.5V6.2C15.5 4.9 14.5 4 13.2 4H6.8C5.5 4 4.5 4.9 4.5 6.2V14.2C4.5 15.5 5.5 16.5 6.8 16.5H8.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Sleek studio condenser microphone with animated emerald soundwave rings */
export function MicActiveIcon({
  speaking = false,
  className = 'h-4 w-4',
}: IconProps & { speaking?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {speaking && (
        <>
          <path
            d="M4.2 8.2C3 10.6 3 13.4 4.2 15.8M19.8 8.2C21 10.6 21 13.4 19.8 15.8"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            className="animate-mp-wave"
          />
          <path
            d="M6.6 9.8C5.9 11.2 5.9 12.8 6.6 14.2M17.4 9.8C18.1 11.2 18.1 12.8 17.4 14.2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
        </>
      )}
      <rect
        x="9"
        y="3.5"
        width="6"
        height="10.2"
        rx="3"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M6.8 11.8C6.8 14.7 9.1 17 12 17C14.9 17 17.2 14.7 17.2 11.8M12 17V20.5M9.2 20.5H14.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Studio microphone with sharp diagonal slash */
export function MicMutedIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="9"
        y="3.5"
        width="6"
        height="10.2"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeOpacity="0.72"
      />
      <path
        d="M6.8 11.8C6.8 14.7 9.1 17 12 17C13.6 17 15 16.3 15.9 15.2M12 17V20.5M9.2 20.5H14.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeOpacity="0.72"
      />
      <path
        d="M4.2 4.2L19.8 19.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Angular metallic gold motorsport crown badge */
export function HostCrownIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.2 17.8L2.2 7.5L7.6 11.8L12 5L16.4 11.8L21.8 7.5L20.8 17.8C20.7 18.6 20 19.2 19.2 19.2H4.8C4 19.2 3.3 18.6 3.2 17.8Z"
        fill="currentColor"
        fillOpacity="0.28"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M5.5 16H18.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Crisp exit-gate leave room icon */
export function LeaveRoomIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M10.5 4.2H6C5 4.2 4.2 5 4.2 6V18C4.2 19 5 19.8 6 19.8H10.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.5 12H20M20 12L16.2 8.2M20 12L16.2 15.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Checkered racing flag / illuminated LED badge icon */
export function ReadyFlagIcon({
  ready = true,
  className = 'h-3.5 w-3.5',
}: IconProps & { ready?: boolean }) {
  if (!ready) {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <circle cx="10" cy="10" r="6.8" stroke="currentColor" strokeWidth="1.7" strokeOpacity="0.8" />
        <path
          d="M10 6.5V10.2L12.6 11.7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M4.2 3.2V17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M4.8 4H15.8L14.2 7.5L15.8 11H4.8V4Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <rect x="4.8" y="4" width="3.5" height="3.5" fill="currentColor" />
      <rect x="11.2" y="4" width="3.3" height="3.5" fill="currentColor" />
      <rect x="8.1" y="7.5" width="3.3" height="3.5" fill="currentColor" />
    </svg>
  );
}

/** Speaker output toggle for individual player cards */
export function SpeakerWaveIcon({
  muted = false,
  className = 'h-4 w-4',
}: IconProps & { muted?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 9.5H8.5L13.5 5.2V18.8L8.5 14.5H4.5C3.9 14.5 3.5 14.1 3.5 13.5V10.5C3.5 9.9 3.9 9.5 4.5 9.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.16"
      />
      {muted ? (
        <path
          d="M16.5 9.5L21 14.5M21 9.5L16.5 14.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M16.5 9.2C17.6 10.7 17.6 13.3 16.5 14.8M19.2 6.8C21.3 9.7 21.3 14.3 19.2 17.2"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/** Speaking audio equalizer bars */
export function SpeakingBars({ active, className = '' }: { active: boolean; className?: string }) {
  return (
    <span className={`inline-flex h-3.5 items-end gap-[2px] ${className}`} aria-hidden="true">
      <span
        className={`w-[2.5px] origin-bottom rounded-full transition-transform duration-150 ${
          active ? 'h-3.5 bg-emerald-300 scale-y-100' : 'h-3.5 bg-current opacity-40 scale-y-[0.3]'
        }`}
      />
      <span
        className={`w-[2.5px] origin-bottom rounded-full transition-transform duration-100 ${
          active ? 'h-3.5 bg-emerald-200 scale-y-75' : 'h-3.5 bg-current opacity-40 scale-y-[0.5]'
        }`}
      />
      <span
        className={`w-[2.5px] origin-bottom rounded-full transition-transform duration-150 ${
          active ? 'h-3.5 bg-emerald-300 scale-y-90' : 'h-3.5 bg-current opacity-40 scale-y-[0.35]'
        }`}
      />
    </span>
  );
}
