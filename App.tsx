import { AuthForm } from './components/AuthForm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalLightbox, Modal, ToastContainer } from './components/Modal';
import { AppShell } from './components/Navigation';
import { PushAlertBanner } from './components/PushAlertBanner';
import { CreatePost } from './components/social/CreatePost';
import { AppProvider, useApp } from './context/AppContext';
import { AboutView } from './views/AboutView';
import { ActivitiesView } from './views/ActivitiesView';
import { AdminView } from './views/AdminView';
import { ArtistsView } from './views/ArtistsView';
import { CommunicationsView } from './views/CommunicationsView';
import { CommunityView } from './views/CommunityView';
import { DashboardView } from './views/DashboardView';
import { DepartmentsView } from './views/DepartmentsView';
import { FinancesView } from './views/FinancesView';
import { GalleryView } from './views/GalleryView';
import { MembersView } from './views/MembersView';
import { MessagesView } from './views/MessagesView';
import { OperationsView } from './views/OperationsView';
import { ProfileSettingsView } from './views/ProfileSettingsView';
import { ProjectsView } from './views/ProjectsView';
import { SupportView } from './views/SupportView';
import { UatAiView } from './views/UatAiView';

function MainRouter() {
  const {
    authReady,
    branding,
    activeView,
    composerOpen,
    composerPreset,
    closeComposer,
    authModalOpen,
    authModalTab,
    closeAuthModal,
  } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#080909] text-white gap-4">
        <img
          src={branding.logoUrl}
          alt={branding.orgName}
          className="w-16 h-16 rounded-xl object-cover border border-white/10"
        />
        <p className="font-display text-lg font-semibold tracking-tight">{branding.orgName}</p>
        <div className="w-32 h-1 bg-neutral-800 rounded-full overflow-hidden">
          <div className="h-full w-1/2 bg-[#C92335] animate-pulse rounded-full" />
        </div>
      </div>
    );
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'community':
        return <CommunityView />;
      case 'activities':
        return <ActivitiesView />;
      case 'communications':
        return <CommunicationsView />;
      case 'members':
        return <MembersView />;
      case 'artists':
        return <ArtistsView />;
      case 'departments':
        return <DepartmentsView />;
      case 'projects':
        return <ProjectsView initialMode="project" />;
      case 'music':
        return <ProjectsView initialMode="music" />;
      case 'gallery':
        return <GalleryView />;
      case 'finances':
        return <FinancesView />;
      case 'tasks':
        return <OperationsView section="tasks" />;
      case 'partners':
        return <OperationsView section="partners" />;
      case 'documents':
        return <OperationsView section="documents" />;
      case 'messages':
        return <MessagesView />;
      case 'ai':
        return <UatAiView />;
      case 'about':
        return <AboutView />;
      case 'support':
        return <SupportView />;
      case 'admin':
        return <AdminView />;
      case 'profile':
        return <ProfileSettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <AppShell>{renderView()}</AppShell>
      <CreatePost open={composerOpen} onClose={closeComposer} preset={composerPreset} />
      <Modal
        open={authModalOpen}
        onClose={closeAuthModal}
        title={branding.orgName}
        maxWidthClass="max-w-md"
      >
        <AuthForm initialTab={authModalTab} />
      </Modal>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainRouter />
        <PushAlertBanner />
        <GlobalLightbox />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}
