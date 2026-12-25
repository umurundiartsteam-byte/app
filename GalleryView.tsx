import { useEffect, useRef, useState } from 'react';
import {
  addDoc,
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
import { Plus, Trash2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { PostCard } from '../components/social/PostCard';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS, MEDIA_PRESETS } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile } from '../lib/mediaUpload';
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
import type { GalleryItem, PostItem } from '../lib/types';

export function GalleryView() {
  const { t } = useTranslation();
  const { user, isAdmin, can, openLightbox, openComposer, openAuthModal, setActiveView, toast } = useApp();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const checkedLikesRef = useRef<Set<string>>(new Set());
  const [items, setItems] = useState<GalleryItem[]>(() => readCacheStale<GalleryItem[]>('gallery_v1') || []);
  const [feedPosts, setFeedPosts] = useState<PostItem[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(() =>
    user ? getCachedLikedIds(user.uid) : new Set()
  );
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [catFilter, setCatFilter] = useState('All');
  const [loading, setLoading] = useState(() => !readCacheStale<GalleryItem[]>('gallery_v1'));

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState('Bujumbura Stage 2027');
  const [category, setCategory] = useState('Slam');
  const [mediaUrl, setMediaUrl] = useState<string>(BRAND_ASSETS.slamPoetry);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = async (force = false) => {
    if (!force) {
      const fresh = readCache<GalleryItem[]>('gallery_v1', 5 * 60 * 1000);
      if (fresh) {
        setItems(fresh);
        setLoading(false);
        return;
      }
    }
    if (isQuotaExceededRecently()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'gallery'), orderBy('createdAt', 'desc'), limit(24))
      );
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }));
      setItems(list);
      writeCache('gallery_v1', list);
    } catch (error) {
      if (isQuotaExceededError(error)) markQuotaExceeded();
      else console.warn('Gallery load warning:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    if (isQuotaExceededRecently()) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('visibility', '==', 'public'), orderBy('createdAt', 'desc'), limit(12)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }))
          .filter((p) => Boolean(p.imageUrl) || (p.mediaUrls && p.mediaUrls.length > 0));
        setFeedPosts(list.slice(0, 6));
      },
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) {
      setBookmarkedIds(new Set());
      setLikedIds(new Set());
      checkedLikesRef.current.clear();
      return;
    }
    setLikedIds(getCachedLikedIds(user.uid));
    if (isQuotaExceededRecently()) return;
    const unsubBm = onSnapshot(
      query(collection(db, 'bookmarks'), where('userUid', '==', user.uid), limit(100)),
      (snap) => setBookmarkedIds(new Set(snap.docs.map((d) => String(d.data().postId || '')))),
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    );
    return unsubBm;
  }, [user]);

  useEffect(() => {
    if (!user || feedPosts.length === 0 || isQuotaExceededRecently()) return;
    const unseen = feedPosts.filter((p) => !checkedLikesRef.current.has(p.id));
    if (unseen.length === 0) return;
    let active = true;
    void (async () => {
      const found: string[] = [];
      for (const p of unseen) {
        checkedLikesRef.current.add(p.id);
        try {
          const snap = await getDoc(doc(db, 'posts', p.id, 'likes', user.uid));
          if (snap.exists()) found.push(p.id);
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            break;
          }
        }
      }
      if (active && found.length > 0) {
        setLikedIds((prev) => {
          const next = new Set(prev);
          for (const id of found) next.add(id);
          setCachedLikedIds(user.uid, next);
          return next;
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [user, feedPosts]);

  const handleToggleLike = (postId: string, nextLiked: boolean) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (nextLiked) next.add(postId);
      else next.delete(postId);
      if (user) setCachedLikedIds(user.uid, next);
      return next;
    });
    setFeedPosts((prev) =>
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
    const ref = doc(db, 'bookmarks', `${user.uid}_${postId}`);
    const already = bookmarkedIds.has(postId);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (already) next.delete(postId);
      else next.add(postId);
      return next;
    });
    try {
      if (already) await deleteDoc(ref);
      else await setDoc(ref, { userUid: user.uid, postId, createdAt: serverTimestamp() });
    } catch {
      toast('Could not update bookmark', 'error');
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 960, 165000);
      setMediaUrl(compressed);
      toast('Photo compressed and ready', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !mediaUrl.trim()) return;
    try {
      await addDoc(collection(db, 'gallery'), {
        title: title.trim().slice(0, 120),
        album: album.trim().slice(0, 80),
        mediaType: 'photo',
        category,
        mediaUrl: mediaUrl.trim(),
        caption: caption.trim().slice(0, 400),
        uploadedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setCreateOpen(false);
      setTitle('');
      setCaption('');
      toast('Media added to gallery', 'success');
      await load(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'gallery');
    }
  };

  const categories = ['All', 'Slam', 'Theatre', 'Dance', 'Music', 'Visual Arts'];
  const filtered = catFilter === 'All' ? items : items.filter((i) => i.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{t('nav.gallery')}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Visual archive of stage performances, rehearsals, cultural festivals, and exhibitions.
          </p>
        </div>
        {user && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {can('posts.create') && (
              <button
                type="button"
                onClick={() => openComposer({ defaultPostType: 'photo' })}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium border border-neutral-300 dark:border-neutral-700 whitespace-nowrap"
              >
                Share Photo Post
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-[#C92335] text-white whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t('community.uploadPhoto')}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              catFilter === c
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {c === 'All' ? t('common.all') : c}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => <div key={i} className="aspect-[4/3] rounded-xl bg-white dark:bg-[#121314] animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-neutral-500">{t('common.noData')}</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => (
            <figure
              key={item.id}
              className="group bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden"
            >
              <div className="aspect-[4/3] overflow-hidden bg-black relative">
                <MediaImage
                  src={item.mediaUrl}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  onClick={() => openLightbox(item.mediaUrl, `${item.title} — ${item.caption}`)}
                />
              </div>
              <figcaption className="p-4 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {item.album} · {item.category}
                  </p>
                  <h3 className="text-sm font-semibold truncate mt-0.5">{item.title}</h3>
                  {item.caption && (
                    <p className="text-xs text-neutral-500 line-clamp-2 mt-1">{item.caption}</p>
                  )}
                </div>
                {user && (isAdmin || item.uploadedBy === user.uid) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'gallery', item.id));
                      toast('Removed from gallery', 'info');
                      await load(true);
                    }}
                    aria-label={t('common.delete')}
                    className="text-neutral-400 hover:text-[#C92335] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {feedPosts.length > 0 && (
        <section className="space-y-4 pt-6 border-t border-neutral-200 dark:border-[#222427]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">From Community Feed</h2>
            <button
              type="button"
              onClick={() => setActiveView('community')}
              className="text-xs font-medium text-[#168447] hover:underline"
            >
              View News Feed
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {feedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                liked={likedIds.has(post.id)}
                bookmarked={bookmarkedIds.has(post.id)}
                onToggleLike={handleToggleLike}
                onToggleBookmark={(id) => void handleToggleBookmark(id)}
                onCommentCountChange={(postId, delta) =>
                  setFeedPosts((prev) =>
                    prev.map((p) =>
                      p.id === postId
                        ? { ...p, commentsCount: Math.max(0, (p.commentsCount || 0) + delta) }
                        : p
                    )
                  )
                }
                onShareBump={(postId) =>
                  setFeedPosts((prev) =>
                    prev.map((p) =>
                      p.id === postId ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p
                    )
                  )
                }
                onEdit={(p) => openComposer({ editingPost: p })}
                onDeleted={(id) => setFeedPosts((prev) => prev.filter((x) => x.id !== id))}
              />
            ))}
          </div>
        </section>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('community.uploadPhoto')}>
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input type="text" value={album} onChange={(e) => setAlbum(e.target.value)} placeholder="Album" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              {categories.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-500">Select photo</span>
            <input ref={fileRef} type="file" accept="image/*" onChange={(e) => void handleFile(e)} className="hidden" />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#168447] hover:underline"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? t('common.loading') : t('community.uploadPhoto')}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {MEDIA_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setMediaUrl(p.url)} className={`aspect-square rounded-md overflow-hidden border-2 ${mediaUrl === p.url ? 'border-[#C92335]' : 'border-transparent'}`}>
                <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          {mediaUrl && (
            <div className="aspect-[16/9] rounded-lg overflow-hidden bg-neutral-900">
              <MediaImage src={mediaUrl} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}
          <textarea rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">{t('common.cancel')}</button>
            <button type="submit" disabled={uploading} className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white disabled:opacity-50">{t('common.save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
