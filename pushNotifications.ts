import { BRAND_ASSETS } from './assets';
import { readCacheStale } from './readCache';
import type { EventItem, MemberPublic, NotificationItem, PostItem } from './types';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

const PUSH_PREF_KEY = 'umurundi_push_enabled_v1';
const PUSH_SOUND_KEY = 'umurundi_push_sound_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getPushPermissionState(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

export function isPushEnabledPreference(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(PUSH_PREF_KEY) === 'true';
}

export function setPushEnabledPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
}

export function isPushSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const raw = window.localStorage.getItem(PUSH_SOUND_KEY);
  return raw !== 'false';
}

export function setPushSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PUSH_SOUND_KEY, enabled ? 'true' : 'false');
}

/**
 * Plays a warm, crisp two-tone chime inspired by messaging apps (WhatsApp-style),
 * synthesized locally with Web Audio API so it works offline with zero audio assets.
 */
export function playWhatsAppStyleChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;

    // First soft pop-tone (B5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(987.77, now);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.21);

    // Second warm harmonic lift (E6)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1318.51, now + 0.095);
    gain2.gain.setValueAtTime(0.0001, now + 0.095);
    gain2.gain.exponentialRampToValueAtTime(0.14, now + 0.115);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.095);
    osc2.stop(now + 0.44);
  } catch {
    // Browser autoplay policy may block audio before user gesture
  }
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (!isPushSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setPushEnabledPreference(true);
    } else {
      setPushEnabledPreference(false);
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export interface RichPushAlert {
  id: string;
  title: string;
  actorName: string;
  body: string;
  imageUrl?: string;
  targetView?: string;
  type?: NotificationItem['type'] | 'test';
  createdAtMs: number;
}

/**
 * Resolves a real content photo thumbnail from local caches (matching author, snippet,
 * or event) with rich domain artwork fallbacks when no specific media photo is cached.
 */
export function resolveNotificationMedia(
  notif: Pick<NotificationItem, 'actorName' | 'body' | 'title' | 'type' | 'targetView'>,
  fallbackLogoUrl?: string
): string {
  const actorLower = (notif.actorName || '').trim().toLowerCase();
  const bodySnippet = (notif.body || '').trim().toLowerCase().slice(0, 28);

  const cachedPosts = readCacheStale<PostItem[]>('community_posts_v1') || [];
  if (cachedPosts.length > 0) {
    const match = cachedPosts.find((p) => {
      const hasImg = Boolean(p.imageUrl || p.mediaUrls?.[0]);
      if (!hasImg) return false;
      const pContent = (p.content || '').toLowerCase();
      const pAuthor = (p.authorName || '').toLowerCase();
      return (
        (bodySnippet.length > 6 && pContent.includes(bodySnippet)) ||
        (actorLower.length > 2 && pAuthor.includes(actorLower))
      );
    });
    if (match) return match.imageUrl || match.mediaUrls?.[0] || fallbackLogoUrl || BRAND_ASSETS.logo;
  }

  const cachedSidebar = readCacheStale<{
    events?: EventItem[];
    members?: MemberPublic[];
  }>('community_sidebar_v1');

  if (notif.type === 'event' && cachedSidebar?.events?.length) {
    const ev = cachedSidebar.events.find(
      (e) =>
        e.coverUrl &&
        ((bodySnippet.length > 4 && e.title.toLowerCase().includes(bodySnippet)) || true)
    );
    if (ev?.coverUrl) return ev.coverUrl;
  }

  if (actorLower && cachedSidebar?.members?.length) {
    const member = cachedSidebar.members.find(
      (m) => m.photoUrl && m.displayName.toLowerCase().includes(actorLower)
    );
    if (member?.photoUrl) return member.photoUrl;
  }

  switch (notif.type) {
    case 'event':
      return BRAND_ASSETS.heroStage;
    case 'like':
    case 'comment':
    case 'reply':
    case 'mention':
      return cachedPosts.find((p) => p.imageUrl)?.imageUrl || BRAND_ASSETS.slamPoetry;
    case 'follow':
      return BRAND_ASSETS.danceTroupe;
    case 'announcement':
      return BRAND_ASSETS.heroStage;
    default:
      return fallbackLogoUrl || BRAND_ASSETS.logo;
  }
}

export interface NativeNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  targetView?: string;
  icon?: string;
  image?: string;
  silent?: boolean;
}

export async function showNativeNotification(
  payload: NativeNotificationPayload
): Promise<boolean> {
  if (!isPushSupported()) return false;
  if (Notification.permission !== 'granted') return false;

  const icon = payload.icon || '/pwa-192x192.png';
  const targetUrl = payload.targetView
    ? `${window.location.origin}/?view=${encodeURIComponent(payload.targetView)}`
    : window.location.origin;

  const options = {
    body: payload.body.slice(0, 220),
    icon,
    badge: '/pwa-192x192.png',
    tag: payload.tag || `umurundi-${Date.now()}`,
    silent: payload.silent ?? false,
    vibrate: [110, 50, 110],
    ...(payload.image && payload.image.startsWith('http') ? { image: payload.image } : {}),
    data: { url: targetUrl, targetView: payload.targetView || 'dashboard' },
  } as NotificationOptions;

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fallback to direct Notification API below
  }

  try {
    const notification = new Notification(payload.title, options);
    notification.onclick = () => {
      window.focus();
      if (payload.targetView) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('view', payload.targetView);
        window.history.replaceState({}, '', nextUrl.toString());
        window.dispatchEvent(
          new CustomEvent('umurundi:navigate', { detail: payload.targetView })
        );
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
