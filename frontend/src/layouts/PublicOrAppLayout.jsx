import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ResponsiveLayout from './ResponsiveLayout';
import { languageAddress } from '../utils/languageAddress';

/**
 * For pages that everybody may read: inside the app menu when signed in,
 * and under a plain header for visitors.
 */
function PublicOrAppLayout() {
  const { t, i18n } = useTranslation();
  const home = languageAddress('/', i18n.language);
  const { isAuthenticated, loading } = useAuth();

  if (loading) return null;
  if (isAuthenticated) return <ResponsiveLayout />;

  return (
    <div className="min-h-screen bg-surface-darker font-['Outfit',sans-serif]">
      <header className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        <Link to={home} className="flex items-center gap-2.5 no-underline">
          <div className="w-8 h-8 rounded-lg bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] flex items-center justify-center shrink-0">
            <span className="text-white font-bold text-xs tracking-tight">PF</span>
          </div>
          <span className="font-semibold text-white text-base tracking-tight">PixelForge</span>
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="px-6 pt-8 pb-16">
        <Outlet />
        <div className="max-w-3xl mx-auto mt-10">
          <Link to={home} className="text-sm text-indigo-400 hover:text-indigo-300 no-underline transition-colors">
            &larr; {t('terms.backHome')}
          </Link>
        </div>
      </main>
    </div>
  );
}

export default PublicOrAppLayout;
