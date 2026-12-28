import { useEffect, useRef } from 'react';

interface AdSlotProps {
  slotId?: string;
  placement: 'menu' | 'results';
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const ADSENSE_CLIENT_ID = import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined;

export function AdSlot({ slotId, placement, className = '' }: AdSlotProps) {
  const insRef = useRef<HTMLModElement | null>(null);
  const configured = Boolean(ADSENSE_CLIENT_ID && slotId);

  useEffect(() => {
    if (!configured || !ADSENSE_CLIENT_ID) return;

    const existing = document.querySelector<HTMLScriptElement>('script[data-adsense-sdk="true"]');
    if (!existing) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        ADSENSE_CLIENT_ID
      )}`;
      script.crossOrigin = 'anonymous';
      script.dataset.adsenseSdk = 'true';
      document.head.appendChild(script);
    }

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore ad blocker or duplicate push errors
    }
  }, [configured, slotId]);

  if (configured) {
    return (
      <div
        className={`w-full flex justify-center overflow-hidden rounded-lg border border-white/10 bg-zinc-950/80 ${className}`}
        aria-label="Advertisement"
      >
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          style={{ display: 'block', minHeight: placement === 'results' ? '64px' : '48px' }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slotId}
          data-ad-format="horizontal"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  return (
    <div
      className={`w-full flex items-center justify-between gap-4 px-3.5 py-2 rounded-lg border border-dashed border-white/15 bg-zinc-950/70 text-xs text-zinc-400 ${className}`}
      aria-label="Ad placement area"
    >
      <span className="truncate">
        Ad placement · Ready for Google AdSense
      </span>
      <span className="text-zinc-500 whitespace-nowrap shrink-0">
        {placement === 'results' ? '728 × 90' : 'Banner'}
      </span>
    </div>
  );
}
