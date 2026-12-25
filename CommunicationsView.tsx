import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS, MEDIA_PRESETS } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AnnouncementItem } from '../lib/types';

export function CommunicationsView() {
  const { user, profile, can, toast, openLightbox } = useApp();
  const canCreateComm = can('communications.create');
  const canDeleteComm = can('communications.delete');
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [kindFilter, setKindFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AnnouncementItem['kind']>('announcement');
  const [priority, setPriority] = useState<AnnouncementItem['priority']>('normal');
  const [audience, setAudience] = useState<'public' | 'members'>('public');
  const [body, setBody] = useState('');
  const [coverUrl, setCoverUrl] = useState<string>(BRAND_ASSETS.heroStage);

  const load = async () => {
    setLoading(true);
    try {
      const q = user
        ? query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(30))
        : query(collection(db, 'announcements'), where('audience', '==', 'public'), limit(30));
      const snap = await getDocs(q);
      setItems(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AnnouncementItem, 'id'>),
        }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'announcements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canCreateComm) return;
    try {
      await addDoc(collection(db, 'announcements'), {
        title: title.trim().slice(0, 160),
        kind,
        priority,
        body: body.trim().slice(0, 2500),
        coverUrl,
        authorUid: user.uid,
        authorName: profile?.displayName || user.displayName || 'Executive Office',
        audience,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreateOpen(false);
      setTitle('');
      setBody('');
      toast('Announcement published', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'announcements');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      toast('Announcement removed', 'info');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const filtered = kindFilter === 'all' ? items : items.filter((i) => i.kind === kindFilter);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Announcements & Cultural News</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Official presidential communications, urgent notices, meeting calls, and editorial articles.
          </p>
        </div>
        {canCreateComm && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Announcement
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['all', 'presidential', 'announcement', 'urgent', 'meeting', 'news'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindFilter(k)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
              kindFilter === k
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => <div key={i} className="h-44 rounded-xl bg-white dark:bg-[#121314] animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-neutral-500">No announcements published yet.</p>
      ) : (
        <div className="space-y-5">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="grid md:grid-cols-12 bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden"
            >
              <div className="md:col-span-4 bg-neutral-900 min-h-[180px]">
                <MediaImage
                  src={item.coverUrl || BRAND_ASSETS.heroStage}
                  alt={item.title}
                  className="w-full h-full object-cover"
                  onClick={() => openLightbox(item.coverUrl || BRAND_ASSETS.heroStage, item.title)}
                />
              </div>
              <div className="md:col-span-8 p-6 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    <span className={`capitalize font-medium ${item.priority === 'urgent' ? 'text-[#C92335]' : 'text-[#168447] dark:text-[#44B878]'}`}>
                      {item.kind}
                    </span>
                    {' · '}Priority: <span className="capitalize">{item.priority}</span>
                    {' · '}{item.authorName}
                  </p>
                  {canDeleteComm && (
                    <button type="button" onClick={() => void handleDelete(item.id)} aria-label="Delete" className="text-neutral-400 hover:text-[#C92335]">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <h2 className="font-display text-xl font-bold mt-2 mb-3">{item.title}</h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line flex-1">
                  {item.body}
                </p>
                <div className="mt-4 pt-3 border-t border-neutral-200 dark:border-[#222427] flex items-center justify-between text-xs text-neutral-500">
                  <span className="capitalize">Audience: {item.audience}</span>
                  <span>UMURUNDI ART TEAM Official Dispatch</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publish Official Announcement" maxWidthClass="max-w-lg">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Headline" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm" />
          <div className="grid grid-cols-3 gap-2.5">
            <select value={kind} onChange={(e) => setKind(e.target.value as AnnouncementItem['kind'])} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs">
              <option value="announcement">Announcement</option>
              <option value="presidential">Presidential</option>
              <option value="urgent">Urgent</option>
              <option value="meeting">Meeting Call</option>
              <option value="warning">Warning</option>
              <option value="news">Cultural News</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value as AnnouncementItem['priority'])} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs">
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <select value={audience} onChange={(e) => setAudience(e.target.value as 'public' | 'members')} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs">
              <option value="public">Public</option>
              <option value="members">Members</option>
            </select>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {MEDIA_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setCoverUrl(p.url)} className={`aspect-square rounded-md overflow-hidden border-2 ${coverUrl === p.url ? 'border-[#C92335]' : 'border-transparent'}`}>
                <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <textarea required rows={5} minLength={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write the full official message or cultural magazine article..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white">Publish</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
