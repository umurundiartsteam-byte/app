import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { UserProfile } from '../components/social/UserProfile';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import { DISCIPLINES, type MemberPublic } from '../lib/types';

export function ArtistsView() {
  const { user, can, openLightbox, openComposer } = useApp();
  const [artists, setArtists] = useState<MemberPublic[]>([]);
  const [filterDisc, setFilterDisc] = useState('All');
  const [selected, setSelected] = useState<MemberPublic | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'members'), where('status', '==', 'active'), limit(50))
        );
        if (!active) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as MemberPublic) }))
          .filter((m) => m.isArtist);
        setArtists(list);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    filterDisc === 'All'
      ? artists
      : artists.filter((a) => a.discipline.toLowerCase() === filterDisc.toLowerCase());

  const spotlight = artists.find((a) => a.isFeatured) || artists[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Artists & Talents</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Showcasing Burundian poets, musicians, dancers, actors, and visual storytellers.
          </p>
        </div>
        {user && can('posts.create') && (
          <button
            type="button"
            onClick={() => openComposer({ defaultPostType: 'creation', defaultCategory: 'Creation' })}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Share Creation
          </button>
        )}
      </div>

      {/* Featured Spotlight */}
      {spotlight && (
        <section className="grid lg:grid-cols-12 rounded-2xl overflow-hidden bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
          <div className="lg:col-span-7 relative min-h-[260px] bg-black">
            <MediaImage
              src={spotlight.photoUrl || BRAND_ASSETS.slamPoetry}
              alt={spotlight.displayName}
              className="w-full h-full object-cover"
              onClick={() => openLightbox(spotlight.photoUrl || BRAND_ASSETS.slamPoetry, spotlight.displayName)}
            />
          </div>
          <div className="lg:col-span-5 p-6 lg:p-8 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#C92335] mb-2">
              Featured Artist · {spotlight.discipline}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold mb-3">
              {spotlight.displayName}
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed mb-5">
              {spotlight.bio}
            </p>
            <button
              type="button"
              onClick={() => setSelected(spotlight)}
              className="self-start px-4 py-2 rounded-lg text-sm font-medium bg-neutral-900 dark:bg-white text-white dark:text-neutral-900"
            >
              View Portfolio
            </button>
          </div>
        </section>
      )}

      {/* Discipline Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['All', ...DISCIPLINES].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setFilterDisc(d)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filterDisc === d
                ? 'bg-[#C92335] text-white'
                : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {/* Editorial Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="aspect-[4/3] rounded-xl bg-white dark:bg-[#121314] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-neutral-500">No artists listed in this discipline yet.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((artist) => (
            <article
              key={artist.uid}
              onClick={() => setSelected(artist)}
              className="cursor-pointer group bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden"
            >
              <div className="aspect-[4/3] overflow-hidden bg-neutral-900">
                <MediaImage
                  src={artist.photoUrl || BRAND_ASSETS.danceTroupe}
                  alt={artist.displayName}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
              <div className="p-5">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {artist.discipline} · {artist.department}
                </p>
                <h3 className="font-display text-lg font-semibold mt-1 group-hover:text-[#C92335] transition-colors">
                  {artist.displayName}
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 mt-2">
                  {artist.bio}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.displayName || 'Artist Portfolio'} maxWidthClass="max-w-xl">
        {selected && <UserProfile member={selected} compact />}
      </Modal>
    </div>
  );
}
