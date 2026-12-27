import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import PortfolioPhoto from './PortfolioPhoto';

const CONTAINER_SIZES = '(min-width: 1400px) 1340px, 100vw';
const LARGE_SIZES = '(min-width: 1400px) 890px, (min-width: 768px) 66vw, 100vw';
const HALF_SIZES = '(min-width: 1400px) 670px, 50vw';
const SMALL_SIZES = '(min-width: 1400px) 440px, (min-width: 768px) 33vw, 50vw';

/** A collection laid out like an open photo album: one large photo and two smaller ones. */
function AlbumSpread({ username, collection, photos, titleClassName }) {
  const { t } = useTranslation();
  const shown = photos.length >= 3 ? photos.slice(0, 3) : photos;
  const isSpread = shown.length === 3;
  const titleId = `album-${collection.id}`;

  return (
    <article>
      <Link
        to={`/${username}/${collection.id}`}
        aria-labelledby={titleId}
        className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        <div className={clsx('grid gap-1.5 sm:gap-2', shown.length > 1 && 'grid-cols-2', isSpread && 'md:grid-cols-3')}>
          {shown.map((photo, index) => {
            const isLarge = isSpread && index === 0;
            return (
              <div
                key={photo.id}
                className={clsx(
                  'relative overflow-hidden bg-viewer-raised aspect-[3/2]',
                  isLarge && 'col-span-2 md:row-span-2 md:aspect-auto'
                )}
              >
                <PortfolioPhoto
                  username={username}
                  collectionId={collection.id}
                  photo={photo}
                  sizes={isLarge ? LARGE_SIZES : isSpread ? SMALL_SIZES : shown.length === 2 ? HALF_SIZES : CONTAINER_SIZES}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h3 id={titleId} className={clsx('text-xl sm:text-2xl text-white break-words min-w-0', titleClassName)}>
            {collection.title}
          </h3>
          <span className="text-sm text-viewer-muted underline underline-offset-4 decoration-white/30 group-hover:text-white group-hover:decoration-white transition-colors">
            {t('publicProfile.photosLink', { count: collection.photoCount })}
          </span>
        </div>
      </Link>
    </article>
  );
}

export default AlbumSpread;
