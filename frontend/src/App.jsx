import React, { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'sonner';
import { useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import ResponsiveLayout from './layouts/ResponsiveLayout';
import PublicOrAppLayout from './layouts/PublicOrAppLayout';
import CookieConsentBanner from './components/CookieConsentBanner';
import ErrorBoundary from './components/ErrorBoundary';
import SessionExpiredModal from './components/SessionExpiredModal';
import { useSaveLanguage } from './hooks/useSaveLanguage';
import { allAddresses, parseLanguageAddress } from './utils/languageAddress';
import { initGA, trackPageView } from './lib/analytics';
import { initMetaPixel } from './lib/metaPixel';

// Each page is its own chunk, so visitors only download the page they open
const loadHomePage = () => import('./pages/HomePage');
const HomePage = lazy(loadHomePage);
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const SharePage = lazy(() => import('./pages/SharePage'));
const DeliveryPage = lazy(() => import('./pages/DeliveryPage'));
const CollectionsListPage = lazy(() => import('./pages/CollectionsListPage'));
const CollectionDetailsPage = lazy(() => import('./pages/CollectionDetailsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const PublicProfileSettingsPage = lazy(() => import('./pages/PublicProfileSettingsPage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PublicProfilePage = lazy(() => import('./pages/PublicProfilePage'));
const PublicGalleryPage = lazy(() => import('./pages/PublicGalleryPage'));

// Landing visitors: fetch the page while the session check is still running
if (parseLanguageAddress(window.location.pathname)?.page === '/') loadHomePage().catch(() => {});

const TRANSLATED_ADDRESSES = ['/', '/faq'].flatMap((page) =>
  allAddresses(page).filter((path) => path !== page).map((path) => ({ page, path }))
);

function PageLoader() {
  return (
    <div className="min-h-screen bg-surface-darker flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 border-2 border-white/20 border-t-indigo-500 rounded-full animate-spin" />
        <span className="text-sm text-white/40 tracking-wide">PixelForge</span>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  // Choosing another language is not a move to another page
  const page = parseLanguageAddress(pathname)?.page ?? pathname;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  return null;
}

/** Signed-in users who open a /lt or /ru link keep the language of their account. */
function BackToAccountLanguage({ to }) {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  useEffect(() => {
    if (user.locale) i18n.changeLanguage(user.locale);
    navigate(to, { replace: true });
  }, [user, i18n, navigate, to]);
  return null;
}

function App() {
  const { isAuthenticated, loading } = useAuth();
  const { i18n } = useTranslation();

  useSaveLanguage();

  // Sync <html lang> with i18n language
  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // Fire GA + Meta Pixel on repeat visits (user already consented)
  useEffect(() => {
    try {
      if (localStorage.getItem('cookieConsent') === 'accepted') {
        initGA();
        initMetaPixel();
      }
    } catch { /* storage unavailable */ }
  }, []);

  const location = useLocation();

  // The first address is read in i18n.js; this follows links and the back button
  useEffect(() => {
    const language = parseLanguageAddress(location.pathname)?.language;
    if (language && language !== i18n.language) i18n.changeLanguage(language);
    // Not on every language change: the switcher changes the language first and the address after it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Track SPA page views after GA is ready
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  if (loading) return <PageLoader />;

  return (
    <>
    <Toaster position="bottom-right" richColors />
    <SessionExpiredModal />
    <CookieConsentBanner />
    <ErrorBoundary>
    <ScrollToTop />
    <Suspense fallback={<PageLoader />}>
    <Routes>
      {TRANSLATED_ADDRESSES.map(({ page, path }) => isAuthenticated && (
        <Route key={path} path={path} element={<BackToAccountLanguage to={page === '/' ? '/collections' : page} />} />
      ))}
      {allAddresses('/').map((path) => (
        <Route key={path} path={path} element={isAuthenticated ? <Navigate to="/collections" replace /> : <HomePage />} />
      ))}
      <Route path="/login" element={isAuthenticated ? <Navigate to="/collections" replace /> : <LoginPage />} />
      <Route path="/register" element={isAuthenticated ? <Navigate to="/collections" replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/share/:shareId" element={<SharePage />} />
      <Route path="/deliver/:deliveryToken" element={<DeliveryPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsPage />} />

      <Route element={<PublicOrAppLayout />}>
        {allAddresses('/faq').map((path) => <Route key={path} path={path} element={<FaqPage />} />)}
      </Route>

      <Route element={<ProtectedRoute><ResponsiveLayout /></ProtectedRoute>}>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/public-profile" element={<PublicProfileSettingsPage />} />
        <Route path="/collections" element={<CollectionsListPage />} />
        <Route path="/collection/:id" element={<CollectionDetailsPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
      </Route>

      <Route path="/admin" element={<AdminRoute><ResponsiveLayout /></AdminRoute>}>
        <Route index element={<AdminPage />} />
      </Route>
      {/* Photographer profiles; every fixed path above wins over these */}
      <Route path="/:username" element={<PublicProfilePage />} />
      <Route path="/:username/:collectionId" element={<PublicGalleryPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
    </ErrorBoundary>
    </>
  );
}

export default App;
