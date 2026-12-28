import { useState } from 'react';
import { Check, Coins, Crown, Gem, ShieldCheck, Wrench, X } from 'lucide-react';
import { SaveData } from '../game/types';
import { purchaseProduct, showRewardedAd } from '../game/monetization';

export type StoreTab = 'featured' | 'diamonds' | 'credits';

export interface StoreOffer {
  id: string;
  sku?: string;
  tab: StoreTab;
  title: string;
  subtitle: string;
  badge?: string;
  priceLabel: string;
  priceCurrency?: 'usd' | 'diamonds';
  diamondCost?: number;
  grants: {
    diamonds?: number;
    credits?: number;
    wrenches?: number;
    adFree?: boolean;
    vipPass?: boolean;
    unlockAllCars?: boolean;
  };
}

const OFFERS: StoreOffer[] = [
  {
    id: 'vip_pass',
    sku: 'apex_vip_pass',
    tab: 'featured',
    title: 'VIP Pass',
    subtitle: 'Removes all ads, unlocks every supercar, doubles race credits, +500 Diamonds.',
    badge: 'Best value',
    priceLabel: '$4.99',
    priceCurrency: 'usd',
    grants: { vipPass: true, adFree: true, unlockAllCars: true, diamonds: 500, credits: 2500 },
  },
  {
    id: 'go_ad_free',
    sku: 'apex_go_ad_free',
    tab: 'featured',
    title: 'Go Ad-Free',
    subtitle: 'Permanently removes banner and post-race ad slots across the game.',
    priceLabel: '$1.99',
    priceCurrency: 'usd',
    grants: { adFree: true, diamonds: 150 },
  },
  {
    id: 'starter_bundle',
    sku: 'apex_starter_bundle',
    tab: 'featured',
    title: 'Starter Drift Bundle',
    subtitle: '1,200 Diamonds, 5,000 Credits, and 60 Wrenches to jumpstart your garage.',
    badge: 'Save 60%',
    priceLabel: '$2.99',
    priceCurrency: 'usd',
    grants: { diamonds: 1200, credits: 5000, wrenches: 60 },
  },
  {
    id: 'diamonds_1000',
    sku: 'apex_diamonds_1000',
    tab: 'diamonds',
    title: '1,000 Diamonds',
    subtitle: 'Instant premium currency top-up.',
    priceLabel: '$0.99',
    priceCurrency: 'usd',
    grants: { diamonds: 1000 },
  },
  {
    id: 'diamonds_5500',
    sku: 'apex_diamonds_5500',
    tab: 'diamonds',
    title: '5,500 Diamonds',
    subtitle: 'Includes 500 bonus Diamonds.',
    badge: '+10% bonus',
    priceLabel: '$4.99',
    priceCurrency: 'usd',
    grants: { diamonds: 5500 },
  },
  {
    id: 'diamonds_15000',
    sku: 'apex_diamonds_15000',
    tab: 'diamonds',
    title: '15,000 Diamonds',
    subtitle: 'Includes 2,500 bonus Diamonds.',
    badge: 'Popular',
    priceLabel: '$9.99',
    priceCurrency: 'usd',
    grants: { diamonds: 15000 },
  },
  {
    id: 'diamonds_50000',
    sku: 'apex_diamonds_50000',
    tab: 'diamonds',
    title: '50,000 Diamonds',
    subtitle: 'Cargo pack with 10,000 bonus Diamonds.',
    badge: 'Max pack',
    priceLabel: '$24.99',
    priceCurrency: 'usd',
    grants: { diamonds: 50000 },
  },
  {
    id: 'credits_5000',
    tab: 'credits',
    title: '5,000 Credits',
    subtitle: 'Exchange Diamonds for race credits.',
    priceLabel: '250 Diamonds',
    priceCurrency: 'diamonds',
    diamondCost: 250,
    grants: { credits: 5000 },
  },
  {
    id: 'credits_18000',
    tab: 'credits',
    title: '18,000 Credits',
    subtitle: 'Great for unlocking prototype supercars.',
    priceLabel: '750 Diamonds',
    priceCurrency: 'diamonds',
    diamondCost: 750,
    grants: { credits: 18000 },
  },
  {
    id: 'credits_50000',
    tab: 'credits',
    title: '50,000 Credits',
    subtitle: 'Bulk credit bundle + 40 bonus Wrenches.',
    badge: 'Best rate',
    priceLabel: '1,800 Diamonds',
    priceCurrency: 'diamonds',
    diamondCost: 1800,
    grants: { credits: 50000, wrenches: 40 },
  },
];

interface StoreModalProps {
  save: SaveData;
  initialTab: StoreTab;
  onClose: () => void;
  onPurchase: (offer: StoreOffer) => void;
  onUpgradeNitro: () => void;
  onWatchAd: () => void;
}

export function StoreModal({ save, initialTab, onClose, onPurchase, onUpgradeNitro, onWatchAd }: StoreModalProps) {
  const [tab, setTab] = useState<StoreTab>(initialTab);
  const [pendingOffer, setPendingOffer] = useState<StoreOffer | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleOffers = OFFERS.filter((o) => o.tab === tab);
  const nitroUpgradeCost = save.nitroLevel * 800;
  const nitroMaxed = save.nitroLevel >= 3;

  const isOwned = (offer: StoreOffer): boolean => {
    if (offer.id === 'vip_pass' && save.vipPass) return true;
    if (offer.id === 'go_ad_free' && save.adFree) return true;
    return false;
  };

  const canBuy = (offer: StoreOffer): boolean => {
    if (isOwned(offer) || busy) return false;
    if (offer.priceCurrency === 'diamonds' && offer.diamondCost) {
      return save.diamonds >= offer.diamondCost;
    }
    return true;
  };

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 2800);
  };

  const handleConfirm = async (offer: StoreOffer) => {
    if (busy) return;
    if (offer.priceCurrency === 'usd' && offer.sku) {
      setBusy(true);
      const result = await purchaseProduct(offer.sku);
      setBusy(false);
      setPendingOffer(null);
      if (!result.success) {
        flashStatus(result.error || 'Purchase was cancelled or unavailable.');
        return;
      }
      onPurchase(offer);
      flashStatus(
        result.simulated
          ? `${offer.title} added (browser test checkout).`
          : `${offer.title} unlocked!`
      );
      return;
    }

    onPurchase(offer);
    setPendingOffer(null);
    flashStatus(`${offer.title} added to your account.`);
  };

  const handleNitroClick = () => {
    if (nitroMaxed || save.credits < nitroUpgradeCost) return;
    onUpgradeNitro();
    flashStatus(`Nitro upgraded to Level ${save.nitroLevel + 1}.`);
  };

  const handleAdClick = async () => {
    if (busy) return;
    setBusy(true);
    const rewarded = await showRewardedAd();
    setBusy(false);
    if (!rewarded) {
      flashStatus('Ad was closed before completing.');
      return;
    }
    onWatchAd();
    flashStatus('Rewarded ad complete — +500 Credits added.');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/80 p-4">
      <div className="flex w-full max-w-3xl max-h-[88vh] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0c1018] text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display italic text-2xl font-bold tracking-wide">Store</h2>
            <span className="hidden sm:inline text-xs text-zinc-400">
              In-game purchases · Test checkout (no real charge)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs font-bold tabular-nums">
              <span className="flex items-center gap-1 text-amber-400">
                <Coins className="h-3.5 w-3.5" />
                {save.credits.toLocaleString()}
              </span>
              <span className="flex items-center gap-1 text-cyan-400">
                <Gem className="h-3.5 w-3.5" />
                {save.diamonds.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close store"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2">
            {([
              ['featured', 'Featured Packs'],
              ['diamonds', 'Diamonds'],
              ['credits', 'Credits'],
            ] as Array<[StoreTab, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === id
                    ? 'bg-amber-400 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleAdClick}
            className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {busy ? 'Loading…' : 'Watch Ad · +500 Coins'}
          </button>
        </div>

        {statusMessage && (
          <div className="mx-5 mt-3 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Offers Grid */}
        <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 gap-3.5 overflow-y-auto p-5">
          {tab === 'featured' && (
            <div className="flex flex-col justify-between rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/10 via-zinc-900 to-zinc-950 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">
                    Nitro Upgrade Lv.{save.nitroLevel}
                  </h3>
                  <span className="text-[10px] font-bold tracking-wider text-cyan-300 uppercase whitespace-nowrap">
                    {nitroMaxed ? 'Maxed' : 'Performance'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Increases boost top speed and makes your nitro tank last longer during races.
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="font-display text-sm font-bold text-zinc-200 tabular-nums">
                  {nitroMaxed ? 'Level 3 / 3' : `${nitroUpgradeCost.toLocaleString()} Credits`}
                </span>
                <button
                  type="button"
                  disabled={nitroMaxed || save.credits < nitroUpgradeCost}
                  onClick={handleNitroClick}
                  className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap ${
                    nitroMaxed
                      ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                      : save.credits >= nitroUpgradeCost
                        ? 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300 cursor-pointer'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {nitroMaxed ? 'Maxed' : 'Upgrade'}
                </button>
              </div>
            </div>
          )}

          {visibleOffers.map((offer) => {
            const owned = isOwned(offer);
            const affordable = canBuy(offer);
            return (
              <div
                key={offer.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  offer.id === 'vip_pass'
                    ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/12 via-zinc-900 to-zinc-950'
                    : 'border-white/10 bg-zinc-900/75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {offer.tab === 'featured' && offer.id === 'vip_pass' && (
                        <Crown className="h-5 w-5 text-amber-400 shrink-0" />
                      )}
                      {offer.tab === 'featured' && offer.id === 'go_ad_free' && (
                        <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
                      )}
                      {offer.tab === 'featured' && offer.id === 'starter_bundle' && (
                        <Wrench className="h-5 w-5 text-sky-400 shrink-0" />
                      )}
                      {offer.tab === 'diamonds' && (
                        <Gem className="h-5 w-5 text-cyan-400 shrink-0" />
                      )}
                      {offer.tab === 'credits' && (
                        <Coins className="h-5 w-5 text-amber-400 shrink-0" />
                      )}
                      <h3 className="font-display text-lg font-bold text-white">{offer.title}</h3>
                    </div>
                    {offer.badge && (
                      <span className="text-[10px] font-bold tracking-wider text-amber-300 uppercase whitespace-nowrap">
                        {offer.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{offer.subtitle}</p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="font-display text-sm font-bold text-zinc-200 tabular-nums">
                    {offer.priceLabel}
                  </span>
                  <button
                    type="button"
                    disabled={!affordable}
                    onClick={() => {
                      if (offer.priceCurrency === 'diamonds') {
                        handleConfirm(offer);
                      } else {
                        setPendingOffer(offer);
                      }
                    }}
                    className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap ${
                      owned
                        ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                        : affordable
                          ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300 cursor-pointer'
                          : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {owned ? 'Owned' : offer.priceCurrency === 'diamonds' ? 'Exchange' : 'Buy'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer note explaining live payment hookup */}
        <div className="border-t border-white/10 bg-zinc-950/80 px-5 py-3 text-[11px] text-zinc-400">
          Purchases run in demo mode with zero charge. Connect Stripe or Play Billing before publishing real-money payments, and add AdSense/AdMob IDs in <code>.env.example</code>.
        </div>
      </div>

      {/* Inline confirmation dialog (no window.confirm) */}
      {pendingOffer && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-zinc-950 p-6 text-white">
            <h3 className="font-display text-xl font-bold">Confirm test purchase</h3>
            <p className="mt-2 text-sm text-zinc-300">
              Activate <span className="font-semibold text-white">{pendingOffer.title}</span> ({pendingOffer.priceLabel})?
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Demo checkout — no real money will be charged.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleConfirm(pendingOffer)}
                className="flex-1 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-300 cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Processing…' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingOffer(null)}
                className="rounded-lg border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
