import { useState } from 'react';
import clsx from 'clsx';
import { focusPosition } from '../../utils/coverFocus';
import { portfolioSrcSet } from '../../utils/photoUrl';

/**
 * A portfolio photo that fills its (positioned) parent. The blurred placeholder
 * stays underneath until the photo has loaded.
 */
function PortfolioPhoto({ username, collectionId, photo, sizes, alt = '', priority = false, focus, className }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      {photo.lqip && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center blur-lg scale-110"
          style={{ backgroundImage: `url(${photo.lqip})` }}
        />
      )}
      <img
        src={photo.thumbnailUrl || undefined}
        srcSet={portfolioSrcSet(username, collectionId, photo)}
        sizes={sizes}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        draggable={false}
        onLoad={() => setLoaded(true)}
        style={focusPosition(focus)}
        onContextMenu={(e) => e.preventDefault()}
        className={clsx(
          'absolute inset-0 w-full h-full object-cover motion-safe:transition duration-500',
          loaded ? 'opacity-100' : 'opacity-0',
          className
        )}
      />
    </>
  );
}

export default PortfolioPhoto;
