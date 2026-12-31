import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';

/**
 * Central Google AdMob configuration.
 *
 * AndroidManifest.xml metadata entry (injected during APK build via CI):
 *   <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"
 *              android:value="ca-app-pub-4065097952336609~2530977604" />
 */
export const AD_CONFIG = {
  appId: 'ca-app-pub-4065097952336609~2530977604',
  publisherId: 'ca-app-pub-4065097952336609',
  bannerAdUnitId: 'ca-app-pub-4065097952336609/3659750118', // Persistent bottom banner
  normalAdUnitId: 'ca-app-pub-4065097952336609/3659750118', // Interstitial / Banner
  rewardedAdUnitId: 'ca-app-pub-4065097952336609/9615260707', // Watch Ad & Earn 500 Coins
  rewardCoins: 500,
  isTesting: false, // Set to true during development testing; keep false for production APK builds
} as const;

const RETRY_BASE_MS = 8_000;
const RETRY_MAX_MS = 60_000;

let initialized = false;
let initPromise: Promise<void> | null = null;

let interstitialReady = false;
let interstitialLoading = false;
let interstitialRetryCount = 0;
let interstitialRetryTimer: number | null = null;

let rewardedReady = false;
let rewardedLoading = false;
let rewardedRetryCount = 0;
let rewardedRetryTimer: number | null = null;
let lastRewardedError: string | null = null;

export interface RewardedAdOutcome {
  rewarded: boolean;
  error?: string;
}

function formatAdErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('no fill') || lower.includes('code 3') || lower.includes('error 3')) {
    return 'No ad available right now (new AdMob account review or no fill). Please try again shortly.';
  }
  if (lower.includes('network') || lower.includes('offline') || lower.includes('connection')) {
    return 'Ad failed to load. Please check your internet connection.';
  }
  if (raw.trim().length > 0) {
    return `Ad unavailable: ${raw.slice(0, 90)}`;
  }
  return 'Ad is still loading or unavailable right now. Please try again in a moment.';
}

let bannerVisible = false;

export function isNativeAdMobAvailable(): boolean {
  return isNative();
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function scheduleInterstitialRetry(): void {
  if (typeof window === 'undefined' || interstitialRetryTimer !== null) return;
  const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(1.6, interstitialRetryCount));
  interstitialRetryCount += 1;
  interstitialRetryTimer = window.setTimeout(() => {
    interstitialRetryTimer = null;
    void preloadNormalAd();
  }, delay);
}

function scheduleRewardedRetry(): void {
  if (typeof window === 'undefined' || rewardedRetryTimer !== null) return;
  const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(1.6, rewardedRetryCount));
  rewardedRetryCount += 1;
  rewardedRetryTimer = window.setTimeout(() => {
    rewardedRetryTimer = null;
    void preloadRewardedAd();
  }, delay);
}

/**
 * Initializes AdMob once on app launch and preloads both the normal interstitial
 * and rewarded video ads. Safe no-op in regular web browsers.
 */
export async function initAds(): Promise<void> {
  if (!isNative()) return;
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await AdMob.initialize({
        initializeForTesting: AD_CONFIG.isTesting,
      });
      initialized = true;
      void preloadNormalAd();
      void preloadRewardedAd();
    } catch (err) {
      console.warn('[AdMob] initialize failed (will retry lazily):', err);
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Preloads the normal interstitial ad (`ca-app-pub-4065097952336609/3659750118`).
 */
export async function preloadNormalAd(): Promise<boolean> {
  if (!isNative()) return false;
  if (interstitialReady) return true;
  if (interstitialLoading) return false;

  if (!initialized) {
    await initAds();
    if (!initialized) {
      scheduleInterstitialRetry();
      return false;
    }
  }

  interstitialLoading = true;
  try {
    await AdMob.prepareInterstitial({
      adId: AD_CONFIG.normalAdUnitId,
      isTesting: AD_CONFIG.isTesting,
    });
    interstitialReady = true;
    interstitialRetryCount = 0;
    return true;
  } catch (err) {
    interstitialReady = false;
    console.warn('[AdMob] normal ad preload failed:', err);
    scheduleInterstitialRetry();
    return false;
  } finally {
    interstitialLoading = false;
  }
}

/**
 * Preloads the rewarded video ad (`ca-app-pub-4065097952336609/9615260707`).
 */
export async function preloadRewardedAd(): Promise<boolean> {
  if (!isNative()) return false;
  if (rewardedReady) return true;
  if (rewardedLoading) return false;

  if (!initialized) {
    await initAds();
    if (!initialized) {
      scheduleRewardedRetry();
      return false;
    }
  }

  rewardedLoading = true;
  try {
    await AdMob.prepareRewardVideoAd({
      adId: AD_CONFIG.rewardedAdUnitId,
      isTesting: AD_CONFIG.isTesting,
    });
    rewardedReady = true;
    rewardedRetryCount = 0;
    lastRewardedError = null;
    return true;
  } catch (err) {
    rewardedReady = false;
    lastRewardedError = formatAdErrorMessage(err);
    console.warn('[AdMob] rewarded ad preload failed:', err);
    scheduleRewardedRetry();
    return false;
  } finally {
    rewardedLoading = false;
  }
}

/**
 * Shows the normal interstitial ad at natural breakpoints (race end, game over, returning to menu/garage).
 * Never throws or blocks UI if offline or not ready.
 */
export async function showNormalAd(): Promise<boolean> {
  if (!isNative()) return false;

  if (!interstitialReady) {
    const loaded = await preloadNormalAd();
    if (!loaded) return false;
  }

  const handles: PluginListenerHandle[] = [];
  const cleanup = () => {
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
    handles.length = 0;
  };

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (shown: boolean) => {
      if (settled) return;
      settled = true;
      interstitialReady = false;
      cleanup();
      void preloadNormalAd();
      resolve(shown);
    };

    const run = async () => {
      try {
        handles.push(
          await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => finish(true)),
          await AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => finish(false))
        );
        await AdMob.showInterstitial();
      } catch (err) {
        console.warn('[AdMob] showNormalAd failed:', err);
        finish(false);
      }
    };
    void run();
  });
}

/**
 * Persistent bottom banner ad using the hardcoded AdMob Banner Ad Unit ID.
 */
export async function showMenuBanner(): Promise<void> {
  if (!isNative() || bannerVisible) return;
  try {
    await initAds();
    await AdMob.showBanner({
      adId: AD_CONFIG.bannerAdUnitId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      isTesting: AD_CONFIG.isTesting,
    });
    bannerVisible = true;
  } catch (err) {
    bannerVisible = false;
    console.warn('[AdMob] showMenuBanner failed:', err);
  }
}

export async function hideMenuBanner(): Promise<void> {
  if (!isNative()) return;
  try {
    await AdMob.hideBanner();
  } catch {
    // Ignore when no banner is currently active
  } finally {
    bannerVisible = false;
  }
}

/**
 * Shows the preloaded rewarded video ad (`ca-app-pub-4065097952336609/9615260707`).
 * Resolves to `true` only after the player completes the ad and triggers `RewardAdPluginEvents.Rewarded`.
 * In normal web browsers, resolves cleanly with a short simulation so the game stays testable.
 */
export async function showRewardedAdDetailed(
  onReward?: (coins: number) => void
): Promise<RewardedAdOutcome> {
  if (!isNative()) {
    await new Promise((resolve) => window.setTimeout(resolve, 350));
    onReward?.(AD_CONFIG.rewardCoins);
    return { rewarded: true };
  }

  if (!rewardedReady) {
    const loaded = await preloadRewardedAd();
    if (!loaded) {
      return {
        rewarded: false,
        error: lastRewardedError || 'Ad unavailable right now (no fill or account under review).',
      };
    }
  }

  const handles: PluginListenerHandle[] = [];
  const cleanup = () => {
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
    handles.length = 0;
  };

  return new Promise<RewardedAdOutcome>((resolve) => {
    let earned = false;
    let settled = false;
    let showError: string | undefined;

    const finish = () => {
      if (settled) return;
      settled = true;
      rewardedReady = false;
      cleanup();
      void preloadRewardedAd();
      resolve(earned ? { rewarded: true } : { rewarded: false, error: showError });
    };

    const run = async () => {
      try {
        handles.push(
          await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
            if (!earned) {
              earned = true;
              onReward?.(AD_CONFIG.rewardCoins);
            }
          }),
          await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => finish()),
          await AdMob.addListener(RewardAdPluginEvents.FailedToShow, (err) => {
            showError = formatAdErrorMessage(err);
            finish();
          })
        );
        await AdMob.showRewardVideoAd();
      } catch (err) {
        showError = formatAdErrorMessage(err);
        console.warn('[AdMob] showRewardedAd failed:', err);
        finish();
      }
    };
    void run();
  });
}

export async function showRewardedAd(
  onReward?: (coins: number) => void
): Promise<boolean> {
  const outcome = await showRewardedAdDetailed(onReward);
  return outcome.rewarded;
}
