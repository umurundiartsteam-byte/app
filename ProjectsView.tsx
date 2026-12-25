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
  updateDoc,
  where,
} from 'firebase/firestore';
import { Lock, Music, Plus, Trash2 } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { formatRelativeDate } from '../components/social/textFormat';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS, formatFbu } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEPARTMENTS, type PostItem, type ProjectItem } from '../lib/types';

export function ProjectsView({ initialMode = 'project' }: { initialMode?: 'project' | 'music' }) {
  const { user, profile, isAdmin, can, toast, openAuthModal, openComposer, setActiveView } = useApp();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [musicPosts, setMusicPosts] = useState<PostItem[]>([]);
  const [mode, setMode] = useState<'all' | 'project' | 'music'>(initialMode === 'music' ? 'music' : 'all');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'project' | 'music'>(initialMode);
  const [department, setDepartment] = useState<string>(initialMode === 'music' ? 'Music' : 'Theatre');
  const [artistName, setArtistName] = useState('');
  const [budgetFbu, setBudgetFbu] = useState('900000');
  const [deadline, setDeadline] = useState('2027-03-30');
  const [description, setDescription] = useState('');

  const loadProjects = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(40))
      );
      setProjects(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectItem, 'id'>) }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMode(initialMode === 'music' ? 'music' : 'all');
  }, [initialMode]);

  useEffect(() => {
    void loadProjects();
  }, [user]);

  useEffect(() => {
    if (mode !== 'music') return;
    void getDocs(
      query(
        collection(db, 'posts'),
        where('category', '==', 'Music'),
        where('visibility', '==', 'public'),
        limit(8)
      )
    )
      .then((snap) => {
        setMusicPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) })));
      })
      .catch(() => {});
  }, [mode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      await addDoc(collection(db, 'projects'), {
        title: title.trim().slice(0, 140),
        category,
        department,
        description: description.trim().slice(0, 1200),
        leaderName: profile?.displayName || user.displayName || 'Project Lead',
        artistName: artistName.trim().slice(0, 100),
        budgetFbu: Math.max(0, Number(budgetFbu) || 0),
        progress: 10,
        deadline,
        status: category === 'music' ? 'recording' : 'in_progress',
        coverUrl: category === 'music' ? BRAND_ASSETS.musicStudio : BRAND_ASSETS.artGallery,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      toast(category === 'music' ? 'Music project created' : 'Project created', 'success');
      await loadProjects();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'projects');
    }
  };

  const handleProgress = async (p: ProjectItem, progress: number) => {
    const nextStatus = progress >= 100 ? 'completed' : p.status === 'completed' ? 'in_progress' : p.status;
    try {
      await updateDoc(doc(db, 'projects', p.id), {
        progress,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, progress, status: nextStatus } : x)));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${p.id}`);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'projects', id));
      toast('Project deleted', 'info');
      await loadProjects();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${id}`);
    }
  };

  if (!user) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-4">
        <Lock className="w-8 h-8 mx-auto text-neutral-400" />
        <h2 className="font-display text-xl font-semibold">Member Workspace Required</h2>
        <p className="text-sm text-neutral-500">
          Sign in to access active artistic projects, studio recordings, budgets, and production progress.
        </p>
        <button type="button" onClick={() => openAuthModal('signin')} className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] text-white">
          Sign In
        </button>
      </div>
    );
  }

  const filtered = mode === 'all' ? projects : projects.filter((p) => p.category === mode);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'music' ? 'Music Production Studio' : 'Projects & Music Production'}
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Track recording releases, creative productions, leaders, deadlines, and FBu budgets.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {mode === 'music' && can('posts.create') && (
            <button
              type="button"
              onClick={() => openComposer({ defaultPostType: 'audio', defaultCategory: 'Music' })}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 whitespace-nowrap"
            >
              <Music className="w-4 h-4 text-[#168447]" />
              Share Release
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCategory(mode === 'music' ? 'music' : 'project');
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {([
          { id: 'all', label: 'All Projects' },
          { id: 'project', label: 'Club Projects' },
          { id: 'music', label: 'Music Production' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMode(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              mode === t.id
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-5">
          {[1, 2].map((i) => <div key={i} className="h-56 rounded-xl bg-white dark:bg-[#121314] animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-neutral-500">No projects in this view yet.</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((p) => (
            <article key={p.id} className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden flex flex-col">
              <div className="h-44 relative bg-neutral-900">
                <MediaImage src={p.coverUrl || BRAND_ASSETS.musicStudio} alt={p.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <p className="absolute bottom-3 left-4 text-xs font-medium text-white flex items-center gap-1.5">
                  {p.category === 'music' && <Music className="w-3.5 h-3.5" />}
                  {p.department} · <span className="capitalize">{p.status.replace('_', ' ')}</span>
                </p>
              </div>
              <div className="p-5 space-y-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold">{p.title}</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Lead: {p.leaderName} {p.artistName ? `· ${p.artistName}` : ''}
                    </p>
                  </div>
                  {isAdmin && (
                    <button type="button" onClick={() => void handleDelete(p.id)} aria-label="Delete project" className="text-neutral-400 hover:text-[#C92335]">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed flex-1">
                  {p.description}
                </p>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-500">Completion Progress</span>
                    <span className="font-mono font-semibold tabular-nums">{p.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full bg-[#168447] transition-all duration-200"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                  {(p.createdBy === user.uid || isAdmin) && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={p.progress}
                      onChange={(e) => void handleProgress(p, Number(e.target.value))}
                      className="w-full accent-[#168447] cursor-pointer"
                    />
                  )}
                </div>
                <div className="pt-3 border-t border-neutral-200 dark:border-[#222427] flex items-center justify-between text-xs text-neutral-500 font-mono tabular-nums">
                  <span>Budget: {formatFbu(p.budgetFbu)}</span>
                  <span>Due: {p.deadline}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {mode === 'music' && musicPosts.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-neutral-200 dark:border-[#222427]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Community Music Updates</h2>
            <button
              type="button"
              onClick={() => setActiveView('community')}
              className="text-xs font-medium text-[#168447] hover:underline"
            >
              Open News Feed
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {musicPosts.map((mp) => (
              <button
                key={mp.id}
                type="button"
                onClick={() => setActiveView('community')}
                className="text-left p-4 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] hover:border-[#168447] space-y-1.5"
              >
                <p className="text-[11px] text-neutral-500">
                  {mp.authorName} · {formatRelativeDate(mp.createdAt)}
                </p>
                <p className="text-xs text-neutral-800 dark:text-neutral-200 line-clamp-3">
                  {mp.content}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Project or Track">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project or song title" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={category} onChange={(e) => setCategory(e.target.value as 'project' | 'music')} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="project">Club Project</option>
              <option value="music">Music Production</option>
            </select>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" value={artistName} onChange={(e) => setArtistName(e.target.value)} placeholder="Featured artist / unit" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <input type="number" min={0} value={budgetFbu} onChange={(e) => setBudgetFbu(e.target.value)} placeholder="Budget (FBu)" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm font-mono" />
          </div>
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Goals, milestones, recording specs..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
