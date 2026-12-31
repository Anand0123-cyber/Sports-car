/**
 * Native Billing Bridge
 * ---------------------
 * Clean global bridge for optional Google Play Billing purchases in Android wrappers.
 * All ad SDKs (AdMob / AdSense) have been completely removed for clean pre-launch testing.
 */

export interface PurchaseResult {
  success: boolean;
  sku: string;
  simulated?: boolean;
  error?: string;
}

interface NativeBillingBridge {
  purchaseProduct?: (sku: string) => Promise<boolean | PurchaseResult> | boolean | PurchaseResult;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  Plugins?: {
    PlayBilling?: {
      purchase?: (options: { sku: string }) => Promise<{ purchased?: boolean; success?: boolean; error?: string }>;
    };
  };
}

declare global {
  interface Window {
    AndroidBridge?: NativeBillingBridge;
    Capacitor?: CapacitorLike;
    purchaseProduct: (sku: string) => Promise<PurchaseResult>;
  }
}

export function isNativeBillingShell(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AndroidBridge?.purchaseProduct ||
      (window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform())
  );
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

  await new Promise((resolve) => window.setTimeout(resolve, 260));
  return { success: true, sku, simulated: true };
}

let bridgeInitialized = false;

export function initMonetizationBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized) return;
  bridgeInitialized = true;
  window.purchaseProduct = nativeOrSimulatedPurchaseProduct;
}

export function purchaseProduct(sku: string): Promise<PurchaseResult> {
  initMonetizationBridge();
  return window.purchaseProduct(sku);
}
