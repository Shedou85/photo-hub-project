import { useTranslation } from 'react-i18next';
import { formatPlainDate } from '../utils/plainDate';

/** Tells the client how long the link works. */
export default function LinkValidUntil({ date, className }) {
  const { t, i18n } = useTranslation();
  if (!date) return null;
  return <p className={className}>{t('linkExpiry.validUntil', { date: formatPlainDate(date, i18n.resolvedLanguage) })}</p>;
}
