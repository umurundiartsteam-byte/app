import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Facebook,
  FileUp,
  Globe,
  Info,
  Instagram,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import { getRoleDisplayName } from '../lib/rbac';
import type {
  AiCitation,
  AiKnowledgeCategory,
  AiModeId,
  AiSettings,
  AiSocialPost,
  AiConversation,
  AiMessage,
} from '../lib/types';
import {
  AI_KNOWLEDGE_CATEGORIES,
  AI_MODES,
  UAT_OFFICIAL_IDENTITY,
  UAT_SUGGESTED_PROMPTS,
  UAT_WELCOME_MESSAGE,
} from '../lib/uatAiCatalog';

interface SocialPostRef {
  id: string;
  platform: 'instagram' | 'facebook';
  postUrl: string;
  title: string;
  caption: string;
  description: string;
  mediaUrl: string;
  publicationDate: string;
  sourceAccount: string;
  verificationStatus: string;
  isAvailable: boolean;
}

interface LocalMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtLabel: string;
  modeId?: AiModeId;
  citations?: AiCitation[];
  socialPosts?: SocialPostRef[];
  modelUsed?: string;
  error?: boolean;
  feedback?: 'helpful' | 'not_helpful';
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  onNavigate?: (view: 'support') => void
) {
  // Parses [label](app://support), [label](https://...), **bold**, and bare https:// URLs into safe React nodes.
  const tokenRegex =
    /(\[[^\]]+\]\((?:app:\/\/support|https?:\/\/[^\s)]+)\)|\*\*[^*]+\*\*|https?:\/\/[^\s<>()]+)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    const appMatch = part.match(/^\[([^\]]+)\]\(app:\/\/support\)$/);
    if (appMatch && onNavigate) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onNavigate('support')}
          className="underline decoration-[#B51F2C] underline-offset-2 text-[#B51F2C] dark:text-[#FF6B78] font-semibold hover:opacity-80 inline-flex items-center gap-0.5"
        >
          <span>{appMatch[1]}</span>
          <ExternalLink className="w-3 h-3 inline shrink-0" />
        </button>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const href = linkMatch[2].replace(/[.,;:!?]+$/, '');
      if (isSafeHttpUrl(href)) {
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-[#168447] underline-offset-2 text-[#168447] dark:text-[#3FD07F] hover:opacity-80 inline-flex items-center gap-0.5 break-all"
          >
            <span>{label}</span>
            <ExternalLink className="w-3 h-3 inline shrink-0" />
          </a>
        );
      }
    }
    const boldMatch = part.match(/^\*\*([^*]+)\*\*$/);
    if (boldMatch) {
      return (
        <strong key={key} className="font-semibold">
          {boldMatch[1]}
        </strong>
      );
    }
    if (/^https?:\/\//.test(part)) {
      const cleaned = part.replace(/[.,;:!?)]+$/, '');
      const trailing = part.slice(cleaned.length);
      if (isSafeHttpUrl(cleaned)) {
        return (
          <span key={key}>
            <a
              href={cleaned}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#168447] underline-offset-2 text-[#168447] dark:text-[#3FD07F] hover:opacity-80 break-all"
            >
              {cleaned}
            </a>
            {trailing}
          </span>
        );
      }
    }
    return <span key={key}>{part}</span>;
  });
}

function SafeMarkdown({
  content,
  onNavigate,
}: {
  content: string;
  onNavigate?: (view: 'support') => void;
}) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 leading-relaxed break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={`sp-${idx}`} className="h-1" />;
        }
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#C92335] shrink-0" />
              <p className="flex-1">{renderInlineMarkdown(bulletMatch[1], `b-${idx}`, onNavigate)}</p>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={`ol-${idx}`} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-xs mt-0.5 text-neutral-500 shrink-0 tabular-nums">
                {numMatch[1]}
              </span>
              <p className="flex-1">{renderInlineMarkdown(numMatch[2], `o-${idx}`, onNavigate)}</p>
            </div>
          );
        }
        const hMatch = trimmed.match(/^#{1,3}\s+(.*)$/);
        if (hMatch) {
          return (
            <p key={`h-${idx}`} className="font-display font-semibold text-sm pt-1">
              {renderInlineMarkdown(hMatch[1], `h-${idx}`, onNavigate)}
            </p>
          );
        }
        return <p key={`p-${idx}`}>{renderInlineMarkdown(line, `p-${idx}`, onNavigate)}</p>;
      })}
    </div>
  );
}

function formatTime(date: Date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function SocialPostCard({ post }: { post: SocialPostRef }) {
  const [imgFailed, setImgFailed] = useState(false);
  const isIg = post.platform === 'instagram';
  if (!isSafeHttpUrl(post.postUrl)) return null;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-[#2A2D32] bg-white dark:bg-[#121314] overflow-hidden">
      <div className="flex flex-col sm:flex-row">
        {post.mediaUrl && isSafeHttpUrl(post.mediaUrl) && !imgFailed && (
          <img
            src={post.mediaUrl}
            alt={post.title || `${post.platform} post`}
            onError={() => setImgFailed(true)}
            className="w-full sm:w-28 h-28 sm:h-auto object-cover bg-neutral-100 dark:bg-black shrink-0"
          />
        )}
        <div className="p-3 flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
              {isIg ? (
                <Instagram className="w-3.5 h-3.5 text-[#C92335]" />
              ) : (
                <Facebook className="w-3.5 h-3.5 text-[#1877F2]" />
              )}
              {isIg ? 'Instagram' : 'Facebook'}
              {post.sourceAccount ? (
                <span className="font-normal text-neutral-500 truncate">
                  · {post.sourceAccount}
                </span>
              ) : null}
            </span>
            {post.publicationDate && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                <CalendarDays className="w-3 h-3" />
                {post.publicationDate}
              </span>
            )}
          </div>

          {post.title && (
            <p className="text-xs font-semibold text-neutral-900 dark:text-white line-clamp-1">
              {post.title}
            </p>
          )}
          <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
            {post.description || post.caption}
          </p>

          {!post.isAvailable && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              This post may no longer be publicly accessible on the source platform.
            </p>
          )}

          <div className="pt-1">
            <a
              href={post.postUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#080909] dark:bg-white text-white dark:text-[#080909] hover:opacity-90"
            >
              <span>{isIg ? 'Open on Instagram' : 'Open on Facebook'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UatAiView() {
  const {
    user,
    profile,
    roles,
    userRoles,
    isAdmin: isCtxAdmin,
    isSuperAdmin,
    canAny,
    isOnline,
    isSuspended,
    branding,
    language,
    changeLanguage,
    getIdToken,
    setActiveView,
    toast,
  } = useApp();

  const defaultLang: 'en' | 'fr' | 'rn' =
    language.startsWith('fr') ? 'fr' : language.startsWith('rn') ? 'rn' : 'en';

  const isAdmin =
    isCtxAdmin ||
    isSuperAdmin ||
    canAny(['settings.manage', 'roles.manage', 'users.manage_roles', 'audit.read']);
  const isApprovedMember =
    isAdmin ||
    (Boolean(user) &&
      !isSuspended &&
      profile?.status === 'active' &&
      profile?.role !== 'visitor');
  const canSubmitKnowledge =
    Boolean(user) &&
    !isSuspended &&
    (isApprovedMember || isAdmin || canAny(['communications.create']));

  const [aiLang, setAiLang] = useState<'en' | 'fr' | 'rn'>(defaultLang);
  const [selectedMode, setSelectedMode] = useState<AiModeId>('organization_expert');
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [showOtherLangs, setShowOtherLangs] = useState(false);

  // Knowledge contribution form state
  const [kTitle, setKTitle] = useState('');
  const [kCategory, setKCategory] = useState<AiKnowledgeCategory>('Events and activities');
  const [kLanguage, setKLanguage] = useState<'en' | 'fr' | 'rn' | 'multi'>('multi');
  const [kSourceUrl, setKSourceUrl] = useState('');
  const [kContent, setKContent] = useState('');
  const [kSubmitting, setKSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Negative feedback modal
  const [feedbackTarget, setFeedbackTarget] = useState<LocalMessage | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // Load global non-secret AI config
  useEffect(() => {
    let active = true;
    void getDoc(doc(db, 'ai_settings', 'config'))
      .then((snap) => {
        if (active && snap.exists()) {
          setAiSettings(snap.data() as AiSettings);
        }
      })
      .catch(() => {
        // default enabled behavior if config doc not seeded yet
      });
    return () => {
      active = false;
    };
  }, []);

  const canUseMode = (modeId: AiModeId): { allowed: boolean; reason?: string } => {
    const mode = AI_MODES.find((m) => m.id === modeId);
    if (!mode) return { allowed: false, reason: 'Unavailable mode.' };
    if (aiSettings && aiSettings.enabled === false) {
      return { allowed: false, reason: 'UAT AI is temporarily disabled by administrators.' };
    }
    if (aiSettings?.disabledModes?.includes(modeId)) {
      return { allowed: false, reason: 'This mode is currently disabled by administrators.' };
    }
    if (mode.accessLevel === 'admin') {
      if (!user) return { allowed: false, reason: 'Sign in as an authorized administrator.' };
      if (!isAdmin) return { allowed: false, reason: 'Restricted to authorized administrators.' };
    } else if (mode.accessLevel === 'members') {
      if (!user) return { allowed: false, reason: 'Sign in with an approved member account.' };
      if (!isApprovedMember && !isAdmin) {
        return { allowed: false, reason: 'Requires approved club membership.' };
      }
    }
    return { allowed: true };
  };

  const activeModeObj = useMemo(
    () => AI_MODES.find((m) => m.id === selectedMode) || AI_MODES[0],
    [selectedMode]
  );

  // Load owner-private conversation history
  const loadConversations = async () => {
    if (!user || isSuspended) {
      setConversations([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'ai_conversations'),
        where('ownerUid', '==', user.uid),
        limit(30)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AiConversation, 'id'>),
      }));
      list.sort(
        (a, b) =>
          (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
          (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0)
      );
      setConversations(list);
    } catch {
      // silent if offline
    }
  };

  useEffect(() => {
    void loadConversations();
  }, [user, isSuspended]);

  const hydrateSocialPosts = async (ids?: string[]): Promise<SocialPostRef[]> => {
    if (!ids || ids.length === 0) return [];
    const results: SocialPostRef[] = [];
    for (const id of ids.slice(0, 3)) {
      try {
        const snap = await getDoc(doc(db, 'ai_social_posts', id));
        if (snap.exists()) {
          const d = snap.data() as Omit<AiSocialPost, 'id'>;
          if (isSafeHttpUrl(d.postUrl)) {
            results.push({
              id: snap.id,
              platform: d.platform,
              postUrl: d.postUrl,
              title: d.title || '',
              caption: d.caption || '',
              description: d.description || '',
              mediaUrl: d.mediaUrl || '',
              publicationDate: d.publicationDate || '',
              sourceAccount: d.sourceAccount || '',
              verificationStatus: d.verificationStatus,
              isAvailable: d.isAvailable !== false,
            });
          }
        }
      } catch {
        // skip unavailable post
      }
    }
    return results;
  };

  const selectConversation = async (conv: AiConversation) => {
    if (!user) return;
    setLoadingConv(true);
    setActiveConvId(conv.id);
    setAiLang(conv.language || defaultLang);
    if (conv.modeId && canUseMode(conv.modeId).allowed) {
      setSelectedMode(conv.modeId);
    }
    setLastError(null);
    try {
      const q = query(
        collection(db, 'ai_conversations', conv.id, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(60)
      );
      const snap = await getDocs(q);
      const loaded: LocalMessage[] = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data() as Omit<AiMessage, 'id'>;
          const socialPosts =
            data.role === 'assistant' && data.socialPostIds?.length
              ? await hydrateSocialPosts(data.socialPostIds)
              : undefined;
          return {
            id: d.id,
            role: data.role,
            content: data.content,
            modeId: data.modeId,
            citations: data.citations,
            socialPosts,
            createdAtLabel: data.createdAt?.toDate
              ? formatTime(data.createdAt.toDate())
              : '',
          };
        })
      );
      setMessages(loaded);
    } catch {
      toast('Unable to load conversation messages', 'error');
    } finally {
      setLoadingConv(false);
    }
  };

  const startNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setLastError(null);
    setInput('');
  };

  const deleteConversation = async (convId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'ai_conversations', convId));
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) startNewConversation();
      toast('Conversation deleted', 'info');
    } catch {
      toast('Failed to delete conversation', 'error');
    }
  };

  const clearAllConversations = async () => {
    if (!user) {
      startNewConversation();
      setSettingsOpen(false);
      return;
    }
    try {
      for (const conv of conversations) {
        await deleteDoc(doc(db, 'ai_conversations', conv.id));
      }
      setConversations([]);
      startNewConversation();
      setSettingsOpen(false);
      toast('Chat history cleared', 'info');
    } catch {
      toast('Unable to clear history', 'error');
    }
  };

  const persistMessage = async (
    convId: string,
    role: 'user' | 'assistant',
    content: string,
    opts?: {
      modeId?: AiModeId;
      citations?: AiCitation[];
      socialPostIds?: string[];
    }
  ) => {
    if (!user || isSuspended) return;
    try {
      await addDoc(collection(db, 'ai_conversations', convId, 'messages'), {
        ownerUid: user.uid,
        role,
        content: content.slice(0, 9900),
        modeId: opts?.modeId || selectedMode,
        ...(opts?.citations && opts.citations.length > 0
          ? { citations: opts.citations.slice(0, 10) }
          : {}),
        ...(opts?.socialPostIds && opts.socialPostIds.length > 0
          ? { socialPostIds: opts.socialPostIds.slice(0, 6) }
          : {}),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'ai_conversations', convId), {
        updatedAt: serverTimestamp(),
      });
    } catch {
      // non-fatal
    }
  };

  const ensureConversation = async (firstMessage: string): Promise<string | null> => {
    if (!user || isSuspended) return null;
    if (activeConvId) return activeConvId;
    try {
      const ref = await addDoc(collection(db, 'ai_conversations'), {
        ownerUid: user.uid,
        title: firstMessage.slice(0, 60),
        language: aiLang,
        modeId: selectedMode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveConvId(ref.id);
      void loadConversations();
      return ref.id;
    } catch {
      return null;
    }
  };

  const sendMessage = async (rawText: string, overrideLang?: 'en' | 'fr' | 'rn') => {
    const text = rawText.trim();
    if (!text || sending) return;
    if (!isOnline) {
      setLastError('You appear to be offline. Connect to the internet to ask UAT AI.');
      return;
    }
    const modeCheck = canUseMode(selectedMode);
    if (!modeCheck.allowed) {
      toast(modeCheck.reason || 'Mode unavailable', 'error');
      return;
    }

    const useLang = overrideLang || aiLang;
    setLastError(null);
    setLastPrompt(text);
    setInput('');

    const userMsg: LocalMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      modeId: selectedMode,
      createdAtLabel: formatTime(),
    };
    const historyForApi = messages
      .filter((m) => !m.error)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const convId = await ensureConversation(text);
      if (convId) void persistMessage(convId, 'user', text, { modeId: selectedMode });

      const token = await getIdToken();
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: text,
          language: useLang,
          modeId: selectedMode,
          history: historyForApi,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        modeId?: AiModeId;
        citations?: AiCitation[];
        socialPosts?: SocialPostRef[];
        modelUsed?: string;
      };

      if (!res.ok || !data.reply) {
        const errMsg = data.error || `UAT AI service error (HTTP ${res.status}).`;
        setLastError(errMsg);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            content: errMsg,
            createdAtLabel: formatTime(),
            error: true,
          },
        ]);
        return;
      }

      const socialPosts = (data.socialPosts || []).filter((sp) => isSafeHttpUrl(sp.postUrl)).slice(0, 3);
      const aiMsg: LocalMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        modeId: data.modeId || selectedMode,
        citations: data.citations || [],
        socialPosts,
        modelUsed: data.modelUsed,
        createdAtLabel: formatTime(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (convId) {
        void persistMessage(convId, 'assistant', data.reply, {
          modeId: data.modeId || selectedMode,
          citations: data.citations || [],
          socialPostIds: socialPosts.map((sp) => sp.id),
        });
      }
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to reach UAT AI right now.';
      setLastError(errMsg);
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: errMsg,
          createdAtLabel: formatTime(),
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const submitFeedback = async (
    msg: LocalMessage,
    rating: 'helpful' | 'not_helpful',
    comment = ''
  ) => {
    if (!user) {
      toast('Sign in to send feedback on UAT AI responses.', 'info');
      return;
    }
    try {
      await addDoc(collection(db, 'ai_feedback'), {
        userUid: user.uid,
        conversationId: activeConvId || '',
        modeId: msg.modeId || selectedMode,
        rating,
        comment: comment.trim().slice(0, 400),
        language: aiLang,
        createdAt: serverTimestamp(),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedback: rating } : m))
      );
      toast('Thank you — feedback recorded for review.', 'success');
    } catch {
      toast('Could not save feedback right now.', 'error');
    }
  };

  const handleKnowledgeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      toast('Please upload a text/markdown file under 200 KB.', 'error');
      return;
    }
    try {
      const raw = await file.text();
      setKContent(raw.slice(0, 14500));
      if (!kTitle.trim()) {
        setKTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 120));
      }
      toast('File loaded — review and submit for admin verification.', 'info');
    } catch {
      toast('Unable to read file.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canSubmitKnowledge) return;
    if (kTitle.trim().length < 2 || kContent.trim().length < 10) {
      toast('Please provide a title and at least 10 characters of content.', 'error');
      return;
    }
    const cleanUrl = kSourceUrl.trim();
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      toast('Source URL must start with https:// or http://', 'error');
      return;
    }
    setKSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await addDoc(collection(db, 'ai_knowledge_documents'), {
        title: kTitle.trim().slice(0, 180),
        content: kContent.trim().slice(0, 15000),
        category: kCategory,
        source: `Submitted by ${profile?.displayName || user.displayName || 'Member'}`,
        sourceUrl: cleanUrl.slice(0, 500),
        publicationDate: today,
        uploadDate: today,
        verificationStatus: 'pending_review',
        language: kLanguage,
        accessLevel: 'public',
        reviewNote: '',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setKTitle('');
      setKSourceUrl('');
      setKContent('');
      setSubmitOpen(false);
      toast(
        'Submitted for review! An administrator must verify this entry before UAT AI treats it as official knowledge.',
        'success'
      );
    } catch {
      toast('Could not submit knowledge entry.', 'error');
    } finally {
      setKSubmitting(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast('Copy failed', 'error');
    }
  };

  const roleLabels = userRoles.map((r) => getRoleDisplayName(r, roles)).join(', ');
  const aiDisabled = aiSettings?.enabled === false;

  return (
    <div className="h-[calc(100vh-8rem)] min-h-[540px] grid lg:grid-cols-12 gap-4">
      {/* Sidebar: Conversation History */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] overflow-hidden">
        <div className="p-3.5 border-b border-neutral-200 dark:border-[#222427] space-y-2">
          <button
            type="button"
            onClick={startNewConversation}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium bg-[#168447] hover:bg-[#176B42] text-white"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Chat
          </button>
          {canSubmitKnowledge && (
            <button
              type="button"
              onClick={() => setSubmitOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-200 dark:border-[#2A2D32] hover:border-[#C92335] text-neutral-700 dark:text-neutral-200"
            >
              <FileUp className="w-3.5 h-3.5 text-[#C92335]" />
              Submit Knowledge
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-[#222427]">
          {!user ? (
            <div className="p-4 text-xs text-neutral-500">
              Sign in to save private conversation history across sessions and rate responses.
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-xs text-neutral-500">
              No saved conversations yet. Choose a mode and ask UAT AI anything about{' '}
              {UAT_OFFICIAL_IDENTITY.organizationName}.
            </div>
          ) : (
            conversations.map((conv) => {
              const modeMeta = AI_MODES.find((m) => m.id === conv.modeId);
              return (
                <div
                  key={conv.id}
                  onClick={() => void selectConversation(conv)}
                  className={`p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    activeConvId === conv.id
                      ? 'bg-neutral-100 dark:bg-[#191B1E]'
                      : 'hover:bg-neutral-50 dark:hover:bg-[#16181A]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">
                      {conv.title || 'Conversation'}
                    </p>
                    <p className="text-[10px] text-neutral-500 mt-0.5 truncate">
                      {conv.language.toUpperCase()}
                      {modeMeta ? ` · ${modeMeta.shortLabel}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteConversation(conv.id);
                    }}
                    title="Delete conversation"
                    className="p-1 text-neutral-400 hover:text-[#C92335] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="p-3 border-t border-neutral-200 dark:border-[#222427] text-[11px] text-neutral-500 space-y-1">
          <p className="flex items-center gap-1.5 font-medium text-neutral-700 dark:text-neutral-300">
            <ShieldCheck className="w-3.5 h-3.5 text-[#168447]" />
            Verified RAG · Role-aware
          </p>
          <p className="truncate">Scope: {roleLabels}</p>
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <section className="lg:col-span-9 flex flex-col rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] overflow-hidden">
        {/* Header */}
        <header className="px-4 py-3 border-b border-neutral-200 dark:border-[#222427] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={branding.logoUrl || BRAND_ASSETS.logo}
              alt="UAT AI"
              className="w-9 h-9 rounded-lg object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold flex items-center gap-1.5 truncate">
                UAT AI
                <Sparkles className="w-4 h-4 text-[#C92335] shrink-0" />
              </h1>
              <p className="text-[11px] text-neutral-500 truncate">
                {activeModeObj.name} · {UAT_OFFICIAL_IDENTITY.organizationName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={startNewConversation}
              className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
              title="New Chat"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
            {canSubmitKnowledge && (
              <button
                type="button"
                onClick={() => setSubmitOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
                title="Submit Knowledge"
              >
                <FileUp className="w-4 h-4" />
              </button>
            )}
            <div className="hidden sm:flex items-center gap-0.5 bg-neutral-100 dark:bg-[#191B1E] rounded-md p-0.5">
              {(['fr', 'rn', 'en'] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setAiLang(lng)}
                  className={`px-2 py-1 text-[11px] font-medium rounded uppercase ${
                    aiLang === lng
                      ? 'bg-white dark:bg-[#2A2D32] text-neutral-900 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  {lng}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              title="About UAT AI & Official Sources"
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="AI Settings"
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* 8-Mode Selector Bar */}
        <div className="px-3 py-2 border-b border-neutral-200 dark:border-[#222427] bg-neutral-50/70 dark:bg-[#0D0E10] overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {AI_MODES.map((mode) => {
              const check = canUseMode(mode.id);
              const active = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    if (!check.allowed) {
                      toast(check.reason || 'This mode is restricted.', 'info');
                      return;
                    }
                    setSelectedMode(mode.id);
                  }}
                  title={check.allowed ? mode.description : check.reason}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#080909] dark:bg-white text-white dark:text-[#080909] border-[#080909] dark:border-white'
                      : check.allowed
                      ? 'bg-white dark:bg-[#141618] border-neutral-200 dark:border-[#262729] text-neutral-700 dark:text-neutral-300 hover:border-[#C92335]'
                      : 'bg-neutral-100 dark:bg-[#121314] border-dashed border-neutral-300 dark:border-[#2A2D32] text-neutral-400 cursor-not-allowed'
                  }`}
                >
                  {!check.allowed && <Lock className="w-3 h-3 shrink-0" />}
                  <span>{mode.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {!isOnline && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            You are offline. Reconnect to send new questions to UAT AI.
          </div>
        )}

        {aiDisabled && (
          <div className="px-4 py-2 bg-[#C92335]/10 border-b border-[#C92335]/30 text-xs text-[#C92335] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            UAT AI is temporarily disabled by administrators.
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loadingConv ? (
            <div className="py-12 text-center text-sm text-neutral-500">
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-5 sm:py-8 space-y-6">
              <div className="text-center space-y-3">
                <img
                  src={branding.logoUrl || BRAND_ASSETS.logo}
                  alt={UAT_OFFICIAL_IDENTITY.organizationName}
                  className="w-16 h-16 mx-auto rounded-2xl object-cover border border-neutral-200 dark:border-[#2A2D32] bg-black"
                />
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Welcome to UAT AI
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 whitespace-pre-line max-w-xl mx-auto">
                  {UAT_WELCOME_MESSAGE}
                </p>
                <p className="text-xs text-neutral-500">
                  Active mode: <strong className="text-neutral-700 dark:text-neutral-200">{activeModeObj.name}</strong> — {activeModeObj.description}
                </p>
              </div>

              {/* Active Language Suggested Prompts */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    Suggested prompts ·{' '}
                    {aiLang === 'fr' ? 'Français' : aiLang === 'rn' ? 'Kirundi' : 'English'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowOtherLangs((v) => !v)}
                    className="text-[11px] font-medium text-[#168447] hover:underline"
                  >
                    {showOtherLangs ? 'Hide other languages' : 'See FR / RN / EN prompts'}
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {UAT_SUGGESTED_PROMPTS[aiLang].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={aiDisabled}
                      onClick={() => void sendMessage(prompt, aiLang)}
                      className="text-left p-3 rounded-xl border border-neutral-200 dark:border-[#262729] hover:border-[#C92335] bg-neutral-50 dark:bg-[#17191C] text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {showOtherLangs && (
                  <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-[#222427]">
                    {(['fr', 'rn', 'en'] as const)
                      .filter((lng) => lng !== aiLang)
                      .map((lng) => (
                        <div key={lng} className="space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                            {lng === 'fr' ? 'Français' : lng === 'rn' ? 'Kirundi' : 'English'}
                          </p>
                          <div className="grid sm:grid-cols-2 gap-2">
                            {UAT_SUGGESTED_PROMPTS[lng].slice(0, 4).map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                disabled={aiDisabled}
                                onClick={() => {
                                  setAiLang(lng);
                                  void sendMessage(prompt, lng);
                                }}
                                className="text-left p-2.5 rounded-xl border border-neutral-200 dark:border-[#262729] hover:border-[#168447] bg-white dark:bg-[#141618] text-xs text-neutral-700 dark:text-neutral-300 transition-colors disabled:opacity-50"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Verified Official Channels Strip */}
              <div className="pt-4 border-t border-neutral-200 dark:border-[#222427] flex flex-wrap items-center justify-center gap-4 text-xs text-neutral-500">
                <a
                  href={UAT_OFFICIAL_IDENTITY.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#168447]"
                >
                  <Globe className="w-3.5 h-3.5" /> Website
                </a>
                <a
                  href={UAT_OFFICIAL_IDENTITY.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#C92335]"
                >
                  <Instagram className="w-3.5 h-3.5" /> Instagram
                </a>
                <a
                  href={UAT_OFFICIAL_IDENTITY.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#1877F2]"
                >
                  <Facebook className="w-3.5 h-3.5" /> Facebook
                </a>
                <span className="font-mono text-[11px]">{UAT_OFFICIAL_IDENTITY.email}</span>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[80%] space-y-2.5 ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'bg-[#080909] text-white border border-[#2A2D32] whitespace-pre-wrap'
                        : msg.error
                        ? 'bg-[#C92335]/10 text-[#C92335] border border-[#C92335]/30'
                        : 'bg-neutral-100 dark:bg-[#191B1E] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-[#262729]'
                    }`}
                  >
                    {msg.error && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Error
                      </div>
                    )}

                    {msg.role === 'assistant' ? (
                      <SafeMarkdown
                        content={msg.content}
                        onNavigate={(view) => setActiveView(view)}
                      />
                    ) : (
                      <p>{msg.content}</p>
                    )}

                    <div className="mt-2.5 pt-1.5 border-t border-black/5 dark:border-white/5 flex items-center justify-between gap-3 text-[10px] opacity-70">
                      <span className="font-mono tabular-nums">{msg.createdAtLabel}</span>
                      {msg.role === 'assistant' && !msg.error && (
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void submitFeedback(msg, 'helpful')}
                            title="Helpful"
                            className={`inline-flex items-center gap-1 hover:opacity-100 ${
                              msg.feedback === 'helpful' ? 'text-[#168447] opacity-100 font-semibold' : ''
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!user) {
                                toast('Sign in to send feedback on UAT AI responses.', 'info');
                                return;
                              }
                              setFeedbackTarget(msg);
                              setFeedbackComment('');
                            }}
                            title="Not helpful"
                            className={`inline-flex items-center gap-1 hover:opacity-100 ${
                              msg.feedback === 'not_helpful' ? 'text-[#C92335] opacity-100 font-semibold' : ''
                            }`}
                          >
                            <ThumbsDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 hover:opacity-100"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Direct Social Media Publication Reference Cards */}
                  {msg.role === 'assistant' &&
                    msg.socialPosts &&
                    msg.socialPosts.length > 0 && (
                      <div className="space-y-2 pl-1">
                        <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wide">
                          Verified Social Media Publications
                        </p>
                        <div className="grid gap-2">
                          {msg.socialPosts.map((sp) => (
                            <SocialPostCard key={sp.id} post={sp} />
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Verified Source Citations */}
                  {msg.role === 'assistant' &&
                    msg.citations &&
                    msg.citations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-[11px] text-neutral-500">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <BookOpen className="w-3 h-3" /> Sources:
                        </span>
                        {msg.citations.slice(0, 4).map((c, idx) =>
                          c.url && isSafeHttpUrl(c.url) ? (
                            <a
                              key={`${c.title}-${idx}`}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline decoration-neutral-400 hover:text-[#168447]"
                            >
                              {c.title}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span key={`${c.title}-${idx}`}>{c.title}</span>
                          )
                        )}
                      </div>
                    )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="px-4 py-3 rounded-2xl bg-neutral-100 dark:bg-[#191B1E] border border-neutral-200 dark:border-[#262729] text-xs text-neutral-500 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#168447]" />
                UAT AI is searching verified knowledge and preparing a response...
              </div>
            </div>
          )}

          {lastError && lastPrompt && !sending && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void sendMessage(lastPrompt)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#C92335]/40 text-[#C92335] hover:bg-[#C92335]/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry last message
              </button>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 sm:p-4 border-t border-neutral-200 dark:border-[#222427] flex items-end gap-2"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={
              aiLang === 'fr'
                ? `Posez une question (${activeModeObj.shortLabel})...`
                : aiLang === 'rn'
                ? `Baza ikibazo UAT AI (${activeModeObj.shortLabel})...`
                : `Ask UAT AI (${activeModeObj.shortLabel})...`
            }
            maxLength={2000}
            disabled={aiDisabled}
            className="flex-1 resize-none rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3.5 py-2.5 text-sm max-h-32 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || !isOnline || aiDisabled}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="UAT AI Settings"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium text-neutral-500 mb-2">
              Preferred Response Language
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'fr', label: 'Français' },
                { id: 'rn', label: 'Kirundi' },
                { id: 'en', label: 'English' },
              ] as const).map((lng) => (
                <button
                  key={lng.id}
                  type="button"
                  onClick={() => {
                    setAiLang(lng.id);
                    changeLanguage(lng.id);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border ${
                    aiLang === lng.id
                      ? 'border-[#168447] bg-[#168447]/10 text-[#168447]'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {lng.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
            <p className="text-xs text-neutral-500">
              Your conversations are stored privately under your account. Even administrators cannot read your chat messages.
            </p>
            <button
              type="button"
              onClick={() => void clearAllConversations()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-[#C92335]/40 text-[#C92335] hover:bg-[#C92335]/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Conversation History
            </button>
          </div>
        </div>
      </Modal>

      {/* Info Modal */}
      <Modal
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title="About UAT AI"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm text-neutral-600 dark:text-neutral-300">
          <p>{UAT_OFFICIAL_IDENTITY.selfIntroduction}</p>
          <ul className="list-disc pl-5 space-y-1.5 text-xs">
            <li>Founded {UAT_OFFICIAL_IDENTITY.foundedDate} as {UAT_OFFICIAL_IDENTITY.foundedName} at {UAT_OFFICIAL_IDENTITY.originPlace}; renamed {UAT_OFFICIAL_IDENTITY.organizationName} on {UAT_OFFICIAL_IDENTITY.renamedDate}.</li>
            <li>Answers strictly from verified knowledge authorized for your role ({roleLabels}).</li>
            <li>Only shares direct Instagram/Facebook links for verified indexed publications; never fabricates URLs.</li>
            <li>Read-only assistant — cannot modify records, assign roles, confirm events, or commit funds.</li>
          </ul>
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs space-y-1">
            <p className="font-semibold text-neutral-800 dark:text-neutral-200">Official Channels</p>
            <p>Email: {UAT_OFFICIAL_IDENTITY.email}</p>
            <p>
              <a href={UAT_OFFICIAL_IDENTITY.website} target="_blank" rel="noopener noreferrer" className="text-[#168447] underline">
                {UAT_OFFICIAL_IDENTITY.website}
              </a>
            </p>
            <p>
              <a href={UAT_OFFICIAL_IDENTITY.instagram} target="_blank" rel="noopener noreferrer" className="text-[#168447] underline">
                Instagram (@umurundi_arts_team)
              </a>{' '}
              ·{' '}
              <a href={UAT_OFFICIAL_IDENTITY.facebook} target="_blank" rel="noopener noreferrer" className="text-[#168447] underline">
                Facebook (Umurundi Arts Team)
              </a>
            </p>
          </div>
        </div>
      </Modal>

      {/* Authorized Knowledge Submission Modal */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit Knowledge for Review"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleSubmitKnowledge(e)} className="space-y-3.5">
          <p className="text-xs text-neutral-500">
            Submitted text or notes are saved as <strong>Pending Review</strong>. An administrator must verify and index them before UAT AI treats them as official knowledge.
          </p>
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              Load from .txt / .md / .json file
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,text/plain,text/markdown"
              onChange={(e) => void handleKnowledgeFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FileUp className="w-3.5 h-3.5" /> Choose file
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Title</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={180}
              value={kTitle}
              onChange={(e) => setKTitle(e.target.value)}
              placeholder="e.g., Ngozi Youth Poetry Workshop Recap"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Category</label>
              <select
                value={kCategory}
                onChange={(e) => setKCategory(e.target.value as AiKnowledgeCategory)}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              >
                {AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Language</label>
              <select
                value={kLanguage}
                onChange={(e) => setKLanguage(e.target.value as 'en' | 'fr' | 'rn' | 'multi')}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              >
                <option value="multi">Multilingual</option>
                <option value="en">English</option>
                <option value="fr">Français</option>
                <option value="rn">Kirundi</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">
              Official Source URL (optional)
            </label>
            <input
              type="url"
              value={kSourceUrl}
              onChange={(e) => setKSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Content</label>
            <textarea
              rows={5}
              required
              minLength={10}
              maxLength={15000}
              value={kContent}
              onChange={(e) => setKContent(e.target.value)}
              placeholder="Paste verified facts, activity notes, or official announcement details..."
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubmitOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={kSubmitting}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-50"
            >
              {kSubmitting ? 'Submitting...' : 'Submit for Review'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Negative Feedback Modal */}
      <Modal
        open={Boolean(feedbackTarget)}
        onClose={() => setFeedbackTarget(null)}
        title="Improve UAT AI"
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (feedbackTarget) {
              void submitFeedback(feedbackTarget, 'not_helpful', feedbackComment);
            }
            setFeedbackTarget(null);
          }}
          className="space-y-3"
        >
          <p className="text-xs text-neutral-500">
            Tell our administrators what was missing or inaccurate so they can verify better knowledge entries.
          </p>
          <textarea
            rows={3}
            maxLength={400}
            value={feedbackComment}
            onChange={(e) => setFeedbackComment(e.target.value)}
            placeholder="Optional note..."
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFeedbackTarget(null)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#C92335] text-white"
            >
              Send Feedback
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
