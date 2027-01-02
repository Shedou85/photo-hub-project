import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmModal from '../primitives/ConfirmModal';

const BUTTON = 'inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3 text-sm rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

const LABELS = {
  send: 'collections.bulkSend', deliver: 'collections.bulkDeliver', archive: 'collection.archive', restore: 'collection.unarchive',
};
const TITLES = {
  send: 'collections.bulkSendTitle', deliver: 'collections.bulkDeliverTitle',
  archive: 'collections.bulkArchiveTitle', restore: 'collections.bulkRestoreTitle',
};
const MESSAGES = {
  send: 'collections.bulkSendMessage', deliver: 'collections.bulkDeliverMessage',
  archive: 'collections.bulkArchiveMessage', restore: 'collections.bulkRestoreMessage',
};

const getsEmail = (collection) => Boolean(Number(collection.emailNotifications)) && Boolean(collection.clientEmail);

/** An email cannot be taken back, so the dialog names everyone who gets one. */
function EmailList({ collections }) {
  const { t } = useTranslation();
  return [
    ['collections.bulkEmailed', 'text-white/90', collections.filter(getsEmail)],
    ['collections.bulkNotEmailed', 'text-amber-400', collections.filter((c) => !getsEmail(c))],
  ].filter(([, , group]) => group.length > 0).map(([title, color, group]) => (
    <span key={title} className="block mt-3">
      <span className={`block ${color}`}>{t(title)}</span>
      <span className="block max-h-32 overflow-y-auto">
        {group.map((c) => (
          <span key={c.id} className="block break-words">
            {getsEmail(c) ? `${c.name}: ${c.clientEmail}` : c.name}
          </span>
        ))}
      </span>
    </span>
  ));
}

/** Bar at the bottom of the screen while collections are being marked; sits above the mobile navigation. */
function BulkStatusBar({ count, actions, isSaving, onMarkAll, onCancel, onConfirm }) {
  const { t } = useTranslation();
  // What the dialog asks about. Kept apart, because the list changes before the dialog closes.
  const [asked, setAsked] = useState(null);
  const notDownloaded = (asked?.name === 'archive' ? asked.collections : []).filter((c) => c.status === 'DELIVERED' && !Number(c.isPortfolioOnly)).length;

  const handleConfirm = async () => {
    await onConfirm(asked.name, asked.collections);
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
        {actions.map((action) => (
          <button
            key={action.name}
            onClick={() => setAsked(action)}
            disabled={isSaving || action.collections.length === 0}
            className={`${BUTTON} text-white border-transparent bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] hover:brightness-110 tabular-nums`}
          >
            {t(LABELS[action.name])}
            {/* Needed only when the marked collections have different next steps */}
            {actions.length > 1 && action.collections.length > 0 && ` (${action.collections.length})`}
          </button>
        ))}
      </div>

      {asked && (
        <ConfirmModal
          title={t(TITLES[asked.name], { count: asked.collections.length })}
          message={
            <>
              {t(MESSAGES[asked.name])}
              {['send', 'deliver'].includes(asked.name) && <EmailList collections={asked.collections} />}
              {notDownloaded > 0 && (
                <span className="block mt-2 text-amber-400">
                  {t('collections.bulkNotDownloaded', { count: notDownloaded })}
                </span>
              )}
            </>
          }
          confirmLabel={t(LABELS[asked.name])}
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

export default BulkStatusBar;
