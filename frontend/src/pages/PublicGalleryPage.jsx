import { useCallback, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SEO from '../components/SEO';
import PublicPageStatus from '../components/PublicPageStatus';
import OptimizedImage from '../components/primitives/OptimizedImage';
import { usePublicData } from '../hooks/usePublicData';
import { useLightbox } from '../hooks/useLightbox';
import { useSwipe } from '../hooks/useSwipe';
import { portfolioPreviewUrl } from '../utils/photoUrl';

const NO_PHOTOS = [];
const CONTROL_CLASSES = 'absolute z-10 w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border border-white/20 text-white text-xl flex items-center justify-center transition-colors';

function PublicGalleryPage() {
  const { username, collectionId } = useParams();
  const { t } = useTranslation();
  const { state, data } = usePublicData(`/u/${encodeURIComponent(username)}/${encodeURIComponent(collectionId)}`);

  const photos = data?.collection?.photos ?? NO_PHOTOS;
  const previewUrl = useCallback(
    (index) => portfolioPreviewUrl(username, collectionId, photos[index].id),
    [username, collectionId, photos]
  );
  const { lightboxIndex, open, close, prev, next } = useLightbox(photos.length, previewUrl);
  const swipeHandlers = useSwipe({ onSwipeLeft: next, onSwipeRight: prev, onSwipeDown: close });
  const isOpen = lightboxIndex !== null;

  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (state !== 'ready') return <PublicPageStatus state={state} />;

  const { photographer, collection } = data;
  const name = photographer.name || photographer.username;
  const altText = (index) => t('publicProfile.photoAlt', { title: collection.title, number: index + 1 });

  return (
    <div className="min-h-screen bg-surface-darker font-sans">
      <SEO
        title={`${collection.title} – ${name}`}
        path={`/${photographer.username}/${collection.id}`}
        image={photos[0]?.thumbnailUrl || undefined}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <Link to={`/${photographer.username}`} className="text-sm text-white/60 hover:text-white transition-colors">
          ← {t('publicProfile.backToProfile')}
        </Link>
        <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-white break-words">{collection.title}</h1>
        <p className="mt-1 mb-8 text-white/50 text-sm">{name}</p>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {photos.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => open(index)}
              aria-label={t('publicProfile.openPhoto', { number: index + 1 })}
              className="rounded-lg overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
            >
              <OptimizedImage
                src={photo.thumbnailUrl || previewUrl(index)}
                alt={altText(index)}
                lqip={photo.lqip}
                containerClassName="aspect-square"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      </main>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={altText(lightboxIndex)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 sm:p-8 touch-none"
          onClick={close}
          {...swipeHandlers}
        >
          <img
            key={photos[lightboxIndex].id}
            src={previewUrl(lightboxIndex)}
            alt={altText(lightboxIndex)}
            className="max-w-full max-h-full object-contain select-none"
            onClick={(e) => e.stopPropagation()}
            draggable={false}
          />
          <button type="button" autoFocus onClick={close} aria-label={t('publicProfile.close')} className={`${CONTROL_CLASSES} top-4 right-4`}>
            ×
          </button>
          {photos.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); prev(); }} aria-label={t('publicProfile.previous')} className={`${CONTROL_CLASSES} left-3 top-1/2 -translate-y-1/2`}>
                ‹
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); next(); }} aria-label={t('publicProfile.next')} className={`${CONTROL_CLASSES} right-3 top-1/2 -translate-y-1/2`}>
                ›
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default PublicGalleryPage;
