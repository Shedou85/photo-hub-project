import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../lib/api';

const INPUT_CLASSES = 'w-full py-2.5 px-4 text-sm text-white bg-white/[0.06] border-[1.5px] border-white/[0.12] focus:border-indigo-500/70 focus:bg-white/[0.08] rounded-lg outline-none transition-colors duration-150 font-sans placeholder:text-white/20';

function toForm(profile) {
  return {
    isProfilePublic: profile.isProfilePublic,
    username: profile.username || profile.suggestedUsername || '',
    profileTagline: profile.profileTagline || '',
    specialties: profile.specialties || '',
    location: profile.location || '',
    websiteUrl: profile.websiteUrl || '',
    instagramUrl: profile.instagramUrl || '',
  };
}

function PublicProfileModal({ onClose }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(null);
  const [publishedAs, setPublishedAs] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const applyProfile = (profile) => {
    setForm(toForm(profile));
    setPublishedAs(profile.isProfilePublic ? profile.username : null);
  };

  useEffect(() => {
    let cancelled = false;
    api.get('/profile/public').then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data?.profile) setLoadFailed(true);
      else applyProfile(data.profile);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [saving, onClose]);

  const setField = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const { data, error } = await api.patch('/profile/public', form);
    setSaving(false);
    if (error || !data?.profile) {
      toast.error(t([`publicProfile.errors.${error}`, 'publicProfile.saveFailed']));
      return;
    }
    applyProfile(data.profile);
    toast.success(t('publicProfile.saved'));
  };

  const textField = (field, label, maxLength, extra = {}) => (
    <div className="mb-4">
      <label htmlFor={`public-${field}`} className="block mb-1 text-sm font-semibold text-white/60">{label}</label>
      <input
        id={`public-${field}`}
        type="text"
        maxLength={maxLength}
        value={form[field]}
        onChange={setField(field)}
        className={INPUT_CLASSES}
        {...extra}
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-title"
    >
      <div className="bg-surface-dark border border-white/10 rounded-[10px] shadow-xl w-full max-w-lg mx-4 px-6 py-5 max-h-[90vh] overflow-y-auto">
        <h3 id="public-profile-title" className="text-base font-semibold text-white mb-4">{t('publicProfile.cardTitle')}</h3>

        {!form ? (
          <>
            <p role="status" className="text-sm text-white/60 mb-4">
              {loadFailed ? t('publicProfile.loadFailed') : '…'}
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-white/10 text-white/60 hover:bg-white/[0.06] transition-colors">
                {t('common.cancel')}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <label className="flex items-start gap-3 mb-5 cursor-pointer">
              <input type="checkbox" checked={form.isProfilePublic} onChange={setField('isProfilePublic')} className="mt-0.5 w-4 h-4 accent-indigo-500" />
              <span>
                <span className="block text-sm font-semibold text-white">{t('publicProfile.enable')}</span>
                <span className="block text-xs text-white/50 mt-0.5">{t('publicProfile.enableHint')}</span>
              </span>
            </label>

            <div className="mb-4">
              <label htmlFor="public-username" className="block mb-1 text-sm font-semibold text-white/60">{t('publicProfile.address')}</label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-white/50 shrink-0">pixelforge.pro/</span>
                <input
                  id="public-username"
                  type="text"
                  maxLength={50}
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby="public-username-hint"
                  value={form.username}
                  onChange={setField('username')}
                  className={INPUT_CLASSES}
                />
              </div>
              <p id="public-username-hint" className="text-xs text-white/50 mt-1">{t('publicProfile.addressHint')}</p>
            </div>

            {textField('profileTagline', t('publicProfile.tagline'), 160, { placeholder: t('publicProfile.taglinePlaceholder') })}
            {textField('specialties', t('publicProfile.specialties'), 255, { placeholder: t('publicProfile.specialtiesPlaceholder') })}
            {textField('location', t('publicProfile.location'), 120)}
            {textField('websiteUrl', t('publicProfile.website'), 191, { placeholder: 'https://', inputMode: 'url' })}
            {textField('instagramUrl', 'Instagram', 191, { placeholder: 'https://instagram.com/', inputMode: 'url' })}

            <p className="text-xs text-white/50 mb-5">{t('publicProfile.nameHint')}</p>

            <div className="flex flex-wrap gap-3 items-center justify-end">
              {publishedAs && (
                <a href={`/${publishedAs}`} target="_blank" rel="noopener noreferrer" className="mr-auto text-sm text-indigo-400 hover:text-indigo-300">
                  {t('publicProfile.view')}
                </a>
              )}
              <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm rounded-lg border border-white/10 text-white/60 hover:bg-white/[0.06] transition-colors disabled:opacity-50">
                {t('publicProfile.close')}
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-lg font-medium text-white bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] hover:opacity-90 transition-opacity disabled:opacity-50">
                {saving ? t('profile.saving') : t('profile.saveChanges')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default PublicProfileModal;
