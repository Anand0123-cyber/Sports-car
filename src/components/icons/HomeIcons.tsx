import { DriverId } from '../../game/types';

interface IconProps {
  className?: string;
}

/** Crisp inline vector racing shield + twin aerodynamic wing emblem for Apex Run */
export function ApexEmblemIcon({ className = 'h-7 w-7' }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="apexShieldBg" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="55%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id="apexWing" x1="8" y1="8" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      {/* Outer angular racing shield */}
      <path
        d="M16 2.2L27.2 6.8V16.1C27.2 22.3 22.4 27.1 16 29.8C9.6 27.1 4.8 22.3 4.8 16.1V6.8L16 2.2Z"
        fill="url(#apexShieldBg)"
        stroke="#fca5a5"
        strokeWidth="1.4"
        strokeOpacity="0.85"
        strokeLinejoin="round"
      />
      {/* Inner dark carbon inset */}
      <path
        d="M16 4.8L24.6 8.3V15.9C24.6 20.6 20.9 24.4 16 26.7C11.1 24.4 7.4 20.6 7.4 15.9V8.3L16 4.8Z"
        fill="#0b0f18"
        fillOpacity="0.82"
      />
      {/* Aerodynamic wing chevrons forming an apex "A" */}
      <path
        d="M16 8.5L22.2 20.8H18.9L16 14.5L13.1 20.8H9.8L16 8.5Z"
        fill="url(#apexWing)"
      />
      {/* Twin speed slash crossbar */}
      <path
        d="M11.6 18.2H20.4L19.4 20.1H12.6L11.6 18.2Z"
        fill="#f8fafc"
      />
    </svg>
  );
}

/** Custom sleek sports car silhouette SVG for the Garage collection card */
export function GarageCarIcon({ className = 'h-12 w-24' }: IconProps) {
  return (
    <svg viewBox="0 0 112 46" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="garageBody" x1="10" y1="12" x2="102" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="48%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="garageGlass" x1="36" y1="12" x2="74" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="garageAccent" x1="14" y1="36" x2="98" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Ground reflection line */}
      <path d="M10 38.5H102" stroke="url(#garageAccent)" strokeWidth="2" strokeLinecap="round" />
      {/* Rear wing */}
      <path d="M13 18.5L21 17.5L22.5 21.5H16.5L13 18.5Z" fill="#cbd5e1" />
      {/* Main supercar body silhouette */}
      <path
        d="M11 31.2L13.5 23.8C14.3 21.8 16.2 20.6 18.4 20.6H27.8L41.5 11.8C43.6 10.5 46.1 9.8 48.6 9.8H65.8C68.6 9.8 71.3 10.8 73.4 12.6L83.2 20.2L97.4 23.2C99.7 23.7 101.4 25.6 101.6 27.9L101.9 31.5C102 32.6 101.1 33.5 100 33.5H13.2C11.9 33.5 10.6 32.5 11 31.2Z"
        fill="url(#garageBody)"
        stroke="#f8fafc"
        strokeWidth="1.2"
        strokeOpacity="0.6"
        strokeLinejoin="round"
      />
      {/* Cockpit canopy glass */}
      <path
        d="M36 20.2L44.2 13.8C45.7 12.7 47.5 12.1 49.4 12.1H64.5C66.6 12.1 68.7 12.8 70.3 14.2L77.5 20.2H36Z"
        fill="url(#garageGlass)"
      />
      {/* Headlight blade */}
      <path d="M90.5 24.4L99.5 26.2" stroke="#fef08a" strokeWidth="2.1" strokeLinecap="round" />
      {/* Taillight glow */}
      <path d="M12.2 24.2H18.5" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
      {/* Side intake crease */}
      <path d="M44 26.8H69L63 29.8H41.5L44 26.8Z" fill="#0f172a" fillOpacity="0.65" />
      {/* Rear wheel */}
      <circle cx="29.5" cy="33.2" r="7.2" fill="#0b0f18" stroke="#e2e8f0" strokeWidth="1.6" />
      <circle cx="29.5" cy="33.2" r="3.4" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
      {/* Front wheel */}
      <circle cx="83.5" cy="33.2" r="7.2" fill="#0b0f18" stroke="#e2e8f0" strokeWidth="1.6" />
      <circle cx="83.5" cy="33.2" r="3.4" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
    </svg>
  );
}

interface HelmetAvatarProps {
  driverId: DriverId;
  shellColor: string;
  accentColor: string;
  visorColor: string;
  className?: string;
}

/** Unique stylized racing helmet SVG avatar tailored to each of the 6 drivers */
export function DriverHelmetAvatar({
  driverId,
  shellColor,
  accentColor,
  visorColor,
  className = 'h-9 w-9',
}: HelmetAvatarProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      {/* Subtle circular backing */}
      <circle cx="18" cy="18" r="16.5" fill="#0b1019" stroke={accentColor} strokeWidth="1.4" strokeOpacity="0.65" />

      {/* Outer helmet shell */}
      <path
        d="M8.8 19.6C8.8 12.7 13.1 8.4 19.2 8.4C24.2 8.4 27.6 11.4 27.8 16.5C27.9 18.8 27.4 21.8 26.4 24C25.9 25.1 24.8 25.8 23.6 25.8H14.5C11.3 25.8 8.8 23.1 8.8 19.6Z"
        fill={shellColor}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.1"
      />

      {/* Driver-specific livery stripes & aero details */}
      {driverId === 'pro_racer' && (
        <>
          <path d="M13 9.7L22.5 11.2L20.8 13.4L11.2 12.2" fill={accentColor} />
          <path d="M10.2 22.8H24.6" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {driverId === 'street_driver' && (
        <>
          <path d="M9.6 14.5L19 9.5L26.5 12.6" stroke={accentColor} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M9.8 21.6L16.2 23.8H23" stroke={accentColor} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
      {driverId === 'stunt_specialist' && (
        <>
          <path d="M15.2 8.8L25.6 10.6L26.4 13.4L13.5 11.2Z" fill={accentColor} />
          <path d="M9.2 17.5L15.4 21.5" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {driverId === 'street_phantom' && (
        <>
          <path d="M9.8 14.8L17.4 10.6L25 10.8" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8.8 18.2L6.8 16.5L10.4 12.8" fill={accentColor} />
          <path d="M11.6 23.4L18 22L24.5 23.4" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {driverId === 'turbo_ace' && (
        <>
          <path d="M12.5 10.6L21.5 8.8L25.2 12.2L14 13.6Z" fill={accentColor} />
          <path d="M9.8 20.6L15 24.4H22.2" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {driverId === 'track_champion' && (
        <>
          <path d="M14.5 8.5L19.5 8.5L23.5 13.2L17 13.2Z" fill={accentColor} />
          <circle cx="13.2" cy="21.5" r="1.6" fill={accentColor} />
          <path d="M16.2 22.8H24" stroke={accentColor} strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}

      {/* Visor shield */}
      <path
        d="M17.2 14.8H26.9C27.5 14.8 27.9 15.3 27.8 15.9L27.2 19.6C27.1 20.2 26.6 20.6 26 20.6H17.8C16.2 20.6 15.2 19.3 15.4 17.7L15.6 16.4C15.7 15.5 16.4 14.8 17.2 14.8Z"
        fill={visorColor}
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="0.9"
      />
      {/* Specular visor glare */}
      <path d="M18.4 16.2L22.6 16.2" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />

      {/* Chin vent */}
      <path d="M19.8 23H24.2" stroke="rgba(15,23,42,0.75)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
