import { useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import SEO from '../components/SEO';
import LanguageSwitcher from '../components/LanguageSwitcher';
import PhotoViewer from '../components/public/PhotoViewer';
import PortfolioPhoto from '../components/public/PortfolioPhoto';
import PublicFooter from '../components/public/PublicFooter';
import PublicPageStatus from '../components/public/PublicPageStatus';
import { usePublicData } from '../hooks/usePublicData';
import { useLightbox } from '../hooks/useLightbox';
import useMediaQuery from '../hooks/useMediaQuery';
import { displayFont } from '../utils/displayFont';
import { buildPhotoRows, lqipRatio } from '../utils/photoRows';
import { portfolioPreviewUrl } from '../utils/photoUrl';

const NO_PHOTOS = [];

function PublicGalleryPage() {
  const { username, collectionId } = useParams();
  const { t } = useTranslation();
  const { state, data } = usePublicData(`/u/${encodeURIComponent(username)}/${encodeURIComponent(collectionId)}`);
  const isWide = useMediaQuery('(min-width: 1024px)');
  const isMedium = useMediaQuery('(min-width: 640px)');

  const photos = data?.collection?.photos ?? NO_PHOTOS;
  const rowRatio = isWide ? 3.4 : isMedium ? 2.6 : 1.5;
  const rows = useMemo(
    () => buildPhotoRows(photos.map((photo) => lqipRatio(photo.lqip)), rowRatio),
    [photos, rowRatio]
  );
  const previewUrl = useCallback(
    (index) => photos[index].previewUrl || portfolioPreviewUrl(username, collectionId, photos[index].id),
    [username, collectionId, photos]
  );
  const { lightboxIndex, open, close, prev, next } = useLightbox(photos.length, previewUrl);

  if (state !== 'ready') return <PublicPageStatus state={state} />;

  const { photographer, collection } = data;
  const name = photographer.name || photographer.username;
  const headingFont = displayFont(photographer.fontFamily);
  const altText = (index) => t('publicProfile.photoAlt', { title: collection.title, number: index + 1 });

  return (
    <div className="min-h-screen bg-viewer font-sans text-white">
      <SEO
        title={`${collection.title} – ${name}`}
        path={`/${photographer.username}/${collection.id}`}
        image={photos.length > 0 ? portfolioPreviewUrl(photographer.username, collection.id, photos[0].id) : undefined}
      />

      <main className="max-w-[1400px] mx-auto px-4 sm:px-8">
        <div className="flex items-center justify-between gap-6 pt-5 sm:pt-7">
          <Link
            to={`/${photographer.username}`}
            className="inline-flex items-center gap-2 min-h-[44px] min-w-0 text-white/90 hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            <span className="truncate">{name}</span>
          </Link>
          <LanguageSwitcher />
        </div>

        <h1 className={clsx('mt-12 sm:mt-20 text-[clamp(2.25rem,6vw,4.5rem)] leading-[1.02] break-words [text-wrap:balance]', headingFont)}>
          {collection.title}
        </h1>
        <p className="mt-3 mb-8 sm:mb-12 text-viewer-muted">{t('publicProfile.photoCount', { count: photos.length })}</p>

        <div className="space-y-1.5 sm:space-y-2">
          {rows.map((row) => {
            const rowSum = row.reduce((sum, item) => sum + item.ratio, 0);
            return (
              // The width limit keeps a lone portrait photo from outgrowing the screen
              <div key={row[0].index} className="flex gap-1.5 sm:gap-2" style={{ maxWidth: `${rowSum * 85}svh` }}>
                {row.map(({ index, ratio }) => (
                  <button
                    key={photos[index].id}
                    type="button"
                    onClick={() => open(index)}
                    aria-label={t('publicProfile.openPhoto', { number: index + 1 })}
                    className="relative min-w-0 overflow-hidden bg-viewer-raised cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    style={{ flex: `${ratio / rowSum} 1 0%`, aspectRatio: ratio }}
                  >
                    <PortfolioPhoto
                      username={photographer.username}
                      collectionId={collection.id}
                      photo={photos[index]}
                      alt={altText(index)}
                      sizes={`(min-width: 1400px) ${Math.round((1340 * ratio) / rowSum)}px, ${Math.round((100 * ratio) / rowSum)}vw`}
                    />
                  </button>
                ))}
              </div>
            );
          })}
        </div>

        <Link
          to={`/${photographer.username}`}
          className="mt-14 inline-flex items-center min-h-[48px] px-6 rounded-sm border border-white/40 font-medium hover:bg-white hover:text-black transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {t('publicProfile.backToProfile')}
        </Link>
      </main>

      <PublicFooter />

      {lightboxIndex !== null && (
        <PhotoViewer
          photo={photos[lightboxIndex]}
          src={previewUrl(lightboxIndex)}
          alt={altText(lightboxIndex)}
          index={lightboxIndex}
          total={photos.length}
          onClose={close}
          onPrev={prev}
          onNext={next}
        />
      )}
    </div>
  );
}

export default PublicGalleryPage;
