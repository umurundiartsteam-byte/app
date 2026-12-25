import crypto from 'crypto';

export const SATS_PER_BTC = 100_000_000;

export type LightningProviderKey = 'blink' | 'btcpay' | 'lnbits';

export interface DonationProviderCapability {
  blink: boolean;
  btcpay: boolean;
  lnbits: boolean;
  anyLightning: boolean;
  lumicashApi: boolean;
  webhookSecretConfigured: boolean;
}

export interface CreatedLightningInvoice {
  provider: LightningProviderKey;
  paymentRequest: string;
  paymentHash: string;
  amountSats: number;
  expiresAtIso: string;
}

export interface LightningCheckResult {
  paid: boolean;
  expired?: boolean;
  provider: LightningProviderKey;
  paymentHash: string;
  amountSats?: number;
  txRef?: string;
  settledAt?: string;
}

export function satsToBtc(sats: number): number {
  return sats / SATS_PER_BTC;
}

export function getDonationProviderCapability(): DonationProviderCapability {
  const blink = Boolean(
    process.env.BLINK_API_KEY?.trim() && process.env.BLINK_WALLET_ID?.trim()
  );
  const btcpay = Boolean(
    process.env.BTCPAY_SERVER_URL?.trim() &&
      process.env.BTCPAY_STORE_ID?.trim() &&
      process.env.BTCPAY_API_KEY?.trim()
  );
  const lnbits = Boolean(
    process.env.LNBITS_URL?.trim() && process.env.LNBITS_INVOICE_KEY?.trim()
  );
  const lumicashApi = Boolean(
    process.env.LUMICASH_API_URL?.trim() && process.env.LUMICASH_API_KEY?.trim()
  );
  const webhookSecretConfigured = Boolean(process.env.LIGHTNING_WEBHOOK_SECRET?.trim());
  return {
    blink,
    btcpay,
    lnbits,
    anyLightning: blink || btcpay || lnbits,
    lumicashApi,
    webhookSecretConfigured,
  };
}

export function resolveActiveLightningProvider(
  preferred?: string
): LightningProviderKey | null {
  const cap = getDonationProviderCapability();
  if (preferred === 'blink' && cap.blink) return 'blink';
  if (preferred === 'btcpay' && cap.btcpay) return 'btcpay';
  if (preferred === 'lnbits' && cap.lnbits) return 'lnbits';
  if (preferred === 'none') return null;
  if (cap.blink) return 'blink';
  if (cap.btcpay) return 'btcpay';
  if (cap.lnbits) return 'lnbits';
  return null;
}

export function buildStatusToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashReference(ref: string): string {
  return crypto
    .createHash('sha256')
    .update(ref.trim().toUpperCase())
    .digest('hex')
    .slice(0, 32);
}

export function verifyWebhookSignature(
  rawBody: string,
  providedSig: string | undefined,
  secret: string
): boolean {
  if (!providedSig || !secret) return false;
  const normalized = providedSig.replace(/^sha256=/i, '').trim();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');
  try {
    const a = Buffer.from(normalized, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function isValidLightningInvoiceString(bolt11: string): boolean {
  const v = bolt11.trim().toLowerCase();
  return /^ln(bc|tb|bcrt)[a-z0-9]{20,}$/.test(v);
}

function cleanBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 12_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function createLightningInvoice(
  provider: LightningProviderKey,
  amountSats: number,
  memo: string
): Promise<CreatedLightningInvoice> {
  const cleanMemo = memo.replace(/[^\w\s.,:;()-]/g, '').slice(0, 120) || 'Support Umurundi Arts Team';
  const fallbackExpiry = new Date(Date.now() + 15 * 60_000).toISOString();

  if (provider === 'blink') {
    const apiKey = process.env.BLINK_API_KEY?.trim() || '';
    const walletId = process.env.BLINK_WALLET_ID?.trim() || '';
    const query = `
      mutation LnInvoiceCreate($input: LnInvoiceCreateInput!) {
        lnInvoiceCreate(input: $input) {
          invoice { paymentRequest paymentHash paymentSecret satoshis }
          errors { message }
        }
      }
    `;
    const res = await fetchWithTimeout('https://api.blink.sv/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
      },
      body: JSON.stringify({
        query,
        variables: {
          input: {
            walletId,
            amount: Math.round(amountSats),
            memo: cleanMemo,
          },
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Blink API error (HTTP ${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: {
        lnInvoiceCreate?: {
          invoice?: { paymentRequest?: string; paymentHash?: string; satoshis?: number };
          errors?: { message?: string }[];
        };
      };
    };
    const errMsg = json.data?.lnInvoiceCreate?.errors?.[0]?.message;
    const inv = json.data?.lnInvoiceCreate?.invoice;
    if (errMsg || !inv?.paymentRequest || !inv?.paymentHash) {
      throw new Error(errMsg || 'Blink did not return a valid Lightning invoice.');
    }
    return {
      provider: 'blink',
      paymentRequest: inv.paymentRequest,
      paymentHash: inv.paymentHash,
      amountSats: Number(inv.satoshis || amountSats),
      expiresAtIso: fallbackExpiry,
    };
  }

  if (provider === 'btcpay') {
    const baseUrl = cleanBaseUrl(process.env.BTCPAY_SERVER_URL || '');
    const storeId = process.env.BTCPAY_STORE_ID?.trim() || '';
    const apiKey = process.env.BTCPAY_API_KEY?.trim() || '';
    const res = await fetchWithTimeout(
      `${baseUrl}/api/v1/stores/${encodeURIComponent(storeId)}/lightning/BTC/invoices`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `token ${apiKey}`,
        },
        body: JSON.stringify({
          amount: String(Math.round(amountSats) * 1000), // millisatoshis in Greenfield API
          description: cleanMemo,
          expiry: 900,
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`BTCPay Server error (HTTP ${res.status}).`);
    }
    const json = (await res.json()) as {
      id?: string;
      BOLT11?: string;
      paymentHash?: string;
      expiresAt?: number;
    };
    if (!json.BOLT11 || !(json.id || json.paymentHash)) {
      throw new Error('BTCPay Server did not return a valid Lightning invoice.');
    }
    const expiresAtIso = json.expiresAt
      ? new Date(json.expiresAt * 1000).toISOString()
      : fallbackExpiry;
    return {
      provider: 'btcpay',
      paymentRequest: json.BOLT11,
      paymentHash: String(json.id || json.paymentHash),
      amountSats: Math.round(amountSats),
      expiresAtIso,
    };
  }

  // LNbits
  const baseUrl = cleanBaseUrl(process.env.LNBITS_URL || '');
  const invoiceKey = process.env.LNBITS_INVOICE_KEY?.trim() || '';
  const res = await fetchWithTimeout(`${baseUrl}/api/v1/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': invoiceKey,
    },
    body: JSON.stringify({
      out: false,
      amount: Math.round(amountSats),
      memo: cleanMemo,
      expiry: 900,
    }),
  });
  if (!res.ok) {
    throw new Error(`LNbits API error (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as {
    payment_hash?: string;
    payment_request?: string;
  };
  if (!json.payment_request || !json.payment_hash) {
    throw new Error('LNbits did not return a valid Lightning invoice.');
  }
  return {
    provider: 'lnbits',
    paymentRequest: json.payment_request,
    paymentHash: json.payment_hash,
    amountSats: Math.round(amountSats),
    expiresAtIso: fallbackExpiry,
  };
}

export async function checkLightningInvoiceStatus(
  provider: LightningProviderKey,
  paymentHashOrId: string
): Promise<LightningCheckResult> {
  if (provider === 'blink') {
    const apiKey = process.env.BLINK_API_KEY?.trim() || '';
    const query = `
      query LnInvoicePaymentStatusByHash($input: LnInvoicePaymentStatusByHashInput!) {
        lnInvoicePaymentStatusByHash(input: $input) {
          status
          errors { message }
        }
      }
    `;
    const res = await fetchWithTimeout('https://api.blink.sv/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
      },
      body: JSON.stringify({
        query,
        variables: { input: { paymentHash: paymentHashOrId } },
      }),
    });
    if (!res.ok) throw new Error(`Blink status check failed (HTTP ${res.status}).`);
    const json = (await res.json()) as {
      data?: { lnInvoicePaymentStatusByHash?: { status?: string } };
    };
    const st = String(json.data?.lnInvoicePaymentStatusByHash?.status || '').toUpperCase();
    return {
      provider: 'blink',
      paymentHash: paymentHashOrId,
      paid: st === 'PAID',
      expired: st === 'EXPIRED',
      txRef: st === 'PAID' ? paymentHashOrId : undefined,
      settledAt: st === 'PAID' ? new Date().toISOString() : undefined,
    };
  }

  if (provider === 'btcpay') {
    const baseUrl = cleanBaseUrl(process.env.BTCPAY_SERVER_URL || '');
    const storeId = process.env.BTCPAY_STORE_ID?.trim() || '';
    const apiKey = process.env.BTCPAY_API_KEY?.trim() || '';
    const res = await fetchWithTimeout(
      `${baseUrl}/api/v1/stores/${encodeURIComponent(storeId)}/lightning/BTC/invoices/${encodeURIComponent(paymentHashOrId)}`,
      {
        headers: { Authorization: `token ${apiKey}` },
      }
    );
    if (!res.ok) throw new Error(`BTCPay status check failed (HTTP ${res.status}).`);
    const json = (await res.json()) as {
      status?: string;
      paidAt?: number;
      amount?: string;
      paymentHash?: string;
    };
    const st = String(json.status || '').toLowerCase();
    const paid = st === 'paid' || st === 'settled';
    return {
      provider: 'btcpay',
      paymentHash: paymentHashOrId,
      paid,
      expired: st === 'expired',
      amountSats: json.amount ? Math.round(Number(json.amount) / 1000) : undefined,
      txRef: paid ? String(json.paymentHash || paymentHashOrId) : undefined,
      settledAt: paid
        ? json.paidAt
          ? new Date(json.paidAt * 1000).toISOString()
          : new Date().toISOString()
        : undefined,
    };
  }

  // LNbits
  const baseUrl = cleanBaseUrl(process.env.LNBITS_URL || '');
  const invoiceKey = process.env.LNBITS_INVOICE_KEY?.trim() || '';
  const res = await fetchWithTimeout(
    `${baseUrl}/api/v1/payments/${encodeURIComponent(paymentHashOrId)}`,
    {
      headers: { 'X-Api-Key': invoiceKey },
    }
  );
  if (!res.ok) throw new Error(`LNbits status check failed (HTTP ${res.status}).`);
  const json = (await res.json()) as {
    paid?: boolean;
    details?: { amount?: number; payment_hash?: string; time?: number };
  };
  const paid = json.paid === true;
  return {
    provider: 'lnbits',
    paymentHash: paymentHashOrId,
    paid,
    amountSats: json.details?.amount
      ? Math.round(Math.abs(Number(json.details.amount)) / 1000)
      : undefined,
    txRef: paid ? String(json.details?.payment_hash || paymentHashOrId) : undefined,
    settledAt: paid ? new Date().toISOString() : undefined,
  };
}
