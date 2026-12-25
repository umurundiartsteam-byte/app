import { useEffect, useMemo, useRef, useState } from 'react';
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
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Facebook,
  FileUp,
  Globe,
  Instagram,
  MessageSquareWarning,
  RefreshCw,
  Save,
  Server,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import type {
  AiAccessLevel,
  AiDocumentReview,
  AiFeedbackItem,
  AiKnowledgeCategory,
  AiKnowledgeDoc,
  AiModeId,
  AiSettings,
  AiSocialPost,
  AiSourceItem,
  AiSourceSyncLog,
  AiUsageLogItem,
} from '../lib/types';
import {
  AI_KNOWLEDGE_CATEGORIES,
  AI_MODES,
  DEFAULT_AI_SOURCES,
  UAT_OFFICIAL_IDENTITY,
} from '../lib/uatAiCatalog';

type AiSubTab = 'overview' | 'sources' | 'knowledge' | 'social' | 'feedback';

interface ServerAiStatus {
  geminiConfigured: boolean;
  instagramGraphConfigured: boolean;
  facebookGraphConfigured: boolean;
  allowedModels: string[];
}

function isSafeHttps(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatTs(ts?: { toDate?: () => Date } | string): string {
  if (!ts) return '—';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime())
      ? ts
      : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  if (ts.toDate) {
    return ts.toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '—';
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === 'indexed' || status === 'verified' || status === 'ready' || status === 'success'
      ? 'text-[#168447] border-[#168447]/30 bg-[#168447]/10'
      : status === 'pending_review' || status === 'manual_only' || status === 'partial'
      ? 'text-amber-700 dark:text-amber-400 border-amber-500/30 bg-amber-500/10'
      : 'text-[#C92335] border-[#C92335]/30 bg-[#C92335]/10';
  return (
    <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-medium uppercase tracking-wide whitespace-nowrap ${tone}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function AdminAiPanel() {
  const { user, profile, can, isSuperAdmin, getIdToken, toast } = useApp();
  const canManage = isSuperAdmin || can('settings.manage');
  const canComms = canManage || can('communications.create');

  const [subTab, setSubTab] = useState<AiSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [serverStatus, setServerStatus] = useState<ServerAiStatus | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);
  const [indexingDocId, setIndexingDocId] = useState<string | null>(null);

  const [settings, setSettings] = useState<AiSettings>({
    enabled: true,
    model: 'gemini-helium',
    allowPublicAccess: true,
    allowInternalAccess: true,
    disabledModes: [],
    updatedBy: '',
  });
  const [sources, setSources] = useState<AiSourceItem[]>([]);
  const [syncLogs, setSyncLogs] = useState<AiSourceSyncLog[]>([]);
  const [docs, setDocs] = useState<AiKnowledgeDoc[]>([]);
  const [reviews, setReviews] = useState<AiDocumentReview[]>([]);
  const [socialPosts, setSocialPosts] = useState<AiSocialPost[]>([]);
  const [feedbacks, setFeedbacks] = useState<AiFeedbackItem[]>([]);
  const [usageLogs, setUsageLogs] = useState<AiUsageLogItem[]>([]);

  // Knowledge filter & form
  const [docFilter, setDocFilter] = useState<'all' | 'pending_review' | 'indexed' | 'rejected'>('all');
  const [kTitle, setKTitle] = useState('');
  const [kCategory, setKCategory] = useState<AiKnowledgeCategory>('Organization history');
  const [kLanguage, setKLanguage] = useState<'en' | 'fr' | 'rn' | 'multi'>('multi');
  const [kAccess, setKAccess] = useState<AiAccessLevel>('public');
  const [kSource, setKSource] = useState('Official Umurundi Arts Team Record');
  const [kSourceUrl, setKSourceUrl] = useState<string>(UAT_OFFICIAL_IDENTITY.website);
  const [kContent, setKContent] = useState('');
  const [kSaving, setKSaving] = useState(false);
  const kFileRef = useRef<HTMLInputElement | null>(null);

  // Social post form
  const [spPlatform, setSpPlatform] = useState<'instagram' | 'facebook'>('instagram');
  const [spUrl, setSpUrl] = useState('');
  const [spTitle, setSpTitle] = useState('');
  const [spCaption, setSpCaption] = useState('');
  const [spDescription, setSpDescription] = useState('');
  const [spDate, setSpDate] = useState(new Date().toISOString().slice(0, 10));
  const [spMediaUrl, setSpMediaUrl] = useState('');
  const [spTags, setSpTags] = useState('');
  const [spEngagement, setSpEngagement] = useState('');
  const [spImporting, setSpImporting] = useState(false);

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
    setLoading(true);
    try {
      const [
        cfgSnap,
        srcSnap,
        sLogSnap,
        docSnap,
        revSnap,
        socSnap,
        fbSnap,
        useSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'ai_settings', 'config')).catch(() => null),
        getDocs(query(collection(db, 'ai_sources'), limit(20))).catch(() => null),
        getDocs(query(collection(db, 'ai_source_sync_logs'), limit(40))).catch(() => null),
        getDocs(query(collection(db, 'ai_knowledge_documents'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'ai_document_reviews'), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'ai_social_posts'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'ai_feedback'), limit(80))).catch(() => null),
        getDocs(query(collection(db, 'ai_usage_logs'), limit(150))).catch(() => null),
      ]);

      if (cfgSnap && cfgSnap.exists()) {
        const d = cfgSnap.data() as Partial<AiSettings>;
        setSettings({
          enabled: d.enabled !== false,
          model: d.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium',
          allowPublicAccess: d.allowPublicAccess !== false,
          allowInternalAccess: d.allowInternalAccess !== false,
          disabledModes: Array.isArray(d.disabledModes) ? d.disabledModes : [],
          updatedBy: d.updatedBy || '',
        });
      }

      if (srcSnap && !srcSnap.empty) {
        setSources(
          srcSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiSourceItem, 'id'>) }))
        );
      } else {
        setSources(
          DEFAULT_AI_SOURCES.map((s) => ({
            ...s,
            lastSyncAt: '',
            indexedCount: 0,
          }))
        );
      }

      if (sLogSnap) {
        const list = sLogSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiSourceSyncLog, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setSyncLogs(list);
      }

      if (docSnap) {
        const list = docSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiKnowledgeDoc, 'id'>),
        }));
        list.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setDocs(list);
      }

      if (revSnap) {
        const list = revSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiDocumentReview, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReviews(list);
      }

      if (socSnap) {
        const list = socSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiSocialPost, 'id'>),
        }));
        list.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setSocialPosts(list);
      }

      if (fbSnap) {
        const list = fbSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiFeedbackItem, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setFeedbacks(list);
      }

      if (useSnap) {
        const list = useSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AiUsageLogItem, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setUsageLogs(list);
      }

      if (canManage) {
        const res = await authFetch('/api/v1/admin/ai/status').catch(() => null);
        if (res && res.ok) {
          setServerStatus((await res.json()) as ServerAiStatus);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [canManage]);

  const metrics = useMemo(() => {
    const totalRequests = usageLogs.length;
    const inputTokens = usageLogs.reduce((acc, u) => acc + (Number(u.estimatedInputTokens) || 0), 0);
    const outputTokens = usageLogs.reduce((acc, u) => acc + (Number(u.estimatedOutputTokens) || 0), 0);
    const estCostUsd = usageLogs.reduce((acc, u) => acc + (Number(u.estimatedCostUsd) || 0), 0);
    const unanswered = usageLogs.filter((u) => u.unanswered && u.queryTopic);
    const helpful = feedbacks.filter((f) => f.rating === 'helpful').length;
    const notHelpful = feedbacks.filter((f) => f.rating === 'not_helpful').length;
    return { totalRequests, inputTokens, outputTokens, estCostUsd, unanswered, helpful, notHelpful };
  }, [usageLogs, feedbacks]);

  const filteredDocs = useMemo(() => {
    if (docFilter === 'all') return docs;
    if (docFilter === 'indexed') {
      return docs.filter((d) => d.verificationStatus === 'indexed' || d.verificationStatus === 'verified');
    }
    return docs.filter((d) => d.verificationStatus === docFilter);
  }, [docs, docFilter]);

  const handleSeedFoundation = async () => {
    if (!canManage) return;
    setSeeding(true);
    try {
      const res = await authFetch('/api/v1/admin/ai/seed', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        seededDocs?: number;
        seededChunks?: number;
      };
      if (!res.ok) {
        toast(data.error || 'Failed to seed verified knowledge.', 'error');
        return;
      }
      toast(
        `Foundation ready: ${data.seededDocs ?? 4} verified docs & ${data.seededChunks ?? 0} RAG chunks indexed.`,
        'success'
      );
      await loadAll();
    } catch {
      toast('Network error while seeding foundation knowledge.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canManage) return;
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'ai_settings', 'config'), {
        enabled: settings.enabled,
        model: settings.model,
        allowPublicAccess: settings.allowPublicAccess,
        allowInternalAccess: settings.allowInternalAccess,
        disabledModes: settings.disabledModes,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      toast('UAT AI settings saved.', 'success');
    } catch {
      toast('Could not save settings. Verify admin permissions.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleModeDisabled = (modeId: AiModeId) => {
    setSettings((prev) => {
      const exists = prev.disabledModes.includes(modeId);
      return {
        ...prev,
        disabledModes: exists
          ? prev.disabledModes.filter((id) => id !== modeId)
          : [...prev.disabledModes, modeId],
      };
    });
  };

  const handleSyncSource = async (source: AiSourceItem) => {
    if (!canManage) return;
    setSyncingSourceId(source.id);
    try {
      const res = await authFetch(`/api/v1/admin/ai/sources/${source.id}/sync`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        toast(data.error || data.message || `Sync returned status ${res.status}.`, 'info');
      } else {
        toast(data.message || `${source.name} synced.`, 'success');
      }
      await loadAll();
    } catch {
      toast('Failed to trigger source sync.', 'error');
    } finally {
      setSyncingSourceId(null);
    }
  };

  const handleKnowledgeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      toast('File must be under 200 KB (.txt, .md, .json).', 'error');
      return;
    }
    try {
      const raw = await file.text();
      setKContent(raw.slice(0, 14500));
      if (!kTitle.trim()) setKTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 120));
      toast('File text loaded.', 'info');
    } catch {
      toast('Unable to read file.', 'error');
    } finally {
      if (kFileRef.current) kFileRef.current.value = '';
    }
  };

  const handleAddKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canComms) return;
    if (kTitle.trim().length < 2 || kContent.trim().length < 10) {
      toast('Provide a title and at least 10 characters of content.', 'error');
      return;
    }
    setKSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const ref = await addDoc(collection(db, 'ai_knowledge_documents'), {
        title: kTitle.trim().slice(0, 180),
        content: kContent.trim().slice(0, 15000),
        category: kCategory,
        source: kSource.trim().slice(0, 120) || 'Admin Entry',
        sourceUrl: kSourceUrl.trim().slice(0, 500),
        publicationDate: today,
        uploadDate: today,
        verificationStatus: canManage ? 'verified' : 'pending_review',
        language: kLanguage,
        accessLevel: kAccess,
        reviewNote: canManage ? 'Added directly by administrator' : '',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (canManage) {
        const res = await authFetch(`/api/v1/admin/ai/knowledge/${ref.id}/index`, {
          method: 'POST',
          body: JSON.stringify({ decision: 'indexed', note: 'Verified and indexed on creation' }),
        });
        if (!res.ok) {
          toast('Document saved, but RAG indexing needs a retry.', 'info');
        } else {
          toast('Knowledge entry verified and indexed into UAT AI.', 'success');
        }
      } else {
        toast('Submitted for administrator verification.', 'success');
      }
      setKTitle('');
      setKContent('');
      await loadAll();
    } catch {
      toast('Failed to save knowledge document.', 'error');
    } finally {
      setKSaving(false);
    }
  };

  const handleReviewDoc = async (docId: string, decision: 'indexed' | 'rejected') => {
    if (!canManage) return;
    setIndexingDocId(docId);
    try {
      const note =
        decision === 'indexed'
          ? 'Approved and indexed via Admin AI Control Center'
          : 'Rejected during review';
      const res = await authFetch(`/api/v1/admin/ai/knowledge/${docId}/index`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; chunksIndexed?: number };
      if (!res.ok) {
        toast(data.error || 'Action failed.', 'error');
        return;
      }
      toast(
        decision === 'indexed'
          ? `Indexed (${data.chunksIndexed ?? 0} RAG chunks).`
          : 'Document marked rejected.',
        decision === 'indexed' ? 'success' : 'info'
      );
      await loadAll();
    } catch {
      toast('Network error while reviewing document.', 'error');
    } finally {
      setIndexingDocId(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!canManage) return;
    try {
      await deleteDoc(doc(db, 'ai_knowledge_documents', docId));
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      toast('Knowledge entry deleted.', 'info');
    } catch {
      toast('Could not delete document.', 'error');
    }
  };

  const handleImportSocialPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canComms) return;
    if (!isSafeHttps(spUrl.trim())) {
      toast('Exact post URL must start with https://', 'error');
      return;
    }
    if (!spCaption.trim() && !spDescription.trim()) {
      toast('Add a caption or short summary for search relevance.', 'error');
      return;
    }
    setSpImporting(true);
    try {
      const tags = spTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);
      const res = await authFetch('/api/v1/admin/ai/social-posts', {
        method: 'POST',
        body: JSON.stringify({
          platform: spPlatform,
          postUrl: spUrl.trim(),
          title: spTitle.trim(),
          caption: spCaption.trim() || spDescription.trim(),
          description: spDescription.trim() || spCaption.trim().slice(0, 280),
          publicationDate: spDate,
          mediaUrl: spMediaUrl.trim(),
          tags,
          engagementSummary: spEngagement.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        toast(data.error || 'Could not import social post.', 'error');
        return;
      }
      toast(data.message || 'Social media post saved.', 'success');
      setSpUrl('');
      setSpTitle('');
      setSpCaption('');
      setSpDescription('');
      setSpMediaUrl('');
      setSpTags('');
      setSpEngagement('');
      await loadAll();
    } catch {
      toast('Network error while importing post.', 'error');
    } finally {
      setSpImporting(false);
    }
  };

  const handleUpdateSocialPost = async (
    post: AiSocialPost,
    updates: Partial<{ verificationStatus: 'indexed' | 'rejected'; isAvailable: boolean }>
  ) => {
    if (!canManage || !user) return;
    try {
      await updateDoc(doc(db, 'ai_social_posts', post.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      if (updates.verificationStatus) {
        await addDoc(collection(db, 'ai_document_reviews'), {
          documentId: post.id,
          documentType: 'social_post',
          reviewerUid: user.uid,
          reviewerName: profile?.displayName || user.displayName || 'Admin',
          decision: updates.verificationStatus,
          note: `Social post updated via Admin AI Center`,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      toast('Social media publication updated.', 'success');
      await loadAll();
    } catch {
      toast('Failed to update post.', 'error');
    }
  };

  const handleDeleteSocialPost = async (postId: string) => {
    if (!canManage) return;
    try {
      await deleteDoc(doc(db, 'ai_social_posts', postId));
      setSocialPosts((prev) => prev.filter((p) => p.id !== postId));
      toast('Social media publication deleted.', 'info');
    } catch {
      toast('Could not delete post.', 'error');
    }
  };

  const exportUsageCsv = () => {
    const header = [
      'timestamp',
      'modeId',
      'language',
      'roleSummary',
      'estimatedInputTokens',
      'estimatedOutputTokens',
      'estimatedCostUsd',
      'unanswered',
      'queryTopic',
    ];
    const rows = usageLogs.map((u) =>
      [
        formatTs(u.createdAt),
        u.modeId || '',
        u.language || '',
        u.roleSummary || '',
        u.estimatedInputTokens ?? 0,
        u.estimatedOutputTokens ?? 0,
        (u.estimatedCostUsd ?? 0).toFixed(6),
        u.unanswered ? 'true' : 'false',
        (u.queryTopic || '').replace(/"/g, '""'),
      ]
        .map((v) => `"${v}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uat-ai-usage-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const subTabs: { id: AiSubTab; label: string }[] = [
    { id: 'overview', label: 'Overview & Settings' },
    { id: 'sources', label: 'Knowledge Sources' },
    { id: 'knowledge', label: `Knowledge Base (${docs.length})` },
    { id: 'social', label: `Social Intelligence (${socialPosts.length})` },
    { id: 'feedback', label: `Feedback & Gaps (${metrics.unanswered.length})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#C92335]" />
            UAT AI Control Center
          </h2>
          <p className="text-xs text-neutral-500">
            Manage verified knowledge, RAG indexing, official social media post references, modes, and usage metrics.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedFoundation()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Seeding...' : 'Seed Verified Foundation'}
          </button>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 dark:border-[#222427]">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              subTab === t.id
                ? 'border-[#168447] text-neutral-900 dark:text-white'
                : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <p className="text-xs text-neutral-500 py-4">Loading UAT AI telemetry and knowledge...</p>
      )}

      {/* SUBTAB: OVERVIEW & SETTINGS */}
      {!loading && subTab === 'overview' && (
        <div className="space-y-6">
          {/* Read-only Server Status (Never Exposes Secrets or Key Inputs) */}
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold flex items-center gap-2">
              <Server className="w-4 h-4 text-[#168447]" />
              Server Integration Readiness (Read-only)
            </h3>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between gap-2">
                <span className="font-medium">Gemini API Key</span>
                <StatusBadge status={serverStatus?.geminiConfigured ? 'ready' : 'api_unconfigured'} />
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between gap-2">
                <span className="font-medium">Instagram Graph API</span>
                <StatusBadge status={serverStatus?.instagramGraphConfigured ? 'ready' : 'api_unconfigured'} />
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-center justify-between gap-2">
                <span className="font-medium">Facebook Graph API</span>
                <StatusBadge status={serverStatus?.facebookGraphConfigured ? 'ready' : 'api_unconfigured'} />
              </div>
            </div>
            <p className="text-[11px] text-neutral-500">
              API credentials are managed exclusively as server environment variables. No secrets are stored in Firestore or exposed to the browser.
            </p>
          </section>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
              <p className="text-xs text-neutral-500">Logged AI Requests</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">{metrics.totalRequests}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
              <p className="text-xs text-neutral-500">Est. Tokens (In / Out)</p>
              <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums">
                {metrics.inputTokens.toLocaleString()} / {metrics.outputTokens.toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
              <p className="text-xs text-neutral-500">Est. API Cost (USD)</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                ${metrics.estCostUsd.toFixed(4)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
              <p className="text-xs text-neutral-500">User Feedback</p>
              <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-[#168447]">
                  <ThumbsUp className="w-4 h-4" /> {metrics.helpful}
                </span>
                <span className="inline-flex items-center gap-1 text-[#C92335]">
                  <ThumbsDown className="w-4 h-4" /> {metrics.notHelpful}
                </span>
              </p>
            </div>
          </div>

          {/* Global AI Settings Form */}
          {canManage && (
            <form
              onSubmit={(e) => void handleSaveSettings(e)}
              className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold">Global UAT AI Configuration</h3>
                <button
                  type="button"
                  onClick={exportUsageCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Download className="w-3.5 h-3.5" /> Export Usage CSV
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">Active Gemini Model</label>
                  <select
                    value={settings.model}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        model: e.target.value as 'gemini-helium' | 'gemini-3.5-flash-lite',
                      }))
                    }
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                  >
                    <option value="gemini-helium">gemini-helium (Default, high quality)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast, lightweight)</option>
                  </select>
                </div>
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={settings.enabled}
                      onChange={(e) => setSettings((prev) => ({ ...prev, enabled: e.target.checked }))}
                    />
                    Enable UAT AI across the platform
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={settings.allowPublicAccess}
                      onChange={(e) => setSettings((prev) => ({ ...prev, allowPublicAccess: e.target.checked }))}
                    />
                    Allow public visitors to use public AI modes
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={settings.allowInternalAccess}
                      onChange={(e) => setSettings((prev) => ({ ...prev, allowInternalAccess: e.target.checked }))}
                    />
                    Allow authorized members to query internal context
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500">Enabled Specialized Modes (A–H)</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {AI_MODES.map((m) => {
                    const enabled = !settings.disabledModes.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="p-2.5 rounded-lg border border-neutral-200 dark:border-[#262729] flex items-start gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleModeDisabled(m.id)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-semibold block">{m.name}</span>
                          <span className="text-[10px] text-neutral-500 uppercase">{m.accessLevel}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingSettings ? 'Saving...' : 'Save AI Configuration'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SUBTAB: KNOWLEDGE SOURCES */}
      {!loading && subTab === 'sources' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            {sources.map((src) => (
              <div
                key={src.id}
                className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-1.5">
                      {src.type === 'instagram' ? (
                        <Instagram className="w-4 h-4 text-[#C92335] shrink-0" />
                      ) : src.type === 'facebook' ? (
                        <Facebook className="w-4 h-4 text-[#1877F2] shrink-0" />
                      ) : src.type === 'website' ? (
                        <Globe className="w-4 h-4 text-[#168447] shrink-0" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-neutral-500 shrink-0" />
                      )}
                      <span className="truncate">{src.name}</span>
                    </p>
                    <p className="text-[11px] text-neutral-500 truncate mt-0.5">{src.url}</p>
                  </div>
                  <StatusBadge status={src.syncStatus} />
                </div>

                {src.errorMessage && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                    {src.errorMessage}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1">
                  <span className="font-mono tabular-nums">
                    Indexed: {src.indexedCount ?? 0} · Last sync: {formatTs(src.lastSyncAt)}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      disabled={syncingSourceId === src.id}
                      onClick={() => void handleSyncSource(src)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:border-[#168447] disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingSourceId === src.id ? 'animate-spin' : ''}`} />
                      Sync
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Sync Logs */}
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold">Synchronization Logs</h3>
            {syncLogs.length === 0 ? (
              <p className="text-xs text-neutral-500">No sync runs recorded yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {syncLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{log.sourceName}</span>
                        <StatusBadge status={log.status} />
                      </div>
                      <p className="text-neutral-500 mt-0.5">{log.message}</p>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-400 shrink-0 tabular-nums">
                      {log.itemsProcessed} items · {formatTs(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB: KNOWLEDGE BASE & REVIEWS */}
      {!loading && subTab === 'knowledge' && (
        <div className="space-y-6">
          {canComms && (
            <form
              onSubmit={(e) => void handleAddKnowledge(e)}
              className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold">Add Verified Knowledge Entry</h3>
                <div className="flex items-center gap-2">
                  <input
                    ref={kFileRef}
                    type="file"
                    accept=".txt,.md,.json,text/plain,text/markdown"
                    onChange={(e) => void handleKnowledgeFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => kFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
                  >
                    <FileUp className="w-3.5 h-3.5" /> Load .txt / .md
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={kTitle}
                  onChange={(e) => setKTitle(e.target.value)}
                  placeholder="Entry title"
                  className="sm:col-span-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <select
                  value={kCategory}
                  onChange={(e) => setKCategory(e.target.value as AiKnowledgeCategory)}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                >
                  {AI_KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={kAccess}
                  onChange={(e) => setKAccess(e.target.value as AiAccessLevel)}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                >
                  <option value="public">Public access</option>
                  <option value="members">Approved members</option>
                  <option value="officers">Officers</option>
                  <option value="admin">Admins only</option>
                </select>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={kSource}
                  onChange={(e) => setKSource(e.target.value)}
                  placeholder="Source label"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="url"
                  value={kSourceUrl}
                  onChange={(e) => setKSourceUrl(e.target.value)}
                  placeholder="Official URL (optional)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <select
                  value={kLanguage}
                  onChange={(e) => setKLanguage(e.target.value as 'en' | 'fr' | 'rn' | 'multi')}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                >
                  <option value="multi">Multilingual</option>
                  <option value="en">English</option>
                  <option value="fr">Français</option>
                  <option value="rn">Kirundi</option>
                </select>
              </div>

              <textarea
                rows={4}
                required
                value={kContent}
                onChange={(e) => setKContent(e.target.value)}
                placeholder="Write or paste verified facts only..."
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={kSaving}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-50"
                >
                  {kSaving ? 'Saving...' : canManage ? 'Save & Index into RAG' : 'Submit for Review'}
                </button>
              </div>
            </form>
          )}

          {/* Filter & Documents List */}
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: 'All' },
                { id: 'pending_review', label: 'Pending Review' },
                { id: 'indexed', label: 'Indexed / Verified' },
                { id: 'rejected', label: 'Rejected' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDocFilter(f.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border ${
                    docFilter === f.id
                      ? 'bg-[#080909] dark:bg-white text-white dark:text-[#080909] border-[#080909] dark:border-white'
                      : 'border-neutral-200 dark:border-[#262729] text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredDocs.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4">
                No documents match this filter. Click &quot;Seed Verified Foundation&quot; above or add an entry.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {filteredDocs.map((d) => (
                  <div key={d.id} className="py-3.5 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">{d.title}</p>
                          <StatusBadge status={d.verificationStatus} />
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          {d.category} · {d.accessLevel} · {d.language.toUpperCase()} · {d.source}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={indexingDocId === d.id}
                            onClick={() => void handleReviewDoc(d.id, 'indexed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#168447] text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Index
                          </button>
                          <button
                            type="button"
                            disabled={indexingDocId === d.id}
                            onClick={() => void handleReviewDoc(d.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 text-[#C92335]"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDoc(d.id)}
                            title="Delete"
                            className="p-1.5 text-neutral-400 hover:text-[#C92335]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-3">
                      {d.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Review Audit Trail */}
          {reviews.length > 0 && (
            <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-2.5">
              <h3 className="font-display text-sm font-semibold">Recent Review Audit Trail</h3>
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {reviews.slice(0, 15).map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">
                      <strong>{r.reviewerName}</strong> {r.decision} ({r.documentType}) — {r.note || r.documentId}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-400 shrink-0 tabular-nums">
                      {formatTs(r.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUBTAB: SOCIAL MEDIA INTELLIGENCE */}
      {!loading && subTab === 'social' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Automated Instagram &amp; Facebook Graph API syncing requires{' '}
              <code className="font-mono">META_GRAPH_ACCESS_TOKEN</code>,{' '}
              <code className="font-mono">INSTAGRAM_BUSINESS_ACCOUNT_ID</code>, and{' '}
              <code className="font-mono">FACEBOOK_PAGE_ID</code> on the server. Until connected,
              use this form to import exact public publication URLs — UAT AI will return clickable
              reference cards pointing directly to those verified posts.
            </p>
          </div>

          {canComms && (
            <form
              onSubmit={(e) => void handleImportSocialPost(e)}
              className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-semibold">
                Import Verified Social Media Publication (Exact URL)
              </h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={spPlatform}
                  onChange={(e) => setSpPlatform(e.target.value as 'instagram' | 'facebook')}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                >
                  <option value="instagram">Instagram (@umurundi_arts_team)</option>
                  <option value="facebook">Facebook (Umurundi Arts Team)</option>
                </select>
                <input
                  type="url"
                  required
                  value={spUrl}
                  onChange={(e) => setSpUrl(e.target.value)}
                  placeholder="https://www.instagram.com/p/..."
                  className="sm:col-span-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={spTitle}
                  onChange={(e) => setSpTitle(e.target.value)}
                  placeholder="Short post title"
                  className="sm:col-span-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  value={spDate}
                  onChange={(e) => setSpDate(e.target.value)}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>

              <textarea
                rows={3}
                required
                value={spCaption}
                onChange={(e) => setSpCaption(e.target.value)}
                placeholder="Original caption / post text..."
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={spDescription}
                  onChange={(e) => setSpDescription(e.target.value)}
                  placeholder="Short searchable summary (optional)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="url"
                  value={spMediaUrl}
                  onChange={(e) => setSpMediaUrl(e.target.value)}
                  placeholder="Public thumbnail URL (optional, https://)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={spTags}
                  onChange={(e) => setSpTags(e.target.value)}
                  placeholder="Tags / keywords (comma-separated, e.g., slam, ngozi, youth)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={spEngagement}
                  onChange={(e) => setSpEngagement(e.target.value)}
                  placeholder="Public engagement note (optional)"
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={spImporting}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-50"
                >
                  {spImporting ? 'Importing...' : canManage ? 'Import & Index Post' : 'Submit Post for Review'}
                </button>
              </div>
            </form>
          )}

          {/* Indexed Social Posts */}
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold">Indexed Social Media Publications</h3>
            {socialPosts.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4">
                No verified Instagram or Facebook posts imported yet. UAT AI will honestly state when no matching post exists and link the official profiles.
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                {socialPosts.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-xl border border-neutral-200 dark:border-[#262729] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {sp.platform === 'instagram' ? (
                          <Instagram className="w-4 h-4 text-[#C92335]" />
                        ) : (
                          <Facebook className="w-4 h-4 text-[#1877F2]" />
                        )}
                        <span className="truncate">{sp.title || sp.platform}</span>
                      </div>
                      <StatusBadge status={sp.verificationStatus} />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                      {sp.description || sp.caption}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <a
                        href={sp.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#168447] hover:underline font-medium"
                      >
                        Open original post <ExternalLink className="w-3 h-3" />
                      </a>
                      <span className="font-mono text-neutral-400 tabular-nums">
                        {sp.publicationDate || '—'}
                      </span>
                    </div>
                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-200 dark:border-[#222427]">
                        {sp.verificationStatus !== 'indexed' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateSocialPost(sp, { verificationStatus: 'indexed' })}
                            className="text-[11px] font-medium text-[#168447] hover:underline"
                          >
                            Verify &amp; Index
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateSocialPost(sp, { isAvailable: sp.isAvailable === false })
                          }
                          className="text-[11px] text-neutral-500 hover:underline"
                        >
                          {sp.isAvailable === false ? 'Mark Available' : 'Mark Unavailable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSocialPost(sp.id)}
                          className="text-[11px] text-[#C92335] hover:underline ml-auto"
                        >
                          Delete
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

      {/* SUBTAB: FEEDBACK & KNOWLEDGE GAPS */}
      {!loading && subTab === 'feedback' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-[#C92335]" />
              Unanswered Questions (Knowledge Gaps)
            </h3>
            {metrics.unanswered.length === 0 ? (
              <p className="text-xs text-neutral-500">No unanswered topics logged yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {metrics.unanswered.slice(0, 25).map((u) => (
                  <div key={u.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-neutral-800 dark:text-neutral-200">{u.queryTopic}</p>
                      <p className="text-[11px] text-neutral-500">
                        {u.modeId || 'general'} · {u.language.toUpperCase()} · {formatTs(u.createdAt)}
                      </p>
                    </div>
                    {canComms && (
                      <button
                        type="button"
                        onClick={() => {
                          setKTitle((u.queryTopic || '').slice(0, 120));
                          setSubTab('knowledge');
                        }}
                        className="text-[11px] font-medium text-[#168447] hover:underline whitespace-nowrap shrink-0"
                      >
                        Add Knowledge
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold">User Feedback History</h3>
            {feedbacks.length === 0 ? (
              <p className="text-xs text-neutral-500">No user ratings received yet.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {feedbacks.slice(0, 30).map((f) => (
                  <div key={f.id} className="py-2.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          f.rating === 'helpful' ? 'text-[#168447]' : 'text-[#C92335]'
                        }`}
                      >
                        {f.rating === 'helpful' ? (
                          <ThumbsUp className="w-3.5 h-3.5" />
                        ) : (
                          <ThumbsDown className="w-3.5 h-3.5" />
                        )}
                        {f.rating === 'helpful' ? 'Helpful' : 'Not helpful'} · {f.modeId}
                      </span>
                      <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                        {formatTs(f.createdAt)}
                      </span>
                    </div>
                    {f.comment && (
                      <p className="text-neutral-600 dark:text-neutral-400">{f.comment}</p>
                    )}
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
