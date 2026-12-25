import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  CalendarDays,
  ChevronRight,
  Flame,
  Hash,
  Heart,
  Image as ImageIcon,
  Megaphone,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { PostCard } from '../components/social/PostCard';
import { UserProfile } from '../components/social/UserProfile';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import {
  getCachedLikedIds,
  isQuotaExceededError,
  isQuotaExceededRecently,
  markQuotaExceeded,
  readCache,
  readCacheStale,
  setCachedLikedIds,
  writeCache,
} from '../lib/readCache';
import type { AnnouncementItem, EventItem, MemberPublic, PostItem } from '../lib/types';

type FeedFilter =
  | 'latest'
  | 'popular'
  | 'events'
  | 'announcements'
  | 'artists'
  | 'music'
  | 'gallery'
  | 'departments'
  | 'opportunities'
  | 'saved';

const FEED_FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'latest', label: 'Latest' },
  { id: 'popular', label: 'Popular' },
  { id: 'events', label: 'Events' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'artists', label: 'Artists' },
  { id: 'music', label: 'Music' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'departments', label: 'Departments' },
  { id: 'opportunities', label: 'Opportunities' },
  { id: 'saved', label: 'Saved' },
];

const PAGE_SIZE = 10;

export function CommunityView() {
  const {
    user,
    profile,
    can,
    branding,
    language,
    toast,
    setActiveView,
    openComposer,
    openAuthModal,
    drafts,
    removeOfflineDraft,
  } = useApp();
  const isFr = language === 'fr';
  const [cleaningDups, setCleaningDups] = useState(false);

  const canCreatePost = can('posts.create');

  const [publicPosts, setPublicPosts] = useState<PostItem[]>(() =>
    readCacheStale<PostItem[]>('community_posts_v1') || []
  );
  const [privatePosts, setPrivatePosts] = useState<PostItem[]>([]);
  const [feedLimit, setFeedLimit] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(() => !readCacheStale<PostItem[]>('community_posts_v1'));
  const [filter, setFilter] = useState<FeedFilter>('latest');
  const [activeTag, setActiveTag] = useState<string>('');
  const [highlightedPostId, setHighlightedPostId] = useState<string>('');

  const [likedIds, setLikedIds] = useState<Set<string>>(() =>
    user ? getCachedLikedIds(user.uid) : new Set()
  );
  const checkedLikeIdsRef = useRef<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());

  const [upcomingEvents, setUpcomingEvents] = useState<EventItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [membersDir, setMembersDir] = useState<MemberPublic[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<MemberPublic | null>(null);

  // Check ?post=<id> deep link on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const postId = params.get('post');
    if (postId) {
      setHighlightedPostId(postId);
      setTimeout(() => {
        document.getElementById(`post-${postId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 650);
    }
  }, []);

  // Main unified feed listener (single source of truth: posts collection)
  useEffect(() => {
    if (isQuotaExceededRecently()) {
      setLoading(false);
      return;
    }
    const q = user
      ? query(
          collection(db, 'posts'),
          where('visibility', 'in', ['public', 'members', 'department']),
          orderBy('createdAt', 'desc'),
          limit(feedLimit)
        )
      : query(
          collection(db, 'posts'),
          where('visibility', '==', 'public'),
          orderBy('createdAt', 'desc'),
          limit(feedLimit)
        );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }));
        setPublicPosts(list);
        writeCache('community_posts_v1', list.slice(0, 20));
        setLoading(false);
      },
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
        setLoading(false);
      }
    );
    return unsub;
  }, [user, feedLimit]);

  // Signed-in user's private posts merged into their feed
  useEffect(() => {
    if (!user) {
      setPrivatePosts([]);
      return;
    }
    const q = query(
      collection(db, 'posts'),
      where('authorUid', '==', user.uid),
      where('visibility', '==', 'private'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPrivatePosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })));
      },
      () => setPrivatePosts([])
    );
    return unsub;
  }, [user]);

  // Load right-rail widgets & member directory (cached to protect Firestore read quota)
  useEffect(() => {
    let active = true;
    const cached = readCache<{
      events: EventItem[];
      announcements: AnnouncementItem[];
      members: MemberPublic[];
    }>('community_sidebar_v1', 5 * 60 * 1000);
    if (cached) {
      setUpcomingEvents(cached.events || []);
      setAnnouncements(cached.announcements || []);
      setMembersDir(cached.members || []);
      return;
    }
    if (isQuotaExceededRecently()) return;
    async function loadSidebar() {
      try {
        const [eSnap, aSnap, mSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'events'),
              where('visibility', '==', 'public'),
              orderBy('date', 'asc'),
              limit(4)
            )
          ).catch(() => null),
          getDocs(
            query(
              collection(db, 'announcements'),
              where('audience', '==', 'public'),
              orderBy('createdAt', 'desc'),
              limit(3)
            )
          ).catch(() => null),
          getDocs(query(collection(db, 'members'), where('status', '==', 'active'), limit(24))).catch(
            () => null
          ),
        ]);
        if (!active) return;
        const events = eSnap
          ? eSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventItem, 'id'>) }))
          : [];
        const anns = aSnap
          ? aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }))
          : [];
        const members = mSnap
          ? mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as MemberPublic) }))
          : [];
        setUpcomingEvents(events);
        setAnnouncements(anns);
        setMembersDir(members);
        if (events.length || anns.length || members.length) {
          writeCache('community_sidebar_v1', { events, announcements: anns, members });
        }
      } catch (err) {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    }
    void loadSidebar();
    return () => {
      active = false;
    };
  }, []);

  // Load bookmarks for current user
  useEffect(() => {
    if (!user) {
      setBookmarkedIds(new Set());
      return;
    }
    const q = query(collection(db, 'bookmarks'), where('userUid', '==', user.uid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setBookmarkedIds(new Set(snap.docs.map((d) => String(d.data().postId || ''))));
      },
      () => {}
    );
    return unsub;
  }, [user]);

  // Merge posts cleanly without duplicates (by ID and identical burst content)
  const { allPosts, duplicatePostsToClean } = useMemo(() => {
    const map = new Map<string, PostItem>();
    for (const p of [...publicPosts, ...privatePosts]) {
      map.set(p.id, p);
    }
    const sorted = Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );
    const canMod = can('posts.moderate') || can('posts.delete_any');
    const seenContent = new Set<string>();
    const unique: PostItem[] = [];
    const dups: PostItem[] = [];
    for (const p of sorted) {
      const key = `${p.authorUid}::${p.category}::${(p.content || '').trim().toLowerCase()}`;
      if (seenContent.has(key)) {
        if ((user && p.authorUid === user.uid) || canMod) {
          dups.push(p);
        }
      } else {
        seenContent.add(key);
        unique.push(p);
      }
    }
    return { allPosts: unique, duplicatePostsToClean: dups };
  }, [publicPosts, privatePosts, user, can]);

  const handleCleanFeedDuplicates = async () => {
    if (duplicatePostsToClean.length === 0 || cleaningDups) return;
    setCleaningDups(true);
    let deleted = 0;
    const deletedIds = new Set<string>();
    for (const p of duplicatePostsToClean) {
      try {
        await deleteDoc(doc(db, 'posts', p.id));
        deleted += 1;
        deletedIds.add(p.id);
      } catch {
        // continue
      }
    }
    if (deletedIds.size > 0) {
      setPublicPosts((prev) => prev.filter((x) => !deletedIds.has(x.id)));
      setPrivatePosts((prev) => prev.filter((x) => !deletedIds.has(x.id)));
      toast(
        isFr
          ? `${deleted} doublon${deleted > 1 ? 's' : ''} supprimé${deleted > 1 ? 's' : ''}`
          : `${deleted} duplicate post${deleted > 1 ? 's' : ''} removed`,
        'success'
      );
    }
    setCleaningDups(false);
  };

  // Check liked state using cached Set + single-doc getDoc ONLY for unseen posts
  useEffect(() => {
    if (!user) {
      setLikedIds(new Set());
      checkedLikeIdsRef.current.clear();
      return;
    }
    setLikedIds(getCachedLikedIds(user.uid));
    if (allPosts.length === 0 || isQuotaExceededRecently()) return;
    const unseen = allPosts
      .slice(0, 12)
      .filter((p) => !checkedLikeIdsRef.current.has(p.id));
    if (unseen.length === 0) return;

    let active = true;
    async function checkLikes() {
      const foundLiked: string[] = [];
      for (const p of unseen) {
        checkedLikeIdsRef.current.add(p.id);
        try {
          const snap = await getDoc(doc(db, 'posts', p.id, 'likes', user!.uid));
          if (snap.exists()) foundLiked.push(p.id);
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            break;
          }
        }
      }
      if (active && foundLiked.length > 0) {
        setLikedIds((prev) => {
          const next = new Set(prev);
          for (const id of foundLiked) next.add(id);
          setCachedLikedIds(user!.uid, next);
          return next;
        });
      }
    }
    void checkLikes();
    return () => {
      active = false;
    };
  }, [user, allPosts]);

  // Trending hashtags computed live from posts
  const trendingTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPosts) {
      for (const raw of p.hashtags || []) {
        const tag = raw.trim();
        if (tag) counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [allPosts]);

  const featuredArtists = useMemo(() => {
    const artists = membersDir.filter((m) => m.isArtist);
    const featured = artists.filter((m) => m.isFeatured);
    return (featured.length > 0 ? featured : artists).slice(0, 4);
  }, [membersDir]);

  // Filtered feed
  const filteredPosts = useMemo(() => {
    let list = [...allPosts];
    if (activeTag) {
      const needle = activeTag.toLowerCase();
      list = list.filter((p) =>
        (p.hashtags || []).some((h) => h.toLowerCase() === needle) ||
        p.content.toLowerCase().includes(`#${needle}`)
      );
    }
    switch (filter) {
      case 'popular':
        return [...list].sort(
          (a, b) =>
            (b.likesCount || 0) + (b.commentsCount || 0) * 2 -
            ((a.likesCount || 0) + (a.commentsCount || 0) * 2)
        );
      case 'events':
        return list.filter((p) => p.category === 'Events' || p.postType === 'event');
      case 'announcements':
        return list.filter(
          (p) =>
            p.category === 'Announcement' ||
            p.category === 'Official' ||
            p.category === 'News' ||
            p.isOfficial
        );
      case 'artists':
        return list.filter((p) =>
          ['Slam', 'Poetry', 'Theatre', 'Dance', 'Creation'].includes(p.category)
        );
      case 'music':
        return list.filter((p) => p.category === 'Music' || p.postType === 'audio');
      case 'gallery':
        return list.filter(
          (p) => Boolean(p.imageUrl) || (p.mediaUrls && p.mediaUrls.length > 0) || Boolean(p.videoUrl)
        );
      case 'departments':
        return list.filter((p) => p.visibility === 'department' || Boolean(p.targetDepartment));
      case 'opportunities':
        return list.filter(
          (p) => p.category === 'Opportunities' || p.category === 'Partnership'
        );
      case 'saved':
        return list.filter((p) => bookmarkedIds.has(p.id));
      default:
        return list;
    }
  }, [allPosts, filter, activeTag, bookmarkedIds]);

  const handleToggleLike = (postId: string, nextLiked: boolean) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (nextLiked) next.add(postId);
      else next.delete(postId);
      if (user) setCachedLikedIds(user.uid, next);
      return next;
    });
    setPublicPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likesCount: Math.max(0, (p.likesCount || 0) + (nextLiked ? 1 : -1)) }
          : p
      )
    );
  };

  const handleToggleBookmark = async (postId: string) => {
    if (!user) {
      toast('Sign in to bookmark posts', 'info');
      openAuthModal('signin');
      return;
    }
    const bookmarkId = `${user.uid}_${postId}`;
    const already = bookmarkedIds.has(postId);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (already) next.delete(postId);
      else next.add(postId);
      return next;
    });
    try {
      const ref = doc(db, 'bookmarks', bookmarkId);
      if (already) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          userUid: user.uid,
          postId,
          createdAt: serverTimestamp(),
        });
        toast('Saved to bookmarks', 'success');
      }
    } catch {
      toast('Could not update bookmark', 'error');
    }
  };

  const handleCommentCountChange = (postId: string, delta: number) => {
    setPublicPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, commentsCount: Math.max(0, (p.commentsCount || 0) + delta) } : p
      )
    );
  };

  const handleShareBump = (postId: string) => {
    setPublicPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p))
    );
  };

  const handleAuthorClick = (authorUid: string) => {
    const found = membersDir.find((m) => m.uid === authorUid);
    if (found) setSelectedProfile(found);
  };

  return (
    <div className="grid xl:grid-cols-12 gap-6">
      {/* Center Column: Composer Trigger + Filters + Unified News Feed */}
      <div className="xl:col-span-8 space-y-5 min-w-0">
        {/* Inline "Create Post" Card */}
        <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <MediaImage
              src={profile?.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
              alt={profile?.displayName || 'User'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
            />
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal('register');
                  return;
                }
                if (!canCreatePost) {
                  toast('Membership approval is required to publish', 'info');
                  return;
                }
                openComposer();
              }}
              className="flex-1 min-w-0 text-left px-3.5 sm:px-4 py-2.5 rounded-full bg-neutral-100 dark:bg-[#191B1E] hover:bg-neutral-200/70 dark:hover:bg-[#22252A] text-xs sm:text-sm text-neutral-500 transition-colors truncate"
            >
              {user
                ? `What are you creating, ${(profile?.displayName || user.displayName || 'artist').split(' ')[0]}?`
                : 'Share updates, poems & performances...'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal('register');
                  return;
                }
                openComposer();
              }}
              aria-label="Create Post"
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Create Post</span>
            </button>
          </div>
          {user && canCreatePost && (
            <div className="flex items-center gap-1.5 sm:gap-2 pt-2 border-t border-neutral-100 dark:border-[#1E2125] overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => openComposer({ defaultPostType: 'photo' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 text-[#168447]" />
                Photo
              </button>
              <button
                type="button"
                onClick={() => openComposer({ defaultPostType: 'video' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] whitespace-nowrap"
              >
                <Video className="w-4 h-4 text-[#C92335]" />
                Video
              </button>
              <button
                type="button"
                onClick={() => openComposer({ defaultPostType: 'event', defaultCategory: 'Events' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] whitespace-nowrap"
              >
                <CalendarDays className="w-4 h-4 text-amber-500" />
                Event
              </button>
              <button
                type="button"
                onClick={() =>
                  openComposer({ defaultPostType: 'announcement', defaultCategory: 'Announcement' })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] whitespace-nowrap"
              >
                <Megaphone className="w-4 h-4 text-[#168447]" />
                Announcement
              </button>
            </div>
          )}
        </div>

        {/* Saved Drafts Resume Bar */}
        {drafts.length > 0 && user && (
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl p-3.5 space-y-2">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Saved Drafts ({drafts.length})
            </p>
            <div className="space-y-1.5">
              {drafts.slice(0, 3).map((d) => (
                <div key={d.localId} className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => openComposer({ initialDraft: d })}
                    className="text-left truncate flex-1 hover:underline text-neutral-800 dark:text-neutral-200"
                  >
                    {d.category}: {d.content}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeOfflineDraft(d.localId)}
                    className="text-neutral-400 hover:text-[#C92335]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Feed Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {FEED_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === f.id
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                  : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300 hover:border-neutral-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Active hashtag filter indicator */}
        {activeTag && (
          <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#168447]/10 border border-[#168447]/30 text-xs text-[#168447] dark:text-[#44B878]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Hash className="w-3.5 h-3.5" />
              Filtering by <strong>#{activeTag}</strong>
            </span>
            <button type="button" onClick={() => setActiveTag('')} className="hover:opacity-75">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Duplicate cleanup banner when repeated spam posts exist */}
        {duplicatePostsToClean.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs">
            <span className="text-amber-800 dark:text-amber-300 font-medium">
              {isFr
                ? `${duplicatePostsToClean.length} publication${duplicatePostsToClean.length > 1 ? 's' : ''} en double masquée${duplicatePostsToClean.length > 1 ? 's' : ''}.`
                : `${duplicatePostsToClean.length} duplicate post${duplicatePostsToClean.length > 1 ? 's' : ''} hidden from view.`}
            </span>
            <button
              type="button"
              disabled={cleaningDups}
              onClick={() => void handleCleanFeedDuplicates()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C92335] hover:bg-[#B51F2C] text-white font-semibold disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {cleaningDups
                ? isFr
                  ? 'Suppression...'
                  : 'Removing...'
                : isFr
                  ? 'Supprimer les doublons'
                  : 'Delete duplicates'}
            </button>
          </div>
        )}

        {/* Feed Stream */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-56 rounded-2xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] animate-pulse"
              />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="py-16 text-center bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl space-y-2">
            <p className="font-display text-base font-semibold">No posts match this filter yet</p>
            <p className="text-xs text-neutral-500">
              Try another category or publish the first update!
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                liked={likedIds.has(post.id)}
                bookmarked={bookmarkedIds.has(post.id)}
                highlighted={highlightedPostId === post.id}
                membersDirectory={membersDir}
                onToggleLike={handleToggleLike}
                onToggleBookmark={(id) => void handleToggleBookmark(id)}
                onCommentCountChange={handleCommentCountChange}
                onShareBump={handleShareBump}
                onEdit={(p) => openComposer({ editingPost: p })}
                onDeleted={(id) => {
                  setPublicPosts((prev) => prev.filter((x) => x.id !== id));
                  setPrivatePosts((prev) => prev.filter((x) => x.id !== id));
                }}
                onHashtagClick={(tag) => setActiveTag(tag)}
                onAuthorClick={handleAuthorClick}
              />
            ))}

            {publicPosts.length >= feedLimit && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setFeedLimit((n) => n + PAGE_SIZE)}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121314] hover:border-[#C92335] transition-colors"
                >
                  Load More Publications
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Discovery Sidebar (Desktop) */}
      <aside className="xl:col-span-4 space-y-5">
        {/* Upcoming Events */}
        <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#C92335]" />
              Upcoming Events
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('activities')}
              className="text-xs text-[#168447] hover:underline"
            >
              View all
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-neutral-500">No upcoming events posted yet.</p>
          ) : (
            <div className="space-y-3">
              {upcomingEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveView('activities')}
                  className="w-full text-left flex items-center gap-3 group"
                >
                  <div className="w-11 h-11 rounded-lg bg-[#C92335]/10 text-[#C92335] flex flex-col items-center justify-center shrink-0 font-mono">
                    <span className="text-[10px] leading-none uppercase">
                      {ev.date?.slice(5, 7) || '--'}
                    </span>
                    <span className="text-sm font-bold leading-tight">
                      {ev.date?.slice(8, 10) || '--'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate group-hover:text-[#C92335] transition-colors">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 truncate">{ev.location}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Important Announcements */}
        <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#168447]" />
              Announcements
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('communications')}
              className="text-xs text-[#168447] hover:underline"
            >
              See all
            </button>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-neutral-500">No official notices yet.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setActiveView('communications')}
                  className="w-full text-left space-y-0.5 group"
                >
                  <p className="text-xs font-semibold group-hover:text-[#168447] transition-colors line-clamp-2">
                    {a.title}
                  </p>
                  <p className="text-[11px] text-neutral-500 truncate">{a.authorName}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Featured Artists */}
        <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold">Featured Artists</h2>
            <button
              type="button"
              onClick={() => setActiveView('artists')}
              className="text-xs text-[#168447] hover:underline"
            >
              Explore
            </button>
          </div>
          <div className="space-y-3">
            {featuredArtists.map((artist) => (
              <button
                key={artist.uid}
                type="button"
                onClick={() => setSelectedProfile(artist)}
                className="w-full flex items-center gap-3 text-left group"
              >
                <MediaImage
                  src={artist.photoUrl || BRAND_ASSETS.logo}
                  alt={artist.displayName}
                  className="w-9 h-9 rounded-full object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate group-hover:text-[#C92335]">
                    {artist.displayName}
                  </p>
                  <p className="text-[11px] text-neutral-500 truncate">{artist.discipline}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>

        {/* Trending Topics / Hashtags */}
        {trendingTags.length > 0 && (
          <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#C92335]" />
              Trending Topics
            </h2>
            <div className="flex flex-wrap gap-2">
              {trendingTags.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(activeTag === tag ? '' : tag)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    activeTag === tag
                      ? 'bg-[#168447] text-white'
                      : 'bg-neutral-100 dark:bg-[#191B1E] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#23262B]'
                  }`}
                >
                  #{tag} <span className="opacity-60 font-mono">{count}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Support Mission Card */}
        <section className="rounded-2xl bg-[#0D0E10] text-white p-5 border border-[#222427] space-y-3">
          <div className="flex items-center gap-2 text-[#C92335]">
            <Heart className="w-4 h-4 fill-current" />
            <span className="text-xs font-semibold uppercase tracking-wide">Support Art</span>
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Back Burundian youth poetry, theatre, dance, and studio music via Lumicash or Bitcoin Lightning.
          </p>
          <button
            type="button"
            onClick={() => setActiveView('support')}
            className="w-full py-2 rounded-lg text-xs font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white transition-colors"
          >
            Support Umurundi Arts Team
          </button>
        </section>
      </aside>

      {/* Author Profile Modal */}
      <Modal
        open={Boolean(selectedProfile)}
        onClose={() => setSelectedProfile(null)}
        title={selectedProfile?.displayName || 'Artist Profile'}
        maxWidthClass="max-w-xl"
      >
        {selectedProfile && <UserProfile member={selectedProfile} compact />}
      </Modal>
    </div>
  );
}
