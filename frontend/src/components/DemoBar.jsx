import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** Top of the demo gallery: says that it is only a demo and leads to registration. */
export default function DemoBar() {
  const { t } = useTranslation();
  return (
    <div className="sticky top-0 z-40 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 bg-surface-dark border-b border-white/10">
      <p className="text-[13px] sm:text-sm text-white/80 leading-snug">{t('demo.notice')}</p>
      <Link
        to="/register"
        className="shrink-0 px-4 py-2.5 rounded text-[13px] font-semibold text-white bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] hover:opacity-90 transition-opacity"
      >
        {t('demo.register')}
      </Link>
    </div>
  );
}
