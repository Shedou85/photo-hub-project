import { useTranslation } from 'react-i18next';
import NotFoundPage from '../pages/NotFoundPage';

/** Loading, missing and failed states shared by the public profile pages. */
function PublicPageStatus({ state }) {
  const { t } = useTranslation();

  if (state === 'notFound') return <NotFoundPage />;

  return (
    <div className="min-h-screen bg-surface-darker flex items-center justify-center px-4">
      {state === 'error' ? (
        <p role="alert" className="text-white/60">{t('publicProfile.loadFailed')}</p>
      ) : (
        <div className="w-10 h-10 border-2 border-white/20 border-t-indigo-500 rounded-full animate-spin" />
      )}
    </div>
  );
}

export default PublicPageStatus;
