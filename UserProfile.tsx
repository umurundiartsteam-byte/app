import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Heart,
  Images,
  Layers,
  LayoutList,
  Link2,
  MessageCircle,
  Plus,
  Search,
  Share2,
  Square,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BRAND_ASSETS } from '../../lib/assets';
import { pushNotification } from '../../lib/audit';
import { db } from '../../lib/firebase';
import { buildPostDirectUrl } from '../../lib/qrLinks';
import {
  isQuotaExceededError,
  isQuotaExceededRecently,
  markQuotaExceeded,
  readCacheStale,
} from '../../lib/readCache';
import type { MemberPublic, PostItem, PostVisibility } from '../../lib/types';
import { MediaImage } from '../MediaImage';
import { Modal } from '../Modal';
import { formatRelativeDate } from './textFormat';

interface UserProfileProps {
  member: MemberPublic;
  compact?: boolean;
}

type DupMatchMode = 'category_and_text' | 'text_only';
type DupKeepMode = 'newest' | 'oldest';
type PostFilterMode = 'all' | 'public' | 'members' | 'private' | 'photos';

interface DuplicateGroup {
  key: string;
  label: string;
  category: string;
  keptPost: PostItem;
  duplicatePosts: PostItem[];
}

export function UserProfile({ member, compact = false }: UserProfileProps) {
  const {
    user,
    profile,
    can,
    language,
    openLightbox,
    openComposer,
    setActiveView,
    refreshProfile,
    toast,
  } = useApp();
  const isFr = language === 'fr';
  const isRn = language === 'rn';

  const [tab, setTab] = useState<'posts' | 'media' | 'achievements'>('posts');
  const [followerCount, setFollowerCount] = useState<number>(member.followersCount || 0);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [busyVisId, setBusyVisId] = useState<string | null>(null);

  // Search, filter & bulk selection
  const [searchQuery, setSearchQuery] = useState('');
  const [postFilter, setPostFilter] = useState<PostFilterMode>('all');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedPostIds, setSelectedPostIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Advanced Duplicate Manager modal state
  const [dupModalOpen, setDupModalOpen] = useState(false);
  const [dupMatchMode, setDupMatchMode] = useState<DupMatchMode>('category_and_text');
  const [dupKeepMode, setDupKeepMode] = useState<DupKeepMode>('newest');
  const [selectedDupKeys, setSelectedDupKeys] = useState<Set<string>>(new Set());
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);
  const [dupProgress, setDupProgress] = useState<{ done: number; total: number } | null>(null);

  // Achievements CRUD state
  const [achievements, setAchievements] = useState<string[]>(member.achievements || []);
  const [newAchievement, setNewAchievement] = useState('');
  const [editingAchIdx, setEditingAchIdx] = useState<number | null>(null);
  const [editingAchValue, setEditingAchValue] = useState('');
  const [savingAch, setSavingAch] = useState(false);

  const isSelf = user?.uid === member.uid;
  const followId = user ? `${user.uid}_${member.uid}` : '';
  const canCreate = isSelf && can('posts.create');

  useEffect(() => {
    setAchievements(member.achievements || []);
  }, [member.achievements]);

  // Follower count & follow status (skip during quota cooldown)
  useEffect(() => {
    if (isQuotaExceededRecently()) return;
    let active = true;
    async function loadMeta() {
      try {
        const countSnap = await getCountFromServer(
          query(collection(db, 'follows'), where('followingUid', '==', member.uid))
        );
        if (active) setFollowerCount(countSnap.data().count);

        if (user && !isSelf) {
          const myFollowSnap = await getDocs(
            query(
              collection(db, 'follows'),
              where('followerUid', '==', user.uid),
              where('followingUid', '==', member.uid),
              limit(1)
            )
          );
          if (active) setFollowing(!myFollowSnap.empty);
        }
      } catch (err) {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    }
    void loadMeta();
    return () => {
      active = false;
    };
  }, [member.uid, user, isSelf]);

  // Hydrate immediately from cached posts so profile stays usable even during quota limits
  useEffect(() => {
    const cached = readCacheStale<PostItem[]>('community_posts_v1') || [];
    const mine = cached.filter((p) => p.authorUid === member.uid);
    if (mine.length > 0) {
      setPosts((prev) => (prev.length === 0 ? mine : prev));
    }
  }, [member.uid]);

  // Live subscription to member's publications for instant CRUD updates
  useEffect(() => {
    if (isQuotaExceededRecently()) return;
    const pQuery = user
      ? query(
          collection(db, 'posts'),
          where('authorUid', '==', member.uid),
          where(
            'visibility',
            'in',
            isSelf
              ? ['public', 'members', 'department', 'private']
              : ['public', 'members', 'department']
          ),
          limit(80)
        )
      : query(
          collection(db, 'posts'),
          where('authorUid', '==', member.uid),
          where('visibility', '==', 'public'),
          limit(40)
        );

    const unsub = onSnapshot(
      pQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setPosts(list);
      },
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    );
    return unsub;
  }, [member.uid, user, isSelf]);

  // Compute duplicate groups according to user's chosen match & keep modes
  const duplicateGroups = useMemo<DuplicateGroup[]>(() => {
    const sorted = [...posts].sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() || 0;
      const tb = b.createdAt?.toMillis?.() || 0;
      return dupKeepMode === 'newest' ? tb - ta : ta - tb;
    });

    const buckets = new Map<string, PostItem[]>();
    for (const p of sorted) {
      const normText = (p.content || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!normText) continue;
      const key =
        dupMatchMode === 'category_and_text'
          ? `${(p.category || 'Community').toLowerCase()}::${normText}`
          : normText;
      const arr = buckets.get(key) || [];
      arr.push(p);
      buckets.set(key, arr);
    }

    const groups: DuplicateGroup[] = [];
    for (const [key, items] of buckets.entries()) {
      if (items.length > 1) {
        groups.push({
          key,
          label: (items[0].content || '').trim().slice(0, 120),
          category: items[0].category || 'Community',
          keptPost: items[0],
          duplicatePosts: items.slice(1),
        });
      }
    }
    return groups;
  }, [posts, dupMatchMode, dupKeepMode]);

  const totalDuplicatePosts = useMemo(
    () => duplicateGroups.reduce((sum, g) => sum + g.duplicatePosts.length, 0),
    [duplicateGroups]
  );

  // Also quick badge count using default category+text match
  const openDuplicateManager = () => {
    setSelectedDupKeys(new Set(duplicateGroups.map((g) => g.key)));
    setDupProgress(null);
    setDupModalOpen(true);
  };

  useEffect(() => {
    if (dupModalOpen) {
      setSelectedDupKeys(new Set(duplicateGroups.map((g) => g.key)));
    }
  }, [dupModalOpen, dupMatchMode, dupKeepMode, duplicateGroups.length]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (postFilter === 'public' && p.visibility !== 'public') return false;
      if (postFilter === 'members' && p.visibility !== 'members') return false;
      if (postFilter === 'private' && p.visibility !== 'private') return false;
      if (postFilter === 'photos' && !(p.imageUrl || p.mediaUrls?.length)) return false;
      if (!q) return true;
      const haystack = `${p.content || ''} ${p.category || ''} ${(p.hashtags || []).join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [posts, searchQuery, postFilter]);

  const duplicateAchievementsCount = useMemo(() => {
    const seen = new Set<string>();
    let dups = 0;
    for (const item of achievements) {
      const k = item.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!k) continue;
      if (seen.has(k)) dups += 1;
      else seen.add(k);
    }
    return dups;
  }, [achievements]);

  const handleToggleFollow = async () => {
    if (!user) {
      toast(isFr ? 'Connectez-vous pour suivre ce membre' : 'Sign in to follow artists & members', 'info');
      return;
    }
    if (isSelf || followBusy) return;
    setFollowBusy(true);
    const next = !following;
    setFollowing(next);
    setFollowerCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      const ref = doc(db, 'follows', followId);
      if (next) {
        await setDoc(ref, {
          followerUid: user.uid,
          followingUid: member.uid,
          createdAt: serverTimestamp(),
        });
        void pushNotification({
          recipientUid: member.uid,
          actorName: profile?.displayName || user.displayName || 'A member',
          type: 'follow',
          title: 'New follower',
          body: `${profile?.displayName || 'Someone'} started following your profile.`,
          targetView: 'artists',
        });
      } else {
        await deleteDoc(ref);
      }
    } catch (err) {
      setFollowing(!next);
      setFollowerCount((c) => Math.max(0, c + (next ? -1 : 1)));
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        toast(
          isFr
            ? 'Quota quotidien atteint. Réessayez après la réinitialisation.'
            : 'Daily database quota reached. Please retry after reset.',
          'info'
        );
      } else {
        toast(isFr ? 'Impossible de mettre à jour le suivi' : 'Could not update follow status', 'error');
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!isSelf && !can('posts.delete_any') && !can('posts.moderate')) return;
    setBusyDeleteId(postId);
    try {
      await deleteDoc(doc(db, 'posts', postId));
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setConfirmDeleteId(null);
      setSelectedPostIds((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
      toast(isFr ? 'Publication supprimée' : 'Publication deleted', 'success');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        toast(
          isFr
            ? 'Quota quotidien atteint. Suppression impossible pour le moment.'
            : 'Daily database quota reached. Cannot delete right now.',
          'info'
        );
      } else {
        toast(isFr ? 'Impossible de supprimer la publication' : 'Could not delete publication', 'error');
      }
    } finally {
      setBusyDeleteId(null);
    }
  };

  const handleChangeVisibility = async (post: PostItem, nextVisibility: PostVisibility) => {
    if (!isSelf || post.visibility === nextVisibility) return;
    setBusyVisId(post.id);
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        visibility: nextVisibility,
        updatedAt: serverTimestamp(),
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, visibility: nextVisibility } : p))
      );
      toast(
        isFr ? `Visibilité : ${nextVisibility}` : `Visibility updated to ${nextVisibility}`,
        'success'
      );
    } catch (err) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        toast(
          isFr
            ? 'Quota quotidien atteint. Réessayez plus tard.'
            : 'Daily database quota reached. Try again later.',
          'info'
        );
      } else {
        toast(isFr ? 'Échec de mise à jour' : 'Could not update visibility', 'error');
      }
    } finally {
      setBusyVisId(null);
    }
  };

  const handleCopyPostLink = async (postId: string) => {
    try {
      await navigator.clipboard.writeText(buildPostDirectUrl(postId));
      toast(isFr ? 'Lien direct copié' : 'Direct link copied', 'success');
    } catch {
      toast(isFr ? 'Impossible de copier le lien' : 'Could not copy link', 'error');
    }
  };

  const handleClonePost = (post: PostItem) => {
    openComposer({
      initialDraft: {
        localId: `clone-${Date.now()}`,
        content: post.content || '',
        category: post.category || 'Community',
        visibility: post.visibility || 'public',
        imageUrl: post.imageUrl || '',
        mediaUrls: post.mediaUrls || (post.imageUrl ? [post.imageUrl] : []),
        videoUrl: post.videoUrl || '',
        audioUrl: post.audioUrl || '',
        documentUrl: post.documentUrl || '',
        documentName: post.documentName || '',
        targetDepartment: post.targetDepartment || '',
        postType: post.postType || 'post',
        mentions: post.mentions || [],
        hashtags: post.hashtags || [],
        createdAtIso: new Date().toISOString(),
        syncState: 'pending',
      },
    });
  };

  const handleExportPostsJson = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        member: {
          uid: member.uid,
          displayName: member.displayName,
          username: member.username || '',
          memberCode: member.memberCode,
          discipline: member.discipline,
          department: member.department,
          bio: member.bio,
          achievements,
        },
        posts: posts.map((p) => ({
          id: p.id,
          category: p.category,
          visibility: p.visibility,
          content: p.content,
          hashtags: p.hashtags || [],
          likesCount: p.likesCount || 0,
          commentsCount: p.commentsCount || 0,
          sharesCount: p.sharesCount || 0,
          hasImage: Boolean(p.imageUrl || p.mediaUrls?.length),
          createdAt: p.createdAt?.toDate ? p.createdAt.toDate().toISOString() : null,
        })),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `umurundi-posts-${member.memberCode || member.uid.slice(0, 6)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(isFr ? 'Publications exportées en JSON' : 'Posts exported as JSON', 'success');
    } catch {
      toast(isFr ? 'Impossible d’exporter les données' : 'Could not export posts', 'error');
    }
  };

  const handleCleanSelectedDuplicates = async () => {
    if (!isSelf || cleaningDuplicates) return;
    const toDeleteIds = duplicateGroups
      .filter((g) => selectedDupKeys.has(g.key))
      .flatMap((g) => g.duplicatePosts.map((p) => p.id));

    if (toDeleteIds.length === 0) return;

    setCleaningDuplicates(true);
    setDupProgress({ done: 0, total: toDeleteIds.length });
    let deleted = 0;
    let quotaHit = false;
    const deletedSet = new Set<string>();

    try {
      for (const id of toDeleteIds) {
        try {
          await deleteDoc(doc(db, 'posts', id));
          deleted += 1;
          deletedSet.add(id);
          setDupProgress({ done: deleted, total: toDeleteIds.length });
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            quotaHit = true;
            break;
          }
        }
      }

      if (deletedSet.size > 0) {
        setPosts((prev) => prev.filter((p) => !deletedSet.has(p.id)));
      }

      if (quotaHit) {
        toast(
          isFr
            ? `${deleted}/${toDeleteIds.length} supprimé(s) — quota quotidien atteint, réessayez après réinitialisation.`
            : `${deleted}/${toDeleteIds.length} removed — daily database quota reached, retry after reset.`,
          'info'
        );
      } else {
        toast(
          isFr
            ? `${deleted} doublon${deleted > 1 ? 's' : ''} supprimé${deleted > 1 ? 's' : ''}`
            : `${deleted} duplicate post${deleted > 1 ? 's' : ''} removed`,
          'success'
        );
        setDupModalOpen(false);
      }
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (!isSelf || selectedPostIds.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    const ids = Array.from(selectedPostIds);
    const deletedSet = new Set<string>();
    let quotaHit = false;

    try {
      for (const id of ids) {
        try {
          await deleteDoc(doc(db, 'posts', id));
          deletedSet.add(id);
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            quotaHit = true;
            break;
          }
        }
      }

      if (deletedSet.size > 0) {
        setPosts((prev) => prev.filter((p) => !deletedSet.has(p.id)));
      }
      setSelectedPostIds(new Set());
      setConfirmBulkDelete(false);
      setBulkMode(false);

      if (quotaHit) {
        toast(
          isFr
            ? `${deletedSet.size}/${ids.length} supprimée(s) — quota quotidien atteint.`
            : `${deletedSet.size}/${ids.length} deleted — daily database quota reached.`,
          'info'
        );
      } else {
        toast(
          isFr
            ? `${deletedSet.size} publication${deletedSet.size > 1 ? 's' : ''} supprimée${deletedSet.size > 1 ? 's' : ''}`
            : `${deletedSet.size} publication${deletedSet.size > 1 ? 's' : ''} deleted`,
          'success'
        );
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleOpenPostInFeed = (postId: string) => {
    const url = buildPostDirectUrl(postId);
    window.history.replaceState({}, '', url);
    setActiveView('community');
  };

  // Persist achievements CRUD
  const saveAchievements = async (nextList: string[], msg: string) => {
    if (!user || !isSelf) return;
    setSavingAch(true);
    try {
      const cleaned = nextList.map((s) => s.trim()).filter(Boolean).slice(0, 16);
      await updateDoc(doc(db, 'members', user.uid), {
        achievements: cleaned,
        updatedAt: serverTimestamp(),
      });
      setAchievements(cleaned);
      await refreshProfile();
      toast(msg, 'success');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        toast(
          isFr
            ? 'Quota quotidien atteint. Réessayez après la réinitialisation.'
            : 'Daily database quota reached. Retry after reset.',
          'info'
        );
      } else {
        toast(isFr ? 'Échec de mise à jour des réalisations' : 'Could not save achievements', 'error');
      }
    } finally {
      setSavingAch(false);
    }
  };

  const handleDeduplicateAchievements = async () => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of achievements) {
      const norm = item.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      unique.push(item.trim());
    }
    const removed = achievements.length - unique.length;
    if (removed <= 0) return;
    await saveAchievements(
      unique,
      isFr
        ? `${removed} réalisation${removed > 1 ? 's' : ''} en double retirée${removed > 1 ? 's' : ''}`
        : `${removed} duplicate achievement${removed > 1 ? 's' : ''} removed`
    );
  };

  const handleAddAchievement = async () => {
    const text = newAchievement.trim();
    if (!text) return;
    if (achievements.length >= 16) {
      toast(isFr ? 'Maximum 16 réalisations' : 'Maximum 16 achievements', 'info');
      return;
    }
    setNewAchievement('');
    await saveAchievements(
      [...achievements, text],
      isFr ? 'Réalisation ajoutée' : 'Achievement added'
    );
  };

  const handleUpdateAchievement = async (idx: number) => {
    const text = editingAchValue.trim();
    if (!text) return;
    const next = achievements.map((item, i) => (i === idx ? text : item));
    setEditingAchIdx(null);
    setEditingAchValue('');
    await saveAchievements(next, isFr ? 'Réalisation modifiée' : 'Achievement updated');
  };

  const handleDeleteAchievement = async (idx: number) => {
    const next = achievements.filter((_, i) => i !== idx);
    await saveAchievements(next, isFr ? 'Réalisation supprimée' : 'Achievement deleted');
  };

  const mediaItems = posts.flatMap((p) => {
    const imgs = [
      ...(Array.isArray(p.mediaUrls) ? p.mediaUrls : []),
      ...(p.imageUrl ? [p.imageUrl] : []),
    ].filter(Boolean);
    return Array.from(new Set(imgs)).map((url) => ({
      url,
      caption: p.content.slice(0, 80),
      post: p,
    }));
  });

  const togglePostSelect = (id: string) => {
    setSelectedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDupGroup = (key: string) => {
    setSelectedDupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedDupDeleteCount = duplicateGroups
    .filter((g) => selectedDupKeys.has(g.key))
    .reduce((sum, g) => sum + g.duplicatePosts.length, 0);

  const likeLabel = isFr ? 'j’aime' : isRn ? 'gukunda' : 'likes';
  const commentLabel = isFr ? 'comm.' : isRn ? 'ivyiy.' : 'comments';
  const shareLabel = isFr ? 'part.' : isRn ? 'gusang.' : 'shares';

  return (
    <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl overflow-hidden">
      {/* Cover banner */}
      <div className={`${compact ? 'h-28' : 'h-40 sm:h-48'} relative bg-[#0D0E10] overflow-hidden`}>
        <MediaImage
          src={member.coverPhotoUrl || BRAND_ASSETS.heroStage}
          alt={`${member.displayName} cover`}
          className="w-full h-full object-cover opacity-85"
          onClick={() => openLightbox(member.coverPhotoUrl || BRAND_ASSETS.heroStage, member.displayName)}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      </div>

      {/* Identity header */}
      <div className="px-4 sm:px-5 pb-4 sm:pb-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 relative z-10 mb-3">
          <MediaImage
            src={member.photoUrl || BRAND_ASSETS.logo}
            alt={member.displayName}
            className="w-20 h-20 rounded-2xl object-cover border-4 border-white dark:border-[#121314] bg-neutral-900 shrink-0"
            onClick={() => openLightbox(member.photoUrl || BRAND_ASSETS.logo, member.displayName)}
          />
          <div className="flex items-center gap-2 flex-wrap self-start sm:self-end">
            {isSelf && posts.length > 0 && (
              <button
                type="button"
                onClick={handleExportPostsJson}
                title={isFr ? 'Exporter mes publications (JSON)' : 'Export my posts (JSON)'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#191B1E]"
              >
                <Download className="w-3.5 h-3.5" />
                {isFr ? 'Exporter' : 'Export'}
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => openComposer()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {isFr ? 'Publier' : isRn ? 'Tangaza' : 'New Post'}
              </button>
            )}
            {!isSelf && (
              <button
                type="button"
                disabled={followBusy}
                onClick={() => void handleToggleFollow()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  following
                    ? 'bg-neutral-200 dark:bg-[#22252A] text-neutral-900 dark:text-white'
                    : 'bg-[#C92335] hover:bg-[#B51F2C] text-white'
                }`}
              >
                {following ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {following
                  ? isFr
                    ? 'Suivi'
                    : 'Following'
                  : isFr
                    ? 'Suivre'
                    : 'Follow'}
              </button>
            )}
          </div>
        </div>

        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-white">
          {member.displayName}
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {member.username ? `@${member.username} · ` : ''}
          {member.discipline} · {member.department}
        </p>
        <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-2.5 leading-relaxed">
          {member.bio || 'Umurundi Art Team member.'}
        </p>

        <div className="flex items-center gap-4 mt-3 text-xs text-neutral-500 flex-wrap">
          <span>
            <strong className="font-mono text-neutral-900 dark:text-white tabular-nums">
              {followerCount}
            </strong>{' '}
            {isFr ? 'abonnés' : isRn ? 'abakurikira' : 'followers'}
          </span>
          <span>
            <strong className="font-mono text-neutral-900 dark:text-white tabular-nums">
              {posts.length}
            </strong>{' '}
            {isFr ? 'publications' : isRn ? 'ibyasohowe' : 'publications'}
          </span>
          <span className="font-mono tabular-nums">{member.memberCode}</span>
        </div>

        {/* Profile Tabs */}
        <div className="flex items-center gap-1 border-b border-neutral-200 dark:border-[#222427] mt-5 overflow-x-auto no-scrollbar">
          {([
            {
              id: 'posts',
              label: `${isFr ? 'Publications' : isRn ? 'Ibyasohowe' : 'Publications'} (${posts.length})`,
              icon: LayoutList,
            },
            {
              id: 'media',
              label: `${isFr ? 'Médias' : isRn ? 'Amafoto' : 'Media'} (${mediaItems.length})`,
              icon: Images,
            },
            {
              id: 'achievements',
              label: `${isFr ? 'Réalisations' : isRn ? 'Ivyagezweko' : 'Achievements'} (${achievements.length})`,
              icon: Award,
            },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'border-[#C92335] text-neutral-900 dark:text-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="pt-4">
          {tab === 'posts' && (
            <div className="space-y-3">
              {/* Smart Duplicate Cleanup Banner for Owner */}
              {isSelf && totalDuplicatePosts > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      {isFr
                        ? `${totalDuplicatePosts} doublon${totalDuplicatePosts > 1 ? 's' : ''} détecté${totalDuplicatePosts > 1 ? 's' : ''} (${duplicateGroups.length} groupe${duplicateGroups.length > 1 ? 's' : ''}).`
                        : `${totalDuplicatePosts} duplicate${totalDuplicatePosts > 1 ? 's' : ''} detected (${duplicateGroups.length} group${duplicateGroups.length > 1 ? 's' : ''}).`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={openDuplicateManager}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C92335] hover:bg-[#B51F2C] text-white font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isFr ? 'Gérer les doublons' : 'Review & remove'}
                  </button>
                </div>
              )}

              {/* Search, Filter & Bulk Actions Toolbar */}
              {posts.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          isFr
                            ? 'Rechercher texte, catégorie, hashtag...'
                            : 'Search content, category, hashtag...'
                        }
                        className="w-full rounded-lg border border-neutral-200 dark:border-[#24272B] bg-neutral-50 dark:bg-[#17191C] pl-8 pr-3 py-2 text-xs"
                      />
                    </div>
                    {isSelf && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={openDuplicateManager}
                          title={isFr ? 'Scanner les doublons' : 'Scan duplicates'}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-[#24272B] text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E]"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          {isFr ? 'Doublons' : 'Duplicates'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBulkMode((v) => !v);
                            setSelectedPostIds(new Set());
                            setConfirmBulkDelete(false);
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                            bulkMode
                              ? 'border-[#C92335] bg-[#C92335]/10 text-[#C92335]'
                              : 'border-neutral-200 dark:border-[#24272B] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E]'
                          }`}
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                          {isFr ? 'Sélection' : 'Select'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Filter chips */}
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                    {([
                      { id: 'all', label: isFr ? 'Tout' : 'All' },
                      { id: 'public', label: isFr ? 'Public' : 'Public' },
                      { id: 'members', label: isFr ? 'Membres' : 'Members' },
                      ...(isSelf ? [{ id: 'private', label: isFr ? 'Privé' : 'Private' }] : []),
                      { id: 'photos', label: isFr ? 'Avec photos' : 'With Photos' },
                    ] as { id: PostFilterMode; label: string }[]).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPostFilter(f.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          postFilter === f.id
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                            : 'bg-neutral-100 dark:bg-[#191B1E] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Bulk Action Bar */}
                  {bulkMode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-100 dark:bg-[#191B1E] border border-neutral-200 dark:border-[#24272B] text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPostIds(
                              selectedPostIds.size === filteredPosts.length
                                ? new Set()
                                : new Set(filteredPosts.map((p) => p.id))
                            )
                          }
                          className="font-medium text-[#168447] hover:underline"
                        >
                          {selectedPostIds.size === filteredPosts.length
                            ? isFr
                              ? 'Tout désélectionner'
                              : 'Deselect all'
                            : isFr
                              ? `Tout sélectionner (${filteredPosts.length})`
                              : `Select all (${filteredPosts.length})`}
                        </button>
                        <span className="text-neutral-500">
                          {selectedPostIds.size} {isFr ? 'sélectionnée(s)' : 'selected'}
                        </span>
                      </div>
                      {selectedPostIds.size > 0 &&
                        (confirmBulkDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={bulkBusy}
                              onClick={() => void handleBulkDeleteSelected()}
                              className="px-2.5 py-1 rounded bg-[#C92335] text-white font-semibold disabled:opacity-50"
                            >
                              {bulkBusy
                                ? isFr
                                  ? 'Suppression...'
                                  : 'Deleting...'
                                : isFr
                                  ? `Confirmer (${selectedPostIds.size})`
                                  : `Confirm (${selectedPostIds.size})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmBulkDelete(false)}
                              className="p-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#C92335] text-white font-semibold"
                          >
                            <Trash2 className="w-3 h-3" />
                            {isFr ? 'Supprimer la sélection' : 'Delete selected'}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {posts.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-neutral-500">
                    {isFr ? 'Aucune publication pour le moment.' : 'No publications yet.'}
                  </p>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => openComposer()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#168447] text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {isFr ? 'Créer une publication' : 'Create your first post'}
                    </button>
                  )}
                </div>
              ) : filteredPosts.length === 0 ? (
                <p className="text-xs text-neutral-500 py-6 text-center">
                  {isFr ? 'Aucun résultat pour ce filtre.' : 'No posts match this filter.'}
                </p>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {filteredPosts.map((p) => {
                    const isSelected = selectedPostIds.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                          isSelected
                            ? 'border-[#C92335] bg-[#C92335]/5'
                            : 'border-neutral-200 dark:border-[#222427] bg-neutral-50 dark:bg-[#17191C]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {bulkMode && (
                              <button
                                type="button"
                                onClick={() => togglePostSelect(p.id)}
                                className="text-neutral-500 hover:text-[#C92335] shrink-0"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-[#C92335]" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                            )}
                            <p className="text-[11px] text-neutral-500 truncate">
                              <span className="font-medium text-neutral-700 dark:text-neutral-300">
                                {p.category}
                              </span>{' '}
                              · {formatRelativeDate(p.createdAt)}
                              {!isSelf && (
                                <>
                                  {' · '}
                                  <span className="capitalize">{p.visibility}</span>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isSelf && (
                              <select
                                aria-label={isFr ? 'Visibilité' : 'Visibility'}
                                disabled={busyVisId === p.id}
                                value={p.visibility}
                                onChange={(e) =>
                                  void handleChangeVisibility(p, e.target.value as PostVisibility)
                                }
                                className="text-[10px] rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111214] px-1.5 py-1 text-neutral-600 dark:text-neutral-300"
                              >
                                <option value="public">{isFr ? 'Public' : 'Public'}</option>
                                <option value="members">{isFr ? 'Membres' : 'Members'}</option>
                                <option value="private">{isFr ? 'Privé' : 'Private'}</option>
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleCopyPostLink(p.id)}
                              title={isFr ? 'Copier le lien direct' : 'Copy direct link'}
                              className="p-1.5 rounded-md text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-[#23262B]"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPostInFeed(p.id)}
                              title={isFr ? 'Ouvrir dans le fil' : 'Open in feed'}
                              className="p-1.5 rounded-md text-neutral-400 hover:text-[#168447] hover:bg-neutral-200/60 dark:hover:bg-[#23262B]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            {isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleClonePost(p)}
                                  title={isFr ? 'Dupliquer / Réutiliser' : 'Clone / Reuse'}
                                  className="p-1.5 rounded-md text-neutral-400 hover:text-[#168447] hover:bg-neutral-200/60 dark:hover:bg-[#23262B]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openComposer({ editingPost: p })}
                                  title={isFr ? 'Modifier' : 'Edit'}
                                  className="p-1.5 rounded-md text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-[#23262B]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {(isSelf || can('posts.delete_any') || can('posts.moderate')) &&
                              (confirmDeleteId === p.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyDeleteId === p.id}
                                    onClick={() => void handleDeletePost(p.id)}
                                    className="px-2 py-1 rounded bg-[#C92335] text-white text-[10px] font-semibold"
                                  >
                                    {isFr ? 'Oui' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="p-1 rounded text-neutral-500 hover:bg-neutral-200 dark:hover:bg-[#23262B]"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(p.id)}
                                  title={isFr ? 'Supprimer' : 'Delete'}
                                  className="p-1.5 rounded-md text-neutral-400 hover:text-[#C92335] hover:bg-[#C92335]/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </div>

                        <p className="text-xs text-neutral-800 dark:text-neutral-200 line-clamp-3 leading-relaxed whitespace-pre-wrap break-words">
                          {p.content}
                        </p>

                        {p.imageUrl && (
                          <div className="w-24 h-16 rounded-lg overflow-hidden bg-black">
                            <MediaImage
                              src={p.imageUrl}
                              alt={p.category}
                              className="w-full h-full object-cover cursor-pointer"
                              onClick={() => openLightbox(p.imageUrl, p.content.slice(0, 80))}
                            />
                          </div>
                        )}

                        <div className="flex items-center gap-3 text-[11px] text-neutral-500 font-mono tabular-nums pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3 h-3" />
                            {p.likesCount || 0} {likeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3 h-3" />
                            {p.commentsCount || 0} {commentLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Share2 className="w-3 h-3" />
                            {p.sharesCount || 0} {shareLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'media' &&
            (mediaItems.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">
                {isFr ? 'Aucune photo partagée pour le moment.' : 'No photos shared yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {mediaItems.map((m, idx) => (
                  <div
                    key={`${m.post.id}-${idx}`}
                    className="relative group aspect-square rounded-lg overflow-hidden bg-black"
                  >
                    <MediaImage
                      src={m.url}
                      alt={m.caption}
                      className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform"
                      onClick={() => openLightbox(m.url, m.caption)}
                    />
                    {isSelf && (
                      <button
                        type="button"
                        onClick={() => openComposer({ editingPost: m.post })}
                        title={isFr ? 'Modifier la publication' : 'Edit post'}
                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}

          {tab === 'achievements' && (
            <div className="space-y-3">
              {isSelf && duplicateAchievementsCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs">
                  <span className="text-amber-800 dark:text-amber-300 font-medium">
                    {isFr
                      ? `${duplicateAchievementsCount} réalisation${duplicateAchievementsCount > 1 ? 's' : ''} en double.`
                      : `${duplicateAchievementsCount} duplicate achievement${duplicateAchievementsCount > 1 ? 's' : ''}.`}
                  </span>
                  <button
                    type="button"
                    disabled={savingAch}
                    onClick={() => void handleDeduplicateAchievements()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C92335] text-white font-semibold disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    {isFr ? 'Retirer les doublons' : 'Remove duplicates'}
                  </button>
                </div>
              )}

              {isSelf && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newAchievement}
                    onChange={(e) => setNewAchievement(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddAchievement();
                      }
                    }}
                    placeholder={
                      isFr
                        ? 'Ajouter une réalisation ou scène...'
                        : 'Add an achievement or performance...'
                    }
                    className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingAch || !newAchievement.trim()}
                    onClick={() => void handleAddAchievement()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#168447] hover:bg-[#176B42] text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isFr ? 'Ajouter' : 'Add'}
                  </button>
                </div>
              )}

              {achievements.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  {isFr ? 'Aucune réalisation renseignée.' : 'No achievements listed yet.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {achievements.map((item, idx) => (
                    <li
                      key={`${idx}-${item}`}
                      className="flex items-center gap-2.5 p-3 rounded-xl bg-neutral-50 dark:bg-[#17191C] border border-neutral-200 dark:border-[#222427] text-xs"
                    >
                      <Award className="w-4 h-4 text-[#168447] shrink-0" />
                      {editingAchIdx === idx ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingAchValue}
                            onChange={(e) => setEditingAchValue(e.target.value)}
                            className="flex-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111214] px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={savingAch}
                            onClick={() => void handleUpdateAchievement(idx)}
                            className="px-2 py-1 rounded bg-[#168447] text-white text-[11px] font-semibold"
                          >
                            {isFr ? 'OK' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAchIdx(null)}
                            className="p-1 text-neutral-400 hover:text-neutral-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="flex-1 text-neutral-800 dark:text-neutral-200">
                            {item}
                          </span>
                          {isSelf && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAchIdx(idx);
                                  setEditingAchValue(item);
                                }}
                                title={isFr ? 'Modifier' : 'Edit'}
                                className="p-1 rounded text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={savingAch}
                                onClick={() => void handleDeleteAchievement(idx)}
                                title={isFr ? 'Supprimer' : 'Delete'}
                                className="p-1 rounded text-neutral-400 hover:text-[#C92335]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Advanced Duplicate Manager Modal */}
      <Modal
        open={dupModalOpen}
        onClose={() => !cleaningDuplicates && setDupModalOpen(false)}
        title={isFr ? 'Gestionnaire de doublons' : 'Duplicate Manager'}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                {isFr ? 'Critère de détection' : 'Match criteria'}
              </label>
              <select
                value={dupMatchMode}
                disabled={cleaningDuplicates}
                onChange={(e) => setDupMatchMode(e.target.value as DupMatchMode)}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs"
              >
                <option value="category_and_text">
                  {isFr ? 'Même catégorie + texte' : 'Same category + text'}
                </option>
                <option value="text_only">
                  {isFr ? 'Même texte uniquement' : 'Same text only'}
                </option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                {isFr ? 'Publication à conserver' : 'Version to keep'}
              </label>
              <select
                value={dupKeepMode}
                disabled={cleaningDuplicates}
                onChange={(e) => setDupKeepMode(e.target.value as DupKeepMode)}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs"
              >
                <option value="newest">{isFr ? 'La plus récente' : 'Keep newest'}</option>
                <option value="oldest">{isFr ? 'La plus ancienne' : 'Keep oldest'}</option>
              </select>
            </div>
          </div>

          {duplicateGroups.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-500 space-y-2">
              <Check className="w-6 h-6 mx-auto text-[#168447]" />
              <p>
                {isFr
                  ? 'Aucun doublon détecté avec ces critères.'
                  : 'No duplicate posts found with these rules.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-500">
                  {isFr
                    ? `${duplicateGroups.length} groupe(s) · ${selectedDupDeleteCount} copie(s) sélectionnée(s)`
                    : `${duplicateGroups.length} group(s) · ${selectedDupDeleteCount} copy/copies selected`}
                </span>
                <button
                  type="button"
                  disabled={cleaningDuplicates}
                  onClick={() =>
                    setSelectedDupKeys(
                      selectedDupKeys.size === duplicateGroups.length
                        ? new Set()
                        : new Set(duplicateGroups.map((g) => g.key))
                    )
                  }
                  className="font-medium text-[#168447] hover:underline"
                >
                  {selectedDupKeys.size === duplicateGroups.length
                    ? isFr
                      ? 'Tout désélectionner'
                      : 'Deselect all'
                    : isFr
                      ? 'Tout sélectionner'
                      : 'Select all'}
                </button>
              </div>

              <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1">
                {duplicateGroups.map((group) => {
                  const checked = selectedDupKeys.has(group.key);
                  return (
                    <button
                      key={group.key}
                      type="button"
                      disabled={cleaningDuplicates}
                      onClick={() => toggleDupGroup(group.key)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-2.5 ${
                        checked
                          ? 'border-[#C92335] bg-[#C92335]/5'
                          : 'border-neutral-200 dark:border-[#24272B] bg-neutral-50 dark:bg-[#17191C]'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#C92335] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-neutral-900 dark:text-white truncate">
                            {group.category}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-[#C92335] shrink-0">
                            ×{group.duplicatePosts.length + 1} ({group.duplicatePosts.length}{' '}
                            {isFr ? 'à supprimer' : 'to remove'})
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2">
                          {group.label}
                        </p>
                        <p className="text-[10px] text-neutral-500">
                          {isFr ? 'Gardée :' : 'Keeping:'}{' '}
                          {formatRelativeDate(group.keptPost.createdAt)}
                        </p>
                      </div>
                      {group.keptPost.imageUrl && (
                        <div className="w-10 h-10 rounded-md overflow-hidden bg-black shrink-0">
                          <MediaImage
                            src={group.keptPost.imageUrl}
                            alt={group.category}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {dupProgress && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-neutral-500 font-mono">
                    <span>{isFr ? 'Suppression en cours...' : 'Removing duplicates...'}</span>
                    <span>
                      {dupProgress.done}/{dupProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full bg-[#C92335] transition-all"
                      style={{
                        width: `${Math.round((dupProgress.done / Math.max(1, dupProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-[#24272B]">
                <button
                  type="button"
                  disabled={cleaningDuplicates}
                  onClick={() => setDupModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
                >
                  {isFr ? 'Fermer' : 'Close'}
                </button>
                <button
                  type="button"
                  disabled={cleaningDuplicates || selectedDupDeleteCount === 0}
                  onClick={() => void handleCleanSelectedDuplicates()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {cleaningDuplicates
                    ? isFr
                      ? 'Nettoyage...'
                      : 'Cleaning...'
                    : isFr
                      ? `Supprimer (${selectedDupDeleteCount})`
                      : `Remove (${selectedDupDeleteCount})`}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
