import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { formatFbu } from '../lib/assets';
import { db } from '../lib/firebase';
import type {
  DonationErrorLog,
  DonationItem,
  DonationReport,
  DonationSettings,
  LightningProvider,
} from '../lib/types';

type PanelTab = 'ledger' | 'settings' | 'reports' | 'errors';

interface ProviderStatusConfig {
  lightningConfigured: boolean;
  lightningProviders: { blink: boolean; btcpay: boolean; lnbits: boolean };
  lumicashApiConfigured: boolean;
  webhookSecretConfigured: boolean;
}

function formatTs(ts?: { toDate?: () => Date }): string {
  if (!ts?.toDate) return '—';
  return ts.toDate().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusPill({ status }: { status: string }) {
  const cls =
    status === 'verified' || status === 'published' || status === 'ready'
      ? 'text-[#176B42] border-[#176B42]/30 bg-[#176B42]/10'
      : status === 'pending' || status === 'draft'
      ? 'text-amber-700 dark:text-amber-400 border-amber-500/30 bg-amber-500/10'
      : 'text-[#B51F2C] border-[#B51F2C]/30 bg-[#B51F2C]/10';
  return (
    <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}

export function AdminDonationsPanel() {
  const { user, isSuperAdmin, hasAnyRole, can, getIdToken, toast } = useApp();

  const canRead =
    isSuperAdmin ||
    hasAnyRole(['admin', 'treasurer', 'president']) ||
    can('finances.read');
  const canWrite =
    isSuperAdmin || hasAnyRole(['treasurer']) || can('finances.create');

  const [tab, setTab] = useState<PanelTab>('ledger');
  const [loading, setLoading] = useState(true);
  const [donations, setDonations] = useState<DonationItem[]>([]);
  const [reports, setReports] = useState<DonationReport[]>([]);
  const [errorLogs, setErrorLogs] = useState<DonationErrorLog[]>([]);
  const [providerStatus, setProviderStatus] = useState<ProviderStatusConfig | null>(null);

  // Filters
  const [methodFilter, setMethodFilter] = useState<'all' | 'lumicash' | 'lightning'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected' | 'expired'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Actions
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);

  // Settings form
  const [settings, setSettings] = useState<DonationSettings>({
    lumicashEnabled: false,
    lumicashNumber: '',
    lumicashMerchantCode: '',
    lumicashAccountName: '',
    lumicashInstructions:
      'Send your contribution via Lumicash to the official number above, then enter your SMS transaction reference below for verification.',
    lightningEnabled: false,
    lightningProvider: 'none',
    publicDonationMessage:
      'Your contribution helps us promote creativity, develop young talents and preserve Burundian culture.',
    supportedProjects: [
      'Youth slam, poetry, and spoken word workshops',
      'Theatre, music, dance, and visual arts productions',
      'Cultural preservation and community events across Burundi',
    ],
    updatedBy: '',
  });
  const [projectsText, setProjectsText] = useState(settings.supportedProjects.join('\n'));
  const [savingSettings, setSavingSettings] = useState(false);

  // Report form
  const [rPeriod, setRPeriod] = useState('');
  const [rSummary, setRSummary] = useState('');
  const [rDocUrl, setRDocUrl] = useState('');
  const [rConversionNote, setRConversionNote] = useState(
    'FBu and satoshis are reported separately without applying an estimated exchange rate.'
  );
  const [rStatus, setRStatus] = useState<'draft' | 'published'>('published');
  const [savingReport, setSavingReport] = useState(false);

  const authFetch = async (path: string, init?: RequestInit) => {
    const token = await getIdToken();
    return fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers || {}),
      },
    });
  };

  const loadAll = async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [donSnap, cfgSnap, repSnap, errSnap, srvRes] = await Promise.all([
        getDocs(query(collection(db, 'donations'), limit(200))).catch(() => null),
        getDoc(doc(db, 'donation_settings', 'config')).catch(() => null),
        getDocs(query(collection(db, 'donation_reports'), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'donation_error_logs'), limit(60))).catch(() => null),
        fetch('/api/v1/donations/status-config').catch(() => null),
      ]);
      if (donSnap) {
        const list = donSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DonationItem, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setDonations(list);
      }
      if (cfgSnap && cfgSnap.exists()) {
        const d = cfgSnap.data() as DonationSettings;
        setSettings(d);
        setProjectsText((d.supportedProjects || []).join('\n'));
      }
      if (repSnap) {
        const list = repSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DonationReport, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReports(list);
      }
      if (errSnap) {
        const list = errSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DonationErrorLog, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setErrorLogs(list);
      }
      if (srvRes && srvRes.ok) {
        setProviderStatus((await srvRes.json()) as ProviderStatusConfig);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [canRead]);

  const metrics = useMemo(() => {
    let totalFbu = 0;
    let totalSats = 0;
    let verifiedCount = 0;
    let pendingCount = 0;
    for (const d of donations) {
      if (d.paymentStatus === 'verified') {
        verifiedCount += 1;
        if (d.paymentMethod === 'lumicash') totalFbu += Number(d.amountFbu || 0);
        if (d.paymentMethod === 'lightning') totalSats += Number(d.amountSats || 0);
      } else if (d.paymentStatus === 'pending') {
        pendingCount += 1;
      }
    }
    return { totalFbu, totalSats, verifiedCount, pendingCount };
  }, [donations]);

  const filteredDonations = useMemo(() => {
    return donations.filter((d) => {
      if (methodFilter !== 'all' && d.paymentMethod !== methodFilter) return false;
      if (statusFilter !== 'all' && d.paymentStatus !== statusFilter) return false;
      if (dateFrom || dateTo) {
        const iso = d.createdAt?.toDate ? d.createdAt.toDate().toISOString().slice(0, 10) : '';
        if (dateFrom && iso < dateFrom) return false;
        if (dateTo && iso > dateTo) return false;
      }
      return true;
    });
  }, [donations, methodFilter, statusFilter, dateFrom, dateTo]);

  if (!canRead) {
    return (
      <div className="py-12 text-center max-w-md mx-auto space-y-2">
        <Lock className="w-7 h-7 mx-auto text-[#B51F2C]" />
        <h3 className="font-display text-lg font-semibold">Financial Access Restricted</h3>
        <p className="text-xs text-neutral-500">
          Only the Super Admin, authorized Treasurer, or President can view donation records.
        </p>
      </div>
    );
  }

  const handleVerifyLumicash = async (d: DonationItem, decision: 'verified' | 'rejected') => {
    if (!canWrite) return;
    setBusyId(d.id);
    try {
      const res = await authFetch(`/api/v1/admin/donations/${d.id}/verify-lumicash`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: decision === 'verified' ? 'Verified via Lumicash receipt' : 'Could not confirm receipt',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || 'Action failed.', 'error');
        return;
      }
      toast(
        decision === 'verified'
          ? 'Lumicash donation verified and added to transparency totals.'
          : 'Donation marked rejected.',
        decision === 'verified' ? 'success' : 'info'
      );
      await loadAll();
    } catch {
      toast('Network error during verification.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyLightning = async (d: DonationItem) => {
    if (!canWrite) return;
    setBusyId(d.id);
    try {
      const res = await authFetch(`/api/v1/admin/donations/${d.id}/verify-lightning`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        paid?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        toast(data.error || 'Unable to check Lightning provider.', 'error');
        return;
      }
      toast(
        data.paid
          ? 'Lightning invoice confirmed PAID and added to transparency totals!'
          : data.message || 'Not paid yet.',
        data.paid ? 'success' : 'info'
      );
      await loadAll();
    } catch {
      toast('Network error checking Lightning payment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReconcile = async () => {
    if (!canWrite) return;
    setReconciling(true);
    try {
      const res = await authFetch('/api/v1/admin/donations/reconcile-stats', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || 'Failed to reconcile stats.', 'error');
        return;
      }
      toast('Public transparency totals reconciled strictly from verified donations.', 'success');
      await loadAll();
    } catch {
      toast('Network error reconciling totals.', 'error');
    } finally {
      setReconciling(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isSuperAdmin) return;
    setSavingSettings(true);
    try {
      const supportedProjects = projectsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      await setDoc(doc(db, 'donation_settings', 'config'), {
        lumicashEnabled: Boolean(settings.lumicashEnabled),
        lumicashNumber: settings.lumicashNumber.trim().slice(0, 40),
        lumicashMerchantCode: settings.lumicashMerchantCode.trim().slice(0, 60),
        lumicashAccountName: settings.lumicashAccountName.trim().slice(0, 120),
        lumicashInstructions: settings.lumicashInstructions.trim().slice(0, 1500),
        lightningEnabled: Boolean(settings.lightningEnabled),
        lightningProvider: settings.lightningProvider,
        publicDonationMessage: settings.publicDonationMessage.trim().slice(0, 800),
        supportedProjects,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      toast('Donation payment settings saved.', 'success');
      await loadAll();
    } catch {
      toast('Could not save settings. Super Admin permissions required.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canWrite || !rPeriod.trim()) return;
    setSavingReport(true);
    try {
      await addDoc(collection(db, 'donation_reports'), {
        reportingPeriod: rPeriod.trim().slice(0, 120),
        totalFbu: metrics.totalFbu,
        totalSats: metrics.totalSats,
        verifiedDonationCount: metrics.verifiedCount,
        summary: rSummary.trim().slice(0, 2000),
        reportDocument: rDocUrl.trim().slice(0, 500),
        conversionNote: rConversionNote.trim().slice(0, 400),
        publicationStatus: rStatus,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setRPeriod('');
      setRSummary('');
      setRDocUrl('');
      toast('Transparency report created.', 'success');
      await loadAll();
    } catch {
      toast('Failed to create report.', 'error');
    } finally {
      setSavingReport(false);
    }
  };

  const toggleReportStatus = async (rep: DonationReport) => {
    if (!canWrite) return;
    try {
      await updateDoc(doc(db, 'donation_reports', rep.id), {
        publicationStatus: rep.publicationStatus === 'published' ? 'draft' : 'published',
      });
      toast('Report status updated.', 'success');
      await loadAll();
    } catch {
      toast('Failed to update report.', 'error');
    }
  };

  const deleteReport = async (repId: string) => {
    if (!canWrite) return;
    try {
      await deleteDoc(doc(db, 'donation_reports', repId));
      setReports((prev) => prev.filter((r) => r.id !== repId));
      toast('Report deleted.', 'info');
    } catch {
      toast('Failed to delete report.', 'error');
    }
  };

  const exportCsv = () => {
    const header = [
      'id',
      'date',
      'method',
      'status',
      'amountFbu',
      'amountSats',
      'donorName',
      'anonymous',
      'donorEmail',
      'transactionReference',
      'publicMessage',
    ];
    const rows = filteredDonations.map((d) =>
      [
        d.id,
        formatTs(d.createdAt),
        d.paymentMethod,
        d.paymentStatus,
        d.amountFbu,
        d.amountSats,
        d.anonymous ? 'Anonymous' : d.donorName,
        d.anonymous ? 'true' : 'false',
        d.donorEmail || '',
        d.transactionReference || '',
        (d.publicMessage || '').replace(/"/g, '""'),
      ]
        .map((v) => `"${v}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uat-donations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#176B42]" />
            Donations Management (Lumicash &amp; Lightning)
          </h2>
          <p className="text-xs text-neutral-500">
            Verify manual Lumicash receipts, check Lightning invoices, configure official payment details, and publish transparency reports.
          </p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={reconciling}
              onClick={() => void handleReconcile()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
              Reconcile Public Totals
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#080909] dark:bg-white text-white dark:text-[#080909]"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip — Separate FBu and sats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
          <p className="text-xs text-neutral-500">Verified Lumicash (FBu)</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#176B42]">
            {formatFbu(metrics.totalFbu)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
          <p className="text-xs text-neutral-500">Verified Lightning (sats)</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#B51F2C]">
            {metrics.totalSats.toLocaleString()} sats
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
          <p className="text-xs text-neutral-500">Pending Verification</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {metrics.pendingCount}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
          <p className="text-xs text-neutral-500">Confirmed Donations</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
            {metrics.verifiedCount}
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 dark:border-[#222427]">
        {([
          { id: 'ledger', label: `Ledger (${donations.length})` },
          { id: 'settings', label: 'Payment Settings' },
          { id: 'reports', label: `Transparency Reports (${reports.length})` },
          { id: 'errors', label: `Payment Errors (${errorLogs.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'border-[#B51F2C] text-neutral-900 dark:text-white'
                : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-xs text-neutral-500 py-4">Loading financial records...</p>}

      {/* LEDGER */}
      {!loading && tab === 'ledger' && (
        <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | 'lumicash' | 'lightning')}
              className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Methods</option>
              <option value="lumicash">Lumicash (FBu)</option>
              <option value="lightning">Bitcoin Lightning (sats)</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="expired">Expired</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-1.5 text-xs"
            />
          </div>

          {filteredDonations.length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">No donations match your filters.</p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {filteredDonations.map((d) => (
                <div key={d.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {d.paymentMethod === 'lumicash' ? (
                        <Smartphone className="w-4 h-4 text-[#176B42] shrink-0" />
                      ) : (
                        <Zap className="w-4 h-4 text-[#B51F2C] shrink-0" />
                      )}
                      <span className="font-mono font-bold text-sm tabular-nums">
                        {d.paymentMethod === 'lumicash'
                          ? formatFbu(d.amountFbu)
                          : `${d.amountSats.toLocaleString()} sats`}
                      </span>
                      <StatusPill status={d.paymentStatus} />
                      {d.anonymous && (
                        <span className="text-[10px] uppercase tracking-wide font-medium text-neutral-500">
                          Anonymous
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      {d.anonymous ? 'Anonymous Supporter' : d.donorName}
                      {!d.anonymous && d.donorEmail ? ` · ${d.donorEmail}` : ''} ·{' '}
                      <span className="font-mono text-[11px]">{formatTs(d.createdAt)}</span>
                    </p>
                    {d.transactionReference && (
                      <p className="text-[11px] font-mono text-neutral-500 break-all">
                        Ref: {d.transactionReference}
                      </p>
                    )}
                    {d.publicMessage && (
                      <p className="text-xs text-neutral-500 italic">“{d.publicMessage}”</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {d.proofUrl && (
                      <button
                        type="button"
                        onClick={() => setProofModalUrl(d.proofUrl || null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
                      >
                        <Eye className="w-3.5 h-3.5" /> Proof
                      </button>
                    )}
                    {canWrite && d.paymentMethod === 'lumicash' && d.paymentStatus === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === d.id}
                          onClick={() => void handleVerifyLumicash(d, 'verified')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#176B42] text-white disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                        </button>
                        <button
                          type="button"
                          disabled={busyId === d.id}
                          onClick={() => void handleVerifyLumicash(d, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#B51F2C]/40 text-[#B51F2C] disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {canWrite && d.paymentMethod === 'lightning' && d.paymentStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => void handleVerifyLightning(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#B51F2C] text-white disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busyId === d.id ? 'animate-spin' : ''}`} />
                        Check Provider
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* PAYMENT SETTINGS */}
      {!loading && tab === 'settings' && (
        <div className="space-y-6">
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold flex items-center gap-2">
              <Server className="w-4 h-4 text-[#176B42]" />
              Server Payment Provider Credentials (Read-only)
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between">
                <span>Blink API</span>
                <StatusPill status={providerStatus?.lightningProviders.blink ? 'ready' : 'unconfigured'} />
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between">
                <span>BTCPay Server</span>
                <StatusPill status={providerStatus?.lightningProviders.btcpay ? 'ready' : 'unconfigured'} />
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between">
                <span>LNbits API</span>
                <StatusPill status={providerStatus?.lightningProviders.lnbits ? 'ready' : 'unconfigured'} />
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between">
                <span>Webhook Secret</span>
                <StatusPill status={providerStatus?.webhookSecretConfigured ? 'ready' : 'unconfigured'} />
              </div>
            </div>
            <p className="text-[11px] text-neutral-500">
              Secret API keys and webhook secrets are configured strictly as server environment variables and are never entered or stored in the database.
            </p>
          </section>

          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-5"
          >
            <h3 className="font-display text-base font-semibold">
              Official Public Donation Configuration {!isSuperAdmin && '(Read-only — Super Admin only)'}
            </h3>

            <div className="space-y-3 border-b border-neutral-200 dark:border-[#222427] pb-5">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={settings.lumicashEnabled}
                  onChange={(e) => setSettings((p) => ({ ...p, lumicashEnabled: e.target.checked }))}
                />
                Enable Lumicash Donations (FBu)
              </label>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  maxLength={40}
                  value={settings.lumicashNumber}
                  onChange={(e) => setSettings((p) => ({ ...p, lumicashNumber: e.target.value }))}
                  placeholder="Verified Lumicash number"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  maxLength={60}
                  value={settings.lumicashMerchantCode}
                  onChange={(e) => setSettings((p) => ({ ...p, lumicashMerchantCode: e.target.value }))}
                  placeholder="Merchant code (optional)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  maxLength={120}
                  value={settings.lumicashAccountName}
                  onChange={(e) => setSettings((p) => ({ ...p, lumicashAccountName: e.target.value }))}
                  placeholder="Account holder name"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                disabled={!isSuperAdmin}
                maxLength={1500}
                value={settings.lumicashInstructions}
                onChange={(e) => setSettings((p) => ({ ...p, lumicashInstructions: e.target.value }))}
                placeholder="Payment instructions shown to supporters"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-3 border-b border-neutral-200 dark:border-[#222427] pb-5">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={settings.lightningEnabled}
                  onChange={(e) => setSettings((p) => ({ ...p, lightningEnabled: e.target.checked }))}
                />
                Enable Bitcoin Lightning Donations (sats)
              </label>
              <select
                disabled={!isSuperAdmin}
                value={settings.lightningProvider}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, lightningProvider: e.target.value as LightningProvider }))
                }
                className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              >
                <option value="none">None (Disabled)</option>
                <option value="blink">Blink</option>
                <option value="btcpay">BTCPay Server</option>
                <option value="lnbits">LNbits</option>
              </select>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Public Donation Subtitle / Message
                </label>
                <textarea
                  rows={2}
                  disabled={!isSuperAdmin}
                  maxLength={800}
                  value={settings.publicDonationMessage}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, publicDonationMessage: e.target.value }))
                  }
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Supported Projects (one per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!isSuperAdmin}
                  value={projectsText}
                  onChange={(e) => setProjectsText(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {isSuperAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B42] hover:bg-[#145C38] text-white disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingSettings ? 'Saving...' : 'Save Payment Settings'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TRANSPARENCY REPORTS */}
      {!loading && tab === 'reports' && (
        <div className="space-y-6">
          {canWrite && (
            <form
              onSubmit={(e) => void handleCreateReport(e)}
              className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-semibold">
                Publish Utilization Report (Snapshots Current Verified Totals)
              </h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={rPeriod}
                  onChange={(e) => setRPeriod(e.target.value)}
                  placeholder="Reporting period (e.g., Q4 2026)"
                  className="sm:col-span-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <select
                  value={rStatus}
                  onChange={(e) => setRStatus(e.target.value as 'draft' | 'published')}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={rSummary}
                onChange={(e) => setRSummary(e.target.value)}
                placeholder="How verified contributions supported Umurundi Arts Team activities..."
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="url"
                  value={rDocUrl}
                  onChange={(e) => setRDocUrl(e.target.value)}
                  placeholder="Report PDF/document link (optional, https://)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={rConversionNote}
                  onChange={(e) => setRConversionNote(e.target.value)}
                  placeholder="Currency separation note"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
                <span className="font-mono tabular-nums">
                  Snapshot: {formatFbu(metrics.totalFbu)} · {metrics.totalSats.toLocaleString()} sats · {metrics.verifiedCount} confirmed
                </span>
                <button
                  type="submit"
                  disabled={savingReport}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#176B42] text-white disabled:opacity-50"
                >
                  {savingReport ? 'Saving...' : 'Create Report'}
                </button>
              </div>
            </form>
          )}

          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#176B42]" />
              Existing Reports
            </h3>
            {reports.length === 0 ? (
              <p className="text-xs text-neutral-500">No transparency reports created yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {reports.map((rep) => (
                  <div key={rep.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{rep.reportingPeriod}</span>
                        <StatusPill status={rep.publicationStatus} />
                      </div>
                      <p className="font-mono tabular-nums text-neutral-500">
                        {formatFbu(rep.totalFbu)} · {rep.totalSats.toLocaleString()} sats · {rep.verifiedDonationCount} verified
                      </p>
                      {rep.reportDocument && rep.reportDocument.startsWith('https://') && (
                        <a
                          href={rep.reportDocument}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#176B42] hover:underline"
                        >
                          Open document <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {canWrite && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void toggleReportStatus(rep)}
                          className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700"
                        >
                          {rep.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteReport(rep.id)}
                          className="p-1 text-neutral-400 hover:text-[#B51F2C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PAYMENT ERRORS */}
      {!loading && tab === 'errors' && (
        <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#B51F2C]" />
            Payment Provider Error Logs
          </h3>
          {errorLogs.length === 0 ? (
            <p className="text-xs text-neutral-500">No payment errors recorded.</p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {errorLogs.map((e) => (
                <div key={e.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold uppercase">
                      {e.provider} · {e.stage}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                      {formatTs(e.createdAt)}
                    </span>
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-400">{e.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Proof of Payment Preview Modal */}
      <Modal
        open={Boolean(proofModalUrl)}
        onClose={() => setProofModalUrl(null)}
        title="Lumicash Proof of Payment"
        maxWidthClass="max-w-lg"
      >
        {proofModalUrl && (
          <img
            src={proofModalUrl}
            alt="Payment proof"
            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 object-contain max-h-[70vh]"
          />
        )}
      </Modal>
    </div>
  );
}
