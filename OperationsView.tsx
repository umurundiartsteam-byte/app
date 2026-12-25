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
} from 'firebase/firestore';
import { CheckCircle2, FileText, Handshake, Lock, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEPARTMENTS,
  type DocumentItem,
  type PartnerItem,
  type TaskItem,
} from '../lib/types';

export function OperationsView({ section }: { section: 'tasks' | 'partners' | 'documents' }) {
  const { user, profile, isAdmin, toast, signInGoogle } = useApp();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDept, setTaskDept] = useState<string>('Slam & Poetry');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskItem['priority']>('medium');
  const [taskDue, setTaskDue] = useState('2027-01-20');

  // Partner form
  const [partnerName, setPartnerName] = useState('');
  const [partnerTier, setPartnerTier] = useState<PartnerItem['tier']>('Cultural');
  const [partnerFocus, setPartnerFocus] = useState('');

  // Document form
  const [docTitle, setDocTitle] = useState('');
  const [docCat, setDocCat] = useState<DocumentItem['category']>('Governance');
  const [docSummary, setDocSummary] = useState('');

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (section === 'tasks') {
        const snap = await getDocs(
          query(collection(db, 'tasks'), orderBy('createdAt', 'desc'), limit(50))
        );
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) })));
      } else if (section === 'partners') {
        const snap = await getDocs(
          query(collection(db, 'partners'), orderBy('createdAt', 'desc'), limit(50))
        );
        setPartners(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerItem, 'id'>) })));
      } else {
        const snap = await getDocs(
          query(collection(db, 'documents'), orderBy('createdAt', 'desc'), limit(50))
        );
        setDocuments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentItem, 'id'>) })));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, section);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user, section]);

  if (!user) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-4">
        <Lock className="w-8 h-8 mx-auto text-neutral-400" />
        <h2 className="font-display text-xl font-semibold">Sign In Required</h2>
        <p className="text-sm text-neutral-500">Access organizational tasks, partnerships, and document archives with your club account.</p>
        <button type="button" onClick={() => void signInGoogle()} className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] text-white">Sign In with Google</button>
      </div>
    );
  }

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'tasks'), {
        title: taskTitle.trim(),
        department: taskDept,
        assigneeName: taskAssignee.trim() || profile?.displayName || 'Unassigned',
        assigneeUid: user.uid,
        priority: taskPriority,
        status: 'todo',
        dueDate: taskDue,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setOpenModal(false);
      setTaskTitle('');
      toast('Task created', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'tasks');
    }
  };

  const handleCycleTaskStatus = async (t: TaskItem) => {
    const next: TaskItem['status'] =
      t.status === 'todo' ? 'in_progress' : t.status === 'in_progress' ? 'done' : 'todo';
    try {
      await updateDoc(doc(db, 'tasks', t.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${t.id}`);
    }
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      await addDoc(collection(db, 'partners'), {
        name: partnerName.trim(),
        tier: partnerTier,
        focus: partnerFocus.trim(),
        status: 'active',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setOpenModal(false);
      setPartnerName('');
      setPartnerFocus('');
      toast('Partner added', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'partners');
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'documents'), {
        title: docTitle.trim(),
        category: docCat,
        summary: docSummary.trim(),
        fileType: 'PDF',
        fileUrl: '',
        uploadedByName: profile?.displayName || user.displayName || 'Member',
        uploadedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setOpenModal(false);
      setDocTitle('');
      setDocSummary('');
      toast('Document archived', 'success');
      await load();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'documents');
    }
  };

  const meta = {
    tasks: {
      title: 'Tasks & Commissions',
      desc: 'Track assignments, commission deliverables, priorities, and deadlines.',
      btn: 'Add Task',
      canAdd: true,
    },
    partners: {
      title: 'Partnerships & Sponsors',
      desc: 'Cultural allies, media broadcasters, and institutional sponsors supporting Burundi youth arts.',
      btn: 'Add Partner',
      canAdd: isAdmin,
    },
    documents: {
      title: 'Documents & Archives',
      desc: 'Charters, meeting minutes, press kits, contracts, and annual reports.',
      btn: 'Archive Document',
      canAdd: true,
    },
  }[section];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{meta.title}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">{meta.desc}</p>
        </div>
        {meta.canAdd && (
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {meta.btn}
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-white dark:bg-[#121314] animate-pulse" />)}</div>
      ) : section === 'tasks' ? (
        <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl divide-y divide-neutral-200 dark:divide-[#222427]">
          {tasks.length === 0 ? (
            <p className="py-12 text-center text-sm text-neutral-500">No tasks assigned yet.</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => void handleCycleTaskStatus(t)}
                  className="flex items-start gap-3 text-left flex-1 min-w-0"
                >
                  <CheckCircle2
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      t.status === 'done'
                        ? 'text-[#168447]'
                        : t.status === 'in_progress'
                        ? 'text-amber-500'
                        : 'text-neutral-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className={`text-sm font-medium ${t.status === 'done' ? 'line-through text-neutral-400' : ''}`}>
                      {t.title}
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {t.department} · {t.assigneeName} · Priority: {t.priority} · Due {t.dueDate}
                    </p>
                  </div>
                </button>
                {(isAdmin || t.createdBy === user.uid) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'tasks', t.id));
                      await load();
                    }}
                    aria-label="Delete task"
                    className="text-neutral-400 hover:text-[#C92335]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : section === 'partners' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {partners.length === 0 ? (
            <p className="col-span-full py-12 text-center text-sm text-neutral-500">No partners registered yet.</p>
          ) : (
            partners.map((p) => (
              <div key={p.id} className="p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <Handshake className="w-5 h-5 text-[#168447]" />
                  {isAdmin && (
                    <button type="button" onClick={async () => { await deleteDoc(doc(db, 'partners', p.id)); await load(); }} className="text-neutral-400 hover:text-[#C92335]">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-neutral-500">{p.tier} Partner · {p.status}</p>
                <h3 className="font-display text-lg font-semibold">{p.name}</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">{p.focus}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {documents.length === 0 ? (
            <p className="col-span-full py-12 text-center text-sm text-neutral-500">No documents archived yet.</p>
          ) : (
            documents.map((d) => (
              <div key={d.id} className="p-5 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <FileText className="w-5 h-5 text-[#C92335]" />
                  {(isAdmin || d.uploadedBy === user.uid) && (
                    <button type="button" onClick={async () => { await deleteDoc(doc(db, 'documents', d.id)); await load(); }} className="text-neutral-400 hover:text-[#C92335]">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-neutral-500">{d.category} · {d.fileType || 'PDF'}</p>
                <h3 className="font-display text-base font-semibold">{d.title}</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-3">{d.summary}</p>
                <p className="pt-2 text-[11px] text-neutral-500">Uploaded by {d.uploadedByName}</p>
              </div>
            ))
          )}
        </div>
      )}

      <Modal open={openModal} onClose={() => setOpenModal(false)} title={meta.btn}>
        {section === 'tasks' ? (
          <form onSubmit={(e) => void handleSaveTask(e)} className="space-y-4">
            <input type="text" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task description" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select value={taskDept} onChange={(e) => setTaskDept(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as TaskItem['priority'])} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} placeholder="Assignee name" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
              <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white">Save</button>
            </div>
          </form>
        ) : section === 'partners' ? (
          <form onSubmit={(e) => void handleSavePartner(e)} className="space-y-4">
            <input type="text" required value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="Organization name" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <select value={partnerTier} onChange={(e) => setPartnerTier(e.target.value as PartnerItem['tier'])} className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="Strategic">Strategic</option>
              <option value="Cultural">Cultural</option>
              <option value="Sponsor">Sponsor</option>
              <option value="Community">Community</option>
            </select>
            <textarea rows={3} value={partnerFocus} onChange={(e) => setPartnerFocus(e.target.value)} placeholder="Collaboration scope..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#168447] text-white">Save</button>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSaveDoc(e)} className="space-y-4">
            <input type="text" required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document title" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <select value={docCat} onChange={(e) => setDocCat(e.target.value as DocumentItem['category'])} className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="Governance">Governance</option>
              <option value="Reports">Reports</option>
              <option value="Contracts">Contracts</option>
              <option value="Press">Press</option>
              <option value="Finance">Finance</option>
              <option value="Artistic">Artistic</option>
            </select>
            <textarea rows={3} value={docSummary} onChange={(e) => setDocSummary(e.target.value)} placeholder="Summary or key excerpts..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white">Archive</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
