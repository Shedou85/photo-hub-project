import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { api } from '../../../lib/api';
import { photoUrl } from '../../../utils/photoUrl';
import { INPUT_CLASSES } from './formControls';

const BUTTON_CLASSES = 'min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white hover:bg-white/[0.08] transition-colors';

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
              onClick={() => onSelect({ id: photo.id, collectionId, thumbnailUrl })}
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
 * Photo at the top of the public page.
 * @param {{id: string, collectionId: string, thumbnailUrl: string}|null} value - null: chosen automatically
 * @param {Array} collections - collections from the form; only the public ones can be used
 */
function CoverPicker({ value, collections, onChange }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [chosenId, setChosenId] = useState(null);

  const available = collections.filter(({ isPublic }) => isPublic);
  const isUsable = value && available.some(({ id }) => id === value.collectionId);
  const current = available.find(({ id }) => id === (chosenId ?? value?.collectionId)) || available[0];

  if (available.length === 0) return <p className="m-0 text-sm text-white/70">{t('publicProfile.coverEmpty')}</p>;

  return (
    <>
      <div className="flex flex-wrap items-center gap-5">
        <div className="w-48 aspect-video shrink-0 rounded-lg overflow-hidden bg-white/[0.06] border border-white/15">
          <img
            src={(isUsable ? value : available[0]).thumbnailUrl || undefined}
            alt={t('publicProfile.cover')}
            className="w-full h-full object-cover object-[50%_30%]"
          />
        </div>
        <div className="min-w-0">
          <p className="m-0 mb-3 text-sm text-white/70">
            {t(isUsable ? 'publicProfile.coverChosen' : value ? 'publicProfile.coverHidden' : 'publicProfile.coverAuto')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={BUTTON_CLASSES}>
              {t(open ? 'publicProfile.close' : 'publicProfile.coverChoose')}
            </button>
            {value && (
              <button type="button" onClick={() => onChange(null)} className={BUTTON_CLASSES}>
                {t('publicProfile.coverReset')}
              </button>
            )}
          </div>
        </div>
      </div>

      {open && (
        <div className="mt-5 space-y-4">
          {available.length > 1 && (
            <div className="max-w-sm">
              <label htmlFor="cover-collection" className="block mb-1 text-sm font-semibold text-white/70">
                {t('publicProfile.coverCollection')}
              </label>
              <select
                id="cover-collection"
                value={current.id}
                onChange={(e) => setChosenId(e.target.value)}
                className={clsx(INPUT_CLASSES, '[&>option]:bg-surface-dark')}
              >
                {available.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
          )}
          <PhotoChoices key={current.id} collectionId={current.id} selectedId={value?.id} onSelect={onChange} />
        </div>
      )}
    </>
  );
}

export default CoverPicker;
