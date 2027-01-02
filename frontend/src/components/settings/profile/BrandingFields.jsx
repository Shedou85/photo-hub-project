import { useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../../lib/api';
import { toast } from 'sonner';
import { displayFont } from '../../../utils/displayFont';
import { getAccentButtonStyle } from '../../../utils/brandingUtils';
import { DEFAULT_ACCENT_COLOR, DEFAULT_BRANDING } from '../../../utils/profileForm';

/**
 * Logo, typeface and accent color, used by the public profile and by client galleries.
 * The logo is saved at once; everything else is part of the form.
 */
function BrandingFields({ user, isPro, sampleText, value, onChange, onUserChange }) {
  const { t } = useTranslation();
  const { color, logoHeight, logoPosition, fontFamily } = value;
  const accentColor = color || DEFAULT_ACCENT_COLOR;
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoDragOver, setLogoDragOver] = useState(false);
  const logoInputRef = useRef(null);

  const set = (field) => (fieldValue) => onChange({ ...value, [field]: fieldValue });

  const handleLogoUpload = useCallback(async (file) => {
    if (!file) return;
    setLogoUploading(true);
    const formData = new FormData();
    formData.append('logo', file);

    const uploadPromise = api.post('/profile/branding/logo', formData)
      .then(({ data, error }) => {
        if (error) throw new Error(error);
        if (data?.user) onUserChange(data.user);
      })
      .finally(() => setLogoUploading(false));

    toast.promise(uploadPromise, {
      loading: t('profile.branding.uploadLogo'),
      success: t('profile.branding.logoUploaded'),
      error: (err) => `${t('profile.branding.logoUploadFailed')}: ${err.message}`,
    });
  }, [onUserChange, t]);

  const handleLogoDrop = useCallback((e) => {
    e.preventDefault();
    setLogoDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleLogoUpload(file);
  }, [handleLogoUpload]);

  const handleLogoDelete = useCallback(async () => {
    const deletePromise = api.delete('/profile/branding/logo')
      .then(({ data, error }) => {
        if (error) throw new Error(error);
        if (data?.user) onUserChange(data.user);
      });

    toast.promise(deletePromise, {
      loading: t('profile.branding.removeLogo'),
      success: t('profile.branding.logoDeleted'),
      error: (err) => `${t('profile.branding.logoDeleteFailed')}: ${err.message}`,
    });
  }, [onUserChange, t]);

  const fontOptions = [
    { id: 'sans', name: t('profile.branding.fontModern') },
    { id: 'serif-display', name: t('profile.branding.fontClassic') },
    { id: 'mono', name: t('profile.branding.fontMinimal') },
  ];

  return (
    <>
        {isPro ? (
          <div className="space-y-6">
            {/* Logo Section */}
            <div>
              <p className="m-0 mb-2 text-sm font-semibold text-white/60">
                {t('profile.branding.logo')}
              </p>
              
              {user.brandingLogoUrl ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="relative w-[120px] h-[60px] bg-white/[0.06] border border-white/[0.12] rounded-lg flex items-center justify-center overflow-hidden">
                      <img
                        src={`${import.meta.env.VITE_MEDIA_BASE_URL}/${user.brandingLogoUrl}`}
                        alt="Brand logo"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleLogoDelete}
                      className="py-1.5 px-3 text-xs font-semibold rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors"
                    >
                      {t('profile.branding.removeLogo')}
                    </button>
                  </div>

                  {/* Logo Customization Controls */}
                  <div className="grid grid-cols-2 gap-4 bg-white/[0.03] p-4 rounded-xl border border-white/[0.06]">
                    <div>
                      <label htmlFor="branding-logo-height" className="block text-[11px] uppercase tracking-wider font-bold text-white/60 mb-2">
                        {t('profile.branding.logoHeight', { height: logoHeight })}
                      </label>
                      <input
                        id="branding-logo-height"
                        type="range"
                        min="24"
                        max="120"
                        value={logoHeight}
                        onChange={(e) => set('logoHeight')(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      />
                    </div>
                    <div>
                      <p id="branding-logo-position" className="m-0 text-[11px] uppercase tracking-wider font-bold text-white/60 mb-2">
                        {t('profile.branding.logoPosition')}
                      </p>
                      <div role="group" aria-labelledby="branding-logo-position" className="flex bg-white/10 p-1 rounded-lg">
                        {[
                          { id: 'left', label: t('profile.branding.logoPositionLeft') },
                          { id: 'center', label: t('profile.branding.logoPositionCenter') },
                          { id: 'right', label: t('profile.branding.logoPositionRight') },
                        ].map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={logoPosition === id}
                            onClick={() => set('logoPosition')(id)}
                            className={`flex-1 py-1 text-[10px] font-bold rounded transition-all ${
                              logoPosition === id
                                ? 'bg-indigo-500 text-white shadow-lg'
                                : 'text-white/60 hover:text-white/60'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-[13px] text-white/60 mb-3">{t('profile.branding.logoDesc')}</p>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={t('profile.branding.uploadLogo')}
                    onKeyDown={(e) => e.key === 'Enter' && logoInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setLogoDragOver(true); }}
                    onDragLeave={() => setLogoDragOver(false)}
                    onDrop={handleLogoDrop}
                    onClick={() => logoInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                      logoDragOver
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-white/[0.15] bg-white/[0.02] hover:border-white/[0.25] hover:bg-white/[0.04]'
                    }`}
                  >
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                    />
                    <svg className="w-8 h-8 mx-auto mb-2 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="text-sm text-white/50 font-medium">
                      {logoDragOver ? t('profile.branding.dropLogo') : t('profile.branding.dragOrClick')}
                    </p>
                    <p className="text-xs text-white/60 mt-1">{t('profile.branding.logoFormats')}</p>
                    {logoUploading && (
                      <div className="mt-2 w-6 h-6 mx-auto border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Typography Section */}
            <div>
              <p id="branding-typography" className="m-0 mb-2 text-sm font-semibold text-white/60">
                {t('profile.branding.typography')}
              </p>
              <div role="group" aria-labelledby="branding-typography" className="grid sm:grid-cols-3 gap-2">
                {fontOptions.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={fontFamily === font.id}
                    onClick={() => set('fontFamily')(font.id)}
                    className={`min-w-0 py-5 px-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${
                      fontFamily === font.id
                        ? 'border-indigo-500 bg-indigo-500/10 text-white'
                        : 'border-white/[0.08] bg-white/[0.02] text-white/60 hover:border-white/20 hover:text-white/60'
                    }`}
                  >
                    <span className={`max-w-full truncate text-2xl leading-tight ${displayFont(font.id)}`}>{sampleText || 'Aa'}</span>
                    <span className="text-xs font-medium">{font.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Accent color picker */}
            <div>
              <p className="m-0 mb-2 text-sm font-semibold text-white/60">
                {t('profile.branding.accentColor')}
              </p>
              <div className="flex items-center gap-3 mb-4">
                <input
                  type="color"
                  value={accentColor.slice(0, 7)}
                  aria-label={t('profile.branding.accentColor')}
                  onChange={(e) => set('color')(e.target.value)}
                  className="w-10 h-10 rounded-lg border border-white/[0.12] bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={color || ''}
                  aria-label={t('profile.branding.accentColor')}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^#[0-9a-fA-F]{0,8}$/.test(val)) set('color')(val || null);
                  }}
                  className="w-28 py-2 px-3 text-sm text-white bg-white/[0.06] border-[1.5px] border-white/[0.12] focus:border-indigo-500/70 focus:bg-white/[0.08] rounded-lg outline-none transition-colors font-mono placeholder:text-white/20"
                  placeholder="#6366f1"
                />
              </div>

              {/* Live preview */}
              <div className="mb-4">
                <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">{t('profile.branding.preview')}</p>
                <div className="bg-slate-950 border border-white/[0.08] rounded-xl overflow-hidden">
                  <div className={`p-4 flex flex-col gap-3 ${
                    logoPosition === 'left' ? 'items-start' : logoPosition === 'right' ? 'items-end' : 'items-center'
                  }`}>
                    {user.brandingLogoUrl && (
                      <img
                        src={`${import.meta.env.VITE_MEDIA_BASE_URL}/${user.brandingLogoUrl}`}
                        alt="Preview"
                        style={{ height: `${logoHeight * 0.6}px` }} // Scaled for preview
                        className="object-contain opacity-80"
                      />
                    )}
                    <div className={`text-xs text-white/60 font-medium ${
                      fontFamily === 'serif-display' ? 'font-serif-display' : fontFamily === 'mono' ? 'font-mono' : 'font-sans'
                    }`}>
                      Gallery Name
                    </div>
                    <button
                      type="button"
                      className="py-1.5 px-4 text-[10px] font-bold rounded-lg text-white transition-all"
                      style={getAccentButtonStyle(accentColor)}
                    >
                      Submit Selections
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onChange(DEFAULT_BRANDING)}
                className="min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white hover:bg-white/[0.08] transition-colors"
              >
                {t('profile.branding.resetColor')}
              </button>
            </div>
          </div>
        ) : (
          /* STANDARD: Blurred teaser */
          <div className="relative overflow-hidden rounded-xl bg-white/[0.02] border border-white/[0.08]">
            <div className="blur-[6px] select-none pointer-events-none p-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-[100px] h-[50px] bg-white/[0.06] border border-white/[0.12] rounded-lg" />
                <div className="h-8 w-24 bg-white/[0.06] rounded-lg" />
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-500/20" />
                <div className="h-4 w-20 bg-white/[0.06] rounded" />
              </div>
              <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
                <div className="flex flex-col items-center gap-2">
                  <div className="h-3 w-24 bg-white/[0.06] rounded" />
                  <div className="h-8 w-32 bg-indigo-500/20 rounded-lg" />
                </div>
              </div>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
              <svg className="w-8 h-8 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
              </svg>
              <p className="text-sm text-white/50 text-center px-4">
                {t('profile.branding.proRequired')}
              </p>
              <Link
                to="/payments"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] text-white shadow-[0_4px_16px_rgba(99,102,241,0.35)] hover:shadow-[0_4px_24px_rgba(99,102,241,0.5)] transition-shadow"
              >
                {t('profile.branding.upgrade')}
              </Link>
            </div>
          </div>
        )}
    </>
  );
}

export default BrandingFields;
