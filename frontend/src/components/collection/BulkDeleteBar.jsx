import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import ConfirmModal from '../primitives/ConfirmModal';

const BUTTON = 'inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3 text-sm rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/**
 * Bar at the bottom of the screen while photos are being marked; sits above the mobile navigation.
 *
 * `onBeforeConfirm` loads what the client has chosen by now and resolves to false when that fails.
 * The client may be choosing while this page is open, so without it there is no confirmation.
 */
function BulkDeleteBar({ markedCount, chosenByClientCount, isDeleting, onMarkAll, onCancel, onBeforeConfirm, onDelete }) {
  const { t } = useTranslation();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const [isChecking, setIsChecking] = useState(false);

  const handleDeleteClick = async () => {
    setIsChecking(true);
    const isFresh = await onBeforeConfirm();
    setIsChecking(false);
    if (isFresh) setIsConfirmOpen(true);
    else toast.error(t('collection.photosDeleteError'));
  };

  const handleConfirm = async () => {
    await onDelete();
    setIsConfirmOpen(false);
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label={t('collection.markPhotos')}
        className="fixed z-30 inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom))] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:bottom-6 flex flex-wrap items-center justify-center gap-2 px-4 py-3 bg-surface-dark border border-white/10 rounded-[10px] shadow-xl"
      >
        <span aria-live="polite" className="w-full sm:w-auto sm:mr-3 text-center text-sm font-semibold text-white/90 tabular-nums">
          {t('collection.photosMarked', { count: markedCount })}
        </span>
        <button
          onClick={onMarkAll}
          disabled={isDeleting}
          className={`${BUTTON} bg-white/[0.06] text-white/70 border-white/10 hover:bg-white/[0.1]`}
        >
          {t('collection.markAll')}
        </button>
        <button
          onClick={onCancel}
          disabled={isDeleting}
          className={`${BUTTON} bg-transparent text-white/60 border-transparent hover:bg-white/[0.06]`}
        >
          {t('common.cancel')}
        </button>
        <button
          onClick={handleDeleteClick}
          disabled={isDeleting || isChecking || markedCount === 0}
          className={`${BUTTON} bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20`}
        >
          {t('collection.delete')}
        </button>
      </div>

      {isConfirmOpen && (markedCount > 0 || isDeleting) && (
        <ConfirmModal
          title={t('collection.confirmDeletePhotos', { count: markedCount })}
          message={
            <>
              {t('collection.cannotRestore')}
              {chosenByClientCount > 0 && (
                <span className="block mt-2 text-amber-400">
                  {t('collection.chosenByClient', { count: chosenByClientCount })}
                </span>
              )}
            </>
          }
          confirmLabel={t('collection.delete')}
          cancelLabel={t('common.cancel')}
          loading={isDeleting}
          onConfirm={handleConfirm}
          onCancel={() => setIsConfirmOpen(false)}
        />
      )}
    </>
  );
}

export default BulkDeleteBar;
