import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Hash, Lock, MessageSquare, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MediaImage } from '../components/MediaImage';
import { useApp } from '../context/AppContext';
import { pushNotification } from '../lib/audit';
import { BRAND_ASSETS } from '../lib/assets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { MemberPublic, MessageItem } from '../lib/types';

const CHANNELS = [
  { id: 'general', label: 'general', desc: 'All club members & discussions' },
  { id: 'slam-poetry', label: 'slam-poetry', desc: 'Writers, poets & open mic prep' },
  { id: 'music-studio', label: 'music-studio', desc: 'Vocalists & audio producers' },
  { id: 'events-team', label: 'events-team', desc: 'Logistics & festival coordination' },
];

function getDmChannelKey(uidA: string, uidB: string): string {
  return ['dm', uidA, uidB].sort().join('__');
}

export function MessagesView() {
  const { t } = useTranslation();
  const { user, profile, notifications, branding, signInGoogle } = useApp();

  const [mode, setMode] = useState<'channel' | 'direct'>('channel');
  const [channel, setChannel] = useState('general');
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [selectedPeer, setSelectedPeer] = useState<MemberPublic | null>(null);
  const [channelMessages, setChannelMessages] = useState<MessageItem[]>([]);
  const [dmSent, setDmSent] = useState<MessageItem[]>([]);
  const [dmReceived, setDmReceived] = useState<MessageItem[]>([]);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  // Load active club members for 1-on-1 direct messaging
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function loadMembers() {
      try {
        const snap = await getDocs(
          query(collection(db, 'members'), where('status', '==', 'active'), limit(80))
        );
        if (!active) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberPublic, 'id'>) }))
          .filter((m) => m.uid !== user!.uid);
        list.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setMembers(list);
        setSelectedPeer((prev) => prev || list[0] || null);
      } catch (error) {
        console.warn('Members load warning in messages:', error);
      }
    }
    void loadMembers();
    return () => {
      active = false;
    };
  }, [user]);

  // Subscribe to active channel messages
  useEffect(() => {
    if (!user || mode !== 'channel') return;
    const q = query(
      collection(db, 'messages'),
      where('visibility', '==', 'channel'),
      where('channel', '==', channel),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MessageItem, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
        setChannelMessages(list);
      },
      (error) => {
        console.warn('Channel query warning:', error);
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );
    return unsub;
  }, [user, mode, channel]);

  // Subscribe to user's sent & received direct messages separately so Firestore rules always validate list queries
  useEffect(() => {
    if (!user || mode !== 'direct') return;
    const sentQ = query(
      collection(db, 'messages'),
      where('visibility', '==', 'direct'),
      where('senderUid', '==', user.uid),
      limit(80)
    );
    const recvQ = query(
      collection(db, 'messages'),
      where('visibility', '==', 'direct'),
      where('recipientUid', '==', user.uid),
      limit(80)
    );

    const unsubSent = onSnapshot(
      sentQ,
      (snap) => {
        setDmSent(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageItem, 'id'>) }))
        );
      },
      (error) => {
        console.warn('DM sent listener warning:', error);
      }
    );

    const unsubRecv = onSnapshot(
      recvQ,
      (snap) => {
        setDmReceived(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageItem, 'id'>) }))
        );
      },
      (error) => {
        console.warn('DM received listener warning:', error);
      }
    );

    return () => {
      unsubSent();
      unsubRecv();
    };
  }, [user, mode]);

  const activeDmKey = user && selectedPeer ? getDmChannelKey(user.uid, selectedPeer.uid) : '';

  const visibleMessages = useMemo(() => {
    if (mode === 'channel') return channelMessages;
    if (!activeDmKey) return [];
    const merged = new Map<string, MessageItem>();
    for (const m of [...dmSent, ...dmReceived]) {
      if (m.channel === activeDmKey) merged.set(m.id, m);
    }
    return Array.from(merged.values()).sort(
      (a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0)
    );
  }, [mode, channelMessages, dmSent, dmReceived, activeDmKey]);

  const unreadDmCount = useMemo(
    () => notifications.filter((n) => n.type === 'message' && !n.isRead).length,
    [notifications]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, mode, channel, selectedPeer?.uid]);

  if (!user) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-4">
        <Lock className="w-8 h-8 mx-auto text-neutral-400" />
        <h2 className="font-display text-xl font-semibold">{t('messages.title')}</h2>
        <p className="text-sm text-neutral-500">{t('messages.signInNote')}</p>
        <button
          type="button"
          onClick={() => void signInGoogle()}
          className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#C92335] text-white"
        >
          {t('nav.signInGoogle')}
        </button>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (mode === 'direct' && !selectedPeer) return;
    const clean = text.trim().slice(0, 1200);
    setText('');

    const senderName = profile?.displayName || user.displayName || 'Member';
    try {
      if (mode === 'channel') {
        await addDoc(collection(db, 'messages'), {
          channel,
          senderUid: user.uid,
          senderName,
          recipientUid: '',
          text: clean,
          visibility: 'channel',
          createdAt: serverTimestamp(),
        });
      } else if (selectedPeer) {
        const dmKey = getDmChannelKey(user.uid, selectedPeer.uid);
        await addDoc(collection(db, 'messages'), {
          channel: dmKey,
          senderUid: user.uid,
          senderName,
          recipientUid: selectedPeer.uid,
          text: clean,
          visibility: 'direct',
          createdAt: serverTimestamp(),
        });
        await pushNotification({
          recipientUid: selectedPeer.uid,
          actorName: senderName,
          type: 'message',
          title: `Direct message from ${senderName}`,
          body: clean.slice(0, 160),
          targetView: 'messages',
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'messages');
    }
  };

  const activeChannelMeta = CHANNELS.find((c) => c.id === channel) || CHANNELS[0];

  const peerUnreadMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notifications) {
      if (n.type === 'message' && !n.isRead && n.actorName) {
        map.set(n.actorName, (map.get(n.actorName) || 0) + 1);
      }
    }
    return map;
  }, [notifications]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">{t('messages.title')}</h1>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#181A1D] border border-neutral-200 dark:border-[#222427] w-fit">
          <button
            type="button"
            onClick={() => setMode('channel')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'channel'
                ? 'bg-[#C92335] text-white'
                : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            {t('messages.channels')}
          </button>
          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'direct'
                ? 'bg-[#C92335] text-white'
                : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{t('messages.direct')}</span>
            {unreadDmCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white text-[#C92335] text-[10px] font-bold tabular-nums leading-none">
                {unreadDmCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 h-[calc(100vh-14.5rem)] min-h-[460px]">
        <aside className="lg:col-span-3 bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto">
          {mode === 'channel' ? (
            <>
              <p className="hidden lg:block px-2 py-1.5 text-xs font-semibold text-neutral-500">
                {t('messages.channels')}
              </p>
              {CHANNELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannel(c.id)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    channel === c.id
                      ? 'bg-[#C92335] text-white'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#181A1D]'
                  }`}
                >
                  <Hash className="w-4 h-4 shrink-0" />
                  <span>{c.label}</span>
                </button>
              ))}
            </>
          ) : (
            <>
              <p className="hidden lg:block px-2 py-1.5 text-xs font-semibold text-neutral-500">
                {t('messages.direct')}
              </p>
              {members.length === 0 ? (
                <p className="text-xs text-neutral-500 px-2 py-3">{t('common.noData')}</p>
              ) : (
                members.map((m) => {
                  const selected = selectedPeer?.uid === m.uid;
                  const unreadForPeer = peerUnreadMap.get(m.displayName) || 0;
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => setSelectedPeer(m)}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors shrink-0 lg:w-full ${
                        selected
                          ? 'bg-[#C92335] text-white'
                          : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#181A1D]'
                      }`}
                    >
                      <MediaImage
                        src={m.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
                        alt={m.displayName}
                        className="w-8 h-8 rounded-full object-cover shrink-0 border border-black/10"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{m.displayName}</p>
                        <p
                          className={`text-[10px] truncate ${
                            selected ? 'text-white/80' : 'text-neutral-500'
                          }`}
                        >
                          {m.department}
                        </p>
                      </div>
                      {unreadForPeer > 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                            selected ? 'bg-white text-[#C92335]' : 'bg-[#C92335] text-white'
                          }`}
                        >
                          {unreadForPeer}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </>
          )}
        </aside>

        <section className="lg:col-span-9 bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-[#222427]">
            {mode === 'channel' ? (
              <>
                <h2 className="font-display text-base font-semibold flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[#C92335]" />
                  {activeChannelMeta.label}
                </h2>
                <p className="text-xs text-neutral-500">{activeChannelMeta.desc}</p>
              </>
            ) : selectedPeer ? (
              <div className="flex items-center gap-3">
                <MediaImage
                  src={selectedPeer.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
                  alt={selectedPeer.displayName}
                  className="w-9 h-9 rounded-full object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold truncate">
                    {selectedPeer.displayName}
                  </h2>
                  <p className="text-xs text-neutral-500 truncate">
                    {selectedPeer.discipline} · {selectedPeer.department}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">{t('messages.selectMember')}</p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {mode === 'direct' && !selectedPeer ? (
              <p className="text-sm text-neutral-500 text-center py-12">
                {t('messages.selectMember')}
              </p>
            ) : visibleMessages.length === 0 ? (
              <p className="text-sm text-neutral-500 text-center py-12">
                {t('messages.empty')}
              </p>
            ) : (
              visibleMessages.map((m) => {
                const mine = m.senderUid === user.uid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[11px] text-neutral-500 mb-1 tabular-nums">
                      {m.senderName}
                      {m.createdAt?.toDate
                        ? ` · ${m.createdAt.toDate().toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                    </span>
                    <div
                      className={`max-w-lg px-4 py-2.5 rounded-2xl text-sm break-words ${
                        mine
                          ? 'bg-[#C92335] text-white'
                          : 'bg-neutral-100 dark:bg-[#1B1D21] text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => void handleSend(e)}
            className="p-4 border-t border-neutral-200 dark:border-[#222427] flex gap-2"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1200}
              disabled={mode === 'direct' && !selectedPeer}
              placeholder={
                mode === 'channel'
                  ? `#${activeChannelMeta.label} — ${t('messages.placeholder')}`
                  : selectedPeer
                    ? `${selectedPeer.displayName} — ${t('messages.placeholder')}`
                    : t('messages.selectMember')
              }
              className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3.5 py-2.5 text-sm disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={(mode === 'direct' && !selectedPeer) || !text.trim()}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-lg bg-[#C92335] text-white disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
