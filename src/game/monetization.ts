/**
 * AdMob & Google Play Billing Bridge
 * ----------------------------------
 * Registers clean global window bridge functions so Android / Capacitor WebView wrappers
 * can plug directly into real native SDKs (AdMob Rewarded/Interstitial + Play Billing)
 * while keeping safe simulated behavior when testing in a desktop/mobile browser.
 *
 * Expected native hooks (attach inside your Android/Capacitor shell before calling):
 *  - window.AndroidBridge?.showRewardedAd?.()        -> Promise<boolean> | boolean
 *  - window.AndroidBridge?.showInterstitialAd?.()    -> Promise<boolean> | boolean
 *  - window.AndroidBridge?.purchaseProduct?.(sku)    -> Promise<boolean | PurchaseResult> | boolean
 *
 * Or Capacitor plugins:
 *  - window.Capacitor?.Plugins?.AdMob
 *  - window.Capacitor?.Plugins?.PlayBilling
 */

export interface PurchaseResult {
  success: boolean;
  sku: string;
  simulated?: boolean;
  error?: string;
}

interface NativeAdBridge {
  showRewardedAd?: () => Promise<boolean> | boolean;
  showInterstitialAd?: () => Promise<boolean> | boolean;
  purchaseProduct?: (sku: string) => Promise<boolean | PurchaseResult> | boolean | PurchaseResult;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  Plugins?: {
    AdMob?: {
      showRewardVideoAd?: () => Promise<unknown>;
      showInterstitial?: () => Promise<unknown>;
    };
    PlayBilling?: {
      purchase?: (options: { sku: string }) => Promise<{ purchased?: boolean; success?: boolean; error?: string }>;
    };
  };
}

declare global {
  interface Window {
    AndroidBridge?: NativeAdBridge;
    Capacitor?: CapacitorLike;
    showRewardedAd: () => Promise<boolean>;
    showInterstitialAd: () => Promise<boolean>;
    purchaseProduct: (sku: string) => Promise<PurchaseResult>;
  }
}

export function isNativeBillingOrAdShell(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AndroidBridge ||
      (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform())
  );
}

async function nativeOrSimulatedRewardedAd(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // 1. Direct Android WebView JavascriptInterface bridge
  if (typeof window.AndroidBridge?.showRewardedAd === 'function') {
    try {
      const result = await Promise.resolve(window.AndroidBridge.showRewardedAd());
      return Boolean(result);
    } catch (err) {
      console.error('Native AndroidBridge.showRewardedAd failed:', err);
      return false;
    }
  }

  // 2. Capacitor AdMob plugin bridge
  if (typeof window.Capacitor?.Plugins?.AdMob?.showRewardVideoAd === 'function') {
    try {
      await window.Capacitor.Plugins.AdMob.showRewardVideoAd();
      return true;
    } catch (err) {
      console.error('Capacitor AdMob.showRewardVideoAd failed:', err);
      return false;
    }
  }

  // 3. Safe browser simulation fallback
  await new Promise((resolve) => window.setTimeout(resolve, 420));
  return true;
}

async function nativeOrSimulatedInterstitialAd(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (typeof window.AndroidBridge?.showInterstitialAd === 'function') {
    try {
      const result = await Promise.resolve(window.AndroidBridge.showInterstitialAd());
      return Boolean(result);
    } catch (err) {
      console.error('Native AndroidBridge.showInterstitialAd failed:', err);
      return false;
    }
  }

  if (typeof window.Capacitor?.Plugins?.AdMob?.showInterstitial === 'function') {
    try {
      await window.Capacitor.Plugins.AdMob.showInterstitial();
      return true;
    } catch (err) {
      console.error('Capacitor AdMob.showInterstitial failed:', err);
      return false;
    }
  }

  // Safe non-blocking browser simulation fallback
  return true;
}

async function nativeOrSimulatedPurchaseProduct(sku: string): Promise<PurchaseResult> {
  if (typeof window === 'undefined') {
    return { success: false, sku, error: 'Unavailable outside browser' };
  }

  if (typeof window.AndroidBridge?.purchaseProduct === 'function') {
    try {
      const raw = await Promise.resolve(window.AndroidBridge.purchaseProduct(sku));
      if (typeof raw === 'boolean') {
        return { success: raw, sku, simulated: false };
      }
      return {
        success: Boolean(raw?.success),
        sku: raw?.sku || sku,
        simulated: false,
        error: raw?.error,
      };
    } catch (err) {
      return {
        success: false,
        sku,
        simulated: false,
        error: err instanceof Error ? err.message : 'Purchase cancelled or failed',
      };
    }
  }

  if (typeof window.Capacitor?.Plugins?.PlayBilling?.purchase === 'function') {
    try {
      const res = await window.Capacitor.Plugins.PlayBilling.purchase({ sku });
      const ok = Boolean(res?.purchased ?? res?.success);
      return { success: ok, sku, simulated: false, error: res?.error };
    } catch (err) {
      return {
        success: false,
        sku,
        simulated: false,
        error: err instanceof Error ? err.message : 'Play Billing purchase failed',
      };
    }
  }

  // Safe browser simulation fallback (no real money charged)
  await new Promise((resolve) => window.setTimeout(resolve, 260));
  return { success: true, sku, simulated: true };
}

let bridgeInitialized = false;

export function initMonetizationBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized) return;
  bridgeInitialized = true;

  // Register global window bridge functions for Android / Capacitor wrappers
  window.showRewardedAd = nativeOrSimulatedRewardedAd;
  window.showInterstitialAd = nativeOrSimulatedInterstitialAd;
  window.purchaseProduct = nativeOrSimulatedPurchaseProduct;
}

export function showRewardedAd(): Promise<boolean> {
  initMonetizationBridge();
  return window.showRewardedAd();
}

export function showInterstitialAd(): Promise<boolean> {
  initMonetizationBridge();
  return window.showInterstitialAd();
}

export function purchaseProduct(sku: string): Promise<PurchaseResult> {
  initMonetizationBridge();
  return window.purchaseProduct(sku);
}
