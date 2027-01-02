import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Badge from './Badge';
import OptimizedImage from './OptimizedImage';

function CollectionCard({
  id,
  name,
  createdAt,
  photoCount,
  status,
  isPortfolioOnly = false,
  deleteAt,
  coverImageUrl,
  actions,
  mark = null // { isMarked, disabled, onToggle } while collections are being marked
}) {
  const { t } = useTranslation();

  return (
    <div className="group relative bg-white/[0.04] border border-white/10 rounded-[10px] overflow-hidden transition-all duration-300 hover:border-indigo-500/30 hover:-translate-y-[2px]">
      {mark && (
        <button
          onClick={mark.onToggle}
          disabled={mark.disabled}
          aria-pressed={mark.isMarked}
          aria-label={`${name}, ${t(`collections.status.${status}`)}`}
          className={`absolute inset-0 z-20 w-full border-none p-0 cursor-pointer disabled:cursor-not-allowed disabled:bg-black/60 rounded-[10px] outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white ${mark.isMarked ? 'bg-indigo-500/30 ring-4 ring-inset ring-indigo-500' : 'bg-transparent'}`}
        >
          {!mark.disabled && (
            <span className={`absolute top-3 left-3 w-7 h-7 rounded-md border-2 flex items-center justify-center shadow-md ${mark.isMarked ? 'bg-indigo-500 border-indigo-500' : 'bg-black/50 border-white/80'}`}>
              {mark.isMarked && (
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </span>
          )}
        </button>
      )}
      {/* Status badge - only show for non-DRAFT */}
      {status !== 'DRAFT' && (
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
          {status === 'ARCHIVED' && deleteAt && (
            <span className="bg-red-500/80 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded-full">
              {t('collection.deleteCountdownShort', {
                days: Math.max(0, Math.ceil((new Date(deleteAt) - Date.now()) / 86_400_000))
              })}
            </span>
          )}
          <span className="bg-black/60 backdrop-blur-sm rounded-full">
            <Badge status={status} showDot>
              {t(isPortfolioOnly && status !== 'ARCHIVED' ? 'collection.portfolioOnlyBadge' : `collections.status.${status}`)}
            </Badge>
          </span>
        </div>
      )}

      {/* Cover image area - clickable link */}
      <Link to={`/collection/${id}`} className="block" tabIndex={mark ? -1 : undefined} aria-hidden={mark ? true : undefined}>
        <div className="relative aspect-[3/2] overflow-hidden">
          {coverImageUrl ? (
            <OptimizedImage
              src={coverImageUrl}
              alt={name}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              containerClassName="w-full h-full"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] text-white text-5xl font-bold">
              {name.charAt(0).toUpperCase()}
            </div>
          )}

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

          {/* Content overlay */}
          <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
            <h3 className="text-base font-semibold truncate drop-shadow-md mb-1">
              {name}
            </h3>
            <div className="flex items-center gap-2 text-xs text-white/70 drop-shadow-md">
              <span>{t('collections.photosCount', { count: photoCount })}</span>
              <span>&middot;</span>
              <span>{new Date(createdAt).toLocaleDateString()}</span>
            </div>
          </div>
        </div>
      </Link>

      {/* Actions section */}
      {actions && !mark && (
        <div className="p-3 flex justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}

export default CollectionCard;
