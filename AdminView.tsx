import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Database,
  Flag,
  Heart,
  History,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { logAccountStatusHistory, logAdminAction, pushNotification } from '../lib/audit';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile } from '../lib/mediaUpload';
import { seedClubSampleData } from '../lib/seedData';
import type {
  AccountStatusHistoryItem,
  AuditLogItem,
  ContentReportItem,
  MembershipRequest,
  PostItem,
} from '../lib/types';
import { AdminAiPanel } from './AdminAiPanel';
import { AdminDonationsPanel } from './AdminDonationsPanel';
import { AdminRolesPanel } from './AdminRolesPanel';
import { AdminUsersPanel } from './AdminUsersPanel';

type AdminTab = 'overview' | 'users' | 'approvals' | 'roles' | 'donations' | 'uat_ai' | 'audit' | 'moderation';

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

export function AdminView() {
  const { t } = useTranslation();
  const {
    user,
    profile,
    isSuperAdmin,
    can,
    canAny,
    branding,
    refreshBranding,
    toast,
    setActiveView,
  } = useApp();

  const hasAdminAccess = canAny([
    'users.read',
    'users.approve',
    'roles.read',
    'roles.manage',
    'audit.read',
    'settings.manage',
    'communications.create',
    'finances.read',
    'finances.create',
    'posts.moderate',
  ]);

  const canUsers = canAny(['users.read', 'users.manage_roles', 'users.manage_status']);
  const canApprovals = can('users.approve');
  const canRoles = canAny(['roles.read', 'roles.manage']);
  const canDonations = isSuperAdmin || canAny(['finances.read', 'finances.create']);
  const canAiCenter = canAny(['settings.manage', 'communications.create', 'audit.read']);
  const canAudit = can('audit.read');
  const canBranding = can('settings.manage');
  const canModerate = canAny(['posts.moderate', 'posts.delete_any']);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [counts, setCounts] = useState({ members: 0, posts: 0, events: 0, requests: 0 });
  const [pendingReqs, setPendingReqs] = useState<MembershipRequest[]>([]);
  const [recentPosts, setRecentPosts] = useState<PostItem[]>([]);
  const [contentReports, setContentReports] = useState<ContentReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [statusHistory, setStatusHistory] = useState<AccountStatusHistoryItem[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [orgName, setOrgName] = useState(branding.orgName);
  const [tagline, setTagline] = useState(branding.tagline);
  const [logoUrl, setLogoUrl] = useState(branding.logoUrl);
  const [savingBranding, setSavingBranding] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOrgName(branding.orgName);
    setTagline(branding.tagline);
    setLogoUrl(branding.logoUrl);
  }, [branding.orgName, branding.tagline, branding.logoUrl]);

  const load = async () => {
    if (!hasAdminAccess) return;
    try {
      const [mC, pC, eC, rC] = await Promise.all([
        getCountFromServer(collection(db, 'members')),
        getCountFromServer(collection(db, 'posts')),
        getCountFromServer(collection(db, 'events')),
        canApprovals
          ? getCountFromServer(
              query(collection(db, 'membershipRequests'), where('status', '==', 'pending'))
            )
          : Promise.resolve(null),
      ]);
      setCounts({
        members: mC.data().count,
        posts: pC.data().count,
        events: eC.data().count,
        requests: rC ? rC.data().count : 0,
      });

      if (canApprovals) {
        const rSnap = await getDocs(
          query(collection(db, 'membershipRequests'), where('status', '==', 'pending'), limit(40))
        );
        setPendingReqs(
          rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MembershipRequest, 'id'>) }))
        );
      }

      if (canModerate) {
        const [pSnap, repSnap] = await Promise.all([
          getDocs(query(collection(db, 'posts'), limit(30))),
          getDocs(query(collection(db, 'content_reports'), limit(40))).catch(() => null),
        ]);
        setRecentPosts(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })));
        if (repSnap) {
          const reps = repSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ContentReportItem, 'id'>),
          }));
          reps.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
          setContentReports(reps);
        }
      }

      if (canAudit) {
        const [aSnap, hSnap] = await Promise.all([
          getDocs(query(collection(db, 'auditLogs'), limit(80))),
          getDocs(query(collection(db, 'account_status_history'), limit(60))),
        ]);
        const logs = aSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AuditLogItem, 'id'>),
        }));
        logs.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setAuditLogs(logs);

        const hist = hSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AccountStatusHistoryItem, 'id'>),
        }));
        hist.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setStatusHistory(hist);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'admin-overview');
    }
  };

  useEffect(() => {
    void load();
  }, [hasAdminAccess, canApprovals, canModerate, canAudit]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.targetLabel.toLowerCase().includes(q) ||
        (l.previousRole || '').toLowerCase().includes(q) ||
        (l.newRole || '').toLowerCase().includes(q) ||
        (l.reason || '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  if (!hasAdminAccess) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-3">
        <Lock className="w-8 h-8 mx-auto text-[#C92335]" />
        <h2 className="font-display text-xl font-semibold">Administration Restricted</h2>
        <p className="text-sm text-neutral-500">
          Only authorized UMURUNDI ART TEAM roles can open this administration console.
        </p>
      </div>
    );
  }

  const actorName = profile?.displayName || user?.displayName || 'Administrator';

  const handleSeed = async () => {
    if (!user || !isSuperAdmin) return;
    setSeeding(true);
    try {
      await seedClubSampleData(user.uid, actorName);
      await logAdminAction(
        user.uid,
        actorName,
        'Seeded sample club data',
        'system',
        'Initial catalog records'
      );
      toast('Sample club data loaded into Firestore!', 'success');
      await load();
    } catch (err) {
      console.error(err);
      toast('Failed to load sample data', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const compressed = await compressImageFile(file, 512, 150000);
      setLogoUrl(compressed);
      toast('Custom logo ready — click Save to apply', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to read logo image', 'error');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !orgName.trim() || !canBranding) return;
    setSavingBranding(true);
    try {
      await setDoc(doc(db, 'settings', 'branding'), {
        orgName: orgName.trim().slice(0, 100),
        tagline: tagline.trim().slice(0, 160),
        logoUrl: logoUrl || BRAND_ASSETS.logo,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        user.uid,
        actorName,
        'Updated official branding',
        'branding',
        orgName.trim()
      );
      await refreshBranding();
      toast('Official organization branding updated', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/branding');
    } finally {
      setSavingBranding(false);
    }
  };

  const reviewReq = async (req: MembershipRequest, status: 'approved' | 'rejected') => {
    if (!user || !canApprovals) return;
    try {
      await updateDoc(doc(db, 'membershipRequests', req.id), {
        status,
        reviewNote: status === 'approved' ? 'Approved via Admin Console' : 'Declined',
        updatedAt: serverTimestamp(),
      });
      if (status === 'approved') {
        await updateDoc(doc(db, 'members', req.applicantUid), {
          status: 'active',
          role: 'member',
          roleSlugs: ['member'],
          department: req.department,
          discipline: req.discipline,
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'user_roles', req.applicantUid), {
          uid: req.applicantUid,
          roleSlugs: ['member'],
          assignedBy: user.uid,
          assignedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAccountStatusHistory({
          targetUid: req.applicantUid,
          targetName: req.fullName,
          actorUid: user.uid,
          actorName,
          changeType: 'status_change',
          previousValue: 'pending (visitor)',
          newValue: 'active (member)',
          reason: 'Membership approved in Admin Console',
        });
      }
      await logAdminAction(
        user.uid,
        actorName,
        `${status === 'approved' ? 'Approved' : 'Rejected'} membership application`,
        'membership',
        req.fullName,
        {
          targetUid: req.applicantUid,
          previousRole: 'visitor',
          newRole: status === 'approved' ? 'member' : 'visitor',
        }
      );
      await pushNotification({
        recipientUid: req.applicantUid,
        actorName,
        type: 'membership',
        title: status === 'approved' ? 'Membership approved!' : 'Membership application reviewed',
        body:
          status === 'approved'
            ? `Welcome to ${branding.orgName}. Your account now has full member access.`
            : 'Your membership request was reviewed by administration.',
        targetView: 'profile',
      });
      toast(`Application ${status}`, 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `membershipRequests/${req.id}`);
    }
  };

  const handleDeletePost = async (p: PostItem) => {
    if (!user || !canModerate) return;
    try {
      await deleteDoc(doc(db, 'posts', p.id));
      await logAdminAction(
        user.uid,
        actorName,
        'Removed community post by moderation',
        'post',
        `${p.authorName}: ${p.content.slice(0, 60)}`
      );
      toast('Post removed by moderation', 'info');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${p.id}`);
    }
  };

  const handleToggleOfficialPost = async (p: PostItem) => {
    if (!user || !canModerate) return;
    try {
      const next = !p.isOfficial;
      await updateDoc(doc(db, 'posts', p.id), {
        isOfficial: next,
        approvalStatus: 'approved',
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        user.uid,
        actorName,
        next ? 'Approved post as Official' : 'Removed Official status from post',
        'post',
        `${p.authorName}: ${p.content.slice(0, 60)}`
      );
      toast(next ? 'Approved as Official' : 'Official badge removed', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${p.id}`);
    }
  };

  const handleResolveReport = async (
    rep: ContentReportItem,
    status: 'dismissed' | 'action_taken'
  ) => {
    if (!user || !canModerate) return;
    try {
      await updateDoc(doc(db, 'content_reports', rep.id), {
        status,
        reviewedBy: user.uid,
        resolutionNote: status === 'action_taken' ? 'Content removed/moderated' : 'Dismissed by moderator',
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        user.uid,
        actorName,
        `Resolved content report (${status})`,
        'content_report',
        `${rep.targetType}: ${rep.reason}`
      );
      toast(`Report marked as ${status.replace('_', ' ')}`, 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `content_reports/${rep.id}`);
    }
  };

  const availableTabs: { id: AdminTab; label: string; show: boolean }[] = [
    { id: 'overview', label: 'Overview & Branding', show: true },
    { id: 'users', label: 'Users', show: canUsers },
    { id: 'approvals', label: `Approvals (${counts.requests})`, show: canApprovals },
    { id: 'roles', label: 'Roles & Matrix', show: canRoles },
    { id: 'donations', label: 'Donations', show: canDonations },
    { id: 'uat_ai', label: 'UAT AI Center', show: canAiCenter },
    { id: 'audit', label: 'History & Audit', show: canAudit },
    { id: 'moderation', label: 'Moderation', show: canModerate },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#C92335]" />
            {t('admin.title')}
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {t('admin.subtitle')}
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => void handleSeed()}
            disabled={seeding}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#168447] hover:bg-[#176B42] text-white whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Database className="w-4 h-4" />
            {seeding ? t('common.loading') : t('admin.loadSample')}
          </button>
        )}
      </div>

      {/* Tab Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 dark:border-[#222427]">
        {availableTabs
          .filter((item) => item.show)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'border-[#C92335] text-neutral-900 dark:text-white'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: t('home.totalMembers'), val: counts.members, onClick: () => (canUsers ? setTab('users') : setActiveView('members')) },
              { label: t('admin.pendingReqs'), val: counts.requests, onClick: () => (canApprovals ? setTab('approvals') : setActiveView('members')) },
              { label: t('home.recentPosts'), val: counts.posts, onClick: () => setActiveView('community') },
              { label: t('home.upcomingEvents'), val: counts.events, onClick: () => setActiveView('activities') },
            ].map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={c.onClick}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#C92335] transition-colors"
              >
                <p className="text-xs text-neutral-500 truncate">{c.label}</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{c.val}</p>
              </button>
            ))}
          </div>

          {canBranding && (
            <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold mb-4">{t('admin.brandingTitle')}</h2>
              <form onSubmit={(e) => void handleSaveBranding(e)} className="grid md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-3 flex flex-col items-center gap-3">
                  <img
                    src={logoUrl || BRAND_ASSETS.logo}
                    alt={orgName}
                    className="w-24 h-24 rounded-xl object-cover border border-neutral-200 dark:border-[#222427] bg-black"
                  />
                  <div className="flex flex-wrap justify-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleLogoUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingLogo ? t('common.loading') : t('admin.uploadLogo')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoUrl(BRAND_ASSETS.logo)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t('admin.resetLogo')}
                    </button>
                  </div>
                </div>

                <div className="md:col-span-9 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 mb-1">
                        {t('admin.orgName')}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 mb-1">
                        {t('admin.tagline')}
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={tagline}
                        onChange={(e) => setTagline(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingBranding}
                      className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-50"
                    >
                      {savingBranding ? t('common.loading') : t('admin.saveBranding')}
                    </button>
                  </div>
                </div>
              </form>
            </section>
          )}

          {/* Quick Governance Shortcuts */}
          <div className="grid sm:grid-cols-3 gap-4">
            {canUsers && (
              <button
                type="button"
                onClick={() => setTab('users')}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#168447] transition-colors space-y-1.5"
              >
                <Users className="w-5 h-5 text-[#168447]" />
                <p className="font-display text-base font-semibold">Manage Users & Accounts</p>
                <p className="text-xs text-neutral-500">Search accounts, preview access changes, assign roles, or suspend users.</p>
              </button>
            )}
            {canRoles && (
              <button
                type="button"
                onClick={() => setTab('roles')}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#168447] transition-colors space-y-1.5"
              >
                <ShieldCheck className="w-5 h-5 text-[#C92335]" />
                <p className="font-display text-base font-semibold">Roles & Permission Matrix</p>
                <p className="text-xs text-neutral-500">Configure all 11 system roles, create custom roles, and tune granular permissions.</p>
              </button>
            )}
            {canDonations && (
              <button
                type="button"
                onClick={() => setTab('donations')}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#176B42] transition-colors space-y-1.5"
              >
                <Heart className="w-5 h-5 text-[#176B42]" />
                <p className="font-display text-base font-semibold">Donations &amp; Transparency</p>
                <p className="text-xs text-neutral-500">Verify Lumicash receipts, check Lightning invoices, configure official payment details, and publish reports.</p>
              </button>
            )}
            {canAiCenter && (
              <button
                type="button"
                onClick={() => setTab('uat_ai')}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#C92335] transition-colors space-y-1.5"
              >
                <Sparkles className="w-5 h-5 text-[#C92335]" />
                <p className="font-display text-base font-semibold">UAT AI Center</p>
                <p className="text-xs text-neutral-500">Seed verified knowledge, index RAG documents, import exact Instagram/Facebook posts, and review feedback.</p>
              </button>
            )}
            {canAudit && (
              <button
                type="button"
                onClick={() => setTab('audit')}
                className="text-left p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#168447] transition-colors space-y-1.5"
              >
                <History className="w-5 h-5 text-[#168447]" />
                <p className="font-display text-base font-semibold">Access History & Audit</p>
                <p className="text-xs text-neutral-500">Inspect role transitions, account status history, and immutable admin logs.</p>
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && canUsers && <AdminUsersPanel onChanged={() => void load()} />}

      {tab === 'approvals' && canApprovals && (
        <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
          <h2 className="font-display text-lg font-semibold mb-4">{t('admin.pendingReqs')}</h2>
          {pendingReqs.length === 0 ? (
            <p className="text-sm text-neutral-500 py-4">{t('admin.noPending')}</p>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {pendingReqs.map((req) => (
                <div key={req.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{req.fullName}</p>
                    <p className="text-xs text-neutral-500">{req.department} · {req.discipline}</p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">{req.motivation}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void reviewReq(req, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#168447] text-white"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('admin.approve')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewReq(req, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 text-[#C92335]"
                    >
                      <XCircle className="w-3.5 h-3.5" /> {t('admin.reject')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'roles' && canRoles && <AdminRolesPanel onChanged={() => void load()} />}

      {tab === 'donations' && canDonations && <AdminDonationsPanel />}

      {tab === 'uat_ai' && canAiCenter && <AdminAiPanel />}

      {tab === 'moderation' && canModerate && (
        <div className="space-y-6">
          {/* Reported Content Queue */}
          <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <Flag className="w-5 h-5 text-amber-500" />
              Reported Content ({contentReports.filter((r) => r.status === 'open').length} open)
            </h2>
            {contentReports.length === 0 ? (
              <p className="text-sm text-neutral-500 py-3">No content reports submitted yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {contentReports.map((rep) => (
                  <div key={rep.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold">
                        <span className="uppercase text-amber-600 dark:text-amber-400 mr-1.5">
                          {rep.targetType}
                        </span>
                        {rep.reason} · <span className="capitalize text-neutral-500">{rep.status.replace('_', ' ')}</span>
                      </p>
                      <p className="text-xs text-neutral-700 dark:text-neutral-300 truncate">
                        “{rep.targetSnippet}”
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Reported by {rep.reporterName}
                        {rep.details ? ` — ${rep.details}` : ''}
                      </p>
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleResolveReport(rep, 'dismissed')}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (rep.targetType === 'post') {
                              await deleteDoc(doc(db, 'posts', rep.postId)).catch(() => {});
                            } else if (rep.commentId) {
                              await deleteDoc(doc(db, 'posts', rep.postId, 'comments', rep.commentId)).catch(() => {});
                            }
                            await handleResolveReport(rep, 'action_taken');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#C92335] text-white"
                        >
                          Remove Content
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Community Publications Moderation & Official Approval */}
          <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
            <h2 className="font-display text-lg font-semibold mb-4">{t('admin.moderation')}</h2>
            {recentPosts.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4">{t('common.noData')}</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {recentPosts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-neutral-500 flex items-center gap-1.5 flex-wrap">
                        <span>{p.authorName} · {p.category} · {p.visibility}</span>
                        {p.isOfficial && <span className="text-[#168447] font-medium">Official</span>}
                        {p.approvalStatus === 'pending' && (
                          <span className="text-amber-600 font-medium">Pending review</span>
                        )}
                      </p>
                      <p className="text-sm truncate mt-0.5">{p.content}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleOfficialPost(p)}
                        title={p.isOfficial ? 'Remove Official badge' : 'Approve as Official'}
                        className={`p-1.5 rounded-lg ${
                          p.isOfficial ? 'text-[#168447]' : 'text-neutral-400 hover:text-[#168447]'
                        }`}
                      >
                        <BadgeCheck className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(p)}
                        aria-label="Remove post"
                        className="p-1.5 text-neutral-400 hover:text-[#C92335]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'audit' && canAudit && (
        <div className="space-y-6">
          {/* Account Status & Role History */}
          <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
            <h2 className="font-display text-lg font-semibold flex items-center gap-2 mb-4">
              <History className="w-5 h-5 text-[#C92335]" />
              Account Access History
            </h2>
            {statusHistory.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4">No role or account status changes recorded yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {statusHistory.map((h) => (
                  <div key={h.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 dark:text-white">
                        {h.targetName}{' '}
                        <span className="text-xs font-normal text-neutral-500">
                          · {h.changeType.replace('_', ' ')}
                        </span>
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">
                        {h.previousValue} → {h.newValue}
                      </p>
                      <p className="text-xs text-neutral-500">
                        By {h.actorName}
                        {h.reason ? ` · Reason: ${h.reason}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                      {formatTs(h.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Immutable Audit Log */}
          <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-[#168447]" />
                {t('admin.auditTitle')}
              </h2>
              <div className="relative sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit logs..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-[#262729] bg-neutral-50 dark:bg-[#191B1E] text-xs"
                />
              </div>
            </div>

            {filteredAudit.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4">{t('admin.noAudit')}</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {filteredAudit.map((log) => (
                  <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                        {log.action}
                      </p>
                      <p className="text-xs text-neutral-500 truncate">
                        {log.actorName} · {log.targetType} · {log.targetLabel}
                        {log.previousRole && log.newRole
                          ? ` (${log.previousRole} → ${log.newRole})`
                          : ''}
                      </p>
                      {log.reason && (
                        <p className="text-[11px] text-neutral-500 italic mt-0.5">
                          Reason: {log.reason}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                      {formatTs(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
