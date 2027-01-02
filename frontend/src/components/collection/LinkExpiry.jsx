import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { formatPlainDate, plainDateIn } from '../../utils/plainDate';
import Button from '../primitives/Button';

const QUICK_DAYS = [7, 14, 30];

/** Toolbar button that shows the last day of the client link, or offers to set one. */
export function LinkExpiryButton({ date, onClick }) {
  const { t, i18n } = useTranslation();
  const isExpired = date && date < plainDateIn(0);
  const label = date
    ? t(isExpired ? 'linkExpiry.expiredOn' : 'linkExpiry.validUntil', { date: formatPlainDate(date, i18n.resolvedLanguage) })
    : t('linkExpiry.title');

  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 text-xs transition-colors bg-transparent border-none cursor-pointer ${
        isExpired ? 'text-red-400 font-medium' : date ? 'text-indigo-400 font-medium' : 'text-white/50 hover:text-indigo-400'
      }`}
    >
      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      {label}
    </button>
  );
}

/** Card for choosing the last day of the client link. */
export function LinkExpiryForm({ collection, onSaved, onClose }) {
  const { t } = useTranslation();
  const today = plainDateIn(0);
  const [date, setDate] = useState(collection.expiresOn >= today ? collection.expiresOn : plainDateIn(14));
  const [saving, setSaving] = useState(false);

  const save = async (expiresOn) => {
    setSaving(true);
    const { data, error } = await api.patch(`/collections/${collection.id}`, { expiresOn });
    setSaving(false);
    if (error) {
      toast.error(t(error === 'EXPIRY_DATE_INVALID' ? 'linkExpiry.dateInvalid' : 'linkExpiry.saveError'));
      return;
    }
    toast.success(t(expiresOn ? 'linkExpiry.saved' : 'linkExpiry.removed'));
    onSaved(data.collection);
  };

  const reminderText = !collection.emailNotifications ? 'linkExpiry.reminderOff'
    : collection.clientEmail ? 'linkExpiry.reminderOn' : 'linkExpiry.reminderPhotographerOnly';

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); save(date); }}
      className="bg-white/[0.04] border border-white/10 rounded-[10px] px-6 py-5 mb-5"
    >
      <h3 className="text-sm font-bold text-white/70 mb-1">{t('linkExpiry.title')}</h3>
      <p className="text-xs text-white/60 mt-0 mb-3">{t('linkExpiry.description')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label={t('linkExpiry.lastDay')}
          value={date}
          min={today}
          max="2100-12-31"
          required
          onChange={(e) => setDate(e.target.value)}
          style={{ colorScheme: 'dark' }}
          className="px-3 py-2 bg-white/[0.06] border border-white/[0.12] rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500/70 focus:bg-white/[0.08]"
        />
        {QUICK_DAYS.map((days) => (
          <button
            key={days}
            type="button"
            aria-pressed={date === plainDateIn(days)}
            onClick={() => setDate(plainDateIn(days))}
            className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer border border-white/[0.12] bg-transparent text-white/60 hover:bg-white/[0.06] aria-pressed:border-indigo-400 aria-pressed:bg-indigo-500/15 aria-pressed:text-white transition-colors"
          >
            {t('linkExpiry.days', { count: days })}
          </button>
        ))}
      </div>
      {collection.status !== 'DOWNLOADED' && (
        <p className="text-xs text-white/60 mt-3 mb-0">{t(reminderText)}</p>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <Button variant="primary" type="submit" disabled={!date || saving}>{t('linkExpiry.save')}</Button>
        {collection.expiresOn && (
          <Button variant="secondary" type="button" onClick={() => save(null)} disabled={saving}>{t('linkExpiry.remove')}</Button>
        )}
        <Button variant="secondary" type="button" onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}
