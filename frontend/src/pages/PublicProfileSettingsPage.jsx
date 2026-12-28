import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import PageHeader from '../components/PageHeader';
import SEO from '../components/SEO';
import BrandingFields from '../components/settings/profile/BrandingFields';
import CoverPicker from '../components/settings/profile/CoverPicker';
import { FormSection, INPUT_CLASSES, Switch, TextField } from '../components/settings/profile/formControls';
import LanguagePicker from '../components/settings/profile/LanguagePicker';
import PortfolioPicker from '../components/settings/profile/PortfolioPicker';
import PortraitField from '../components/settings/profile/PortraitField';
import SessionTypesEditor from '../components/settings/profile/SessionTypesEditor';
import { isSame, toBrandingForm, toProfileForm } from '../utils/profileForm';

const PAGE_ICON = (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.5 3.75 5.5 3.75 9S14.5 18.5 12 21c-2.5-2.5-3.75-5.5-3.75-9S9.5 5.5 12 3Z" />
  </svg>
);

/** Everything visitors see on the photographer's public page, edited in one place. */
function PublicProfileSettingsPage() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const isPro = user?.plan === 'PRO';

  // `form` is on the screen, `saved` is what the server has
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [portraitUrl, setPortraitUrl] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get('/profile/public').then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data?.profile) {
        setLoadFailed(true);
        return;
      }
      const loaded = {
        profile: toProfileForm(data.profile),
        branding: toBrandingForm(user),
        collections: data.collections,
      };
      setForm(loaded);
      setSaved(loaded);
      setPortraitUrl(data.profile.portraitUrl);
    });
    return () => { cancelled = true; };
    // Only once: `user` changes on every save and must not reset the form
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLoaded = form !== null;
  const isDirty = isLoaded && !isSame(form, saved);

  // Links such as /public-profile#works, once there is something to scroll to
  useEffect(() => {
    if (isLoaded && window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, [isLoaded]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (e) => e.preventDefault();
    // Links inside the app do not trigger beforeunload
    const confirmLink = (e) => {
      const link = e.target.closest?.('a[href]');
      if (link && link.target !== '_blank' && !window.confirm(t('publicProfile.leaveConfirm'))) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', confirmLink, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', confirmLink, true);
    };
  }, [isDirty, t]);

  const setPart = useCallback((part, value) => setForm((current) => ({ ...current, [part]: value })), []);
  const setField = (field) => (value) =>
    setForm((current) => ({ ...current, profile: { ...current.profile, [field]: value } }));

  // An uploaded cover is already on the server
  const handleCoverUploaded = (cover) => {
    setField('cover')(cover);
    setSaved((current) => ({ ...current, profile: { ...current.profile, cover } }));
  };

  // Each part that was saved is marked as saved, also when a later one fails
  const saveAll = async () => {
    let currentUser = user;

    if (!isSame(form.profile, saved.profile)) {
      const { cover, ...fields } = form.profile;
      const { data, error } = await api.patch('/profile/public', {
        ...fields,
        // Sent only when changed, so that another open tab cannot undo a newer cover
        ...(!isSame(cover, saved.profile.cover) && {
          coverPhotoId: cover?.id ?? null,
          coverUpload: cover !== null && cover.id === null,
          coverFocus: cover?.focus ?? null,
        }),
      });
      if (error || !data?.profile) return error || 'saveFailed';
      const profile = toProfileForm(data.profile);
      setPart('profile', profile);
      setSaved((current) => ({ ...current, profile }));
      currentUser = { ...user, name: data.profile.name, bio: data.profile.bio };
      login(currentUser);
    }

    if (isPro && !isSame(form.branding, saved.branding)) {
      const { color, ...settings } = form.branding;
      if (color && !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return 'COLOR_INVALID';
      const { data, error } = await api.patch('/profile/me', {
        brandingColor: color,
        brandingSettings: { ...currentUser.brandingSettings, ...settings },
      });
      if (error || !data?.user) return error || 'saveFailed';
      setSaved((current) => ({ ...current, branding: form.branding }));
      login(data.user);
    }

    for (const collection of form.collections) {
      const before = saved.collections.find(({ id }) => id === collection.id);
      if (isSame(collection, before)) continue;
      const { data, error } = await api.patch(`/collections/${collection.id}/portfolio`, {
        isPublic: collection.isPublic,
        title: collection.title,
      });
      if (error || !data?.portfolio) return error || 'saveFailed';
      const replace = (list) => list.map((item) =>
        item.id === collection.id ? { ...item, title: data.portfolio.title || '' } : item);
      setForm((current) => ({ ...current, collections: replace(current.collections) }));
      setSaved((current) => ({
        ...current,
        collections: current.collections.map((item) =>
          item.id === collection.id ? { ...collection, title: data.portfolio.title || '' } : item),
      }));
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const error = await saveAll();
    setSaving(false);
    if (error) toast.error(t([`publicProfile.errors.${error}`, 'publicProfile.saveFailed']));
    else toast.success(t('publicProfile.saved'));
  };

  const textField = (field, maxLength, props = {}) => (
    <TextField
      id={`public-${field}`}
      label={t(`publicProfile.${field}`)}
      maxLength={maxLength}
      value={form.profile[field]}
      onChange={setField(field)}
      {...props}
    />
  );

  const hasContacts = ['contactEmail', 'contactPhone', 'facebookUrl', 'instagramUrl', 'websiteUrl']
    .some((field) => form?.profile[field].trim());
  const publishedAs = saved?.profile.isProfilePublic ? saved.profile.username : null;

  return (
    <div className="font-sans max-w-4xl mx-auto">
      <SEO title={t('publicProfile.pageTitle')} path="/public-profile" noindex />
      <PageHeader
        icon={PAGE_ICON}
        title={t('publicProfile.pageTitle')}
        subtitle={t('publicProfile.pageSubtitle')}
        actions={publishedAs && (
          <a
            href={`/${publishedAs}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white no-underline hover:bg-white/[0.08] transition-colors"
          >
            {t('publicProfile.view')}
          </a>
        )}
      />

      {!form ? (
        <p role="status" className="text-sm text-white/70">{loadFailed ? t('publicProfile.loadFailed') : '…'}</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <FormSection id="address" title={t('publicProfile.sectionAddress')}>
            <Switch checked={form.profile.isProfilePublic} onChange={setField('isProfilePublic')}>
              {t('publicProfile.enable')}
            </Switch>
            <p className="m-0 mb-5 text-xs text-white/60">{t('publicProfile.enableHint')}</p>
            <label htmlFor="public-username" className="block mb-1 text-sm font-semibold text-white/70">{t('publicProfile.address')}</label>
            <div className="flex items-center gap-2 max-w-md">
              <span className="text-sm text-white/70 shrink-0">pixelforge.pro/</span>
              <input
                id="public-username"
                type="text"
                maxLength={50}
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="public-username-hint"
                value={form.profile.username}
                onChange={(e) => setField('username')(e.target.value)}
                className={INPUT_CLASSES}
              />
            </div>
            <p id="public-username-hint" className="m-0 mt-1 text-xs text-white/60">{t('publicProfile.addressHint')}</p>
          </FormSection>

          <FormSection id="about" title={t('publicProfile.about')}>
            <div className="space-y-5">
              <PortraitField url={portraitUrl} onChange={setPortraitUrl} />
              <div className="grid gap-5 sm:grid-cols-2">
                {textField('name', 100, { required: true, hint: t('publicProfile.nameHint') })}
                {textField('location', 120)}
              </div>
              {textField('profileTagline', 160, { placeholder: t('publicProfile.taglinePlaceholder') })}
              {textField('bio', 1000, { multiline: true, rows: 5, placeholder: t('profile.bioPlaceholder') })}
              <LanguagePicker value={form.profile.languages} onChange={setField('languages')} />
            </div>
          </FormSection>

          <FormSection id="sessions" title={t('publicProfile.sessions')} hint={t('publicProfile.sessionsHint')}>
            <SessionTypesEditor value={form.profile.sessionTypes} onChange={setField('sessionTypes')} />
          </FormSection>

          <FormSection id="contacts" title={t('publicProfile.contacts')} hint={t('publicProfile.contactsHint')}>
            <Switch checked={form.profile.inquiriesEnabled} onChange={setField('inquiriesEnabled')}>
              {t('publicProfile.inquiries')}
            </Switch>
            <p className="m-0 mb-5 text-xs text-white/60">{t('publicProfile.inquiriesHint', { email: user?.email })}</p>
            {!hasContacts && !form.profile.inquiriesEnabled && (
              <p className="m-0 mb-5 rounded-lg px-4 py-3 bg-amber-500/10 border border-amber-500/20 text-sm text-amber-200">
                {t('publicProfile.noContacts')}
              </p>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              {textField('contactEmail', 191, { type: 'email' })}
              {textField('contactPhone', 30, { type: 'tel', placeholder: '+370 600 00000' })}
              {textField('facebookUrl', 500, { autoCapitalize: 'none', spellCheck: false, placeholder: 'facebook.com/' })}
              {textField('instagramUrl', 500, { autoCapitalize: 'none', spellCheck: false, placeholder: '@' })}
              {textField('websiteUrl', 191, { autoCapitalize: 'none', spellCheck: false, inputMode: 'url' })}
            </div>
          </FormSection>

          <FormSection id="works" title={t('publicProfile.portfolio')} hint={t('publicProfile.worksHint')}>
            <PortfolioPicker value={form.collections} onChange={(value) => setPart('collections', value)} />
          </FormSection>

          <FormSection id="cover" title={t('publicProfile.cover')} hint={t('publicProfile.coverHint')}>
            <CoverPicker
              value={form.profile.cover}
              collections={form.collections}
              onChange={setField('cover')}
              onUploaded={handleCoverUploaded}
            />
          </FormSection>

          <FormSection id="look" title={t('publicProfile.look')} hint={t('publicProfile.lookHint')}>
            <BrandingFields
              user={user}
              isPro={isPro}
              sampleText={form.profile.name}
              value={form.branding}
              onChange={(value) => setPart('branding', value)}
              onUserChange={login}
            />
          </FormSection>

          {isDirty && (
            <div
              role="status"
              className="sticky z-40 bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4 flex items-center justify-between gap-4 rounded-lg px-5 py-3 bg-surface-dark border border-white/20 shadow-xl"
            >
              <span className="text-sm text-white/80">{t('publicProfile.unsaved')}</span>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-6 text-sm font-semibold rounded-lg text-white bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {saving ? t('profile.saving') : t('profile.saveChanges')}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}

export default PublicProfileSettingsPage;
