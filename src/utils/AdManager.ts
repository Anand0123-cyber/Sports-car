import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';

// 1. PASTE YOUR AD UNIT IDs HERE:
const BANNER_AD_UNIT_ID = 'ca-app-pub-4065097952336609/3659750118';
const REWARDED_AD_UNIT_ID = 'ca-app-pub-4065097952336609/9615260707';

const IS_TESTING = true; // Keep true until your app is live on Google Play

export const initAds = async () => {
  if (!Capacitor.isNativePlatform()) return;
  await AdMob.initialize({ initializeForTesting: IS_TESTING });
};

export const showMenuBanner = async () => {
  if (!Capacitor.isNativePlatform()) return;
  await AdMob.showBanner({
    adId: BANNER_AD_UNIT_ID,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    isTesting: IS_TESTING,
  });
};

export const hideMenuBanner = async () => {
  if (!Capacitor.isNativePlatform()) return;
  await AdMob.hideBanner();
};

export const showRewardedAd = async (onReward: (coins: number) => void) => {
  if (!Capacitor.isNativePlatform()) {
    onReward(500);
    return;
  }
  const listener = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
    onReward(500);
    listener.remove();
  });
  await AdMob.prepareRewardVideoAd({
    adId: REWARDED_AD_UNIT_ID,
    isTesting: IS_TESTING,
  });
  await AdMob.showRewardVideoAd();
};
