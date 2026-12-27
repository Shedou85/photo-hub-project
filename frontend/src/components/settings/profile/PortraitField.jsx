import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../../lib/api';

/** The photographer's own photo. Uploading and removing take effect at once. */
function PortraitField({ url, onChange }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const send = async (request) => {
    setBusy(true);
    const { data, error } = await request();
    setBusy(false);
    if (error || !data) {
      toast.error(t([`publicProfile.errors.${error}`, 'publicProfile.saveFailed']));
      return;
    }
    onChange(data.portraitUrl);
    toast.success(t(data.portraitUrl ? 'publicProfile.portraitSaved' : 'publicProfile.portraitRemoved'));
  };

  const upload = (file) => {
    if (!file) return;
    const body = new FormData();
    body.append('portrait', file);
    send(() => api.post('/profile/portrait', body));
  };

  return (
    <div className="flex items-center gap-5">
      <div className="w-24 h-32 shrink-0 rounded-lg overflow-hidden bg-white/[0.06] border border-white/15 flex items-center justify-center text-white/30">
        {url ? (
          <img src={url} alt={t('publicProfile.portrait')} className="w-full h-full object-cover" />
        ) : (
          <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        )}
      </div>
      <div className="min-w-0">
        <p className="m-0 text-sm font-semibold text-white/70">{t('publicProfile.portrait')}</p>
        <p className="m-0 mt-1 mb-3 text-xs text-white/60">{t('publicProfile.portraitHint')}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white hover:bg-white/[0.08] transition-colors disabled:opacity-50"
          >
            {t(busy ? 'publicProfile.uploading' : url ? 'publicProfile.portraitReplace' : 'publicProfile.portraitUpload')}
          </button>
          {url && (
            <button
              type="button"
              disabled={busy}
              onClick={() => send(() => api.delete('/profile/portrait'))}
              className="min-h-[44px] px-3 text-sm rounded-lg text-red-300 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              {t('publicProfile.remove')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default PortraitField;
