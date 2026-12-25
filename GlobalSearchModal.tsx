import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { CalendarDays, Compass, Megaphone, Search, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import type { AnnouncementItem, EventItem, MemberPublic, PostItem } from '../lib/types';
import { Modal } from './Modal';

export function GlobalSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { user, isAdmin, setActiveView } = useApp();
  const [term, setTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function fetchIndex() {
      setLoading(true);
      try {
        const [pSnap, eSnap, mSnap, aSnap] = await Promise.all([
          getDocs(
            user
              ? query(collection(db, 'posts'), limit(30))
              : query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(30))
          ),
          getDocs(
            user
              ? query(collection(db, 'events'), limit(30))
              : query(collection(db, 'events'), where('visibility', '==', 'public'), limit(30))
          ),
          getDocs(
            isAdmin
              ? query(collection(db, 'members'), limit(40))
              : query(collection(db, 'members'), where('status', '==', 'active'), limit(40))
          ),
          getDocs(
            user
              ? query(collection(db, 'announcements'), limit(20))
              : query(collection(db, 'announcements'), where('audience', '==', 'public'), limit(20))
          ),
        ]);
        if (!active) return;
        setPosts(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })));
        setEvents(eSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventItem, 'id'>) })));
        setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberPublic, 'id'>) })));
        setAnnouncements(
          aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }))
        );
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchIndex();
    return () => {
      active = false;
    };
  }, [open, user, isAdmin]);

  const needle = term.trim().toLowerCase();
  const matchedMembers = needle
    ? members.filter(
        (m) =>
          m.displayName.toLowerCase().includes(needle) ||
          m.discipline.toLowerCase().includes(needle) ||
          m.department.toLowerCase().includes(needle)
      )
    : members.slice(0, 3);
  const matchedEvents = needle
    ? events.filter(
        (e) =>
          e.title.toLowerCase().includes(needle) ||
          e.location.toLowerCase().includes(needle) ||
          e.type.toLowerCase().includes(needle)
      )
    : events.slice(0, 3);
  const matchedPosts = needle
    ? posts.filter(
        (p) =>
          p.content.toLowerCase().includes(needle) ||
          p.authorName.toLowerCase().includes(needle) ||
          p.category.toLowerCase().includes(needle)
      )
    : posts.slice(0, 3);
  const matchedAnn = needle
    ? announcements.filter(
        (a) =>
          a.title.toLowerCase().includes(needle) || a.body.toLowerCase().includes(needle)
      )
    : announcements.slice(0, 2);

  const go = (view: Parameters<typeof setActiveView>[0]) => {
    setActiveView(view);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={t('search.title')} maxWidthClass="max-w-xl">
      <div className="space-y-5">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder={t('search.placeholder')}
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] text-sm"
          />
        </div>

        {loading ? (
          <p className="text-sm text-neutral-500 py-6 text-center">{t('common.loading')}</p>
        ) : (
          <div className="space-y-4">
            {matchedMembers.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> {t('nav.members')}
                </p>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {matchedMembers.slice(0, 4).map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => go(m.isArtist ? 'artists' : 'members')}
                      className="w-full py-2 text-left hover:text-[#C92335] flex items-center justify-between text-sm"
                    >
                      <span className="font-medium truncate">{m.displayName}</span>
                      <span className="text-xs text-neutral-500 shrink-0 ml-2">{m.discipline}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchedEvents.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 mb-2 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" /> {t('nav.activities')}
                </p>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {matchedEvents.slice(0, 4).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => go('activities')}
                      className="w-full py-2 text-left hover:text-[#C92335] flex items-center justify-between text-sm"
                    >
                      <span className="font-medium truncate">{e.title}</span>
                      <span className="text-xs font-mono text-neutral-500 shrink-0 ml-2">{e.date}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchedPosts.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 mb-2 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5" /> {t('nav.community')}
                </p>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {matchedPosts.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => go('community')}
                      className="w-full py-2 text-left hover:text-[#C92335] block"
                    >
                      <p className="text-sm font-medium truncate">{p.content}</p>
                      <p className="text-xs text-neutral-500">{p.authorName} · {p.category}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchedAnn.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 mb-2 flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" /> {t('nav.communications')}
                </p>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {matchedAnn.slice(0, 3).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => go('communications')}
                      className="w-full py-2 text-left hover:text-[#C92335] block"
                    >
                      <p className="text-sm font-medium truncate">{a.title}</p>
                      <p className="text-xs text-neutral-500 capitalize">{a.kind}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {needle &&
              matchedMembers.length === 0 &&
              matchedEvents.length === 0 &&
              matchedPosts.length === 0 &&
              matchedAnn.length === 0 && (
                <p className="py-8 text-center text-sm text-neutral-500">{t('search.noResults')}</p>
              )}
          </div>
        )}
      </div>
    </Modal>
  );
}
