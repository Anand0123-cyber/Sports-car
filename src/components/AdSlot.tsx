import { useEffect } from 'react';
import { AD_CONFIG, hideMenuBanner, isNativeAdMobAvailable, showMenuBanner } from '../utils/AdManager';

export const ADMOB_BANNER_HEIGHT_PX = 52;

interface AdSlotProps {
  adFree?: boolean;
  placement?: 'persistent' | 'menu' | 'results' | 'gameplay';
  className?: string;
}

/**
 * Persistent Google AdMob bottom banner.
 * - On native Android/Capacitor: displays the live AdMob adaptive banner using
 *   AD_CONFIG.bannerAdUnitId (ca-app-pub-4065097952336609/3659750118).
 * - On web browser preview: displays a slim, matching 52px AdMob banner preview
 *   so bottom layout spacing can be verified immediately with zero env vars.
 */
export function AdSlot({ adFree = false, placement = 'persistent', className = '' }: AdSlotProps) {
  const isNative = isNativeAdMobAvailable();

  useEffect(() => {
    if (!isNative) return;
    if (adFree) {
      void hideMenuBanner();
      return;
    }
    void showMenuBanner();
    return () => {
      void hideMenuBanner();
    };
  }, [adFree, isNative]);

  if (adFree) return null;

  // Native Android reserves the bottom 52px footprint for the real AdMob overlay.
  if (isNative) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[52px] bg-[#090d12]/90 ${className}`}
      />
    );
  }

  return (
    <div
      role="complementary"
      aria-label="Google AdMob Banner"
      data-placement={placement}
      className={`fixed inset-x-0 bottom-0 z-30 flex h-[52px] items-center justify-center border-t border-white/12 bg-[#0a0e16]/96 px-4 backdrop-blur-md ${className}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex w-full max-w-[728px] items-center justify-between gap-3 rounded-lg border border-white/10 bg-zinc-900/90 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-zinc-950 shrink-0">
            Ad
          </span>
          <span className="truncate font-medium text-zinc-200">
            Google AdMob Banner · Sports Car Simulater
          </span>
        </div>
        <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 whitespace-nowrap shrink-0">
          {AD_CONFIG.bannerAdUnitId}
        </span>
      </div>
    </div>
  );
}
