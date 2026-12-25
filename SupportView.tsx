import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Heart,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  Zap,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS, formatFbu } from '../lib/assets';
import { db } from '../lib/firebase';
import { compressImageFile } from '../lib/mediaUpload';
import type {
  DonationPaymentMethod,
  DonationPublicStats,
  DonationPublicSupporter,
  DonationReport,
  DonationSettings,
} from '../lib/types';

const SATS_PER_BTC = 100_000_000;
const LUMICASH_PRESETS = [2000, 5000, 10000, 20000, 50000];
const SATS_PRESETS = [1000, 5000, 10000, 25000, 50000];

interface ProviderStatusConfig {
  satsPerBtc: number;
  lightningConfigured: boolean;
  lightningProviders: { blink: boolean; btcpay: boolean; lnbits: boolean };
  lumicashApiConfigured: boolean;
  webhookSecretConfigured: boolean;
}

interface ActiveInvoice {
  paymentRequest: string;
  paymentHash: string;
  provider: string;
  amountSats: number;
  amountBtc: number;
  expiresAtIso: string;
  status: 'pending' | 'verified' | 'expired';
  txRef?: string;
}

function formatBtcFromSats(sats: number): string {
  return (sats / SATS_PER_BTC).toFixed(8).replace(/0+$/, '').replace(/\.$/, '') || '0';
}

function formatCountdown(iso: string, nowMs: number): string {
  const diff = Math.max(0, Math.floor((new Date(iso).getTime() - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SupportView() {
  const { user, profile, branding, isAdmin, setActiveView, toast } = useApp();

  const [method, setMethod] = useState<DonationPaymentMethod>('lumicash');
  const [settings, setSettings] = useState<DonationSettings | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatusConfig | null>(null);
  const [stats, setStats] = useState<DonationPublicStats>({
    totalFbu: 0,
    totalSats: 0,
    verifiedDonationCount: 0,
    verifiedLumicashCount: 0,
    verifiedLightningCount: 0,
  });
  const [reports, setReports] = useState<DonationReport[]>([]);
  const [supporters, setSupporters] = useState<DonationPublicSupporter[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Donor & Amount state
  const [fbuAmount, setFbuAmount] = useState<string>('5000');
  const [satsAmount, setSatsAmount] = useState<string>('5000');
  const [anonymous, setAnonymous] = useState(false);
  const [showPublicly, setShowPublicly] = useState(false);
  const [donorName, setDonorName] = useState(profile?.displayName || '');
  const [donorEmail, setDonorEmail] = useState(user?.email || '');
  const [publicMessage, setPublicMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  // Lumicash submission
  const [txReference, setTxReference] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingLumi, setSubmittingLumi] = useState(false);
  const [lumiReceipt, setLumiReceipt] = useState<{
    id: string;
    amountFbu: number;
    txRef: string;
  } | null>(null);
  const proofInputRef = useRef<HTMLInputElement | null>(null);

  // Lightning invoice state
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<ActiveInvoice | null>(null);
  const [checkingInvoice, setCheckingInvoice] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!donorName && profile?.displayName) setDonorName(profile.displayName);
    if (!donorEmail && user?.email) setDonorEmail(user.email);
  }, [profile?.displayName, user?.email]);

  useEffect(() => {
    if (!activeInvoice || activeInvoice.status !== 'pending') return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [activeInvoice]);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoadingMeta(true);
      try {
        const [cfgSnap, statSnap, repSnap, supSnap, srvRes] = await Promise.all([
          getDoc(doc(db, 'donation_settings', 'config')).catch(() => null),
          getDoc(doc(db, 'donation_public_stats', 'summary')).catch(() => null),
          getDocs(
            query(
              collection(db, 'donation_reports'),
              where('publicationStatus', '==', 'published'),
              limit(12)
            )
          ).catch(() => null),
          getDocs(query(collection(db, 'donation_public_supporters'), limit(12))).catch(() => null),
          fetch('/api/v1/donations/status-config').catch(() => null),
        ]);
        if (!active) return;
        if (cfgSnap && cfgSnap.exists()) setSettings(cfgSnap.data() as DonationSettings);
        if (statSnap && statSnap.exists()) {
          const d = statSnap.data() as Partial<DonationPublicStats>;
          setStats({
            totalFbu: Number(d.totalFbu || 0),
            totalSats: Number(d.totalSats || 0),
            verifiedDonationCount: Number(d.verifiedDonationCount || 0),
            verifiedLumicashCount: Number(d.verifiedLumicashCount || 0),
            verifiedLightningCount: Number(d.verifiedLightningCount || 0),
          });
        }
        if (repSnap) {
          const list = repSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DonationReport, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
          setReports(list);
        }
        if (supSnap) {
          const list = supSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DonationPublicSupporter, 'id'>),
          }));
          list.sort((a, b) => (b.verifiedAt?.toMillis?.() || 0) - (a.verifiedAt?.toMillis?.() || 0));
          setSupporters(list);
        }
        if (srvRes && srvRes.ok) {
          setProviderStatus((await srvRes.json()) as ProviderStatusConfig);
        }
      } finally {
        if (active) setLoadingMeta(false);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, []);

  const lumicashReady = Boolean(
    settings?.lumicashEnabled && settings?.lumicashNumber?.trim()
  );

  const activeLightningProviderAvailable = useMemo(() => {
    if (!providerStatus?.lightningConfigured) return false;
    if (settings && settings.lightningEnabled === false) return false;
    if (settings?.lightningProvider === 'none') return false;
    if (settings?.lightningProvider === 'blink') return providerStatus.lightningProviders.blink;
    if (settings?.lightningProvider === 'btcpay') return providerStatus.lightningProviders.btcpay;
    if (settings?.lightningProvider === 'lnbits') return providerStatus.lightningProviders.lnbits;
    return providerStatus.lightningConfigured;
  }, [providerStatus, settings]);

  const numericFbu = Math.max(0, Math.round(Number(fbuAmount) || 0));
  const numericSats = Math.max(0, Math.round(Number(satsAmount) || 0));

  const copyText = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast('Copy failed', 'error');
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const compressed = await compressImageFile(file, 960, 140000);
      setProofUrl(compressed);
      toast('Proof screenshot attached.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to process image.', 'error');
    } finally {
      setUploadingProof(false);
      if (proofInputRef.current) proofInputRef.current.value = '';
    }
  };

  const handleSubmitLumicash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lumicashReady) {
      toast('Lumicash details are not configured yet.', 'error');
      return;
    }
    if (numericFbu < 100) {
      toast('Please enter an amount of at least 100 FBu.', 'error');
      return;
    }
    if (txReference.trim().length < 4) {
      toast('Please enter the Lumicash transaction reference from your SMS receipt.', 'error');
      return;
    }
    setSubmittingLumi(true);
    try {
      const valRes = await fetch('/api/v1/donations/lumicash/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountFbu: numericFbu,
          transactionReference: txReference.trim(),
          website: honeypot,
        }),
      });
      const valData = (await valRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        statusToken?: string;
      };
      if (!valRes.ok || !valData.ok) {
        toast(valData.error || 'Could not validate donation submission.', 'error');
        return;
      }

      const ref = await addDoc(collection(db, 'donations'), {
        donorName: anonymous ? 'Anonymous' : donorName.trim().slice(0, 120) || 'Supporter',
        donorEmail: anonymous ? '' : donorEmail.trim().slice(0, 160),
        anonymous,
        showPublicly: !anonymous && showPublicly,
        paymentMethod: 'lumicash',
        amount: numericFbu,
        currency: 'FBU',
        amountSats: 0,
        amountFbu: numericFbu,
        transactionReference: txReference.trim().slice(0, 160),
        paymentStatus: 'pending',
        paymentProvider: 'lumicash_manual',
        paymentInvoice: '',
        invoiceExpiration: '',
        ...(proofUrl ? { proofUrl } : {}),
        publicMessage: publicMessage.trim().slice(0, 500),
        statusToken: valData.statusToken || '',
        createdByUid: user?.uid || '',
        verifiedAt: null,
        createdAt: serverTimestamp(),
      });

      setLumiReceipt({
        id: ref.id,
        amountFbu: numericFbu,
        txRef: txReference.trim(),
      });
      setTxReference('');
      setProofUrl('');
      toast('Lumicash donation submitted — awaiting Treasurer verification.', 'success');
    } catch {
      toast('Unable to submit donation right now. Please try again.', 'error');
    } finally {
      setSubmittingLumi(false);
    }
  };

  const handleGenerateLightning = async () => {
    if (!activeLightningProviderAvailable) {
      toast('Bitcoin Lightning provider is not configured on the server yet.', 'info');
      return;
    }
    if (numericSats < 100 || numericSats > SATS_PER_BTC) {
      toast('Enter an amount between 100 and 100,000,000 sats.', 'error');
      return;
    }
    setGeneratingInvoice(true);
    try {
      const res = await fetch('/api/v1/donations/lightning/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountSats: numericSats,
          memo: `Support Umurundi Arts Team (${numericSats} sats)`,
          website: honeypot,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        paymentRequest?: string;
        paymentHash?: string;
        provider?: string;
        amountSats?: number;
        amountBtc?: number;
        expiresAtIso?: string;
        statusToken?: string;
        error?: string;
      };
      if (!res.ok || !data.paymentRequest || !data.paymentHash) {
        toast(data.error || 'Could not generate Lightning invoice.', 'error');
        return;
      }

      // Persist pending donation record (strictly 'pending' until provider verifies!)
      await addDoc(collection(db, 'donations'), {
        donorName: anonymous ? 'Anonymous' : donorName.trim().slice(0, 120) || 'Supporter',
        donorEmail: anonymous ? '' : donorEmail.trim().slice(0, 160),
        anonymous,
        showPublicly: !anonymous && showPublicly,
        paymentMethod: 'lightning',
        amount: data.amountSats || numericSats,
        currency: 'SATS',
        amountSats: data.amountSats || numericSats,
        amountFbu: 0,
        transactionReference: '',
        paymentStatus: 'pending',
        paymentProvider: data.provider || 'lightning',
        paymentInvoice: data.paymentRequest,
        paymentHash: data.paymentHash,
        invoiceExpiration: data.expiresAtIso || '',
        publicMessage: publicMessage.trim().slice(0, 500),
        statusToken: data.statusToken || '',
        createdByUid: user?.uid || '',
        verifiedAt: null,
        createdAt: serverTimestamp(),
      }).catch(() => {});

      setActiveInvoice({
        paymentRequest: data.paymentRequest,
        paymentHash: data.paymentHash,
        provider: data.provider || 'lightning',
        amountSats: data.amountSats || numericSats,
        amountBtc: data.amountBtc || numericSats / SATS_PER_BTC,
        expiresAtIso: data.expiresAtIso || new Date(Date.now() + 15 * 60_000).toISOString(),
        status: 'pending',
      });
      toast('Lightning invoice created. Scan QR or copy BOLT11 string to pay.', 'success');
    } catch {
      toast('Network error while generating Lightning invoice.', 'error');
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handleCheckInvoice = async () => {
    if (!activeInvoice) return;
    setCheckingInvoice(true);
    try {
      const res = await fetch(
        `/api/v1/donations/lightning/check/${encodeURIComponent(
          activeInvoice.paymentHash
        )}?provider=${encodeURIComponent(activeInvoice.provider)}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        paid?: boolean;
        expired?: boolean;
        txRef?: string;
        error?: string;
      };
      if (!res.ok) {
        toast(data.error || 'Unable to check invoice status.', 'error');
        return;
      }
      if (data.paid) {
        setActiveInvoice((prev) =>
          prev ? { ...prev, status: 'verified', txRef: data.txRef || prev.paymentHash } : prev
        );
        toast('Payment verified by Lightning provider! Thank you for your support.', 'success');
      } else if (data.expired) {
        setActiveInvoice((prev) => (prev ? { ...prev, status: 'expired' } : prev));
        toast('This invoice has expired unpaid. Generate a new invoice to donate.', 'info');
      } else {
        toast('Payment not detected yet. Try again after completing payment in your wallet.', 'info');
      }
    } catch {
      toast('Network error checking payment status.', 'error');
    } finally {
      setCheckingInvoice(false);
    }
  };

  const supportedProjects =
    settings?.supportedProjects?.length
      ? settings.supportedProjects
      : [
          'Youth slam, poetry, and spoken word workshops',
          'Theatre, music, dance, and visual arts productions',
          'Cultural preservation and community events across Burundi',
        ];

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Branded Hero Header */}
      <section className="rounded-2xl overflow-hidden bg-[#080909] text-white border border-[#222427]">
        <div className="p-6 sm:p-8 lg:p-10 flex flex-col sm:flex-row sm:items-center gap-6">
          <img
            src={branding.logoUrl || BRAND_ASSETS.logo}
            alt="Umurundi Arts Team"
            className="w-20 h-20 rounded-2xl object-cover border border-white/15 bg-black shrink-0"
          />
          <div className="space-y-2 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B51F2C]">
              <Heart className="w-3.5 h-3.5" />
              Support Umurundi Arts Team
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              SUPPORT OUR ARTISTIC MISSION
            </h1>
            <p className="text-sm text-neutral-300 max-w-2xl leading-relaxed">
              {settings?.publicDonationMessage ||
                'Your contribution helps us promote creativity, develop young talents and preserve Burundian culture.'}
            </p>
          </div>
        </div>
        <div className="h-1 bg-gradient-to-r from-[#B51F2C] via-[#176B42] to-[#B51F2C]" />
      </section>

      {/* Main Donation Flow */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 sm:p-6 space-y-6">
          {/* Payment Method Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setMethod('lumicash');
                setLumiReceipt(null);
              }}
              className={`p-4 rounded-xl border text-left transition-colors space-y-1.5 ${
                method === 'lumicash'
                  ? 'border-[#176B42] bg-[#176B42]/8 dark:bg-[#176B42]/15'
                  : 'border-neutral-200 dark:border-[#262729] hover:border-neutral-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Smartphone className={`w-5 h-5 ${method === 'lumicash' ? 'text-[#176B42]' : 'text-neutral-500'}`} />
                <span className="font-mono text-[10px] font-semibold uppercase text-neutral-500">FBu</span>
              </div>
              <p className="font-display text-sm font-bold">Lumicash</p>
              <p className="text-[11px] text-neutral-500">Burundian Francs · Mobile Money</p>
            </button>

            <button
              type="button"
              onClick={() => setMethod('lightning')}
              className={`p-4 rounded-xl border text-left transition-colors space-y-1.5 ${
                method === 'lightning'
                  ? 'border-[#B51F2C] bg-[#B51F2C]/8 dark:bg-[#B51F2C]/15'
                  : 'border-neutral-200 dark:border-[#262729] hover:border-neutral-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-0.5 font-bold text-base ${method === 'lightning' ? 'text-[#B51F2C]' : 'text-neutral-500'}`}>
                  ₿ <Zap className="w-4 h-4" />
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase text-neutral-500">SATS</span>
              </div>
              <p className="font-display text-sm font-bold">Bitcoin Lightning</p>
              <p className="text-[11px] text-neutral-500">Global · Instant Satoshis</p>
            </button>
          </div>

          {/* Honeypot anti-spam field */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          {/* Shared Optional Donor Details */}
          <div className="space-y-3 pt-1 border-t border-neutral-200 dark:border-[#222427]">
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Supporter Information (Optional)
              </p>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => {
                    setAnonymous(e.target.checked);
                    if (e.target.checked) setShowPublicly(false);
                  }}
                />
                Donate anonymously
              </label>
            </div>

            {!anonymous && (
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  maxLength={160}
                  value={donorEmail}
                  onChange={(e) => setDonorEmail(e.target.value)}
                  placeholder="Email for receipt (optional, kept private)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>
            )}

            <textarea
              rows={2}
              maxLength={500}
              value={publicMessage}
              onChange={(e) => setPublicMessage(e.target.value)}
              placeholder="Short message of encouragement (optional)"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            />

            {!anonymous && (
              <label className="inline-flex items-start gap-2 text-xs text-neutral-600 dark:text-neutral-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPublicly}
                  onChange={(e) => setShowPublicly(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to displaying my name and message publicly once verified (email and transaction reference are never published).
                </span>
              </label>
            )}
          </div>

          {/* METHOD A: LUMICASH */}
          {method === 'lumicash' && (
            <div className="space-y-4 pt-3 border-t border-neutral-200 dark:border-[#222427]">
              {!lumicashReady ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2 text-sm text-amber-800 dark:text-amber-300">
                  <p className="font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Lumicash Payment Details Not Yet Configured
                  </p>
                  <p className="text-xs leading-relaxed">
                    To protect supporters, no phone number or merchant code is displayed until the Super Admin configures the verified official Lumicash account in Administration.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveView('admin')}
                      className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#080909] text-white"
                    >
                      Configure Lumicash in Admin
                    </button>
                  )}
                </div>
              ) : lumiReceipt ? (
                <div className="rounded-xl border border-[#176B42]/40 bg-[#176B42]/10 p-5 space-y-3">
                  <p className="font-display text-base font-bold text-[#176B42] flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Donation Submitted — Pending Verification
                  </p>
                  <p className="text-sm text-neutral-700 dark:text-neutral-200">
                    Thank you! Your Lumicash donation of{' '}
                    <strong className="font-mono tabular-nums">{formatFbu(lumiReceipt.amountFbu)}</strong>{' '}
                    (Reference: <span className="font-mono">{lumiReceipt.txRef}</span>) has been recorded for Treasurer verification.
                  </p>
                  <p className="text-xs text-neutral-500">
                    Receipt ID: <span className="font-mono">{lumiReceipt.id}</span> · Status updates only after official confirmation.
                  </p>
                  <button
                    type="button"
                    onClick={() => setLumiReceipt(null)}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-[#176B42] text-white"
                  >
                    Make Another Donation
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmitLumicash(e)} className="space-y-4">
                  {/* Verified Official Account Instructions */}
                  <div className="rounded-xl border border-[#176B42]/30 bg-[#176B42]/5 p-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#176B42] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Official Verified Lumicash Account
                    </p>
                    <div className="grid sm:grid-cols-2 gap-3 text-sm pt-1">
                      <div>
                        <p className="text-[11px] text-neutral-500">Lumicash Number</p>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-base tabular-nums">
                            {settings!.lumicashNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText('lumi-num', settings!.lumicashNumber)}
                            className="p-1 text-neutral-500 hover:text-[#176B42]"
                            title="Copy number"
                          >
                            {copiedKey === 'lumi-num' ? (
                              <Check className="w-3.5 h-3.5 text-[#176B42]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      {settings!.lumicashMerchantCode && (
                        <div>
                          <p className="text-[11px] text-neutral-500">Merchant Code</p>
                          <span className="font-mono font-bold text-base">
                            {settings!.lumicashMerchantCode}
                          </span>
                        </div>
                      )}
                      {settings!.lumicashAccountName && (
                        <div className="sm:col-span-2">
                          <p className="text-[11px] text-neutral-500">Account Holder Name</p>
                          <span className="font-semibold">{settings!.lumicashAccountName}</span>
                        </div>
                      )}
                    </div>
                    {settings!.lumicashInstructions && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 whitespace-pre-line pt-1">
                        {settings!.lumicashInstructions}
                      </p>
                    )}
                  </div>

                  {/* Preset Amounts */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-neutral-500">Select Amount (FBu)</p>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {LUMICASH_PRESETS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setFbuAmount(String(amt))}
                          className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold border tabular-nums ${
                            numericFbu === amt
                              ? 'bg-[#176B42] border-[#176B42] text-white'
                              : 'border-neutral-200 dark:border-[#262729] hover:border-[#176B42]'
                          }`}
                        >
                          {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={100}
                      max={100000000}
                      required
                      value={fbuAmount}
                      onChange={(e) => setFbuAmount(e.target.value)}
                      placeholder="Custom amount in FBu"
                      className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm font-mono tabular-nums"
                    />
                  </div>

                  {/* Transaction Reference & Optional Proof */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 mb-1">
                        Lumicash Transaction Reference *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        maxLength={120}
                        value={txReference}
                        onChange={(e) => setTxReference(e.target.value)}
                        placeholder="Enter the transaction ID from your Lumicash SMS confirmation"
                        className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm font-mono"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={proofInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleProofUpload(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingProof}
                        onClick={() => proofInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingProof ? 'Compressing...' : proofUrl ? 'Replace Proof Screenshot' : 'Attach Proof of Payment (Optional)'}
                      </button>
                      {proofUrl && (
                        <span className="text-xs text-[#176B42] font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Screenshot attached
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingLumi}
                    className="w-full py-3 rounded-xl text-sm font-semibold bg-[#176B42] hover:bg-[#145C38] text-white disabled:opacity-50"
                  >
                    {submittingLumi
                      ? 'Submitting...'
                      : `Submit ${formatFbu(numericFbu)} Donation for Verification`}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* METHOD B: BITCOIN LIGHTNING */}
          {method === 'lightning' && (
            <div className="space-y-4 pt-3 border-t border-neutral-200 dark:border-[#222427]">
              {!activeLightningProviderAvailable ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2 text-sm text-amber-800 dark:text-amber-300">
                  <p className="font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Bitcoin Lightning Provider Not Yet Connected
                  </p>
                  <p className="text-xs leading-relaxed">
                    Real BOLT11 Lightning invoices and automatic payment verification require configuring one supported provider on the server (<strong>Blink</strong>, <strong>BTCPay Server</strong>, or <strong>LNbits</strong>). No simulated invoices or wallet addresses are ever shown.
                  </p>
                  <p className="text-xs font-mono">
                    Conversion reference: 1 BTC = 100,000,000 sats ({numericSats.toLocaleString()} sats = {formatBtcFromSats(numericSats)} BTC)
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveView('admin')}
                      className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#080909] text-white"
                    >
                      Open Donation Settings
                    </button>
                  )}
                </div>
              ) : activeInvoice ? (
                <div className="rounded-xl border border-neutral-200 dark:border-[#2A2D32] bg-neutral-50 dark:bg-[#17191C] p-5 space-y-4 text-center">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wide text-[#B51F2C]">
                      {activeInvoice.provider} Invoice
                    </span>
                    <span className="font-mono tabular-nums inline-flex items-center gap-1 text-neutral-500">
                      <Clock className="w-3.5 h-3.5" />
                      {activeInvoice.status === 'verified'
                        ? 'PAID'
                        : activeInvoice.status === 'expired'
                        ? 'EXPIRED'
                        : `Expires in ${formatCountdown(activeInvoice.expiresAtIso, nowMs)}`}
                    </span>
                  </div>

                  {activeInvoice.status === 'verified' ? (
                    <div className="py-6 space-y-2 text-[#176B42]">
                      <CheckCircle2 className="w-12 h-12 mx-auto" />
                      <p className="font-display text-xl font-bold">Payment Verified!</p>
                      <p className="text-sm font-mono tabular-nums">
                        {activeInvoice.amountSats.toLocaleString()} sats ({formatBtcFromSats(activeInvoice.amountSats)} BTC)
                      </p>
                      {activeInvoice.txRef && (
                        <p className="text-[11px] font-mono text-neutral-500 break-all">
                          Ref: {activeInvoice.txRef}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="inline-block p-3 bg-white rounded-xl border border-neutral-200">
                        <QRCodeSVG value={`lightning:${activeInvoice.paymentRequest}`} size={200} />
                      </div>

                      <div>
                        <p className="font-mono text-xl font-bold tabular-nums">
                          {activeInvoice.amountSats.toLocaleString()} sats
                        </p>
                        <p className="font-mono text-xs text-neutral-500 tabular-nums">
                          {formatBtcFromSats(activeInvoice.amountSats)} BTC
                        </p>
                      </div>

                      <div className="flex items-center gap-2 max-w-md mx-auto">
                        <input
                          type="text"
                          readOnly
                          value={activeInvoice.paymentRequest}
                          className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121314] px-2.5 py-2 text-[11px] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void copyText('ln-inv', activeInvoice.paymentRequest)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium bg-[#080909] text-white shrink-0"
                        >
                          {copiedKey === 'ln-inv' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy
                        </button>
                      </div>

                      <div className="flex flex-wrap justify-center gap-2.5">
                        <button
                          type="button"
                          disabled={checkingInvoice}
                          onClick={() => void handleCheckInvoice()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#176B42] hover:bg-[#145C38] text-white disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${checkingInvoice ? 'animate-spin' : ''}`} />
                          {checkingInvoice ? 'Verifying...' : 'Check Payment Status'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(null)}
                          className="px-4 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
                        >
                          New Amount
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-neutral-500">Select Amount (Satoshis)</p>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {SATS_PRESETS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSatsAmount(String(s))}
                          className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold border tabular-nums ${
                            numericSats === s
                              ? 'bg-[#B51F2C] border-[#B51F2C] text-white'
                              : 'border-neutral-200 dark:border-[#262729] hover:border-[#B51F2C]'
                          }`}
                        >
                          {s.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={100}
                      max={SATS_PER_BTC}
                      value={satsAmount}
                      onChange={(e) => setSatsAmount(e.target.value)}
                      placeholder="Custom amount in sats"
                      className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm font-mono tabular-nums"
                    />
                    <p className="text-xs font-mono text-neutral-500 tabular-nums">
                      = {formatBtcFromSats(numericSats)} BTC (1 BTC = 100,000,000 sats)
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={generatingInvoice}
                    onClick={() => void handleGenerateLightning()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold bg-[#B51F2C] hover:bg-[#991924] text-white disabled:opacity-50"
                  >
                    <Zap className="w-4 h-4" />
                    {generatingInvoice
                      ? 'Generating Unique Invoice...'
                      : `Generate ${numericSats.toLocaleString()} sats Lightning Invoice`}
                  </button>
                  <p className="text-[11px] text-neutral-500 text-center">
                    We never ask for recovery phrases or private keys. Donations are marked paid only after server verification.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Side Column: Transparency & Mission Impact */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#176B42]" />
              Public Transparency
            </h2>
            <div className="grid grid-cols-1 gap-3">
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#17191C] border border-neutral-200 dark:border-[#262729]">
                <p className="text-[11px] text-neutral-500">Confirmed Lumicash Total</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#176B42]">
                  {loadingMeta ? '—' : formatFbu(stats.totalFbu)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#17191C] border border-neutral-200 dark:border-[#262729]">
                <p className="text-[11px] text-neutral-500">Confirmed Bitcoin Lightning Total</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B51F2C]">
                  {loadingMeta ? '—' : `${stats.totalSats.toLocaleString()} sats`}
                </p>
                <p className="font-mono text-[10px] text-neutral-500 tabular-nums">
                  {formatBtcFromSats(stats.totalSats)} BTC
                </p>
              </div>
              <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 px-1">
                <span>Confirmed donations</span>
                <span className="font-mono font-semibold tabular-nums">
                  {loadingMeta ? '—' : stats.verifiedDonationCount}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              FBu and satoshis are reported separately and are never combined into one total without an explicit, verified conversion rate.
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold">Supported Initiatives</h3>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
              {supportedProjects.map((proj) => (
                <li key={proj} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B51F2C] shrink-0" />
                  <span>{proj}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Published Transparency Reports & Consented Supporters */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#176B42]" />
            Approved Utilization Reports
          </h2>
          {reports.length === 0 ? (
            <p className="text-xs text-neutral-500">
              No public donation utilization reports have been published yet.
            </p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {reports.map((rep) => (
                <div key={rep.id} className="py-3 space-y-1 text-xs">
                  <p className="font-semibold text-neutral-900 dark:text-white">
                    {rep.reportingPeriod}
                  </p>
                  <p className="font-mono tabular-nums text-neutral-500">
                    {formatFbu(rep.totalFbu)} · {rep.totalSats.toLocaleString()} sats · {rep.verifiedDonationCount} confirmed
                  </p>
                  {rep.summary && (
                    <p className="text-neutral-600 dark:text-neutral-400">{rep.summary}</p>
                  )}
                  {rep.reportDocument && rep.reportDocument.startsWith('https://') && (
                    <a
                      href={rep.reportDocument}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#176B42] hover:underline font-medium"
                    >
                      View report document <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#B51F2C]" />
            Public Supporters (With Consent)
          </h2>
          {supporters.length === 0 ? (
            <p className="text-xs text-neutral-500">
              Verified supporters who opt in to public recognition will appear here. Anonymous donors are always kept strictly private.
            </p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {supporters.map((s) => (
                <div key={s.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-900 dark:text-white">{s.displayName}</p>
                    {s.publicMessage && (
                      <p className="text-neutral-500 mt-0.5">{s.publicMessage}</p>
                    )}
                  </div>
                  <span className="font-mono font-semibold tabular-nums shrink-0 text-neutral-700 dark:text-neutral-200">
                    {s.paymentMethod === 'lumicash'
                      ? formatFbu(s.amountFbu)
                      : `${s.amountSats.toLocaleString()} sats`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
