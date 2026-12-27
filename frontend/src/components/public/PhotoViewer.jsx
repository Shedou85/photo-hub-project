import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSwipe } from '../../hooks/useSwipe';
import { lqipRatio } from '../../utils/photoRows';

const BUTTON_CLASSES = 'w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/25 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

function Icon({ path }) {
  return (
    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/** Full-screen photo viewer. Mount it to open; the native dialog keeps focus inside. */
function PhotoViewer({ photo, src, alt, index, total, onClose, onPrev, onNext }) {
  const { t } = useTranslation();
  const dialogRef = useRef(null);
  const swipeHandlers = useSwipe({ onSwipeLeft: onNext, onSwipeRight: onPrev, onSwipeDown: onClose });

  // Layout effect: the dialog must close while still in the page, or focus does not return to the photo
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = '';
    };
  }, []);

  const ratio = lqipRatio(photo.lqip);

  return (
    <dialog
      ref={dialogRef}
      aria-label={alt}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 w-screen h-[100dvh] max-w-none max-h-none p-0 bg-black text-white touch-none"
      {...swipeHandlers}
    >
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3">
          <span aria-live="polite" className="text-sm text-white/80 tabular-nums">
            {t('publicProfile.counter', { current: index + 1, total })}
          </span>
          <button type="button" autoFocus onClick={onClose} aria-label={t('publicProfile.close')} className={BUTTON_CLASSES}>
            <Icon path="M6 6l12 12M18 6L6 18" />
          </button>
        </div>

        {/* A click beside the photo closes the viewer */}
        <div
          className="flex-1 min-h-0 flex items-center justify-center sm:px-24"
          style={{ containerType: 'size' }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          {/* The small photo shows at once and the sharp one covers it when ready */}
          <div
            key={photo.id}
            className="relative bg-cover bg-center"
            style={{
              aspectRatio: ratio,
              width: `min(100cqw, ${ratio * 100}cqh)`,
              backgroundImage: photo.thumbnailUrl ? `url(${photo.thumbnailUrl})` : undefined,
            }}
          >
            <img
              src={src}
              alt={alt}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 w-full h-full object-cover select-none"
            />
          </div>
        </div>

        {total > 1 ? (
          <div className="flex justify-center gap-6 py-3 sm:contents">
            <button type="button" onClick={onPrev} aria-label={t('publicProfile.previous')} className={`${BUTTON_CLASSES} sm:absolute sm:left-6 sm:top-1/2 sm:-translate-y-1/2`}>
              <Icon path="M15 5l-7 7 7 7" />
            </button>
            <button type="button" onClick={onNext} aria-label={t('publicProfile.next')} className={`${BUTTON_CLASSES} sm:absolute sm:right-6 sm:top-1/2 sm:-translate-y-1/2`}>
              <Icon path="M9 5l7 7-7 7" />
            </button>
          </div>
        ) : null}
        <div className="hidden sm:block h-6" />
      </div>
    </dialog>
  );
}

export default PhotoViewer;
