import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileBarChart2,
  List,
  MapPin,
  Plus,
  QrCode,
  Trash2,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS, formatFbu, MEDIA_PRESETS } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildEventDirectUrl, buildGoogleMapsUrl } from '../lib/qrLinks';
import type { AttendanceRecord, EventItem, EventReport } from '../lib/types';

export function ActivitiesView() {
  const { t } = useTranslation();
  const { user, profile, can, toast, openLightbox } = useApp();
  const canCreateActivity = can('activities.create');
  const canDeleteActivity = can('activities.delete');
  const canManageReports = can('activities.report');
  const [events, setEvents] = useState<EventItem[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'calendar'>('cards');
  const [calCursor, setCalCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [loading, setLoading] = useState(true);
  const [rsvpedIds, setRsvpedIds] = useState<Set<string>>(new Set());

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventItem['type']>('event');
  const [location, setLocation] = useState('Centre Culturel de Bujumbura');
  const [date, setDate] = useState('2027-01-18');
  const [time, setTime] = useState('16:00');
  const [budgetFbu, setBudgetFbu] = useState('500000');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState<string>(BRAND_ASSETS.heroStage);
  const [visibility, setVisibility] = useState<'public' | 'members'>('public');

  const [detailEvent, setDetailEvent] = useState<EventItem | null>(null);
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [reports, setReports] = useState<EventReport[]>([]);
  const [absenceNote, setAbsenceNote] = useState('');
  const [repSummary, setRepSummary] = useState('');
  const [repHighlights, setRepHighlights] = useState('');
  const [repAttendance, setRepAttendance] = useState('0');
  const [repExpense, setRepExpense] = useState('0');

  const loadEvents = async () => {
    setLoading(true);
    try {
      const q = user
        ? query(collection(db, 'events'), orderBy('date', 'asc'), limit(60))
        : query(collection(db, 'events'), where('visibility', '==', 'public'), limit(60));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EventItem, 'id'>),
      }));
      setEvents(list);

      if (user) {
        const nextRsvp = new Set<string>();
        await Promise.all(
          list.slice(0, 20).map(async (ev) => {
            try {
              const att = await getDoc(doc(db, 'events', ev.id, 'attendance', user.uid));
              if (att.exists() && att.data().status !== 'excused') nextRsvp.add(ev.id);
            } catch {
              // ignore
            }
          })
        );
        setRsvpedIds(nextRsvp);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
  }, [user]);

  // Auto-open event modal when scanned from a QR code direct link
  useEffect(() => {
    if (events.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetEventId = params.get('event');
    if (!targetEventId) return;
    const found = events.find((ev) => ev.id === targetEventId);
    if (found) void openDetails(found);
  }, [events]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canCreateActivity) return;
    try {
      await addDoc(collection(db, 'events'), {
        title: title.trim().slice(0, 140),
        type,
        description: description.trim().slice(0, 1500),
        location: location.trim().slice(0, 140),
        date,
        time,
        coverUrl,
        organizerName: profile?.displayName || user.displayName || 'Admin',
        budgetFbu: Math.max(0, Number(budgetFbu) || 0),
        attendeesCount: 0,
        status: 'upcoming',
        visibility,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      toast('Event created successfully', 'success');
      await loadEvents();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'events');
    }
  };

  const handleRsvp = async (ev: EventItem, method: 'rsvp' | 'qr' = 'rsvp') => {
    if (!user) {
      toast('Please sign in to register or check in', 'info');
      return;
    }
    const already = rsvpedIds.has(ev.id);
    try {
      const batch = writeBatch(db);
      const attRef = doc(db, 'events', ev.id, 'attendance', user.uid);
      const evRef = doc(db, 'events', ev.id);

      if (already && method === 'rsvp') {
        batch.delete(attRef);
        batch.update(evRef, { attendeesCount: increment(-1), updatedAt: serverTimestamp() });
        await batch.commit();
        setRsvpedIds((prev) => {
          const n = new Set(prev);
          n.delete(ev.id);
          return n;
        });
        toast('Registration cancelled', 'info');
      } else {
        batch.set(attRef, {
          userUid: user.uid,
          memberName: profile?.displayName || user.displayName || 'Member',
          status: method === 'qr' ? 'present' : 'registered',
          method,
          note: '',
          updatedAt: serverTimestamp(),
        });
        if (!already) {
          batch.update(evRef, { attendeesCount: increment(1), updatedAt: serverTimestamp() });
        }
        await batch.commit();
        setRsvpedIds((prev) => new Set(prev).add(ev.id));
        toast(method === 'qr' ? 'Checked in as present!' : 'Registered for event', 'success');
      }
      await loadEvents();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `events/${ev.id}/attendance/${user.uid}`);
    }
  };

  const handleSubmitAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !detailEvent || !absenceNote.trim()) return;
    try {
      await setDoc(doc(db, 'events', detailEvent.id, 'attendance', user.uid), {
        userUid: user.uid,
        memberName: profile?.displayName || user.displayName || 'Member',
        status: 'excused',
        method: 'manual',
        note: absenceNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setAbsenceNote('');
      toast('Absence justification recorded', 'success');
      await openDetails(detailEvent);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `events/${detailEvent.id}/attendance/${user.uid}`);
    }
  };

  const handleAddReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canManageReports || !detailEvent || repSummary.trim().length < 5) return;
    try {
      await addDoc(collection(db, 'events', detailEvent.id, 'reports'), {
        authorUid: user.uid,
        authorName: profile?.displayName || user.displayName || 'Admin',
        summary: repSummary.trim().slice(0, 2000),
        highlights: repHighlights.trim().slice(0, 800),
        actualAttendance: Math.max(0, Number(repAttendance) || 0),
        actualExpenseFbu: Math.max(0, Number(repExpense) || 0),
        createdAt: serverTimestamp(),
      });
      setRepSummary('');
      setRepHighlights('');
      toast('Outcome report saved', 'success');
      await openDetails(detailEvent);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `events/${detailEvent.id}/reports`);
    }
  };

  const openDetails = async (ev: EventItem) => {
    setDetailEvent(ev);
    setAttendanceList([]);
    setReports([]);
    if (!user) return;
    try {
      const repSnap = await getDocs(
        query(collection(db, 'events', ev.id, 'reports'), limit(10))
      );
      setReports(
        repSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventReport, 'id'>) }))
      );
    } catch {
      // ignore
    }
    if (canManageReports) {
      try {
        const snap = await getDocs(
          query(collection(db, 'events', ev.id, 'attendance'), limit(60))
        );
        setAttendanceList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
        );
      } catch {
        // ignore
      }
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'events', id));
      setDetailEvent(null);
      toast('Event deleted', 'info');
      await loadEvents();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `events/${id}`);
    }
  };

  const filtered =
    typeFilter === 'all' ? events : events.filter((e) => e.type === typeFilter);

  // Calendar Grid Calculations
  const year = calCursor.getFullYear();
  const month = calCursor.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = calCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{t('activities.title')}</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {t('activities.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427]">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'cards' ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900' : 'text-neutral-500'
              }`}
            >
              <List className="w-3.5 h-3.5" /> {t('activities.listView')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'calendar' ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900' : 'text-neutral-500'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> {t('activities.calendarView')}
            </button>
          </div>
          {canCreateActivity && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t('activities.createEvent')}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['all', 'festival', 'event', 'workshop', 'rehearsal', 'meeting'].map((tp) => (
          <button
            key={tp}
            type="button"
            onClick={() => setTypeFilter(tp)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === tp
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                : 'bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {tp}
          </button>
        ))}
      </div>

      {viewMode === 'calendar' ? (
        <section className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold capitalize">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCalCursor(new Date(year, month - 1, 1))}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCalCursor(new Date(year, month + 1, 1))}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-neutral-500 pb-1">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`pad-${i}`} className="min-h-[68px]" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
              const dayEvents = filtered.filter((e) => e.date === iso);
              return (
                <div
                  key={iso}
                  className={`min-h-[76px] rounded-lg border p-1.5 flex flex-col gap-1 ${
                    dayEvents.length > 0
                      ? 'border-[#C92335]/60 bg-[#C92335]/5'
                      : 'border-neutral-200 dark:border-[#222427]'
                  }`}
                >
                  <span className="font-mono text-[11px] font-medium text-neutral-500 tabular-nums">
                    {day}
                  </span>
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => void openDetails(ev)}
                      className="text-left text-[10px] font-medium leading-tight px-1.5 py-1 rounded bg-[#C92335] text-white truncate"
                    >
                      {ev.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      ) : loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-xl bg-white dark:bg-[#121314] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-neutral-500">{t('activities.noEvents')}</p>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((ev) => {
            const joined = rsvpedIds.has(ev.id);
            return (
              <article
                key={ev.id}
                className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-neutral-900 overflow-hidden">
                  <MediaImage
                    src={ev.coverUrl || BRAND_ASSETS.heroStage}
                    alt={ev.title}
                    className="w-full h-full object-cover"
                    onClick={() => openLightbox(ev.coverUrl || BRAND_ASSETS.heroStage, ev.title)}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="capitalize font-medium text-[#C92335] dark:text-[#E54B5C]">
                      {ev.type}
                    </span>{' '}
                    · {ev.date} · {ev.time || 'TBA'}
                  </p>
                  <h3 className="font-display text-lg font-semibold mt-1 line-clamp-2">{ev.title}</h3>
                  <p className="text-xs text-neutral-500 flex items-center gap-1.5 mt-2">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ev.location}</span>
                  </p>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 mt-2 mb-4 flex-1">
                    {ev.description}
                  </p>
                  <div className="pt-3 border-t border-neutral-200 dark:border-[#222427] flex items-center justify-between gap-2">
                    <span className="text-xs text-neutral-500 flex items-center gap-1 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5" />
                      {ev.attendeesCount}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openDetails(ev)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        {t('activities.detailsQr')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRsvp(ev, 'rsvp')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                          joined ? 'bg-[#168447] text-white' : 'bg-[#C92335] hover:bg-[#B51F2C] text-white'
                        }`}
                      >
                        {joined ? t('activities.registered') : t('activities.rsvp')}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Event Details + QR + Absence Note + Post-Event Report */}
      <Modal
        open={Boolean(detailEvent)}
        onClose={() => setDetailEvent(null)}
        title={detailEvent?.title || 'Event Details'}
        maxWidthClass="max-w-xl"
      >
        {detailEvent && (
          <div className="space-y-5">
            <MediaImage
              src={detailEvent.coverUrl || BRAND_ASSETS.heroStage}
              alt={detailEvent.title}
              className="w-full aspect-[16/9] object-cover rounded-lg"
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" />{detailEvent.date} {detailEvent.time}</span>
              <a
                href={buildGoogleMapsUrl(detailEvent.location)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#168447] hover:underline font-medium"
              >
                <MapPin className="w-3.5 h-3.5" />
                {detailEvent.location}
                <ExternalLink className="w-3 h-3" />
              </a>
              <span className="font-mono tabular-nums">Budget: {formatFbu(detailEvent.budgetFbu)}</span>
            </div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">{detailEvent.description}</p>

            <div className="p-4 rounded-xl bg-neutral-100 dark:bg-[#181A1D] space-y-3">
              <div className="flex flex-col sm:flex-row items-center gap-4 justify-between">
                <div className="space-y-1 text-center sm:text-left min-w-0">
                  <p className="text-sm font-semibold flex items-center justify-center sm:justify-start gap-1.5">
                    <QrCode className="w-4 h-4 text-[#168447]" /> QR Attendance & Direct Link
                  </p>
                  <p className="text-xs text-neutral-500">
                    Scan to open this event directly and mark yourself present.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRsvp(detailEvent, 'qr')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#168447] text-white"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {t('activities.markPresent')}
                    </button>
                    <a
                      href={buildGoogleMapsUrl(detailEvent.location)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#C92335]" />
                      Google Maps
                    </a>
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg shrink-0 border border-neutral-200">
                  <QRCodeSVG value={buildEventDirectUrl(detailEvent.id)} size={96} />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-700">
                <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 truncate flex-1 select-all">
                  {buildEventDirectUrl(detailEvent.id)}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(buildEventDirectUrl(detailEvent.id));
                      toast('Direct event link copied', 'success');
                    } catch {
                      toast('Could not copy link', 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[11px] font-medium shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
            </div>

            {user && (
              <form onSubmit={(e) => void handleSubmitAbsence(e)} className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <h4 className="text-xs font-semibold text-neutral-500">{t('activities.absenceTitle')}</h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={300}
                    value={absenceNote}
                    onChange={(e) => setAbsenceNote(e.target.value)}
                    placeholder={t('activities.absencePlaceholder')}
                    className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
                  />
                  <button type="submit" className="px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-medium whitespace-nowrap">
                    {t('activities.submitAbsence')}
                  </button>
                </div>
              </form>
            )}

            {canManageReports && attendanceList.length > 0 && (
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <h4 className="text-xs font-semibold text-neutral-500 mb-2">Attendance Sheet ({attendanceList.length})</h4>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  {attendanceList.map((a) => (
                    <div key={a.id} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-medium">{a.memberName}</span>
                        {a.note && <p className="text-neutral-500 mt-0.5">{a.note}</p>}
                      </div>
                      <span className={`capitalize shrink-0 font-medium ${a.status === 'excused' ? 'text-amber-500' : 'text-[#168447] dark:text-[#44B878]'}`}>
                        {a.status} · {a.method}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Post-Event Reports */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <h4 className="text-xs font-semibold text-neutral-500 flex items-center gap-1.5">
                <FileBarChart2 className="w-4 h-4" /> {t('activities.reportTitle')}
              </h4>
              {reports.map((r) => (
                <div key={r.id} className="p-3.5 rounded-lg bg-neutral-50 dark:bg-[#181A1D] space-y-1.5 text-xs">
                  <p className="font-mono text-neutral-500 tabular-nums">
                    Attendance: {r.actualAttendance} · Expense: {formatFbu(r.actualExpenseFbu)} · By {r.authorName}
                  </p>
                  <p className="text-neutral-800 dark:text-neutral-200 text-sm">{r.summary}</p>
                  {r.highlights && <p className="text-neutral-500">{r.highlights}</p>}
                </div>
              ))}

              {canManageReports && (
                <form onSubmit={(e) => void handleAddReport(e)} className="space-y-2.5 pt-2">
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={repSummary}
                    onChange={(e) => setRepSummary(e.target.value)}
                    placeholder={t('activities.summary')}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-2.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min={0} value={repAttendance} onChange={(e) => setRepAttendance(e.target.value)} placeholder={t('activities.actualAttendance')} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs font-mono" />
                    <input type="number" min={0} value={repExpense} onChange={(e) => setRepExpense(e.target.value)} placeholder={t('activities.actualExpense')} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs font-mono" />
                  </div>
                  <input type="text" value={repHighlights} onChange={(e) => setRepHighlights(e.target.value)} placeholder={t('activities.highlights')} className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-2.5 py-2 text-xs" />
                  <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#168447] text-white text-xs font-medium">
                    {t('activities.addReport')}
                  </button>
                </form>
              )}
            </div>

            {canDeleteActivity && (
              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => void handleDelete(detailEvent.id)} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#C92335] hover:bg-[#C92335]/10 rounded-lg">
                  <Trash2 className="w-4 h-4" /> {t('common.delete')}
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('activities.createEvent')} maxWidthClass="max-w-lg">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event or meeting title" className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={type} onChange={(e) => setType(e.target.value as EventItem['type'])} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="event">Event</option>
              <option value="festival">Festival</option>
              <option value="workshop">Workshop</option>
              <option value="rehearsal">Rehearsal</option>
              <option value="meeting">Meeting</option>
            </select>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'members')} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm">
              <option value="public">{t('common.public')}</option>
              <option value="members">{t('common.membersOnly')}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm" />
            <input type="number" min={0} value={budgetFbu} onChange={(e) => setBudgetFbu(e.target.value)} placeholder="Budget (FBu)" className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm font-mono" />
          </div>
          <div className="grid grid-cols-5 gap-2">
            {MEDIA_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setCoverUrl(p.url)} className={`aspect-square rounded-md overflow-hidden border-2 ${coverUrl === p.url ? 'border-[#C92335]' : 'border-transparent'}`}>
                <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description..." className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700">{t('common.cancel')}</button>
            <button type="submit" className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white">{t('common.create')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
