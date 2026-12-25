import { useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  FolderKanban,
  Handshake,
  Heart,
  Home,
  Images,
  Info,
  Layers,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  Mic2,
  Moon,
  MoreHorizontal,
  Music,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import type { AppView } from '../lib/types';
import { GlobalSearchModal } from './GlobalSearchModal';
import { MediaImage } from './MediaImage';
import { NotificationDrawer } from './NotificationDrawer';
import { PWAInstallButton } from './PWAInstallButton';

interface NavEntry {
  id: AppView;
  labelKey: string;
  icon: typeof Home;
  section: 'core' | 'org' | 'media' | 'admin';
  requiredAnyPerm?: string[];
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: Home, section: 'core' },
  { id: 'community', labelKey: 'nav.community', icon: Compass, section: 'core' },
  { id: 'activities', labelKey: 'nav.activities', icon: CalendarDays, section: 'core' },
  { id: 'communications', labelKey: 'nav.communications', icon: Megaphone, section: 'core' },
  { id: 'ai', labelKey: 'nav.ai', icon: Sparkles, section: 'core' },
  { id: 'support', labelKey: 'nav.support', icon: Heart, section: 'core' },
  { id: 'messages', labelKey: 'nav.messages', icon: MessageSquare, section: 'core', requiredAnyPerm: ['messages.internal'] },
  { id: 'members', labelKey: 'nav.members', icon: Users, section: 'org' },
  { id: 'artists', labelKey: 'nav.artists', icon: Mic2, section: 'org' },
  { id: 'departments', labelKey: 'nav.departments', icon: Layers, section: 'org' },
  { id: 'projects', labelKey: 'nav.projects', icon: FolderKanban, section: 'org', requiredAnyPerm: ['messages.internal', 'activities.create', 'artists.update'] },
  { id: 'tasks', labelKey: 'nav.tasks', icon: CheckSquare, section: 'org', requiredAnyPerm: ['messages.internal', 'tasks.manage'] },
  { id: 'music', labelKey: 'nav.music', icon: Music, section: 'media' },
  { id: 'gallery', labelKey: 'nav.gallery', icon: Images, section: 'media' },
  { id: 'documents', labelKey: 'nav.documents', icon: FileText, section: 'media', requiredAnyPerm: ['documents.read'] },
  { id: 'partners', labelKey: 'nav.partners', icon: Handshake, section: 'media' },
  { id: 'finances', labelKey: 'nav.finances', icon: Wallet, section: 'admin', requiredAnyPerm: ['finances.read'] },
  { id: 'about', labelKey: 'nav.about', icon: Info, section: 'media' },
  { id: 'admin', labelKey: 'nav.admin', icon: ShieldCheck, section: 'admin', requiredAnyPerm: ['users.read', 'roles.manage', 'audit.read', 'settings.manage', 'posts.moderate'] },
  { id: 'profile', labelKey: 'nav.profile', icon: UserCircle, section: 'core' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const {
    user,
    profile,
    isAdmin,
    isSuperAdmin,
    isSuspended,
    userRoles,
    can,
    canAny,
    branding,
    notifications,
    unreadCount,
    theme,
    toggleTheme,
    language,
    changeLanguage,
    activeView,
    setActiveView,
    sidebarCollapsed,
    setSidebarCollapsed,
    signOutUser,
    openComposer,
    openAuthModal,
    isOnline,
    quotaLimited,
    clearQuotaLimited,
  } = useApp();

  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.requiredAnyPerm) return true;
    if (isSuperAdmin) return true;
    return canAny(item.requiredAnyPerm);
  });
  const currentItem = NAV_ITEMS.find((n) => n.id === activeView);

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    setMoreSheetOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const mobileOpenCreate = () => {
    if (!user) {
      openAuthModal('register');
      return;
    }
    openComposer();
  };

  return (
    <div className="min-h-screen flex bg-[#F6F6F5] dark:bg-[#080909] text-[#111213] dark:text-[#F5F5F5] print:bg-white print:text-black overflow-x-clip">
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed top-0 left-0 bottom-0 z-40 border-r border-neutral-200 dark:border-[#222427] bg-white dark:bg-[#0D0E0F] transition-all duration-200 print:hidden ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[258px]'
        }`}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b border-neutral-200 dark:border-[#222427] shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-3 min-w-0 text-left"
          >
            <img
              src={branding.logoUrl}
              alt={branding.orgName}
              className="w-9 h-9 rounded-lg object-cover shrink-0 border border-neutral-200 dark:border-neutral-800"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="block font-display text-sm font-bold tracking-tight text-neutral-900 dark:text-white truncate">
                  {branding.orgName.replace(' ART TEAM', '')}
                </span>
                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {branding.tagline}
                </span>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                title={sidebarCollapsed ? t(item.labelKey) : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#C92335] text-white'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] hover:text-neutral-900 dark:hover:text-white'
                } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{t(item.labelKey)}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-neutral-200 dark:border-[#222427] space-y-2 shrink-0">
          {!sidebarCollapsed && (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1 bg-neutral-100 dark:bg-[#17191C] rounded-md p-0.5">
                {(['en', 'fr', 'rn'] as const).map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => changeLanguage(lng)}
                    className={`px-2 py-1 text-[11px] font-medium rounded uppercase transition-colors ${
                      language === lng
                        ? 'bg-white dark:bg-[#2A2D32] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {lng}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          )}

          {user ? (
            <div className={`flex items-center gap-2.5 px-2 py-1.5 ${sidebarCollapsed ? 'justify-center' : ''}`}>
              <MediaImage
                src={profile?.photoUrl || branding.logoUrl}
                alt={profile?.displayName || 'User'}
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-neutral-300 dark:border-neutral-700"
              />
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate text-neutral-900 dark:text-white">
                    {profile?.displayName || user.displayName}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate capitalize">
                    {isSuspended
                      ? 'Suspended'
                      : isSuperAdmin
                        ? 'Super Administrator'
                        : isAdmin
                          ? 'Administrator'
                          : (userRoles[0] || 'visitor').replace(/_/g, ' ')}
                  </p>
                </div>
              )}
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  title={t('nav.signOut')}
                  aria-label={t('nav.signOut')}
                  className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-500 hover:text-[#C92335] hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white transition-colors ${
                sidebarCollapsed ? 'px-0' : ''
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>{t('nav.signIn')}</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 print:pl-0 ${
          sidebarCollapsed ? 'lg:pl-[74px]' : 'lg:pl-[258px]'
        }`}
      >
        {/* Top Context Header with Search, Notifications & Install CTA */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 border-b border-neutral-200 dark:border-[#222427] bg-white/95 dark:bg-[#080909]/95 backdrop-blur-md print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img
              src={branding.logoUrl}
              alt={branding.orgName}
              className="lg:hidden w-8 h-8 rounded-md object-cover shrink-0 border border-neutral-200 dark:border-neutral-800"
            />
            <span className="font-display text-sm sm:text-base lg:text-lg font-semibold tracking-tight text-neutral-900 dark:text-white truncate whitespace-nowrap">
              {currentItem ? t(currentItem.labelKey) : t('brand.app')}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {!isOnline && (
              <span className="hidden sm:inline text-xs font-medium text-amber-600 dark:text-amber-400 mr-1 whitespace-nowrap">
                {t('common.offline')}
              </span>
            )}
            <span className="hidden min-[390px]:inline-flex">
              <PWAInstallButton compact />
            </span>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t('search.title')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={t('notifications.title')}
                className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 font-mono text-[10px] font-semibold leading-none bg-[#C92335] text-white rounded-full px-1 py-0.5 tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              aria-label={t('nav.more')}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {!user ? (
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white transition-colors whitespace-nowrap shrink-0"
              >
                {t('nav.signIn')}
              </button>
            ) : can('posts.create') ? (
              <button
                type="button"
                onClick={() => openComposer()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#C92335] hover:bg-[#B51F2C] text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('home.newPost')}
              </button>
            ) : null}
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 px-3 sm:px-4 py-4 sm:py-5 lg:px-8 lg:py-7 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto min-w-0 print:p-0 print:max-w-none">
          {quotaLimited && (
            <div className="mb-4 p-3.5 sm:p-4 rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              <span>
                {language === 'fr'
                  ? 'Le quota quotidien gratuit de la base de données est temporairement atteint. Les données en cache restent visibles ; réessayez après la réinitialisation.'
                  : language === 'rn'
                    ? 'Ingano y’ububiko bwa buri musi yaheze. Amakuru abitswe araguma aboneka; subira ugerageze hanyuma.'
                    : 'The free daily database quota has been reached. Cached data remains available — please retry after quota resets.'}
              </span>
              <button
                type="button"
                onClick={clearQuotaLimited}
                className="self-start sm:self-center px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/50 hover:bg-amber-500/15 shrink-0"
              >
                {language === 'fr' ? 'Fermer' : 'Dismiss'}
              </button>
            </div>
          )}
          {isSuspended && (
            <div className="mb-5 p-4 rounded-xl border border-[#C92335]/50 bg-[#C92335]/10 text-sm text-[#C92335] dark:text-[#F06C7A]">
              Your account is currently suspended. Protected actions and internal modules are disabled. Contact administration for review.
            </div>
          )}
          <div key={activeView} className="animate-view-enter min-w-0">
            {children}
          </div>
        </main>

        {/* Quiet Footer (Desktop) */}
        <footer className="hidden lg:flex items-center justify-between px-8 py-4 border-t border-neutral-200 dark:border-[#1E2023] text-xs text-neutral-500 dark:text-neutral-400 print:hidden">
          <span>{branding.orgName} · {t('brand.philosophy')}</span>
          <span>{t('brand.credit')}</span>
        </footer>
      </div>

      {/* Fixed Mobile Bottom Navigation: Home, Explore, Create (+), Notifications, Profile */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t border-neutral-200 dark:border-[#222427] bg-white/95 dark:bg-[#0D0E0F]/95 backdrop-blur-md grid grid-cols-5 items-center print:hidden"
      >
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeView === 'dashboard' ? 'text-[#C92335]' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium leading-none">Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigate('community')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeView === 'community' ? 'text-[#C92335]' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span className="text-[10px] font-medium leading-none">Explore</span>
        </button>

        <button
          type="button"
          onClick={mobileOpenCreate}
          aria-label="Create post"
          className="flex flex-col items-center justify-center"
        >
          <span className="w-10 h-10 rounded-full bg-[#C92335] text-white flex items-center justify-center shadow-sm">
            <Plus className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              openAuthModal('signin');
              return;
            }
            setNotifOpen(true);
          }}
          className="relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-neutral-500 dark:text-neutral-400"
        >
          <span className="relative">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-2 font-mono text-[9px] font-bold leading-none bg-[#C92335] text-white rounded-full px-1 py-0.5 tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </span>
          <span className="text-[10px] font-medium leading-none">Alerts</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigate('profile')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeView === 'profile' ? 'text-[#C92335]' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          <UserCircle className="w-5 h-5" />
          <span className="text-[10px] font-medium leading-none">Profile</span>
        </button>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85dvh] bg-white dark:bg-[#121314] border-t border-neutral-200 dark:border-neutral-800 rounded-t-3xl p-4 sm:p-5 pb-safe overflow-y-auto animate-view-enter"
          >
            <div className="w-10 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold">{branding.orgName}</h3>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-neutral-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 mb-5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`min-h-[68px] flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center transition-colors ${
                      active
                        ? 'bg-[#C92335] border-[#C92335] text-white'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="text-[11px] font-medium leading-tight line-clamp-1">
                      {t(item.labelKey)}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-1">
                {(['en', 'fr', 'rn'] as const).map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => changeLanguage(lng)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md uppercase ${
                      language === lng
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
                        : 'text-neutral-500 bg-neutral-100 dark:bg-neutral-800'
                    }`}
                  >
                    {lng}
                  </button>
                ))}
              </div>
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#C92335]"
                >
                  <LogOut className="w-4 h-4" />
                  {t('nav.signOut')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    openAuthModal('signin');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#168447]"
                >
                  <LogIn className="w-4 h-4" />
                  {t('nav.signIn')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} notifications={notifications} />
    </div>
  );
}
