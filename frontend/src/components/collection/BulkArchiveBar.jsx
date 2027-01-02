import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmModal from '../primitives/ConfirmModal';

const BUTTON = 'inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3 text-sm rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/** Bar at the bottom of the screen while collections are being marked; sits above the mobile navigation. */
function BulkArchiveBar({ collections, isArchive, isSaving, onMarkAll, onCancel, onConfirm }) {
  const { t } = useTranslation();
  // What the dialog asks about. Kept apart, because the list changes before the dialog closes.
  const [asked, setAsked] = useState(null);
  const count = collections.length;
  const notDownloaded = (asked ?? []).filter((c) => c.status === 'DELIVERED' && !Number(c.isPortfolioOnly)).length;
  const actionLabel = t(isArchive ? 'collection.unarchive' : 'collection.archive');

  const handleConfirm = async () => {
    await onConfirm(asked);
    setAsked(null);
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label={t('collections.markCollections')}
        className="fixed z-30 inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom))] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:bottom-6 flex flex-wrap items-center justify-center gap-2 px-4 py-3 bg-surface-dark border border-white/10 rounded-[10px] shadow-xl"
      >
        <span aria-live="polite" className="w-full sm:w-auto sm:mr-3 text-center text-sm font-semibold text-white/90 tabular-nums">
          {t('collection.photosMarked', { count })}
        </span>
        <button
          onClick={onMarkAll}
          disabled={isSaving}
          className={`${BUTTON} bg-white/[0.06] text-white/70 border-white/10 hover:bg-white/[0.1]`}
        >
          {t('collection.markAll')}
        </button>
        <button
          onClick={onCancel}
          disabled={isSaving}
          className={`${BUTTON} bg-transparent text-white/60 border-transparent hover:bg-white/[0.06]`}
        >
          {t('common.cancel')}
        </button>
        <button
          onClick={() => setAsked(collections)}
          disabled={isSaving || count === 0}
          className={`${BUTTON} text-white border-transparent bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] hover:brightness-110`}
        >
          {actionLabel}
        </button>
      </div>

      {asked && (
        <ConfirmModal
          title={t(isArchive ? 'collections.bulkRestoreTitle' : 'collections.bulkArchiveTitle', { count: asked.length })}
          message={
            <>
              {t(isArchive ? 'collections.bulkRestoreMessage' : 'collections.bulkArchiveMessage')}
              {!isArchive && notDownloaded > 0 && (
                <span className="block mt-2 text-amber-400">
                  {t('collections.bulkNotDownloaded', { count: notDownloaded })}
                </span>
              )}
            </>
          }
          confirmLabel={actionLabel}
          cancelLabel={t('common.cancel')}
          loading={isSaving}
          variant="primary"
          onConfirm={handleConfirm}
          onCancel={() => setAsked(null)}
        />
      )}
    </>
  );
}

export default BulkArchiveBar;
