import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import Button from '../primitives/Button';

/** Shows or hides a delivered collection on the photographer's public profile. */
function PortfolioSettings({ collectionId }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(null);
  const [isPublic, setIsPublic] = useState(false);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const apply = (portfolio) => {
    setSaved(portfolio);
    setIsPublic(portfolio.isPublic);
    setTitle(portfolio.title || '');
  };

  useEffect(() => {
    let cancelled = false;
    setSaved(null);
    api.get(`/collections/${collectionId}/portfolio`).then(({ data }) => {
      if (!cancelled && data?.portfolio) apply(data.portfolio);
    });
    return () => { cancelled = true; };
  }, [collectionId]);

  if (!saved) return null;

  const changed = isPublic !== saved.isPublic || title.trim() !== (saved.title || '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const { data, error } = await api.patch(`/collections/${collectionId}/portfolio`, { isPublic, title });
    setSaving(false);
    if (error || !data?.portfolio) {
      toast.error(t([`publicProfile.errors.${error}`, 'publicProfile.saveFailed']));
      return;
    }
    apply(data.portfolio);
    toast.success(t(data.portfolio.isPublic ? 'publicProfile.collectionShown' : 'publicProfile.collectionHidden'));
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white/[0.04] border border-white/10 rounded-lg px-5 py-4 mb-3">
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="w-4 h-4 accent-indigo-500" />
        <span className="text-sm font-semibold text-white">{t('publicProfile.portfolioToggle')}</span>
      </label>

      {isPublic && (
        <div className="mt-4">
          <p className="mb-4 rounded-lg px-4 py-3 bg-amber-500/10 border border-amber-500/20 text-sm text-amber-300">
            {t('publicProfile.consent')}
          </p>
          <label htmlFor="portfolio-title" className="block mb-1 text-sm font-semibold text-white/60">{t('publicProfile.publicTitle')}</label>
          <input
            id="portfolio-title"
            type="text"
            maxLength={120}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('publicProfile.publicTitlePlaceholder')}
            aria-describedby="portfolio-title-hint"
            className="w-full max-w-md py-2.5 px-4 text-sm text-white bg-white/[0.06] border-[1.5px] border-white/[0.12] focus:border-indigo-500/70 rounded-lg outline-none transition-colors placeholder:text-white/20"
          />
          <p id="portfolio-title-hint" className="text-xs text-white/50 mt-1">{t('publicProfile.publicTitleHint')}</p>
          {!saved.username && <p className="text-xs text-white/50 mt-3">{t('publicProfile.profileOff')}</p>}
        </div>
      )}

      {(changed || (saved.isPublic && saved.username)) && (
        <div className="mt-4 flex items-center gap-4">
          {changed && (
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? t('profile.saving') : t('profile.saveChanges')}
            </Button>
          )}
          {saved.isPublic && saved.username && (
            <a href={`/${saved.username}/${collectionId}`} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-400 hover:text-indigo-300">
              {t('publicProfile.view')}
            </a>
          )}
        </div>
      )}
    </form>
  );
}

export default PortfolioSettings;
