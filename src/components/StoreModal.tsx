import { FormEvent, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  Gem,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { SaveData } from '../game/types';
import { showRewardedAd } from '../game/monetization';
import { UnlockCodeResult } from '../game/payments';
import { PaymentCheckoutScreen } from './PaymentCheckoutScreen';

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
  priceInr?: number;
  priceUsdt?: number;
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
    priceLabel: '₹399 · $4.99',
    priceCurrency: 'usd',
    priceInr: 399,
    priceUsdt: 4.99,
    grants: { vipPass: true, adFree: true, unlockAllCars: true, diamonds: 500, credits: 2500 },
  },
  {
    id: 'go_ad_free',
    sku: 'apex_go_ad_free',
    tab: 'featured',
    title: 'Go Ad-Free',
    subtitle: 'Permanently removes banner and post-race ad slots across the game.',
    priceLabel: '₹149 · $1.99',
    priceCurrency: 'usd',
    priceInr: 149,
    priceUsdt: 1.99,
    grants: { adFree: true, diamonds: 150 },
  },
  {
    id: 'starter_bundle',
    sku: 'apex_starter_bundle',
    tab: 'featured',
    title: 'Starter Drift Bundle',
    subtitle: '1,200 Diamonds, 5,000 Credits, and 60 Wrenches to jumpstart your garage.',
    badge: 'Save 60%',
    priceLabel: '₹249 · $2.99',
    priceCurrency: 'usd',
    priceInr: 249,
    priceUsdt: 2.99,
    grants: { diamonds: 1200, credits: 5000, wrenches: 60 },
  },
  {
    id: 'diamonds_1000',
    sku: 'apex_diamonds_1000',
    tab: 'diamonds',
    title: '1,000 Diamonds',
    subtitle: 'Instant premium currency top-up.',
    priceLabel: '₹79 · $0.99',
    priceCurrency: 'usd',
    priceInr: 79,
    priceUsdt: 0.99,
    grants: { diamonds: 1000 },
  },
  {
    id: 'diamonds_5500',
    sku: 'apex_diamonds_5500',
    tab: 'diamonds',
    title: '5,500 Diamonds',
    subtitle: 'Includes 500 bonus Diamonds.',
    badge: '+10% bonus',
    priceLabel: '₹399 · $4.99',
    priceCurrency: 'usd',
    priceInr: 399,
    priceUsdt: 4.99,
    grants: { diamonds: 5500 },
  },
  {
    id: 'diamonds_15000',
    sku: 'apex_diamonds_15000',
    tab: 'diamonds',
    title: '15,000 Diamonds',
    subtitle: 'Includes 2,500 bonus Diamonds.',
    badge: 'Popular',
    priceLabel: '₹799 · $9.99',
    priceCurrency: 'usd',
    priceInr: 799,
    priceUsdt: 9.99,
    grants: { diamonds: 15000 },
  },
  {
    id: 'diamonds_50000',
    sku: 'apex_diamonds_50000',
    tab: 'diamonds',
    title: '50,000 Diamonds',
    subtitle: 'Cargo pack with 10,000 bonus Diamonds.',
    badge: 'Max pack',
    priceLabel: '₹1,999 · $24.99',
    priceCurrency: 'usd',
    priceInr: 1999,
    priceUsdt: 24.99,
    grants: { diamonds: 50000 },
  },
  {
    id: 'coins_1000_buy',
    sku: 'apex_coins_1000',
    tab: 'credits',
    title: '1,000 Coins',
    subtitle: 'Quick coin recharge via UPI or Crypto.',
    badge: 'Starter',
    priceLabel: '₹49 · $0.60',
    priceCurrency: 'usd',
    priceInr: 49,
    priceUsdt: 0.6,
    grants: { credits: 1000 },
  },
  {
    id: 'coins_5000_buy',
    sku: 'apex_coins_5000',
    tab: 'credits',
    title: '5,000 Coins',
    subtitle: 'Popular coin pack for supercar unlocks & upgrades.',
    badge: 'Popular',
    priceLabel: '₹199 · $2.49',
    priceCurrency: 'usd',
    priceInr: 199,
    priceUsdt: 2.49,
    grants: { credits: 5000 },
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
  onRedeemCode: (rawCode: string) => UnlockCodeResult;
  onTrc20Verified: (offer: StoreOffer, txId: string, amountUsdt: number) => void;
}

export function StoreModal({
  save,
  initialTab,
  onClose,
  onPurchase,
  onUpgradeNitro,
  onWatchAd,
  onRedeemCode,
  onTrc20Verified,
}: StoreModalProps) {
  const [tab, setTab] = useState<StoreTab>(initialTab);
  const [selectedOffer, setSelectedOffer] = useState<StoreOffer | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // Unlock code redemption state
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  // Celebratory popup shared across code redemption & instant TRC20 verify
  const [celebration, setCelebration] = useState<{
    title: string;
    label: string;
    subtext: string;
  } | null>(null);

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
    window.setTimeout(() => setStatusMessage(null), 3200);
  };

  const copyPlayerId = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(save.playerId);
      } else {
        const temp = document.createElement('textarea');
        temp.value = save.playerId;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore copy failures in sandboxed contexts
    }
  };

  const handleDiamondExchange = (offer: StoreOffer) => {
    if (busy || !canBuy(offer)) return;
    onPurchase(offer);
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

  const handleRedeemSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    const result = onRedeemCode(codeInput);
    if (!result.ok) {
      setCodeError(result.error || 'Invalid unlock code.');
      return;
    }
    setCodeInput('');
    setCelebration({
      title: 'Code Claimed!',
      label: result.rewardLabel || 'Reward Unlocked!',
      subtext: result.code || '',
    });
  };

  const showCelebration = (title: string, label: string, subtext: string) => {
    setCelebration({ title, label, subtext });
  };

  return (
    <>
      {!selectedOffer ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/85 p-3 sm:p-5">
          <div className="flex w-full max-w-6xl max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0c1018] text-white shadow-2xl">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 sm:px-6 py-3.5">
              <div className="flex items-center gap-3">
                <h2 className="font-display italic text-2xl font-bold tracking-wide">
                  Apex Run Shop
                </h2>
                <button
                  type="button"
                  onClick={() => void copyPlayerId()}
                  title="Copy Player ID"
                  className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-mono font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  <span className="font-sans font-medium text-zinc-300">ID:</span>
                  <span>{save.playerId}</span>
                  {copiedId ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-amber-300" />
                  )}
                </button>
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 sm:px-6 py-2.5">
              <div className="flex items-center gap-2">
                {(
                  [
                    ['featured', 'VIP & Bundles'],
                    ['diamonds', 'Diamonds'],
                    ['credits', 'Coins & Credits'],
                  ] as Array<[StoreTab, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {busy ? 'Loading…' : 'Watch Ad · +500 Coins'}
              </button>
            </div>

            {statusMessage && (
              <div className="mx-5 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200">
                <Check className="h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* Offers Grid — spacious landscape layout */}
            <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto p-5 sm:p-6">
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
                          <h3 className="font-display text-lg font-bold text-white">
                            {offer.title}
                          </h3>
                        </div>
                        {offer.badge && (
                          <span className="text-[10px] font-bold tracking-wider text-amber-300 uppercase whitespace-nowrap">
                            {offer.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                        {offer.subtitle}
                      </p>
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
                            handleDiamondExchange(offer);
                          } else {
                            setSelectedOffer(offer);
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

            {/* Redeem Unlock Code Bar */}
            <form
              onSubmit={handleRedeemSubmit}
              className="border-t border-white/10 bg-zinc-950/90 px-5 sm:px-6 py-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex items-center gap-2 shrink-0">
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-200 whitespace-nowrap">
                    Redeem Unlock Code
                  </span>
                </div>
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase());
                      if (codeError) setCodeError(null);
                    }}
                    placeholder={`APEX-C1000-${save.playerId.replace(/^APEX-/, '')}`}
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-zinc-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
                  >
                    Claim
                  </button>
                </div>
              </div>
              {codeError && (
                <p className="mt-1.5 text-xs font-medium text-rose-400" role="alert">
                  {codeError}
                </p>
              )}
            </form>
          </div>
        </div>
      ) : (
        <PaymentCheckoutScreen
          save={save}
          offer={selectedOffer}
          onBackToStore={() => setSelectedOffer(null)}
          onCloseAll={onClose}
          onRedeemCode={onRedeemCode}
          onTrc20Verified={onTrc20Verified}
          onShowCelebration={showCelebration}
        />
      )}

      {/* Celebratory Confirmation Popup */}
      {celebration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/60 bg-gradient-to-b from-amber-500/20 via-[#101622] to-[#0b0f17] p-6 text-center text-white shadow-[0_20px_60px_rgba(245,158,11,0.3)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/60 bg-amber-400/20 text-amber-300">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-display italic text-2xl font-bold tracking-wide text-white">
              {celebration.title}
            </h3>
            <p className="mt-2 text-lg font-extrabold text-amber-300">{celebration.label}</p>
            {celebration.subtext && (
              <p className="mt-1 break-all font-mono text-[11px] text-zinc-400">
                {celebration.subtext}
              </p>
            )}
            <button
              type="button"
              onClick={() => setCelebration(null)}
              className="mt-5 w-full rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-zinc-950 hover:bg-amber-300 cursor-pointer"
            >
              Awesome
            </button>
          </div>
        </div>
      )}
    </>
  );
}
