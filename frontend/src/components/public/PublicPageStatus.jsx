import { useTranslation } from 'react-i18next';
import NotFoundPage from '../../pages/NotFoundPage';

/** Loading, missing and failed states shared by the public profile pages. */
function PublicPageStatus({ state }) {
  const { t } = useTranslation();

  if (state === 'notFound') return <NotFoundPage />;

  if (state === 'error') {
    return (
      <div className="min-h-screen bg-viewer flex flex-col items-center justify-center gap-5 px-4 text-center">
        <p role="alert" className="text-viewer-muted">{t('publicProfile.loadFailed')}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[44px] px-5 rounded-sm bg-white text-black font-medium hover:bg-white/85 transition-colors"
        >
          {t('publicProfile.retry')}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-viewer" aria-busy="true">
      <div className="h-[70svh] bg-viewer-raised motion-safe:animate-pulse" />
    </div>
  );
}

export default PublicPageStatus;
