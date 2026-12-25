import { useEffect, useState } from 'react';
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowUpRight,
  CalendarDays,
  Compass,
  FolderKanban,
  Heart,
  Megaphone,
  Mic2,
  Plus,
  Users,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { MediaImage } from '../components/MediaImage';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import {
  isQuotaExceededError,
  isQuotaExceededRecently,
  markQuotaExceeded,
  readCache,
  readCacheStale,
  writeCache,
} from '../lib/readCache';
import {
  DEPARTMENTS,
  type AnnouncementItem,
  type EventItem,
  type MemberPublic,
  type PostItem,
} from '../lib/types';

interface DashboardCachePayload {
  members: MemberPublic[];
  events: EventItem[];
  posts: PostItem[];
  announcements: AnnouncementItem[];
  projectsCount: number;
  partnersCount: number;
}

export function DashboardView() {
  const { t } = useTranslation();
  const { user, profile, isAdmin, branding, setActiveView, openLightbox } = useApp();

  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [projectsCount, setProjectsCount] = useState(0);
  const [partnersCount, setPartnersCount] = useState(0);

  useEffect(() => {
    let active = true;
    const cacheKey = `dashboard_${user ? (isAdmin ? 'admin' : 'user') : 'public'}`;
    const fresh = readCache<DashboardCachePayload>(cacheKey, 5 * 60 * 1000);
    const stale = fresh || readCacheStale<DashboardCachePayload>(cacheKey);

    if (stale) {
      setMembers(stale.members || []);
      setEvents(stale.events || []);
      setPosts(stale.posts || []);
      setAnnouncements(stale.announcements || []);
      setProjectsCount(stale.projectsCount || 0);
      setPartnersCount(stale.partnersCount || 0);
      setLoading(false);
    }

    // If cache is still fresh or database quota is temporarily exhausted, skip network reads
    if (fresh || isQuotaExceededRecently()) {
      setLoading(false);
      return;
    }

    async function loadDashboard() {
      if (!stale) setLoading(true);
      try {
        const membersQ = isAdmin
          ? query(collection(db, 'members'), limit(30))
          : query(collection(db, 'members'), where('status', '==', 'active'), limit(30));

        const eventsQ = user
          ? query(collection(db, 'events'), orderBy('date', 'asc'), limit(6))
          : query(
              collection(db, 'events'),
              where('visibility', '==', 'public'),
              limit(6)
            );

        const postsQ = user
          ? query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(4))
          : query(
              collection(db, 'posts'),
              where('visibility', '==', 'public'),
              limit(4)
            );

        const annQ = user
          ? query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(3))
          : query(
              collection(db, 'announcements'),
              where('audience', '==', 'public'),
              limit(3)
            );

        const [mSnap, eSnap, pSnap, aSnap] = await Promise.all([
          getDocs(membersQ),
          getDocs(eventsQ),
          getDocs(postsQ),
          getDocs(annQ),
        ]);

        let prCount = 0;
        let ptCount = 0;
        if (user) {
          const [prCnt, ptCnt] = await Promise.all([
            getCountFromServer(collection(db, 'projects')).catch(() => null),
            getCountFromServer(collection(db, 'partners')).catch(() => null),
          ]);
          prCount = prCnt?.data().count || 0;
          ptCount = ptCnt?.data().count || 0;
        }

        if (!active) return;
        const payload: DashboardCachePayload = {
          members: mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberPublic, 'id'>) })),
          events: eSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventItem, 'id'>) })),
          posts: pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })),
          announcements: aSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AnnouncementItem, 'id'>),
          })),
          projectsCount: prCount,
          partnersCount: ptCount,
        };
        setMembers(payload.members);
        setEvents(payload.events);
        setPosts(payload.posts);
        setAnnouncements(payload.announcements);
        setProjectsCount(payload.projectsCount);
        setPartnersCount(payload.partnersCount);
        writeCache(cacheKey, payload);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          markQuotaExceeded();
        } else {
          console.warn('Dashboard load warning:', err);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadDashboard();
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  const artistCount = members.filter((m) => m.isArtist).length;
  const featuredArtists = members.filter((m) => m.isFeatured || m.isArtist).slice(0, 4);

  const deptDistribution = DEPARTMENTS.slice(0, 6).map((dept) => ({
    name: dept.split(' ')[0],
    members: members.filter((m) => m.department === dept).length,
  }));

  const stats = [
    { label: t('home.totalMembers'), value: members.length, target: 'members' as const },
    { label: t('home.activeArtists'), value: artistCount, target: 'artists' as const },
    { label: t('home.ongoingProjects'), value: projectsCount, target: 'projects' as const },
    { label: t('home.upcomingEvents'), value: events.length, target: 'activities' as const },
    { label: t('home.departments'), value: DEPARTMENTS.length, target: 'departments' as const },
    { label: t('home.partners'), value: partnersCount, target: 'partners' as const },
  ];

  const todayStr = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6 sm:space-y-8 min-w-0">
      {/* Hero Banner with Editorial Scrim */}
      <section className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-[#222427] min-h-[220px] sm:min-h-[260px] lg:min-h-[300px] flex items-end">
        <MediaImage
          src={BRAND_ASSETS.heroStage}
          alt="UMURUNDI ART TEAM live stage"
          className="absolute inset-0 w-full h-full object-cover"
          onClick={() => openLightbox(BRAND_ASSETS.heroStage, 'UMURUNDI ART TEAM — Live Stage in Bujumbura')}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/55 to-black/15 pointer-events-none" />
        <div className="relative z-10 w-full p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
          <div className="max-w-2xl min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-neutral-300 mb-1.5 sm:mb-2">
              {todayStr} · Ngozi, Burundi
            </p>
            <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight mb-2 break-words">
              {profile ? `${profile.displayName.split(' ')[0]} · ${branding.orgName}` : t('home.welcome')}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed max-w-xl">
              {t('home.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveView('community')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              {t('home.newPost')}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('activities')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-white/15 hover:bg-white/25 text-white backdrop-blur-xs transition-colors whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              {t('nav.activities')}
            </button>
          </div>
        </div>
      </section>

      {/* Clean KPI Row (6-up desktop, 2-up mobile, zero pill soup) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-4">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setActiveView(s.target)}
            className="text-left p-3.5 sm:p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#C92335]/60 transition-colors min-w-0"
          >
            <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {s.label}
            </p>
            <p className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-neutral-900 dark:text-white">
              {loading ? '—' : s.value}
            </p>
          </button>
        ))}
      </section>

      {/* Quick Actions Strip */}
      <section className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        {[
          { label: t('nav.community'), icon: Compass, view: 'community' as const, accent: 'text-[#C92335]' },
          { label: t('nav.members'), icon: Users, view: 'members' as const, accent: 'text-[#168447]' },
          { label: t('nav.projects'), icon: FolderKanban, view: 'projects' as const, accent: 'text-neutral-700 dark:text-neutral-200' },
          { label: t('nav.artists'), icon: Mic2, view: 'artists' as const, accent: 'text-[#C92335]' },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={() => setActiveView(action.view)}
              className="flex items-center justify-between px-3.5 sm:px-4 py-3 sm:py-3.5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:bg-neutral-50 dark:hover:bg-[#181A1D] transition-colors min-w-0"
            >
              <span className="flex items-center gap-2.5 text-xs sm:text-sm font-medium truncate min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${action.accent}`} />
                <span className="truncate">{action.label}</span>
              </span>
              <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          );
        })}
      </section>

      {/* Support Our Artistic Mission Banner */}
      <section className="rounded-2xl bg-[#080909] text-white border border-[#222427] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#B51F2C]">
            <Heart className="w-3.5 h-3.5" />
            Support Umurundi Arts Team
          </p>
          <h2 className="font-display text-lg sm:text-xl font-bold">
            SUPPORT OUR ARTISTIC MISSION
          </h2>
          <p className="text-xs text-neutral-300 max-w-xl">
            Contribute via Lumicash (FBu) or Bitcoin Lightning (sats) to develop young talents and preserve Burundian culture.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('support')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#B51F2C] hover:bg-[#991924] text-white transition-colors whitespace-nowrap"
          >
            <Zap className="w-4 h-4" />
            Support Us
          </button>
        </div>
      </section>

      {/* Main Two-Column Grid: Announcements & Events + Dept Chart */}
      <section className="grid lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 lg:space-y-6 min-w-0">
          {/* Upcoming Events */}
          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">{t('home.upcomingEvents')}</h2>
              <button
                type="button"
                onClick={() => setActiveView('activities')}
                className="text-xs font-medium text-[#C92335] hover:underline whitespace-nowrap"
              >
                {t('home.viewAll')}
              </button>
            </div>
            {loading ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-20 rounded-lg bg-neutral-100 dark:bg-neutral-800/50 animate-pulse" />
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="py-8 text-center text-sm text-neutral-500">
                <p>No upcoming events posted yet.</p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveView('admin')}
                    className="mt-3 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#168447] text-white"
                  >
                    {t('home.loadSampleAdmin')}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {events.slice(0, 4).map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => setActiveView('activities')}
                    className="py-3.5 first:pt-0 last:pb-0 flex gap-3 sm:gap-4 cursor-pointer group min-w-0"
                  >
                    <MediaImage
                      src={ev.coverUrl || BRAND_ASSETS.heroStage}
                      alt={ev.title}
                      className="w-16 h-14 sm:w-20 sm:h-16 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="capitalize">{ev.type}</span> · {ev.date} · {ev.time || 'TBA'}
                      </p>
                      <h3 className="text-sm font-semibold text-neutral-900 dark:text-white group-hover:text-[#C92335] transition-colors truncate mt-0.5">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-neutral-500 truncate mt-0.5">{ev.location}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Community Posts */}
          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">{t('home.recentPosts')}</h2>
              <button
                type="button"
                onClick={() => setActiveView('community')}
                className="text-xs font-medium text-[#C92335] hover:underline whitespace-nowrap"
              >
                {t('home.openFeed')}
              </button>
            </div>
            {posts.length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">{t('common.noData')}</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {posts.slice(0, 4).map((post) => (
                  <article
                    key={post.id}
                    onClick={() => setActiveView('community')}
                    className="cursor-pointer group"
                  >
                    <div className="aspect-[16/10] rounded-lg overflow-hidden mb-2.5 bg-neutral-900">
                      <MediaImage
                        src={post.imageUrl || BRAND_ASSETS.slamPoetry}
                        alt={post.authorName}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {post.category} · {post.authorName}
                    </p>
                    <p className="text-sm text-neutral-800 dark:text-neutral-200 line-clamp-2 mt-1">
                      {post.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Latest Announcements & Department Distribution */}
        <div className="lg:col-span-5 space-y-5 lg:space-y-6 min-w-0">
          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#C92335]" />
                {t('home.latestNews')}
              </h2>
              <button
                type="button"
                onClick={() => setActiveView('communications')}
                className="text-xs font-medium text-[#C92335] hover:underline"
              >
                {t('common.all')}
              </button>
            </div>
            {announcements.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4 text-center">{t('common.noData')}</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => setActiveView('communications')}
                    className="py-3.5 first:pt-0 last:pb-0 cursor-pointer group"
                  >
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      <span className={a.priority === 'urgent' ? 'text-[#C92335] font-medium' : ''}>
                        {a.kind}
                      </span>{' '}
                      · {a.authorName}
                    </p>
                    <h3 className="text-sm font-semibold group-hover:text-[#C92335] transition-colors mt-0.5">
                      {a.title}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 mt-1">
                      {a.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-4 sm:p-5 min-w-0">
            <h2 className="font-display text-lg font-semibold mb-1">{t('home.membersByDept')}</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
              {t('home.membersByDeptSub')}
            </p>
            <div className="h-[200px] sm:h-[210px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptDistribution} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121314',
                      border: '1px solid #2A2D32',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="members" fill="#168447" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Featured Artists Preview */}
          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">{t('home.featuredArtists')}</h2>
              <button
                type="button"
                onClick={() => setActiveView('artists')}
                className="text-xs font-medium text-[#C92335] hover:underline"
              >
                {t('home.directory')}
              </button>
            </div>
            {featuredArtists.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4 text-center">{t('common.noData')}</p>
            ) : (
              <div className="space-y-3">
                {featuredArtists.map((artist) => (
                  <div
                    key={artist.uid}
                    onClick={() => setActiveView('artists')}
                    className="flex items-center gap-3 cursor-pointer group"
                  >
                    <MediaImage
                      src={artist.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
                      alt={artist.displayName}
                      className="w-11 h-11 rounded-full object-cover shrink-0 border border-neutral-200 dark:border-neutral-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate group-hover:text-[#C92335] transition-colors">
                        {artist.displayName}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                        {artist.discipline} · {artist.department}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
