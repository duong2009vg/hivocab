// src/App.jsx
// Main Application with Centralized Auth, Dynamic Routing & Code Splitting
import React, { Suspense } from 'react';
import { lazyWithRetry as lazy } from './utils/lazyWithRetry.js';
import { AuthProvider, useAuth } from './providers/AuthProvider.jsx';
import { RouteProvider, useRoute, checkGuestEntered } from './router/RouteContext.jsx';
import { ModalProvider, useModal } from './context/ModalContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { LandingLangProvider } from './context/LandingLangContext.jsx';
import MainSidebar from './components/layout/MainSidebar.jsx';
import MobileBottomNav from './components/layout/MobileBottomNav.jsx';
import RouteLoadingFallback from './components/common/RouteLoadingFallback.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';

const DesktopCommandPalette = lazy(() => import('./components/layout/DesktopCommandPalette.jsx'));
const AdminProtectedRoute = lazy(() => import('./components/common/AdminProtectedRoute.jsx'));

// 100% Pure React Modals
const BugReportModal = lazy(() => import('./components/modals/BugReportModal.jsx'));
const SrsExplainerModal = lazy(() => import('./components/modals/SrsExplainerModal.jsx'));
const CreateTopicModal = lazy(() => import('./components/modals/CreateTopicModal.jsx'));
const AddWordModal = lazy(() => import('./components/modals/AddWordModal.jsx'));
const SaveWordToTopicModal = lazy(() => import('./components/modals/SaveWordToTopicModal.jsx'));
const BulkAddWordModal = lazy(() => import('./components/modals/BulkAddWordModal.jsx'));
const PricingModal = lazy(() => import('./components/modals/PricingModal.jsx'));
const ForgotPasswordModal = lazy(() => import('./components/modals/ForgotPasswordModal.jsx'));
const AuthErrorModal = lazy(() => import('./components/modals/AuthErrorModal.jsx'));
const FlashcardModeModal = lazy(() => import('./components/modals/FlashcardModeModal.jsx'));
const ReviewLauncherModal = lazy(() => import('./components/modals/ReviewLauncherModal.jsx'));
const RequireLoginModal = lazy(() => import('./components/modals/RequireLoginModal.jsx'));
const UpgradeNoticeToast = lazy(() => import('./components/common/UpgradeNoticeToast.jsx'));
const AppUpdateBanner = lazy(() => import('./components/common/AppUpdateBanner.jsx'));
const PromoGiftModal = lazy(() => import('./components/modals/PromoGiftModal.jsx'));
const VisualInspector = lazy(() => import('./components/common/VisualInspector.jsx'));
const PageLanding = lazy(() => import('./components/pages/PageLanding.jsx'));
const PageFeatures = lazy(() => import('./components/pages/PageFeatures.jsx'));
const PageReviews = lazy(() => import('./components/pages/PageReviews.jsx'));
const PageFaq = lazy(() => import('./components/pages/PageFaq.jsx'));
const PageSupport = lazy(() => import('./components/pages/PageSupport.jsx'));
const PageLogin = lazy(() => import('./components/pages/PageLogin.jsx'));
const PageDashboard = lazy(() => import('./components/pages/PageDashboard.jsx'));
const PageTopics = lazy(() => import('./components/pages/PageTopics.jsx'));
const PageLibrary = lazy(() => import('./components/pages/PageLibrary.jsx'));
const PageTopicDetail = lazy(() => import('./components/pages/PageTopicDetail.jsx'));
const PageLessonDetail = lazy(() => import('./components/pages/PageLessonDetail.jsx'));
const PageExercises = lazy(() => import('./components/pages/PageExercises.jsx'));
const PageThptRoom = lazy(() => import('./components/pages/PageThptRoom.jsx'));
const PageVocabulary = lazy(() => import('./components/pages/PageVocabulary.jsx'));
const PageDictionary = lazy(() => import('./components/pages/PageDictionary.jsx'));
const PageStudio = lazy(() => import('./components/pages/PageStudio.jsx'));
const PageArena = lazy(() => import('./components/pages/PageArena.jsx'));
const PageSettings = lazy(() => import('./components/pages/PageSettings.jsx'));
const PageProfile = lazy(() => import('./components/pages/PageProfile.jsx'));
const PageBilingualReading = lazy(() => import('./components/pages/PageBilingualReading.jsx'));
const PageLearning = lazy(() => import('./components/pages/PageLearning.jsx'));
const PageAdmin = lazy(() => import('./components/admin/PageAdmin.jsx'));

function AppRoutes() {
  const { currentRoute, isMainTab, isTopicDetail, navigateTo } = useRoute();
  const { user, loading, isAdmin } = useAuth();
  const { modals } = useModal();

  // Auto-redirect handling
  React.useEffect(() => {
    if (loading) return;

    if (user) {
      // Redirect temporarily hidden word-craft route back to home
      if (currentRoute === 'word-craft') {
        navigateTo('dashboard');
        return;
      }
      if (currentRoute === 'login') {
        navigateTo('dashboard');
      } else if (currentRoute === 'landing') {
        const rawHash = typeof window !== 'undefined' ? window.location.hash || '' : '';
        const rawSearch = typeof window !== 'undefined' ? window.location.search || '' : '';
        if (rawHash.includes('access_token=') || rawSearch.includes('code=')) {
          navigateTo('dashboard');
        }
      }
    } else {
      // Redirect temporarily hidden word-craft route back to landing
      const guestEntered = checkGuestEntered();
      if (currentRoute === 'word-craft') {
        navigateTo(guestEntered ? 'dashboard' : 'landing');
        return;
      }
      const isPublic = ['landing', 'features', 'reviews', 'faq', 'support', 'login'].includes(currentRoute) ||
        currentRoute.startsWith('d=') || currentRoute.startsWith('deck=');
      // Admin has its own authentication gate and must remain reachable even
      // before a normal guest has entered the study room.
      if (!guestEntered && !isPublic && currentRoute !== 'admin') {
        navigateTo('landing');
      }
    }
  }, [user, loading, currentRoute, navigateTo]);

  // Prefetch topics in background idle time so opening "Chủ đề" is always instantaneous
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const idlePrefetch = () => {
      import('./services/db.js').then(({ getTopics }) => {
        getTopics().catch(() => {});
      }).catch(() => {});
    };
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(idlePrefetch, { timeout: 2500 });
    } else {
      setTimeout(idlePrefetch, 800);
    }
  }, []);

  const [studioVideoFocused, setStudioVideoFocused] = React.useState(false);
  const [bilingualReadingFocused, setBilingualReadingFocused] = React.useState(false);

  React.useEffect(() => {
    if (currentRoute !== 'studio') {
      setStudioVideoFocused(false);
    }
    if (currentRoute !== 'bilingual-reading') {
      setBilingualReadingFocused(false);
    }
  }, [currentRoute]);

  const renderActivePage = () => {
    switch (currentRoute) {
      case 'landing':
        return <PageLanding />;
      case 'features':
        return <PageFeatures />;
      case 'reviews':
        return <PageReviews />;
      case 'faq':
        return <PageFaq />;
      case 'support':
        return <PageSupport />;
      case 'login':
        return <PageLogin />;
      case 'dashboard':
        return <PageDashboard />;
      case 'topics':
        return <PageTopics />;
      case 'library':
        return <PageLibrary />;
      case 'topic-detail':
        return <PageTopicDetail />;
      case 'lesson-detail':
        return <PageLessonDetail />;
      case 'exercises':
        return <PageExercises />;
      case 'thpt-room':
        return <PageThptRoom />;
      case 'vocabulary':
        return <PageVocabulary />;
      case 'studio':
        return <PageStudio onWorkspaceModeChange={setStudioVideoFocused} />;
      case 'arena':
        return <PageArena />;
      case 'dictionary':
        return <PageDictionary />;
      case 'settings':
        return <ProtectedRoute><PageSettings /></ProtectedRoute>;
      case 'profile':
        return <ProtectedRoute><PageProfile /></ProtectedRoute>;
      case 'bilingual-reading':
        return <PageBilingualReading onReadingModeChange={setBilingualReadingFocused} />;
      case 'word-craft':
        return user ? <PageDashboard /> : <PageLanding />;
      case 'learning':
        return <PageLearning />;
      case 'admin':
        return <AdminProtectedRoute><PageAdmin /></AdminProtectedRoute>;
      default:
        return <PageLanding />;
    }
  };

  const hideSidebarForStudio = currentRoute === 'studio' && studioVideoFocused;
  const hideSidebarForReading = currentRoute === 'bilingual-reading' && bilingualReadingFocused;
  const hideChromeForArena = currentRoute === 'arena';
  const hideChromeForWordCraft = currentRoute === 'word-craft';

  const shouldShowSidebar =
    (isMainTab || isTopicDetail) &&
    !hideSidebarForStudio &&
    !hideSidebarForReading &&
    !hideChromeForArena &&
    !hideChromeForWordCraft &&
    currentRoute !== 'landing' &&
    currentRoute !== 'learning' &&
    currentRoute !== 'thpt-room' &&
    currentRoute !== 'admin' &&
    currentRoute !== 'login';

  const shouldShowBottomNav =
    (isMainTab || isTopicDetail) &&
    !hideSidebarForStudio &&
    !hideSidebarForReading &&
    !hideChromeForArena &&
    !hideChromeForWordCraft &&
    currentRoute !== 'landing' &&
    currentRoute !== 'learning' &&
    currentRoute !== 'thpt-room' &&
    currentRoute !== 'admin';

  // Mark the underlying shell inert only when a custom non-<dialog> overlay is open
  // (native <dialog> modals opened via showModal() already make the background inert).
  const hasCustomOpenModal = Boolean(
    modals.bugReport?.open ||
    modals.saveWordToTopic?.open ||
    modals.bulkAdd?.open ||
    modals.pricingModal?.open
  );

  return (
    <div id="app-root" className="desktop-density-compact min-h-screen bg-background text-on-background font-sans antialiased">
      <div id="app-shell" inert={hasCustomOpenModal || undefined}>
        {/* Conditionally render Layout components only when needed */}
        {shouldShowSidebar && <MainSidebar />}
        {shouldShowSidebar && (
          <Suspense fallback={null}>
            <DesktopCommandPalette />
          </Suspense>
        )}
        {shouldShowBottomNav && <MobileBottomNav />}

        {/* Render active page inside ErrorBoundary and Suspense to prevent blank screen */}
        <ErrorBoundary resetKey={currentRoute}>
          <Suspense fallback={<RouteLoadingFallback />}>
            {renderActivePage()}
          </Suspense>
        </ErrorBoundary>
      </div>

      <Suspense fallback={null}>
        {modals.bugReport?.open && <BugReportModal />}
        {modals.srsExplainer?.open && <SrsExplainerModal />}
        {modals.createTopic?.open && <CreateTopicModal />}
        {modals.addWord?.open && <AddWordModal />}
        {modals.saveWordToTopic?.open && <SaveWordToTopicModal />}
        {modals.bulkAdd?.open && <BulkAddWordModal />}
        {modals.pricingModal?.open && <PricingModal />}
        {modals.forgotPassword?.open && <ForgotPasswordModal />}
        {modals.authError?.open && <AuthErrorModal />}
        {modals.flashcardMode?.open && <FlashcardModeModal />}
        {modals.reviewLauncher?.open && <ReviewLauncherModal />}
        {modals.requireLogin?.open && <RequireLoginModal />}
        {!['landing', 'features', 'reviews', 'faq', 'support', 'login', 'admin', 'word-craft'].includes(currentRoute) && (
          <>
            <PromoGiftModal />
            <UpgradeNoticeToast />
          </>
        )}
        <AppUpdateBanner />
        {isAdmin && <VisualInspector />}
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ModalProvider>
          <ToastProvider>
            <LandingLangProvider>
              <RouteProvider>
                <AppRoutes />
              </RouteProvider>
            </LandingLangProvider>
          </ToastProvider>
        </ModalProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
