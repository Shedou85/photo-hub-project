import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

function PublicFooter() {
  const { t } = useTranslation();
  return (
    <footer className="max-w-[1400px] mx-auto px-4 sm:px-8 pb-8 pt-16">
      <Link to="/" className="inline-flex items-center min-h-[44px] text-sm text-viewer-muted hover:text-white transition-colors">
        {t('publicProfile.poweredBy')}
      </Link>
    </footer>
  );
}

export default PublicFooter;
