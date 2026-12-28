import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { toast } from 'sonner';
import { api } from '../../../lib/api';
import { photoUrl } from '../../../utils/photoUrl';
import { CoverFrames, FocusPicker } from './CoverPreview';
import { INPUT_CLASSES } from './formControls';

const BUTTON_CLASSES = 'min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white hover:bg-white/[0.08] transition-colors disabled:opacity-50';

/** Thumbnails of one collection's final photos to choose from. */
function PhotoChoices({ collectionId, selectedId, onSelect }) {
  const { t } = useTranslation();
  const [photos, setPhotos] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get(`/collections/${collectionId}/edited`).then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data?.editedPhotos) setFailed(true);
      else setPhotos(data.editedPhotos);
    });
    return () => { cancelled = true; };
  }, [collectionId]);

  if (!photos) return <p role="status" className="m-0 text-sm text-white/70">{failed ? t('publicProfile.loadFailed') : '…'}</p>;

  return (
    <ul className="list-none m-0 p-1 grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-[420px] overflow-y-auto">
      {photos.map((photo) => {
        const thumbnailUrl = photoUrl(photo.thumbnailPath || photo.storagePath);
        return (
          <li key={photo.id}>
            <button
              type="button"
              aria-pressed={photo.id === selectedId}
              aria-label={photo.filename}
              onClick={() => onSelect({ id: photo.id, collectionId, thumbnailUrl, focus: null })}
              className={clsx(
                'block w-full aspect-[3/2] p-0 rounded-lg overflow-hidden bg-white/[0.06] border-0 outline outline-2 outline-offset-1 focus-visible:outline-white',
                photo.id === selectedId ? 'outline-indigo-400' : 'outline-transparent hover:outline-white/40'
              )}
            >
              <img src={thumbnailUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Photo at the top of the public page: uploaded, chosen from a collection, or automatic.
 * Uploading takes effect at once; the other choices are part of the form.
 * @param {{id: string|null, collectionId: string|null, thumbnailUrl: string, focus: object|null}|null} value -
 *   null: chosen automatically; without an id: uploaded
 * @param {Array} collections - collections from the form; only the public ones can be used
 */
function CoverPicker({ value, collections, onChange, onUploaded }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [collectionId, setCollectionId] = useState(null);

  const available = collections.filter(({ isPublic }) => isPublic);
  const isUploaded = value !== null && value.id === null;
  const isUsable = isUploaded || (value !== null && available.some(({ id }) => id === value.collectionId));
  const shownUrl = isUsable ? value.thumbnailUrl : available[0]?.thumbnailUrl;
  const current = available.find(({ id }) => id === (collectionId ?? value?.collectionId)) || available[0];

  const status = () => {
    if (isUploaded) return 'coverUploaded';
    if (isUsable) return 'coverChosen';
    if (value) return 'coverHidden';
    return available.length > 0 ? 'coverAuto' : 'coverEmpty';
  };

  const upload = async (file) => {
    if (!file) return;
    const body = new FormData();
    body.append('cover', file);
    setUploading(true);
    const { data, error } = await api.post('/profile/cover', body);
    setUploading(false);
    if (error || !data?.cover) {
      toast.error(t([`publicProfile.errors.${error}`, 'publicProfile.saveFailed']));
      return;
    }
    setOpen(false);
    onUploaded(data.cover);
    toast.success(t('publicProfile.coverSaved'));
  };

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        {shownUrl && <CoverFrames url={shownUrl} focus={isUsable ? value.focus : null} />}
        <div className="min-w-0">
          <p className="m-0 mb-3 text-sm text-white/70">{t(`publicProfile.${status()}`)}</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className={BUTTON_CLASSES}>
              {t(uploading ? 'publicProfile.uploading' : 'publicProfile.coverUpload')}
            </button>
            {available.length > 0 && (
              <button type="button" aria-expanded={open} disabled={uploading} onClick={() => setOpen(!open)} className={BUTTON_CLASSES}>
                {t(open ? 'publicProfile.close' : 'publicProfile.coverChoose')}
              </button>
            )}
            {value && (
              <button type="button" disabled={uploading} onClick={() => onChange(null)} className={BUTTON_CLASSES}>
                {t('publicProfile.coverReset')}
              </button>
            )}
          </div>
        </div>
      </div>

      {open && current && (
        <div className="mt-5 space-y-4">
          {available.length > 1 && (
            <div className="max-w-sm">
              <label htmlFor="cover-collection" className="block mb-1 text-sm font-semibold text-white/70">
                {t('publicProfile.coverCollection')}
              </label>
              <select
                id="cover-collection"
                value={current.id}
                onChange={(e) => setCollectionId(e.target.value)}
                className={clsx(INPUT_CLASSES, '[&>option]:bg-surface-dark')}
              >
                {available.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
          )}
          <PhotoChoices key={current.id} collectionId={current.id} selectedId={value?.id} onSelect={onChange} />
        </div>
      )}

      {isUsable && value.thumbnailUrl && (
        <FocusPicker url={value.thumbnailUrl} focus={value.focus} onChange={(focus) => onChange({ ...value, focus })} />
      )}
    </>
  );
}

export default CoverPicker;
