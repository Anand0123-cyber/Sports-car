import { Capacitor } from '@capacitor/core';

export const PAYMENT_DETAILS = {
  upiId: 'anju12@fam',
  upiMerchantName: 'Apex Run',
  binanceId: '876453079',
  usdtTrc20: 'TEs79UzcqNMBY1pGyPYoxu2UysYbTjad7V',
  usdtBep20: '0x6ecb2d07aa2440d5786ad5aaff704990038f0c14',
  screenshotWebhookUrl:
    'https://script.google.com/macros/s/AKfycbzGPeJnGr50WeXovmrevyTJfZGBDkXKlV_xOnfBZCOXxtVdwmP70U77tjO9rHZGbGE/exec',
};

export type PaymentMethod = 'UPI' | 'Crypto';
export type CryptoRail = 'binance' | 'trc20' | 'bep20';

export interface PaymentProofPayload {
  playerId: string;
  packName: string;
  amount: string;
  method: string;
  utr: string;
  screenshotBase64: string;
}

export interface UnlockCodeGrants {
  credits?: number;
  diamonds?: number;
  vipPass?: boolean;
  adFree?: boolean;
}

export interface UnlockCodeResult {
  ok: boolean;
  code?: string;
  rewardLabel?: string;
  grants?: UnlockCodeGrants;
  error?: string;
}

export interface Trc20VerifyResult {
  ok: boolean;
  txId?: string;
  amountUsdt?: number;
  error?: string;
}

const REWARD_MAP: Record<string, { label: string; grants: UnlockCodeGrants }> = {
  C1000: { label: '+1,000 Coins', grants: { credits: 1000 } },
  C5000: { label: '+5,000 Coins', grants: { credits: 5000 } },
  D50: { label: '+50 Diamonds', grants: { diamonds: 50 } },
  D250: { label: '+250 Diamonds', grants: { diamonds: 250 } },
  VIP: { label: 'VIP Pass Unlocked', grants: { vipPass: true, adFree: true } },
  NOADS: { label: 'Remove Ads Unlocked', grants: { adFree: true } },
};

// Official TRON Mainnet USDT contract address
const TRON_USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

export function generatePlayerId(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `APEX-${digits}`;
}

export function extractPlayerIdDigits(playerId: string): string {
  const match = playerId.match(/(\d+)$/);
  return match ? match[1] : '';
}

export function isValidPlayerId(value: unknown): value is string {
  return typeof value === 'string' && /^APEX-\d{4,}$/.test(value.trim());
}

export function buildUpiDeepLink(amountInr: number): string {
  const amt = Math.max(1, Number(amountInr.toFixed(2)));
  return `upi://pay?pa=${PAYMENT_DETAILS.upiId}&pn=${encodeURIComponent(PAYMENT_DETAILS.upiMerchantName)}&am=${amt}&cu=INR`;
}

export function buildQrCodeUrl(data: string, size = 220): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}`;
}

/**
 * Resizes and compresses an uploaded image on an HTML <canvas>
 * (max width 800px, JPEG quality 0.7) and returns a base64 data URL.
 */
export function compressScreenshotToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, or WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        try {
          const maxWidth = 640;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas compression is unavailable in this browser.'));
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          resolve(dataUrl);
        } catch {
          reject(new Error('Failed to compress screenshot.'));
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sends payment proof JSON to the live Google Apps Script Telegram webhook URL.
 * On native Android/iOS (CapacitorHttp enabled), omits mode: "no-cors" so the
 * full POST body is forwarded and Apps Script redirects are followed cleanly.
 * On web browsers, keeps mode: "no-cors" to avoid CORS errors.
 */
export async function submitPaymentProof(payload: PaymentProofPayload): Promise<void> {
  const isNative = Capacitor.isNativePlatform();
  const body = JSON.stringify({
    playerId: payload.playerId,
    packName: payload.packName,
    amount: payload.amount,
    method: payload.method,
    utr: payload.utr,
    screenshotBase64: payload.screenshotBase64,
  });

  const init: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    ...(isNative ? {} : { mode: 'no-cors' as RequestMode }),
  };

  const res = await fetch(PAYMENT_DETAILS.screenshotWebhookUrl, init);
  if (isNative && res.status >= 400) {
    throw new Error(`Webhook returned HTTP ${res.status}`);
  }
}

interface TronTransferEntry {
  to_address?: string;
  to?: string;
  contract_address?: string;
  symbol?: string;
  decimals?: number;
  amount_str?: string;
  amount?: string | number;
}

interface TronScanTxResponse {
  hash?: string;
  confirmed?: boolean;
  contractRet?: string;
  revert?: boolean;
  tokenTransferInfo?: TronTransferEntry;
  trc20TransferInfo?: TronTransferEntry[];
}

/**
 * Verifies a TRC20 USDT transaction hash on TronScan API and ensures
 * it has not been used previously in localStorage.
 */
export async function verifyTrc20Transaction(
  rawTxId: string,
  expectedAmountUsdt: number,
  usedTxIds: string[]
): Promise<Trc20VerifyResult> {
  const txId = rawTxId.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(txId)) {
    return {
      ok: false,
      error: 'Please enter a valid 64-character TRC20 Transaction Hash (TxID).',
    };
  }

  if (usedTxIds.some((id) => id.trim().toLowerCase() === txId)) {
    return {
      ok: false,
      error: 'This Transaction ID has already been redeemed.',
    };
  }

  let data: TronScanTxResponse;
  try {
    const res = await fetch(
      `https://apilist.tronscanapi.com/api/transaction-info?hash=${encodeURIComponent(txId)}`
    );
    if (!res.ok) {
      return {
        ok: false,
        error: 'Could not reach TronScan verification server. Try screenshot upload below.',
      };
    }
    data = (await res.json()) as TronScanTxResponse;
  } catch {
    return {
      ok: false,
      error: 'Network error verifying TxID. Please retry or submit screenshot below.',
    };
  }

  if (!data || !data.hash) {
    return {
      ok: false,
      error: 'Transaction not found on TRON network. Double-check the TxID and wait a moment.',
    };
  }

  if (data.revert || (data.contractRet && data.contractRet !== 'SUCCESS')) {
    return {
      ok: false,
      error: 'This transaction failed on-chain and cannot be credited.',
    };
  }

  if (data.confirmed === false) {
    return {
      ok: false,
      error: 'Transaction is still confirming on TRON. Please wait 30–60 seconds and try again.',
    };
  }

  const transfers: TronTransferEntry[] = [];
  if (Array.isArray(data.trc20TransferInfo)) {
    transfers.push(...data.trc20TransferInfo);
  }
  if (data.tokenTransferInfo) {
    transfers.push(data.tokenTransferInfo);
  }

  const expectedRecipient = PAYMENT_DETAILS.usdtTrc20.toLowerCase();
  const matchingTransfer = transfers.find((t) => {
    const toAddr = (t.to_address ?? t.to ?? '').toLowerCase();
    const contract = t.contract_address ?? '';
    const isUsdt =
      contract === TRON_USDT_CONTRACT || (t.symbol ?? '').toUpperCase() === 'USDT';
    return toAddr === expectedRecipient && isUsdt;
  });

  if (!matchingTransfer) {
    return {
      ok: false,
      error: `No USDT (TRC20) transfer to ${PAYMENT_DETAILS.usdtTrc20.slice(0, 8)}... found in this TxID.`,
    };
  }

  const decimals = typeof matchingTransfer.decimals === 'number' ? matchingTransfer.decimals : 6;
  const rawAmtStr = matchingTransfer.amount_str ?? String(matchingTransfer.amount ?? '0');
  const rawAmt = Number(rawAmtStr);
  const amountUsdt = Number.isFinite(rawAmt) ? rawAmt / Math.pow(10, decimals) : 0;

  // Small 1% tolerance to avoid rejecting fractional exchange rounding
  if (amountUsdt + 0.01 < expectedAmountUsdt * 0.99) {
    return {
      ok: false,
      error: `Received ${amountUsdt.toFixed(2)} USDT, but this pack requires ${expectedAmountUsdt.toFixed(2)} USDT.`,
    };
  }

  return {
    ok: true,
    txId,
    amountUsdt,
  };
}

/**
 * Validates and resolves a single-use unlock code formatted as APEX-<REWARD>-<PLAYERID_DIGITS>.
 */
export function parseAndValidateUnlockCode(
  rawCode: string,
  playerId: string,
  usedCodes: string[]
): UnlockCodeResult {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { ok: false, error: 'Please enter an unlock code.' };
  }

  const parts = normalized.split('-');
  if (parts.length !== 3 || parts[0] !== 'APEX') {
    return { ok: false, error: 'Invalid format. Use APEX-<REWARD>-<ID>.' };
  }

  const [, rewardKey, codeDigits] = parts;
  const reward = REWARD_MAP[rewardKey];
  if (!reward) {
    return { ok: false, error: 'Unknown reward code. Check spelling and try again.' };
  }

  const myDigits = extractPlayerIdDigits(playerId);
  if (!myDigits || codeDigits !== myDigits) {
    return {
      ok: false,
      error: `This code is not valid for your Player ID (${playerId}).`,
    };
  }

  const alreadyUsed = usedCodes.some((c) => c.trim().toUpperCase() === normalized);
  if (alreadyUsed) {
    return { ok: false, error: 'This unlock code has already been redeemed.' };
  }

  return {
    ok: true,
    code: normalized,
    rewardLabel: reward.label,
    grants: reward.grants,
  };
}
