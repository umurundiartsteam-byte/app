import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useTranslation } from 'react-i18next';
import { BRAND_ASSETS } from '../lib/assets';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from '../lib/firebase';
import {
  DEFAULT_SYSTEM_ROLES,
  resolveEffectivePermissions,
} from '../lib/rbac';
import {
  getPushPermissionState,
  isPushEnabledPreference,
  isPushSoundEnabled,
  playWhatsAppStyleChime,
  requestPushPermission,
  resolveNotificationMedia,
  setPushEnabledPreference,
  setPushSoundEnabled as savePushSoundPreference,
  showNativeNotification,
  type PushPermissionState,
  type RichPushAlert,
} from '../lib/pushNotifications';
import {
  clearQuotaExceeded,
  isQuotaExceededError,
  isQuotaExceededRecently,
  markQuotaExceeded,
  readCache,
  readCacheStale,
  subscribeQuotaExceeded,
  writeCache,
} from '../lib/readCache';
import type {
  AppView,
  BrandingSettings,
  MemberPrivate,
  MemberPublic,
  NotificationItem,
  OfflineDraftPost,
  PostItem,
  RoleDefinition,
} from '../lib/types';
import type { CreatePostPreset } from '../components/social/CreatePost';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  profile: MemberPublic | null;
  privateContact: MemberPrivate | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isSuspended: boolean;
  roles: RoleDefinition[];
  userRoles: string[];
  effectivePermissions: Set<string>;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
  canAll: (permissions: string[]) => boolean;
  hasRole: (roleSlug: string) => boolean;
  hasAnyRole: (roleSlugs: string[]) => boolean;
  refreshRoles: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  branding: { orgName: string; tagline: string; logoUrl: string };
  refreshBranding: () => Promise<void>;
  notifications: NotificationItem[];
  unreadCount: number;
  pushPermission: PushPermissionState;
  pushEnabled: boolean;
  pushSoundEnabled: boolean;
  togglePushSound: () => void;
  activePushAlert: RichPushAlert | null;
  dismissPushAlert: () => void;
  enablePushNotifications: () => Promise<boolean>;
  disablePushNotifications: () => void;
  sendTestPushNotification: () => Promise<void>;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  language: string;
  changeLanguage: (lang: string) => void;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  isOnline: boolean;
  quotaLimited: boolean;
  clearQuotaLimited: () => void;
  drafts: OfflineDraftPost[];
  saveOfflineDraft: (draft: Omit<OfflineDraftPost, 'localId' | 'createdAtIso' | 'syncState'>) => void;
  removeOfflineDraft: (localId: string) => void;
  removeDuplicateDrafts: () => number;
  clearAllDrafts: () => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<boolean>;
  signUpEmail: (payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    phone?: string;
    discipline?: string;
    bio?: string;
    photoUrl?: string;
  }) => Promise<boolean>;
  resetPasswordEmail: (email: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toast: (text: string, kind?: 'success' | 'error' | 'info') => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  lightboxUrl: string | null;
  lightboxTitle: string;
  openLightbox: (url: string, title?: string) => void;
  closeLightbox: () => void;
  publicPreviewMode: boolean;
  setPublicPreviewMode: (v: boolean) => void;
  composerOpen: boolean;
  composerPreset: CreatePostPreset | null;
  openComposer: (preset?: CreatePostPreset | null) => void;
  closeComposer: () => void;
  authModalOpen: boolean;
  authModalTab: 'signin' | 'register' | 'reset';
  openAuthModal: (tab?: 'signin' | 'register' | 'reset') => void;
  closeAuthModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DRAFTS_KEY = 'umurundi_offline_drafts_v1';
const RBAC_UX_CACHE_KEY = 'umurundi_rbac_ux_cache_v1';

const DEFAULT_BRANDING: { orgName: string; tagline: string; logoUrl: string } = {
  orgName: 'UMURUNDI ART TEAM',
  tagline: 'Performance Artists',
  logoUrl: BRAND_ASSETS.logo,
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<MemberPublic | null>(null);
  const [privateContact, setPrivateContact] = useState<MemberPrivate | null>(null);
  const [roles, setRoles] = useState<RoleDefinition[]>(DEFAULT_SYSTEM_ROLES);
  const [assignedRoleSlugs, setAssignedRoleSlugs] = useState<string[]>(['visitor']);
  const [adminDocRole, setAdminDocRole] = useState<string | null>(null);
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view') as AppView | null;
    const allowed: AppView[] = [
      'dashboard', 'community', 'activities', 'communications', 'profile',
      'members', 'artists', 'departments', 'projects', 'music', 'gallery',
      'finances', 'tasks', 'partners', 'documents', 'messages', 'ai',
      'about', 'support', 'admin',
    ];
    if (v && allowed.includes(v)) return v;
    if (params.get('post')) return 'community';
    if (params.get('event')) return 'activities';
    if (params.get('member') || params.get('code')) return 'members';
    return 'dashboard';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [publicPreviewMode, setPublicPreviewMode] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState('');
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    getPushPermissionState()
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(
    () => getPushPermissionState() === 'granted' && isPushEnabledPreference()
  );
  const [pushSoundEnabled, setPushSoundEnabled] = useState<boolean>(() => isPushSoundEnabled());
  const [activePushAlert, setActivePushAlert] = useState<RichPushAlert | null>(null);
  const syncingDraftsRef = useRef(false);
  const syncedDraftIdsRef = useRef<Set<string>>(new Set());
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifsInitializedRef = useRef(false);
  const wasOfflineRef = useRef(false);
  const testAlertIdxRef = useRef(0);
  const [quotaLimited, setQuotaLimited] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerPreset, setComposerPreset] = useState<CreatePostPreset | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'signin' | 'register' | 'reset'>('signin');

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const stored = window.localStorage.getItem('umurundi_theme');
    return stored === 'light' ? 'light' : 'dark';
  });

  const [drafts, setDrafts] = useState<OfflineDraftPost[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(DRAFTS_KEY);
      return raw ? (JSON.parse(raw) as OfflineDraftPost[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    window.localStorage.setItem('umurundi_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const toast = useCallback((text: string, kind: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const changeLanguage = useCallback(
    (lang: string) => {
      void i18n.changeLanguage(lang);
      window.localStorage.setItem('umurundi_lang', lang);
    },
    [i18n]
  );

  useEffect(() => subscribeQuotaExceeded(setQuotaLimited), []);

  const clearQuotaLimited = useCallback(() => {
    clearQuotaExceeded();
  }, []);

  const refreshBranding = useCallback(async (force = false) => {
    if (!force) {
      const cached = readCache<typeof DEFAULT_BRANDING>('branding_v1', 15 * 60 * 1000);
      if (cached) {
        setBranding(cached);
        return;
      }
    }
    try {
      const snap = await getDoc(doc(db, 'settings', 'branding'));
      if (snap.exists()) {
        const data = snap.data() as BrandingSettings;
        const next = {
          orgName: data.orgName || DEFAULT_BRANDING.orgName,
          tagline: data.tagline || DEFAULT_BRANDING.tagline,
          logoUrl: data.logoUrl || DEFAULT_BRANDING.logoUrl,
        };
        setBranding(next);
        writeCache('branding_v1', next);
      }
    } catch (err) {
      if (isQuotaExceededError(err)) markQuotaExceeded();
    }
  }, []);

  useEffect(() => {
    void refreshBranding();
  }, [refreshBranding]);

  // Live subscription to dynamic RBAC roles collection
  const refreshRoles = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, 'roles'));
      if (snap.empty) {
        setRoles(DEFAULT_SYSTEM_ROLES);
        return;
      }
      const list: RoleDefinition[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RoleDefinition, 'id'>),
      }));
      // Ensure every built-in system role exists in local lookup
      const known = new Set(list.map((r) => r.slug));
      for (const def of DEFAULT_SYSTEM_ROLES) {
        if (!known.has(def.slug)) list.push(def);
      }
      setRoles(list);
    } catch {
      setRoles(DEFAULT_SYSTEM_ROLES);
    }
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'roles'),
      (snap) => {
        if (snap.empty) {
          setRoles(DEFAULT_SYSTEM_ROLES);
          return;
        }
        const list: RoleDefinition[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoleDefinition, 'id'>),
        }));
        const known = new Set(list.map((r) => r.slug));
        for (const def of DEFAULT_SYSTEM_ROLES) {
          if (!known.has(def.slug)) list.push(def);
        }
        setRoles(list);
      },
      () => setRoles(DEFAULT_SYSTEM_ROLES)
    );
    return unsub;
  }, []);

  // Ensure default 11 system roles exist in Firestore once (avoid redundant reads on every login)
  const ensureDefaultRolesSeeded = useCallback(async () => {
    if (typeof window !== 'undefined' && window.localStorage.getItem('umurundi_roles_seeded_v1') === 'true') {
      return;
    }
    try {
      const existing = await getDocs(collection(db, 'roles'));
      const existingSlugs = new Set(existing.docs.map((d) => d.id));
      let wroteAny = false;
      for (const def of DEFAULT_SYSTEM_ROLES) {
        if (!existingSlugs.has(def.slug)) {
          await setDoc(doc(db, 'roles', def.slug), {
            name: def.name,
            slug: def.slug,
            description: def.description,
            permissions: def.permissions,
            isSystemRole: true,
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          wroteAny = true;
        }
      }
      if (!wroteAny || existingSlugs.size >= 0) {
        window.localStorage.setItem('umurundi_roles_seeded_v1', 'true');
      }
    } catch (err) {
      if (isQuotaExceededError(err)) markQuotaExceeded();
    }
  }, []);

  const saveOfflineDraft = useCallback(
    (draft: Omit<OfflineDraftPost, 'localId' | 'createdAtIso' | 'syncState'>) => {
      const normalized = draft.content.trim().toLowerCase();
      setDrafts((prev) => {
        if (prev.some((d) => d.content.trim().toLowerCase() === normalized && d.category === draft.category)) {
          return prev;
        }
        const next: OfflineDraftPost = {
          ...draft,
          localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAtIso: new Date().toISOString(),
          syncState: 'pending',
        };
        const updated = [next, ...prev].slice(0, 20);
        window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(updated));
        return updated;
      });
      toast('Draft saved locally for sync', 'info');
    },
    [toast]
  );

  const removeOfflineDraft = useCallback((localId: string) => {
    setDrafts((prev) => {
      const updated = prev.filter((d) => d.localId !== localId);
      window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const removeDuplicateDrafts = useCallback((): number => {
    let removedCount = 0;
    setDrafts((prev) => {
      const seen = new Set<string>();
      const kept: OfflineDraftPost[] = [];
      for (const d of prev) {
        const key = `${d.category}::${(d.content || '').trim().toLowerCase()}`;
        if (seen.has(key)) {
          removedCount += 1;
        } else {
          seen.add(key);
          kept.push(d);
        }
      }
      if (removedCount > 0) {
        window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(kept));
      }
      return kept;
    });
    if (removedCount > 0) {
      toast(`${removedCount} duplicate draft${removedCount > 1 ? 's' : ''} removed`, 'success');
    }
    return removedCount;
  }, [toast]);

  const clearAllDrafts = useCallback(() => {
    setDrafts([]);
    window.localStorage.removeItem(DRAFTS_KEY);
    toast('Offline drafts cleared', 'info');
  }, [toast]);

  const dismissPushAlert = useCallback(() => {
    setActivePushAlert(null);
  }, []);

  const togglePushSound = useCallback(() => {
    setPushSoundEnabled((prev) => {
      const next = !prev;
      savePushSoundPreference(next);
      if (next) {
        playWhatsAppStyleChime();
      }
      toast(
        next ? 'Notification sound enabled' : 'Notification sound muted',
        'info'
      );
      return next;
    });
  }, [toast]);

  const triggerRichPushAlert = useCallback(
    (alert: Omit<RichPushAlert, 'id' | 'createdAtMs'>) => {
      const soundOn = isPushSoundEnabled();
      if (soundOn) {
        playWhatsAppStyleChime();
      }
      const nextAlert: RichPushAlert = {
        ...alert,
        id: `push-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAtMs: Date.now(),
      };
      setActivePushAlert(nextAlert);

      if (isPushEnabledPreference() && getPushPermissionState() === 'granted') {
        void showNativeNotification({
          title: alert.title,
          body: alert.actorName ? `${alert.actorName}: ${alert.body}` : alert.body,
          tag: `umurundi-${alert.type || 'alert'}-${Date.now()}`,
          targetView: alert.targetView || 'community',
          image: alert.imageUrl,
          icon: alert.imageUrl || '/pwa-192x192.png',
          silent: !soundOn,
        });
      }
    },
    []
  );

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    const state = await requestPushPermission();
    setPushPermission(state);
    if (state === 'granted') {
      setPushEnabled(true);
      toast('Push notifications enabled', 'success');
      triggerRichPushAlert({
        title: branding.orgName,
        actorName: 'Notifications',
        body: 'Alertes push activées avec son et aperçu photo en direct.',
        imageUrl: BRAND_ASSETS.heroStage,
        targetView: 'community',
        type: 'announcement',
      });
      return true;
    }
    setPushEnabled(false);
    if (state === 'denied') {
      toast('Notifications blocked in browser settings', 'error');
    } else if (state === 'unsupported') {
      toast('Browser does not support native push notifications', 'info');
    }
    return false;
  }, [branding.orgName, toast, triggerRichPushAlert]);

  const disablePushNotifications = useCallback(() => {
    setPushEnabledPreference(false);
    setPushEnabled(false);
    toast('Push notifications paused', 'info');
  }, [toast]);

  const sendTestPushNotification = useCallback(async () => {
    const lang = i18n.language;
    const cachedPosts = (readCacheStale<PostItem[]>('community_posts_v1') || []).filter((p) =>
      Boolean(p.imageUrl || p.mediaUrls?.[0])
    );

    const fallbackScenarios: Array<{
      title: string;
      actorName: string;
      body: string;
      imageUrl: string;
      targetView: AppView;
      type: NotificationItem['type'];
    }> = [
      {
        title: branding.orgName,
        actorName: 'Aline Niyonzima',
        body:
          lang === 'fr'
            ? 'Nouvelle photo partagée depuis la soirée Slam & Poésie à Ngozi.'
            : lang === 'rn'
              ? 'Ifoto nshasha yashizweko ivuye mu giteramo c’Imigani na Slam i Ngozi.'
              : 'New photo shared from the Slam & Poetry night in Ngozi.',
        imageUrl: BRAND_ASSETS.slamPoetry,
        targetView: 'community',
        type: 'announcement',
      },
      {
        title: branding.orgName,
        actorName: 'Eric Habimana',
        body:
          lang === 'fr'
            ? 'Répétition générale de danse traditionnelle demain à 16h00 sur la grande scène.'
            : lang === 'rn'
              ? 'Imyimenyerezo y’intambo y’akaranga ejo isaha cumi (16h00) ku kibuga.'
              : 'Full traditional dance rehearsal tomorrow at 4:00 PM on the main stage.',
        imageUrl: BRAND_ASSETS.danceTroupe,
        targetView: 'activities',
        type: 'event',
      },
      {
        title: branding.orgName,
        actorName: 'Clarisse Irakoze',
        body:
          lang === 'fr'
            ? 'Extrait audio enregistré au studio — dites-nous ce que vous en pensez !'
            : lang === 'rn'
              ? 'Amajwi mashasha yafashwe muri studio — tubwire uko mubibona!'
              : 'Fresh audio cut recorded in the studio — tell us what you think!',
        imageUrl: BRAND_ASSETS.musicStudio,
        targetView: 'music',
        type: 'comment',
      },
      {
        title: branding.orgName,
        actorName: 'Jean-Paul Bizimana',
        body:
          lang === 'fr'
            ? 'Vernissage de la galerie d’arts visuels ce samedi avec tous les artistes.'
            : lang === 'rn'
              ? 'Iyugururwa ry’ireresi y’ubuhinga bw’amashusho kuri uyu wa gatandatu.'
              : 'Visual arts gallery opening this Saturday with the entire collective.',
        imageUrl: BRAND_ASSETS.artGallery,
        targetView: 'gallery',
        type: 'event',
      },
      {
        title: branding.orgName,
        actorName: branding.orgName,
        body:
          lang === 'fr'
            ? 'Annonce officielle : découvrez les temps forts de notre dernier spectacle.'
            : lang === 'rn'
              ? 'Itangazo ryemewe: raba ibihe vyiza vyaranze igiteramo c’ubushize.'
              : 'Official announcement: highlights from our latest stage performance.',
        imageUrl: BRAND_ASSETS.heroStage,
        targetView: 'dashboard',
        type: 'announcement',
      },
    ];

    const idx = testAlertIdxRef.current;
    testAlertIdxRef.current += 1;

    if (cachedPosts.length > 0 && idx % 2 === 0) {
      const samplePost = cachedPosts[Math.floor(idx / 2) % cachedPosts.length];
      triggerRichPushAlert({
        title: branding.orgName,
        actorName: samplePost.authorName || branding.orgName,
        body: samplePost.content?.trim()
          ? samplePost.content.trim().slice(0, 120)
          : fallbackScenarios[idx % fallbackScenarios.length].body,
        imageUrl: samplePost.imageUrl || samplePost.mediaUrls?.[0] || BRAND_ASSETS.slamPoetry,
        targetView: 'community',
        type: 'test',
      });
      return;
    }

    const scenario = fallbackScenarios[idx % fallbackScenarios.length];
    triggerRichPushAlert({
      title: scenario.title,
      actorName: scenario.actorName,
      body: scenario.body,
      imageUrl: scenario.imageUrl,
      targetView: scenario.targetView,
      type: scenario.type,
    });
  }, [branding.orgName, i18n.language, triggerRichPushAlert]);

  // Listen for notification click deep-links
  useEffect(() => {
    const onNavigate = (event: Event) => {
      const view = (event as CustomEvent<string>).detail as AppView | undefined;
      if (view) setActiveView(view);
    };
    window.addEventListener('umurundi:navigate', onNavigate);
    return () => window.removeEventListener('umurundi:navigate', onNavigate);
  }, []);

  // Derived real-time RBAC state
  const isSuspended = profile?.status === 'suspended';

  const userRoles = useMemo(() => {
    if (!user) return ['visitor'];
    const set = new Set<string>();
    const isBootstrapSuper =
      user.emailVerified &&
      user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
    if (isBootstrapSuper || adminDocRole === 'super_admin') {
      set.add('super_admin');
    } else if (adminDocRole === 'admin') {
      set.add('admin');
    }
    for (const slug of assignedRoleSlugs) {
      if (slug) set.add(slug);
    }
    if (profile?.roleSlugs && Array.isArray(profile.roleSlugs)) {
      for (const slug of profile.roleSlugs) {
        if (slug) set.add(slug);
      }
    } else if (profile?.role) {
      set.add(profile.role);
    }
    if (set.size === 0) {
      set.add(profile?.status === 'active' ? 'member' : 'visitor');
    }
    return Array.from(set);
  }, [user, adminDocRole, assignedRoleSlugs, profile?.role, profile?.roleSlugs, profile?.status]);

  const isSuperAdmin = !isSuspended && userRoles.includes('super_admin');

  const effectivePermissions = useMemo(
    () => resolveEffectivePermissions(userRoles, roles, isSuspended),
    [userRoles, roles, isSuspended]
  );

  const can = useCallback(
    (permission: string) => {
      if (isSuspended) return false;
      if (isSuperAdmin) return true;
      return effectivePermissions.has(permission);
    },
    [isSuspended, isSuperAdmin, effectivePermissions]
  );

  const canAny = useCallback(
    (permissions: string[]) => permissions.some((p) => can(p)),
    [can]
  );

  const canAll = useCallback(
    (permissions: string[]) => permissions.every((p) => can(p)),
    [can]
  );

  const hasRole = useCallback(
    (roleSlug: string) => !isSuspended && userRoles.includes(roleSlug),
    [isSuspended, userRoles]
  );

  const hasAnyRole = useCallback(
    (roleSlugs: string[]) => !isSuspended && roleSlugs.some((s) => userRoles.includes(s)),
    [isSuspended, userRoles]
  );

  const isAdmin =
    !isSuspended &&
    (isSuperAdmin ||
      hasAnyRole(['admin', 'president']) ||
      canAny(['users.read', 'roles.manage', 'audit.read']));

  // Offline UX cache hygiene: store only current authorized snapshot; wipe on sign-out/suspension
  useEffect(() => {
    if (!user || isSuspended) {
      window.localStorage.removeItem(RBAC_UX_CACHE_KEY);
      return;
    }
    window.localStorage.setItem(
      RBAC_UX_CACHE_KEY,
      JSON.stringify({
        uid: user.uid,
        roles: userRoles,
        permissions: Array.from(effectivePermissions),
        updatedAt: Date.now(),
      })
    );
  }, [user, isSuspended, userRoles, effectivePermissions]);

  // Auto-sync queued offline drafts safely without re-entry loops
  useEffect(() => {
    if (!authReady || !user || !isOnline || drafts.length === 0 || syncingDraftsRef.current) return;
    if (!can('posts.create')) return;

    const pendingDrafts = drafts.filter(
      (d) => d.syncState === 'pending' && !syncedDraftIdsRef.current.has(d.localId)
    );
    if (pendingDrafts.length === 0) return;

    syncingDraftsRef.current = true;
    const currentUser = user;
    const authorName = profile?.displayName || currentUser.displayName || 'Umurundi Member';
    const authorDiscipline = profile?.discipline || 'Community';
    const authorPhotoUrl = profile?.photoUrl || branding.logoUrl;

    void (async () => {
      const succeededIds = new Set<string>();
      const failedIds = new Set<string>();

      for (const draft of pendingDrafts) {
        syncedDraftIdsRef.current.add(draft.localId);
        try {
          await addDoc(collection(db, 'posts'), {
            authorUid: currentUser.uid,
            authorName: authorName.slice(0, 100),
            authorDiscipline: (authorDiscipline || draft.category).slice(0, 60),
            authorPhotoUrl,
            content: draft.content.slice(0, 2000),
            category: draft.category,
            visibility: draft.visibility,
            imageUrl: draft.imageUrl || '',
            mediaUrls: draft.mediaUrls || (draft.imageUrl ? [draft.imageUrl] : []),
            videoUrl: draft.videoUrl || '',
            audioUrl: draft.audioUrl || '',
            documentUrl: draft.documentUrl || '',
            documentName: draft.documentName || '',
            targetDepartment: draft.targetDepartment || '',
            postType: draft.postType || 'post',
            mentions: draft.mentions || [],
            hashtags: draft.hashtags.slice(0, 10),
            likesCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          succeededIds.add(draft.localId);
        } catch {
          failedIds.add(draft.localId);
          syncedDraftIdsRef.current.delete(draft.localId);
        }
      }

      if (succeededIds.size > 0 || failedIds.size > 0) {
        setDrafts((prev) => {
          const updated = prev
            .filter((d) => !succeededIds.has(d.localId))
            .map((d) => (failedIds.has(d.localId) ? { ...d, syncState: 'failed' as const } : d));
          window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(updated));
          return updated;
        });
        if (succeededIds.size > 0) {
          toast(
            `${succeededIds.size} offline draft${succeededIds.size > 1 ? 's' : ''} synced`,
            'success'
          );
        }
      }
      syncingDraftsRef.current = false;
    })();
  }, [authReady, user, isOnline, drafts, profile, branding.logoUrl, toast, can]);

  // Live notifications listener with real-time in-app toast + native browser push alerts
  useEffect(() => {
    if (!authReady || !user) {
      setNotifications([]);
      seenNotifIdsRef.current.clear();
      notifsInitializedRef.current = false;
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', user.uid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

        if (!notifsInitializedRef.current) {
          for (const n of list) {
            seenNotifIdsRef.current.add(n.id);
          }
          notifsInitializedRef.current = true;
        } else {
          for (const n of list) {
            if (!seenNotifIdsRef.current.has(n.id)) {
              seenNotifIdsRef.current.add(n.id);
              if (!n.isRead) {
                const resolvedImage = resolveNotificationMedia(n, branding.logoUrl);
                triggerRichPushAlert({
                  title: n.title,
                  actorName: n.actorName,
                  body: n.body,
                  imageUrl: resolvedImage,
                  targetView: n.targetView || 'community',
                  type: n.type,
                });
              }
            }
          }
        }
        setNotifications(list);
      },
      (error) => {
        if (isQuotaExceededError(error)) markQuotaExceeded();
        else console.warn('Notifications listener:', error);
      }
    );
    return unsub;
  }, [authReady, user, branding.logoUrl, triggerRichPushAlert]);

  // Real-time listener on user_roles/{uid} & members/{uid} so role/suspension updates reflect instantly
  useEffect(() => {
    if (!user) {
      setAssignedRoleSlugs(['visitor']);
      return;
    }
    if (isQuotaExceededRecently()) return;
    const unsubRole = onSnapshot(
      doc(db, 'user_roles', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { roleSlugs?: string[] };
          if (Array.isArray(data.roleSlugs) && data.roleSlugs.length > 0) {
            setAssignedRoleSlugs(data.roleSlugs);
            return;
          }
        }
        setAssignedRoleSlugs([]);
      },
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    );
    const unsubMember = onSnapshot(
      doc(db, 'members', user.uid),
      (snap) => {
        if (snap.exists()) {
          const nextProfile = { id: snap.id, ...(snap.data() as Omit<MemberPublic, 'id'>) };
          setProfile(nextProfile);
          writeCache(`member_profile_${user.uid}`, nextProfile);
        }
      },
      (err) => {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    );
    return () => {
      unsubRole();
      unsubMember();
    };
  }, [user]);

  const loadUserProfile = useCallback(
    async (firebaseUser: User) => {
      const superAdminBootstrap =
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

      // Hydrate immediately from cache so UI stays responsive even during quota cooldown
      const cachedProfile = readCacheStale<MemberPublic>(`member_profile_${firebaseUser.uid}`);
      if (cachedProfile) {
        setProfile(cachedProfile);
      }
      if (superAdminBootstrap) {
        setAdminDocRole('super_admin');
      }

      if (isQuotaExceededRecently()) {
        if (!cachedProfile) {
          setProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'Umurundi Member',
            memberCode: `UAT-2027-${firebaseUser.uid.slice(0, 5).toUpperCase()}`,
            role: superAdminBootstrap ? 'super_admin' : 'member',
            roleSlugs: [superAdminBootstrap ? 'super_admin' : 'member'],
            status: 'active',
            department: superAdminBootstrap ? 'Administration' : 'Slam & Poetry',
            discipline: superAdminBootstrap ? 'Performing arts' : 'Slam',
            bio: '',
            photoUrl:
              firebaseUser.photoURL && firebaseUser.photoURL.startsWith('https://')
                ? firebaseUser.photoURL
                : BRAND_ASSETS.logo,
            isArtist: true,
            isFeatured: superAdminBootstrap,
            joinedDate: new Date().toISOString().slice(0, 10),
          });
        }
        return;
      }

      let docRole: string | null = superAdminBootstrap ? 'super_admin' : null;
      if (!docRole) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminSnap.exists()) {
            docRole = String(adminSnap.data().role || 'admin');
          }
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            return;
          }
          docRole = null;
        }
      }
      setAdminDocRole(docRole);

      const memberRef = doc(db, 'members', firebaseUser.uid);
      let memberSnap;
      try {
        memberSnap = await getDoc(memberRef);
      } catch (error) {
        if (isQuotaExceededError(error)) {
          markQuotaExceeded();
          return;
        }
        handleFirestoreError(error, OperationType.GET, `members/${firebaseUser.uid}`);
        return;
      }

      if (!memberSnap.exists()) {
        const safePhoto =
          firebaseUser.photoURL && firebaseUser.photoURL.startsWith('https://')
            ? firebaseUser.photoURL
            : BRAND_ASSETS.logo;
        const code = `UAT-2027-${firebaseUser.uid.slice(0, 5).toUpperCase()}`;
        const initialRole = superAdminBootstrap ? 'super_admin' : 'visitor';
        const newMember = {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || 'Umurundi Visitor',
          memberCode: code,
          role: initialRole,
          roleSlugs: [initialRole],
          status: superAdminBootstrap ? 'active' : 'pending',
          department: superAdminBootstrap ? 'Administration' : 'Slam & Poetry',
          discipline: superAdminBootstrap ? 'Performing arts' : 'Slam',
          bio: superAdminBootstrap
            ? 'Platform Super Administrator for UMURUNDI ART TEAM.'
            : 'Registered visitor awaiting membership approval.',
          photoUrl: safePhoto,
          isArtist: superAdminBootstrap,
          isFeatured: superAdminBootstrap,
          joinedDate: new Date().toISOString().slice(0, 10),
          lastLoginAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(memberRef, newMember);
          if (superAdminBootstrap) {
            await setDoc(doc(db, 'admins', firebaseUser.uid), {
              uid: firebaseUser.uid,
              role: 'super_admin',
              grantedBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
            });
            await setDoc(doc(db, 'user_roles', firebaseUser.uid), {
              uid: firebaseUser.uid,
              roleSlugs: ['super_admin'],
              assignedBy: firebaseUser.uid,
              assignedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await ensureDefaultRolesSeeded();
          }
          await setDoc(doc(db, 'members', firebaseUser.uid, 'private', 'contact'), {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            phone: '',
            address: 'Ngozi, Burundi',
            updatedAt: serverTimestamp(),
          });
          memberSnap = await getDoc(memberRef);
        } catch (error) {
          if (isQuotaExceededError(error)) {
            markQuotaExceeded();
            return;
          }
          handleFirestoreError(error, OperationType.WRITE, `members/${firebaseUser.uid}`);
          return;
        }
      } else {
        if (superAdminBootstrap) {
          void ensureDefaultRolesSeeded();
        }
        // Throttle lastLoginAt writes to once per 24h to preserve free-tier write quota
        const writeKey = `umurundi_last_login_write_${firebaseUser.uid}`;
        const lastWrite = Number(window.localStorage.getItem(writeKey) || 0);
        if (Date.now() - lastWrite > 24 * 60 * 60 * 1000) {
          window.localStorage.setItem(writeKey, String(Date.now()));
          void updateDoc(memberRef, {
            lastLoginAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      if (memberSnap.exists()) {
        const nextProfile = { id: memberSnap.id, ...(memberSnap.data() as Omit<MemberPublic, 'id'>) };
        setProfile(nextProfile);
        writeCache(`member_profile_${firebaseUser.uid}`, nextProfile);
      }

      try {
        const privSnap = await getDoc(doc(db, 'members', firebaseUser.uid, 'private', 'contact'));
        if (privSnap.exists()) setPrivateContact(privSnap.data() as MemberPrivate);
      } catch (err) {
        if (isQuotaExceededError(err)) markQuotaExceeded();
      }
    },
    [ensureDefaultRolesSeeded]
  );

  // Refresh roles & permissions only when recovering from offline (not on initial mount)
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current && authReady && !isQuotaExceededRecently()) {
      wasOfflineRef.current = false;
      void refreshRoles();
      if (user) void loadUserProfile(user);
    }
  }, [isOnline, authReady, user, refreshRoles, loadUserProfile]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          await loadUserProfile(fbUser);
        } catch (err) {
          if (isQuotaExceededError(err)) markQuotaExceeded();
          else console.error(err);
        }
      } else {
        setProfile(null);
        setPrivateContact(null);
        setAdminDocRole(null);
        setAssignedRoleSlugs(['visitor']);
        window.localStorage.removeItem(RBAC_UX_CACHE_KEY);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserProfile]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadUserProfile(user);
  }, [user, loadUserProfile]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      toast('Signed in successfully', 'success');
    } catch (error) {
      console.error(error);
      toast('Sign-in was cancelled or blocked. Please try again.', 'error');
    }
  }, [toast]);

  const signInEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setAuthModalOpen(false);
        toast('Welcome back!', 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sign in';
        toast(
          msg.includes('invalid-credential')
            ? 'Incorrect email or password.'
            : msg.includes('too-many-requests')
              ? 'Too many attempts. Please wait a moment.'
              : 'Unable to sign in. Please check your email and password.',
          'error'
        );
        return false;
      }
    },
    [toast]
  );

  const signUpEmail = useCallback(
    async (payload: {
      fullName: string;
      username: string;
      email: string;
      password: string;
      phone?: string;
      discipline?: string;
      bio?: string;
      photoUrl?: string;
    }): Promise<boolean> => {
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          payload.email.trim(),
          payload.password
        );
        const fbUser = cred.user;
        const cleanName = payload.fullName.trim().slice(0, 100);
        const cleanUsername = payload.username
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, '')
          .slice(0, 32);
        await updateProfile(fbUser, {
          displayName: cleanName,
        }).catch(() => {});
        await sendEmailVerification(fbUser).catch(() => {});

        const code = `UAT-2027-${fbUser.uid.slice(0, 5).toUpperCase()}`;
        await setDoc(doc(db, 'members', fbUser.uid), {
          uid: fbUser.uid,
          displayName: cleanName,
          username: cleanUsername,
          memberCode: code,
          role: 'visitor',
          roleSlugs: ['visitor'],
          status: 'pending',
          department: 'Slam & Poetry',
          discipline: payload.discipline || 'Slam',
          bio: (payload.bio || 'New community member awaiting membership approval.').slice(0, 600),
          photoUrl: payload.photoUrl || BRAND_ASSETS.logo,
          isArtist: true,
          isFeatured: false,
          joinedDate: new Date().toISOString().slice(0, 10),
          lastLoginAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        await setDoc(doc(db, 'members', fbUser.uid, 'private', 'contact'), {
          uid: fbUser.uid,
          email: payload.email.trim().slice(0, 160),
          phone: (payload.phone || '').trim().slice(0, 40),
          address: 'Ngozi, Burundi',
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        setAuthModalOpen(false);
        toast('Account created! Please verify your email to unlock full access.', 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        toast(
          msg.includes('email-already-in-use')
            ? 'This email is already registered. Try signing in.'
            : msg.includes('weak-password')
              ? 'Password should be at least 6 characters.'
              : 'Could not create account. Please check your details.',
          'error'
        );
        return false;
      }
    },
    [toast]
  );

  const resetPasswordEmail = useCallback(
    async (email: string): Promise<boolean> => {
      try {
        await sendPasswordResetEmail(auth, email.trim());
        toast('Password reset link sent to your email.', 'success');
        return true;
      } catch {
        toast('Could not send reset email. Check the address and try again.', 'error');
        return false;
      }
    },
    [toast]
  );

  const openComposer = useCallback((preset?: CreatePostPreset | null) => {
    setComposerPreset(preset || null);
    setComposerOpen(true);
  }, []);

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    setComposerPreset(null);
  }, []);

  const openAuthModal = useCallback((tab: 'signin' | 'register' | 'reset' = 'signin') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      window.localStorage.removeItem(RBAC_UX_CACHE_KEY);
      setActiveView('dashboard');
      setPublicPreviewMode(true);
      toast('Signed out', 'info');
    } catch (error) {
      console.error(error);
    }
  }, [toast]);

  const openLightbox = useCallback((url: string, title = '') => {
    setLightboxUrl(url);
    setLightboxTitle(title);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxUrl(null);
    setLightboxTitle('');
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        profile,
        privateContact,
        isAdmin,
        isSuperAdmin,
        isSuspended,
        roles,
        userRoles,
        effectivePermissions,
        can,
        canAny,
        canAll,
        hasRole,
        hasAnyRole,
        refreshRoles,
        getIdToken,
        branding,
        refreshBranding,
        notifications,
        unreadCount,
        pushPermission,
        pushEnabled,
        pushSoundEnabled,
        togglePushSound,
        activePushAlert,
        dismissPushAlert,
        enablePushNotifications,
        disablePushNotifications,
        sendTestPushNotification,
        theme,
        toggleTheme,
        language: i18n.language,
        changeLanguage,
        activeView,
        setActiveView,
        sidebarCollapsed,
        setSidebarCollapsed,
        isOnline,
        quotaLimited,
        clearQuotaLimited,
        drafts,
        saveOfflineDraft,
        removeOfflineDraft,
        removeDuplicateDrafts,
        clearAllDrafts,
        signInGoogle,
        signInEmail,
        signUpEmail,
        resetPasswordEmail,
        signOutUser,
        refreshProfile,
        toast,
        toasts,
        dismissToast,
        lightboxUrl,
        lightboxTitle,
        openLightbox,
        closeLightbox,
        publicPreviewMode,
        setPublicPreviewMode,
        composerOpen,
        composerPreset,
        openComposer,
        closeComposer,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
