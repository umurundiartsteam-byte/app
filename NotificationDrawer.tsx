import { useEffect, useRef, useState } from 'react';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Play,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import { resolveNotificationMedia } from '../lib/pushNotifications';
import type { AppView, NotificationItem } from '../lib/types';
import { MediaImage } from './MediaImage';
import { Modal } from './Modal';

const SOCIAL_TYPES = new Set(['like', 'comment', 'reply', 'mention', 'follow', 'department']);

export function NotificationDrawer({
  open,
  onClose,
  notifications,
}: {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
}) {
  const { t } = useTranslation();
  const {
    setActiveView,
    language,
    branding,
    pushPermission,
    pushEnabled,
    pushSoundEnabled,
    togglePushSound,
    activePushAlert,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
  } = useApp();
  const [filter, setFilter] = useState<'all' | 'social' | 'org'>('all');
  const [simulating, setSimulating] = useState(false);
  const awaitingSimRef = useRef(false);
  const [simulatedItems, setSimulatedItems] = useState<
    Array<{
      id: string;
      title: string;
      actorName: string;
      body: string;
      imageUrl?: string;
      targetView?: string;
      type: NotificationItem['type'];
    }>
  >([]);
  const isFr = language === 'fr';
  const isRn = language === 'rn';

  const unread = notifications.filter((n) => !n.isRead);
  const filtered = notifications.filter((n) => {
    if (filter === 'social') return SOCIAL_TYPES.has(n.type);
    if (filter === 'org') return !SOCIAL_TYPES.has(n.type);
    return true;
  });

  useEffect(() => {
    if (!activePushAlert || !awaitingSimRef.current) return;
    awaitingSimRef.current = false;
    setSimulatedItems((prev) => {
      if (prev.some((item) => item.id === activePushAlert.id)) return prev;
      return [
        {
          id: activePushAlert.id,
          title: activePushAlert.title,
          actorName: activePushAlert.actorName,
          body: activePushAlert.body,
          imageUrl: activePushAlert.imageUrl,
          targetView: activePushAlert.targetView,
          type:
            activePushAlert.type === 'test' || !activePushAlert.type
              ? 'announcement'
              : activePushAlert.type,
        },
        ...prev,
      ].slice(0, 5);
    });
  }, [activePushAlert]);

  const handleSimulatePush = async () => {
    setSimulating(true);
    awaitingSimRef.current = true;
    try {
      await sendTestPushNotification();
    } finally {
      window.setTimeout(() => setSimulating(false), 350);
    }
  };

  const handleOpen = async (n: NotificationItem) => {
    if (!n.isRead) {
      try {
        await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
      } catch {
        // non-fatal
      }
    }
    if (n.targetView) {
      setActiveView(n.targetView as AppView);
    }
    onClose();
  };

  const markAllRead = async () => {
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'notifications', n.id), { isRead: true });
      }
      await batch.commit();
    } catch {
      // non-fatal
    }
  };

  const pushLabel =
    pushPermission === 'unsupported'
      ? isFr
        ? 'Alertes intégrées actives (push navigateur non pris en charge)'
        : isRn
          ? 'Amakuru yo muri porogaramu arakora'
          : 'In-app alerts active (browser push unsupported)'
      : pushPermission === 'denied'
        ? isFr
          ? 'Push bloqué dans le navigateur'
          : isRn
            ? 'Amakuru yaranse muri navigateur'
            : 'Push blocked in browser settings'
        : pushEnabled
          ? isFr
            ? 'Notifications push activées'
            : isRn
              ? 'Amakuru ya push arakora'
              : 'Push notifications active'
          : isFr
            ? 'Activer les notifications push'
            : isRn
              ? 'Kora amakuru ya push'
              : 'Enable push notifications';

  return (
    <Modal open={open} onClose={onClose} title={t('notifications.title')} maxWidthClass="max-w-md">
      <div className="space-y-4">
        {/* Push Notifications Banner */}
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-neutral-50 dark:bg-[#17191C] border border-neutral-200 dark:border-[#24272B]">
          <div className="flex items-center gap-2.5 min-w-0">
            {pushEnabled ? (
              <BellRing className="w-4 h-4 text-[#168447] shrink-0" />
            ) : (
              <BellOff className="w-4 h-4 text-neutral-400 shrink-0" />
            )}
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-200 truncate">
              {pushLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pushPermission !== 'unsupported' && pushPermission !== 'denied' && (
              <button
                type="button"
                onClick={() =>
                  pushEnabled ? disablePushNotifications() : void enablePushNotifications()
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  pushEnabled
                    ? 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                    : 'bg-[#168447] hover:bg-[#176B42] text-white'
                }`}
              >
                {pushEnabled
                  ? isFr
                    ? 'Désactiver'
                    : isRn
                      ? 'Hagarika'
                      : 'Disable'
                  : isFr
                    ? 'Activer'
                    : isRn
                      ? 'Kora'
                      : 'Enable'}
              </button>
            )}
            <button
              type="button"
              onClick={togglePushSound}
              title={
                pushSoundEnabled
                  ? isFr
                    ? 'Couper le son'
                    : 'Mute notification sound'
                  : isFr
                    ? 'Activer le son'
                    : 'Enable notification sound'
              }
              className={`p-1.5 rounded-lg border transition-colors ${
                pushSoundEnabled
                  ? 'border-[#25D366]/50 bg-[#25D366]/10 text-[#168447] dark:text-[#25D366]'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-400 hover:bg-neutral-200 dark:hover:bg-[#23262B]'
              }`}
            >
              {pushSoundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSimulatePush()}
              title={isFr ? 'Tester son & notification photo' : 'Test sound & photo alert'}
              className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#23262B]"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Dedicated WhatsApp-style Push Alert Simulator */}
        <div className="p-3 rounded-xl bg-[#111B21] text-white border border-[#25D366]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-white flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
              {isFr
                ? 'Simulation d’alerte style WhatsApp'
                : isRn
                  ? 'Igerageza ry’ubutumwa bwa WhatsApp'
                  : 'WhatsApp-Style Alert Simulator'}
            </p>
            <p className="text-[11px] text-neutral-300/90 leading-snug">
              {pushSoundEnabled
                ? isFr
                  ? 'Bannière, miniature photo et sonnerie audio actifs.'
                  : isRn
                    ? 'Ikarata, ifoto n’ijwi birakora.'
                    : 'Banner preview, thumbnail photo, and audio chime ready.'
                : isFr
                  ? 'Son actuellement muet — activez le haut-parleur pour l’audio.'
                  : isRn
                    ? 'Ijwi rirazimye — kanda ku kirangururajwi.'
                    : 'Sound is muted — toggle speaker above to hear the chime.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSimulatePush()}
            disabled={simulating}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#25D366] hover:bg-[#1FB858] text-[#081C15] text-xs font-bold transition-colors shrink-0 disabled:opacity-75"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {isFr
              ? 'Simuler l’alerte'
              : isRn
                ? 'Gerageza'
                : 'Simulate Alert'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-neutral-100 dark:bg-[#191B1E] p-0.5 rounded-lg">
            {([
              { id: 'all', label: isFr ? 'Tout' : isRn ? 'Vyose' : 'All' },
              { id: 'social', label: isFr ? 'Social' : isRn ? 'Ikibano' : 'Social' },
              { id: 'org', label: isFr ? 'Club & Système' : isRn ? 'Umugwi' : 'Club & System' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#2A2D32] text-neutral-900 dark:text-white'
                    : 'text-neutral-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {unread.length > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#168447] hover:underline shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {t('notifications.markAllRead')}
            </button>
          )}
        </div>

        {simulatedItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#168447] dark:text-[#25D366]">
                {isFr
                  ? `Aperçus simulés (${simulatedItems.length})`
                  : isRn
                    ? `Ibigeragejwe (${simulatedItems.length})`
                    : `Simulated Previews (${simulatedItems.length})`}
              </span>
              <button
                type="button"
                onClick={() => setSimulatedItems([])}
                className="text-neutral-500 hover:text-[#C92335] hover:underline"
              >
                {isFr ? 'Effacer' : isRn ? 'Siba' : 'Clear'}
              </button>
            </div>
            <div className="space-y-1.5">
              {simulatedItems.map((sim) => (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => {
                    if (sim.targetView) setActiveView(sim.targetView as AppView);
                    onClose();
                  }}
                  className="w-full p-2.5 text-left transition-colors flex items-start gap-3 rounded-xl bg-[#25D366]/8 border border-[#25D366]/25 hover:border-[#25D366]/55"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                        {sim.title}
                      </p>
                      <span className="text-[10px] font-semibold text-[#25D366] shrink-0">
                        {isFr ? 'Test' : isRn ? 'Igerageza' : 'Preview'}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5 line-clamp-2">
                      {sim.body}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      {sim.actorName} · {isFr ? 'À l’instant' : isRn ? 'Ubu' : 'Just now'}
                    </p>
                  </div>
                  {sim.imageUrl && (
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-black shrink-0 border border-[#25D366]/25">
                      <MediaImage
                        src={sim.imageUrl}
                        alt={sim.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          simulatedItems.length === 0 && (
            <div className="py-10 text-center text-neutral-500 space-y-2">
              <Bell className="w-6 h-6 mx-auto opacity-50" />
              <p className="text-sm">{t('notifications.empty')}</p>
            </div>
          )
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-[55vh] overflow-y-auto">
            {filtered.map((n) => {
              const thumbUrl = resolveNotificationMedia(n, branding.logoUrl);
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void handleOpen(n)}
                  className={`w-full py-3 text-left transition-colors flex items-start gap-3 hover:bg-neutral-50 dark:hover:bg-[#17191C] px-1 rounded-lg ${
                    n.isRead ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="text-[10px] font-semibold text-[#25D366] shrink-0">
                          {t('notifications.new')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5 line-clamp-2">
                      {n.body}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      <span className="capitalize">{n.type.replace('_', ' ')}</span> · {n.actorName}
                      {n.createdAt?.toDate
                        ? ` · ${n.createdAt.toDate().toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-black shrink-0 border border-neutral-200 dark:border-[#24272B]">
                    <MediaImage
                      src={thumbUrl}
                      alt={n.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
