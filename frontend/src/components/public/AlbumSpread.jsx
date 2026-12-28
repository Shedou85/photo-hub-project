import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import PortfolioPhoto from './PortfolioPhoto';

const FULL_SIZES = '(min-width: 1400px) 640px, (min-width: 768px) 46vw, 92vw';
const LARGE_SIZES = '(min-width: 1400px) 430px, (min-width: 768px) 31vw, 92vw';
const SMALL_SIZES = '(min-width: 1400px) 320px, (min-width: 768px) 23vw, 46vw';
const ROW_SIZES = '(min-width: 1400px) 430px, (min-width: 768px) 31vw, 92vw';

/**
 * A collection card laid out like an album page: one large photo and two smaller ones.
 * With `wide` the card spans the page: three photos stand in one even row, fewer take
 * the left half with the title beside them.
 */
function AlbumSpread({ username, collection, photos, wide = false, titleClassName }) {
  const { t } = useTranslation();
  const shown = photos.length >= 3 ? photos.slice(0, 3) : photos;
  const isSpread = shown.length === 3;
  const isRow = wide && isSpread;
  const isBeside = wide && !isSpread;
  const titleId = `album-${collection.id}`;

  return (
    <article className="h-full">
      <Link
        to={`/${username}/${collection.id}`}
        aria-labelledby={titleId}
        className={clsx('group block h-full p-3 sm:p-4 rounded-lg bg-white/[0.05] border border-white/10 hover:bg-white/[0.08] hover:border-white/20 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white', isBeside && 'md:grid md:grid-cols-2 md:gap-8')}
      >
        {/* Side by side, all cards keep the same photo area however many photos they have */}
        <div
          className={clsx(
            'grid gap-2 sm:gap-3',
            shown.length > 1 && 'grid-cols-2',
            isSpread && 'md:grid-cols-3',
            !isRow && 'md:aspect-[9/4]',
            !isRow && isSpread && 'md:grid-rows-2'
          )}
        >
          {shown.map((photo, index) => {
            const isLarge = isSpread && index === 0;
            return (
              <div
                key={photo.id}
                className={clsx(
                  'relative overflow-hidden rounded-sm border border-white/20 bg-viewer-raised aspect-[3/2]',
                  !isRow && 'md:aspect-auto',
                  isLarge && (isRow ? 'col-span-2 md:col-span-1' : 'col-span-2 md:row-span-2')
                )}
              >
                <PortfolioPhoto
                  username={username}
                  collectionId={collection.id}
                  photo={photo}
                  alt={t('publicProfile.photoAlt', { title: collection.title, number: index + 1 })}
                  sizes={isRow ? ROW_SIZES : isLarge ? LARGE_SIZES : shown.length > 1 ? SMALL_SIZES : FULL_SIZES}
                />
              </div>
            );
          })}
        </div>
        <div className={clsx('mt-4 px-1 pb-1 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1', isBeside && 'md:mt-0 md:pr-4 md:content-end')}>
          <h3 id={titleId} className={clsx('text-xl text-white break-words min-w-0', titleClassName)}>
            {collection.title}
          </h3>
          <span className="text-sm text-viewer-muted underline underline-offset-4 decoration-white/30 group-hover:text-white group-hover:decoration-white transition-colors">
            {collection.photoCount === 1
              ? t('publicProfile.photoLink')
              : t('publicProfile.photosLink', { count: collection.photoCount })}
          </span>
        </div>
      </Link>
    </article>
  );
}

export default AlbumSpread;
