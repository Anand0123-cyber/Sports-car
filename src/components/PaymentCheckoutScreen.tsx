import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { SaveData } from '../game/types';
import {
  CryptoRail,
  PAYMENT_DETAILS,
  UnlockCodeResult,
  buildQrCodeUrl,
  buildUpiDeepLink,
  compressScreenshotToBase64,
  submitPaymentProof,
  verifyTrc20Transaction,
} from '../game/payments';
import type { StoreOffer } from './StoreModal';

type CheckoutStep = 'select' | 'upi' | 'crypto';

interface PaymentCheckoutScreenProps {
  save: SaveData;
  offer: StoreOffer;
  onBackToStore: () => void;
  onCloseAll: () => void;
  onRedeemCode: (rawCode: string) => UnlockCodeResult;
  onTrc20Verified: (offer: StoreOffer, txId: string, amountUsdt: number) => void;
  onShowCelebration: (title: string, label: string, subtext: string) => void;
}

const PROOF_CONFIRMATION =
  'Payment Proof Submitted! Your payment is being verified. Your Unlock Code will be sent to you shortly—enter it below once received.';

export function PaymentCheckoutScreen({
  save,
  offer,
  onBackToStore,
  onCloseAll,
  onRedeemCode,
  onTrc20Verified,
  onShowCelebration,
}: PaymentCheckoutScreenProps) {
  const [step, setStep] = useState<CheckoutStep>('select');
  const [cryptoRail, setCryptoRail] = useState<CryptoRail>('binance');

  // Shared proof uploader state
  const [utr, setUtr] = useState('');
  const [screenshotFileName, setScreenshotFileName] = useState('');
  const [screenshotBase64, setScreenshotBase64] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofSubmitted, setProofSubmitted] = useState(false);

  // Instant TRC20 verification state
  const [txIdInput, setTxIdInput] = useState('');
  const [verifyingTx, setVerifyingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [showTrc20Manual, setShowTrc20Manual] = useState(false);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Unlock code redemption state
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const amountInr = offer.priceInr ?? 99;
  const amountUsdt = offer.priceUsdt ?? 1.25;
  const playerDigits = save.playerId.replace(/^APEX-/, '');

  const upiDeepLink = useMemo(() => buildUpiDeepLink(amountInr), [amountInr]);
  const upiQrUrl = useMemo(() => buildQrCodeUrl(upiDeepLink, 220), [upiDeepLink]);

  const activeCryptoMeta = useMemo(() => {
    if (cryptoRail === 'binance') {
      return {
        label: 'Binance Pay',
        network: 'Binance Pay ID (Zero Fee)',
        value: PAYMENT_DETAILS.binanceId,
        hint: 'Open Binance → Pay → Send → enter Binance ID & exact USDT amount.',
        methodTag: 'Crypto (Binance Pay)',
        idLabel: 'Binance Order ID / Reference',
        idPlaceholder: 'e.g. 284719304561',
      };
    }
    if (cryptoRail === 'trc20') {
      return {
        label: 'USDT TRC20',
        network: 'TRON Network (TRC20)',
        value: PAYMENT_DETAILS.usdtTrc20,
        hint: 'Send only USDT on the TRC20 network. Paste TxID for instant unlock.',
        methodTag: 'Crypto (USDT TRC20)',
        idLabel: 'TRC20 TxID / Order ID',
        idPlaceholder: 'Paste 64-character TRON TxID',
      };
    }
    return {
      label: 'USDT BEP20',
      network: 'BNB Smart Chain (BEP20)',
      value: PAYMENT_DETAILS.usdtBep20,
      hint: 'Send only USDT on the BEP20 (BSC) network, then upload your screenshot.',
      methodTag: 'Crypto (USDT BEP20)',
      idLabel: 'BEP20 Tx Hash / Order ID',
      idPlaceholder: 'e.g. 0x9f2a... or Order ID',
    };
  }, [cryptoRail]);

  const cryptoQrUrl = useMemo(
    () => buildQrCodeUrl(activeCryptoMeta.value, 220),
    [activeCryptoMeta.value]
  );

  const resetProofState = () => {
    setUtr('');
    setScreenshotFileName('');
    setScreenshotBase64('');
    setProofError(null);
    setProofSubmitted(false);
    setTxError(null);
  };

  const copyValue = async (text: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures in sandboxed contexts
    }
  };

  const handleScreenshotChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofError(null);
    setProofSubmitted(false);
    setCompressingImage(true);
    try {
      const compressed = await compressScreenshotToBase64(file);
      setScreenshotBase64(compressed);
      setScreenshotFileName(file.name);
    } catch (err) {
      setScreenshotBase64('');
      setScreenshotFileName('');
      setProofError(err instanceof Error ? err.message : 'Could not process screenshot.');
    } finally {
      setCompressingImage(false);
      e.target.value = '';
    }
  };

  const handleProofSubmit = async (e: FormEvent, isUpi: boolean) => {
    e.preventDefault();
    if (submittingProof || compressingImage) return;

    const cleanUtr = utr.trim();
    if (isUpi && !/^\d{12}$/.test(cleanUtr)) {
      setProofError('Please enter your valid 12-digit UPI UTR / Ref Number.');
      return;
    }
    if (!isUpi && cleanUtr.length < 4) {
      setProofError(`Please enter your ${activeCryptoMeta.idLabel}.`);
      return;
    }
    if (!screenshotBase64) {
      setProofError('Please upload your payment screenshot.');
      return;
    }

    setProofError(null);
    setSubmittingProof(true);
    try {
      await submitPaymentProof({
        playerId: save.playerId,
        packName: offer.title,
        amount: isUpi ? `₹${amountInr}` : `${amountUsdt.toFixed(2)} USDT`,
        method: isUpi ? 'UPI' : activeCryptoMeta.methodTag,
        utr: cleanUtr,
        screenshotBase64,
      });
      setProofSubmitted(true);
    } catch {
      setProofError('Failed to send proof. Please check your internet connection and retry.');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleVerifyTrc20 = async (e: FormEvent) => {
    e.preventDefault();
    if (verifyingTx) return;
    setTxError(null);
    setVerifyingTx(true);
    try {
      const result = await verifyTrc20Transaction(txIdInput, amountUsdt, save.usedTxIds);
      if (!result.ok || !result.txId) {
        setTxError(result.error || 'Verification failed.');
        return;
      }
      onTrc20Verified(offer, result.txId, result.amountUsdt ?? amountUsdt);
      setTxIdInput('');
      onShowCelebration(
        'Payment Verified!',
        `${offer.title} Unlocked`,
        `TRC20 TxID confirmed (${(result.amountUsdt ?? amountUsdt).toFixed(2)} USDT)`
      );
      onBackToStore();
    } finally {
      setVerifyingTx(false);
    }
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
    onShowCelebration(
      'Code Claimed!',
      result.rewardLabel || 'Reward Unlocked!',
      result.code || ''
    );
  };

  const renderRedeemBox = () => (
    <form
      onSubmit={handleRedeemSubmit}
      className="rounded-xl border border-amber-400/25 bg-zinc-900/90 p-3.5"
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
            placeholder={`APEX-C1000-${playerDigits}`}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-950 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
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
  );

  const renderProofUploader = (isUpi: boolean) => (
    <form
      onSubmit={(e) => void handleProofSubmit(e, isUpi)}
      className="space-y-3 rounded-xl border border-white/12 bg-zinc-900/75 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-display text-base font-bold tracking-wide text-white">
          {isUpi ? 'Submit UPI Payment Proof' : `Submit ${activeCryptoMeta.label} Proof`}
        </h4>
        <span className="text-[11px] font-medium text-zinc-400">Telegram Verified</span>
      </div>

      <div>
        <label
          htmlFor={isUpi ? 'upi-utr-input' : 'crypto-ref-input'}
          className="mb-1 block text-xs font-semibold text-zinc-300"
        >
          {isUpi ? '12-digit UPI UTR / Ref Number' : activeCryptoMeta.idLabel}
        </label>
        <input
          id={isUpi ? 'upi-utr-input' : 'crypto-ref-input'}
          type="text"
          inputMode={isUpi ? 'numeric' : 'text'}
          maxLength={isUpi ? 12 : 120}
          value={utr}
          disabled={submittingProof}
          onChange={(e) => {
            const val = isUpi ? e.target.value.replace(/\D/g, '').slice(0, 12) : e.target.value;
            setUtr(val);
            if (proofError) setProofError(null);
          }}
          placeholder={isUpi ? 'Enter 12-digit UTR (e.g. 431298765432)' : activeCryptoMeta.idPlaceholder}
          className="w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none disabled:opacity-60"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-zinc-300">
          Upload Payment Screenshot
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-white/20 bg-zinc-950/70 px-3.5 py-2.5 text-xs text-zinc-300 hover:border-amber-400/60 hover:text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            {compressingImage ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-400" />
            ) : (
              <Upload className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span className="truncate">
              {compressingImage
                ? 'Compressing screenshot...'
                : screenshotFileName || 'Choose payment screenshot (JPG / PNG / WebP)'}
            </span>
          </div>
          <span className="shrink-0 rounded-md bg-zinc-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-200">
            Upload
          </span>
          <input
            type="file"
            accept="image/*"
            disabled={submittingProof || compressingImage}
            onChange={handleScreenshotChange}
            className="sr-only"
          />
        </label>

        {screenshotBase64 && (
          <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2">
            <img
              src={screenshotBase64}
              alt="Payment screenshot preview"
              className="h-14 w-14 rounded-md border border-white/15 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-emerald-200">
                Screenshot ready ({screenshotFileName})
              </p>
              <p className="text-[11px] text-zinc-400">
                Compressed on canvas (max 640px · JPEG 0.65)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setScreenshotBase64('');
                setScreenshotFileName('');
              }}
              aria-label="Remove screenshot"
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {proofError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
        >
          {proofError}
        </p>
      )}

      {proofSubmitted && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{PROOF_CONFIRMATION}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submittingProof || compressingImage}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-950 hover:bg-amber-300 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submittingProof ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sending proof...
          </>
        ) : (
          'Submit Proof'
        )}
      </button>
    </form>
  );

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#070a11] text-white">
      {/* Top Landscape Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0b1019] px-5 sm:px-8 py-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={submittingProof || verifyingTx}
            onClick={() => {
              if (step === 'select') {
                onBackToStore();
              } else {
                resetProofState();
                setStep('select');
              }
            }}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {step === 'select' ? 'Back to Store' : 'Back'}
          </button>

          <div>
            <h2 className="font-display italic text-xl sm:text-2xl font-bold tracking-wide text-white leading-tight">
              {step === 'select' && 'Select Payment Method'}
              {step === 'upi' && 'UPI Payment & Verification'}
              {step === 'crypto' && 'Crypto Payment Checkout'}
            </h2>
            <p className="text-xs text-zinc-400">
              {offer.title} · <span className="font-bold text-amber-300">₹{amountInr}</span>
              {' / '}
              <span className="font-bold text-cyan-300">{amountUsdt.toFixed(2)} USDT</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void copyValue(save.playerId, 'playerId')}
            className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-mono font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
          >
            <span className="font-sans text-[11px] font-medium text-zinc-300">Player ID:</span>
            <span>{save.playerId}</span>
            {copiedKey === 'playerId' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-amber-300" />
            )}
          </button>

          <button
            type="button"
            disabled={submittingProof || verifyingTx}
            onClick={onCloseAll}
            aria-label="Close checkout"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          {/* STEP 1: 2-Option Payment Method Selector */}
          {step === 'select' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/12 bg-gradient-to-r from-zinc-900/95 via-[#0f1624] to-zinc-900/95 px-6 py-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                    Selected Pack
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    {offer.title}
                  </h3>
                  <p className="mt-0.5 text-xs sm:text-sm text-zinc-400">{offer.subtitle}</p>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">INR Price</div>
                    <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
                      ₹{amountInr}
                    </div>
                  </div>
                  <div className="h-10 w-px bg-white/12" />
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">Crypto Price</div>
                    <div className="font-display text-2xl font-bold text-cyan-300 tabular-nums">
                      {amountUsdt.toFixed(2)} USDT
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Option 1: UPI */}
                <button
                  type="button"
                  onClick={() => {
                    resetProofState();
                    setStep('upi');
                  }}
                  className="group flex flex-col justify-between rounded-2xl border-2 border-emerald-400/35 bg-gradient-to-br from-emerald-500/12 via-[#0f1822] to-zinc-950 p-6 text-left transition-all hover:border-emerald-400 hover:shadow-[0_12px_40px_rgba(16,185,129,0.2)] cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                        <Smartphone className="h-6 w-6" />
                      </span>
                      <span className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                        Option 1 · INR
                      </span>
                    </div>
                    <h4 className="mt-4 font-display text-2xl font-bold text-white">
                      UPI Payment
                    </h4>
                    <p className="mt-1 text-xs font-semibold text-emerald-300">
                      GPay / PhonePe / Paytm / FamPay
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-300">
                      Pay <span className="font-bold text-white">₹{amountInr}</span> in INR via dynamic QR Code or UPI ID (<span className="font-mono text-emerald-200">{PAYMENT_DETAILS.upiId}</span>) &amp; submit screenshot.
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-bold uppercase tracking-wider text-emerald-300 group-hover:text-emerald-200">
                    <span className="flex items-center gap-1.5">
                      <QrCode className="h-4 w-4" />
                      QR Code &amp; UPI App
                    </span>
                    <span>Continue →</span>
                  </div>
                </button>

                {/* Option 2: Crypto */}
                <button
                  type="button"
                  onClick={() => {
                    resetProofState();
                    setStep('crypto');
                  }}
                  className="group flex flex-col justify-between rounded-2xl border-2 border-cyan-400/35 bg-gradient-to-br from-cyan-500/12 via-[#0f1624] to-zinc-950 p-6 text-left transition-all hover:border-cyan-400 hover:shadow-[0_12px_40px_rgba(34,211,238,0.2)] cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-400/20 text-cyan-300">
                        <Wallet className="h-6 w-6" />
                      </span>
                      <span className="rounded-md bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                        Option 2 · Global
                      </span>
                    </div>
                    <h4 className="mt-4 font-display text-2xl font-bold text-white">
                      Crypto Payment
                    </h4>
                    <p className="mt-1 text-xs font-semibold text-cyan-300">
                      USDT TRC20 / BEP20 / Binance Pay
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-300">
                      Pay <span className="font-bold text-white">{amountUsdt.toFixed(2)} USDT</span> via Binance Pay ID or Wallet Address. Supports instant automatic TRC20 TxID verification.
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-bold uppercase tracking-wider text-cyan-300 group-hover:text-cyan-200">
                    <span className="flex items-center gap-1.5">
                      <Zap className="h-4 w-4" />
                      Instant TRC20 Verify
                    </span>
                    <span>Continue →</span>
                  </div>
                </button>
              </div>

              {renderRedeemBox()}
            </>
          )}

          {/* PAGE A: UPI Payment & Screenshot Verification */}
          {step === 'upi' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Dynamic QR Code & UPI ID */}
              <div className="lg:col-span-5 flex flex-col items-center rounded-2xl border border-emerald-400/35 bg-[#0c141d] p-5 text-center">
                <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                  Scan &amp; Pay in INR
                </span>
                <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                  ₹{amountInr}
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Merchant: <span className="font-semibold text-zinc-200">{PAYMENT_DETAILS.upiMerchantName}</span> · {offer.title}
                </p>

                <div className="mt-4 rounded-2xl bg-white p-3 shadow-lg">
                  <img
                    src={upiQrUrl}
                    alt={`UPI QR code for ${PAYMENT_DETAILS.upiId} ₹${amountInr}`}
                    width={220}
                    height={220}
                    className="h-[200px] w-[200px] sm:h-[220px] sm:w-[220px] object-contain"
                  />
                </div>

                <div className="mt-4 w-full rounded-xl border border-white/12 bg-zinc-950 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">UPI ID</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-sm font-bold text-emerald-300">
                      {PAYMENT_DETAILS.upiId}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyValue(PAYMENT_DETAILS.upiId, 'upiId')}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      {copiedKey === 'upiId' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy UPI ID
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <a
                  href={upiDeepLink}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-zinc-950 hover:bg-emerald-300"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open UPI App
                </a>
                <p className="mt-2 text-[11px] text-zinc-500">
                  Works with GPay, PhonePe, Paytm, FamPay &amp; BHIM
                </p>
              </div>

              {/* Right Column: Proof Upload + Redeem Code */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                {renderProofUploader(true)}
                {renderRedeemBox()}
                <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-400">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Player ID <strong className="font-mono text-zinc-200">{save.playerId}</strong> is sent automatically with your screenshot.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* PAGE B: Crypto Checkout (Binance Pay / TRC20 / BEP20) */}
          {step === 'crypto' && (
            <div className="flex flex-col gap-4">
              {/* Rail Switcher */}
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    ['binance', 'Binance Pay ID', 'Zero Fee'],
                    ['trc20', 'USDT TRC20', 'Auto Verify'],
                    ['bep20', 'USDT BEP20', 'BSC Network'],
                  ] as Array<[CryptoRail, string, string]>
                ).map(([id, title, tag]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={submittingProof || verifyingTx}
                    onClick={() => {
                      setCryptoRail(id);
                      resetProofState();
                      setShowTrc20Manual(false);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer ${
                      cryptoRail === id
                        ? 'border-cyan-400 bg-cyan-400/18 text-white'
                        : 'border-white/12 bg-zinc-900/75 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-bold">{title}</span>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        cryptoRail === id ? 'text-cyan-300' : 'text-zinc-500'
                      }`}
                    >
                      {tag}
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: QR & Address */}
                <div className="lg:col-span-5 flex flex-col items-center rounded-2xl border border-cyan-400/35 bg-[#0c1420] p-5 text-center">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                    {activeCryptoMeta.network}
                  </span>
                  <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                    {amountUsdt.toFixed(2)} USDT
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">For {offer.title}</p>

                  <div className="mt-4 rounded-2xl bg-white p-3 shadow-lg">
                    <img
                      src={cryptoQrUrl}
                      alt={`${activeCryptoMeta.label} QR code`}
                      width={220}
                      height={220}
                      className="h-[190px] w-[190px] sm:h-[210px] sm:w-[210px] object-contain"
                    />
                  </div>

                  <div className="mt-4 w-full rounded-xl border border-white/12 bg-zinc-950 p-3 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                        {activeCryptoMeta.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyValue(activeCryptoMeta.value, `crypto-${cryptoRail}`)}
                        className="flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        {copiedKey === `crypto-${cryptoRail}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <div className="mt-1.5 break-all rounded-lg bg-zinc-900 px-2.5 py-2 font-mono text-[11px] font-semibold text-cyan-200">
                      {activeCryptoMeta.value}
                    </div>
                  </div>

                  <p className="mt-3 text-[11px] text-zinc-400">{activeCryptoMeta.hint}</p>
                </div>

                {/* Right Column: Instant TRC20 Verify + Proof Upload + Redeem */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  {cryptoRail === 'trc20' && (
                    <form
                      onSubmit={(e) => void handleVerifyTrc20(e)}
                      className="space-y-3 rounded-xl border border-cyan-400/45 bg-gradient-to-br from-cyan-500/12 via-zinc-900 to-zinc-950 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="flex items-center gap-2 font-display text-base font-bold text-white">
                          <Zap className="h-4 w-4 text-cyan-300" />
                          Instant Auto-Verify TRC20 TxID
                        </h4>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                          Instant Unlock
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300">
                        Paste your TRON transaction hash after sending <strong className="text-white">{amountUsdt.toFixed(2)} USDT</strong> to unlock immediately via TronScan.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={txIdInput}
                          disabled={verifyingTx}
                          onChange={(e) => {
                            setTxIdInput(e.target.value);
                            if (txError) setTxError(null);
                          }}
                          placeholder="Enter 64-char TRC20 Transaction Hash (TxID)"
                          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                        />
                        <button
                          type="submit"
                          disabled={verifyingTx}
                          className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-zinc-950 hover:bg-cyan-300 cursor-pointer disabled:opacity-60"
                        >
                          {verifyingTx ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Verifying...
                            </>
                          ) : (
                            'Verify & Unlock'
                          )}
                        </button>
                      </div>
                      {txError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
                        >
                          {txError}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowTrc20Manual((v) => !v)}
                        className="text-[11px] font-semibold text-zinc-400 underline hover:text-zinc-200 cursor-pointer"
                      >
                        {showTrc20Manual
                          ? 'Hide manual screenshot upload'
                          : 'Having trouble? Submit screenshot instead'}
                      </button>
                    </form>
                  )}

                  {(cryptoRail !== 'trc20' || showTrc20Manual) && renderProofUploader(false)}

                  {renderRedeemBox()}
                  <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-400">
                    <Coins className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Each TxID and Unlock Code can only be claimed once per player.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
