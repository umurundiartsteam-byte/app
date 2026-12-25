import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { Camera, Megaphone, Mic2, Music, Palette, Plus, Shield, Theater, Users } from 'lucide-react';
import { formatRelativeDate } from '../components/social/textFormat';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import { DEPARTMENTS, type MemberPublic, type PostItem } from '../lib/types';

const DEPT_META: Record<string, { desc: string; icon: typeof Music; img: string }> = {
  Music: {
    desc: 'Original songwriting, vocal training, live acoustic accompaniment, and EP studio production.',
    icon: Music,
    img: BRAND_ASSETS.musicStudio,
  },
  'Slam & Poetry': {
    desc: 'Spoken word writing workshops, open mic nights, and national slam competitions.',
    icon: Mic2,
    img: BRAND_ASSETS.slamPoetry,
  },
  Theatre: {
    desc: 'Stage plays, improvisation, community storytelling, and social awareness drama.',
    icon: Theater,
    img: BRAND_ASSETS.heroStage,
  },
  Dance: {
    desc: 'Traditional Burundian rhythm heritage fused with contemporary choreography.',
    icon: Users,
    img: BRAND_ASSETS.danceTroupe,
  },
  'Visual Arts': {
    desc: 'Painting, drawing, creative murals, exhibitions, and youth art education.',
    icon: Palette,
    img: BRAND_ASSETS.artGallery,
  },
  'Digital Content': {
    desc: 'Event photography, video editing, stage reels, and documentary storytelling.',
    icon: Camera,
    img: BRAND_ASSETS.heroStage,
  },
  Communication: {
    desc: 'Press relations, social media outreach, official dispatches, and branding.',
    icon: Megaphone,
    img: BRAND_ASSETS.slamPoetry,
  },
  Administration: {
    desc: 'Governance, financial stewardship, member onboarding, and institutional partnerships.',
    icon: Shield,
    img: BRAND_ASSETS.artGallery,
  },
};

export function DepartmentsView() {
  const { user, can, setActiveView, openComposer } = useApp();
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [deptPosts, setDeptPosts] = useState<PostItem[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>('All');

  useEffect(() => {
    void getDocs(
      query(collection(db, 'members'), where('status', '==', 'active'), limit(100))
    ).then((snap) => {
      setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as MemberPublic) })));
    });
  }, []);

  useEffect(() => {
    const q = user
      ? query(
          collection(db, 'posts'),
          where('visibility', 'in', ['public', 'members', 'department']),
          orderBy('createdAt', 'desc'),
          limit(24)
        )
      : query(
          collection(db, 'posts'),
          where('visibility', '==', 'public'),
          orderBy('createdAt', 'desc'),
          limit(24)
        );
    void getDocs(q)
      .then((snap) => {
        setDeptPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })));
      })
      .catch(() => {});
  }, [user]);

  const filteredPosts = deptPosts.filter((p) => {
    if (selectedDept === 'All') return Boolean(p.targetDepartment);
    return (
      p.targetDepartment === selectedDept ||
      p.category.toLowerCase() === selectedDept.toLowerCase()
    );
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Departments & Commissions</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Eight core artistic and organizational units driving UMURUNDI ART TEAM.
          </p>
        </div>
        {user && can('posts.create') && (
          <button
            type="button"
            onClick={() =>
              openComposer({
                defaultVisibility: 'department',
                defaultDepartment: selectedDept === 'All' ? DEPARTMENTS[0] : selectedDept,
                defaultCategory: 'Community',
              })
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Post Department Update
          </button>
        )}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {DEPARTMENTS.map((dept) => {
          const meta = DEPT_META[dept];
          const Icon = meta.icon;
          const count = members.filter((m) => m.department === dept).length;
          const active = selectedDept === dept;
          return (
            <button
              key={dept}
              type="button"
              onClick={() => setSelectedDept(active ? 'All' : dept)}
              className={`text-left group bg-white dark:bg-[#121314] border rounded-xl overflow-hidden transition-colors flex flex-col ${
                active
                  ? 'border-[#C92335] ring-2 ring-[#C92335]/15'
                  : 'border-neutral-200 dark:border-[#222427] hover:border-[#168447]'
              }`}
            >
              <div className="aspect-[16/9] overflow-hidden bg-neutral-900 relative">
                <img
                  src={meta.img}
                  alt={dept}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <Icon className="absolute bottom-3 left-3 w-5 h-5 text-white" />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold truncate">{dept}</h3>
                  <span className="font-mono text-xs text-[#168447] dark:text-[#44B878] tabular-nums shrink-0">
                    {count}
                  </span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 leading-relaxed">
                  {meta.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Centralized Department Updates */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">
            {selectedDept === 'All' ? 'Recent Department Updates' : `${selectedDept} Updates`}
          </h2>
          <button
            type="button"
            onClick={() => setActiveView('community')}
            className="text-xs font-medium text-[#168447] hover:underline"
          >
            Open Full News Feed
          </button>
        </div>
        {filteredPosts.length === 0 ? (
          <p className="text-xs text-neutral-500 py-6 text-center bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl">
            No updates published for {selectedDept === 'All' ? 'departments' : selectedDept} yet.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredPosts.slice(0, 6).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveView('community')}
                className="text-left p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#168447] transition-colors space-y-1.5"
              >
                <p className="text-[11px] text-neutral-500">
                  {p.authorName} · {p.targetDepartment || p.category} · {formatRelativeDate(p.createdAt)}
                </p>
                <p className="text-xs text-neutral-800 dark:text-neutral-200 line-clamp-3 leading-relaxed">
                  {p.content}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
