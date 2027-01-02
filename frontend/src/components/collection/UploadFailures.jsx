import { useTranslation } from 'react-i18next';
import Button from '../primitives/Button';

/**
 * Names the photos that were not uploaded, until they are sent again or the list is closed.
 * Screen readers hear about them from the message at the end of the upload, not from every new line here.
 */
function UploadFailures({ failures, isBusy, onRetry, onDismiss }) {
  const { t } = useTranslation();
  if (failures.length === 0) return null;
  const canRetry = failures.some((failure) => failure.canRetry);

  return (
    <section
      aria-label={t('collection.uploadFailedTitle', { count: failures.length })}
      className="bg-red-500/10 border border-red-500/20 rounded-lg px-6 py-5 mb-3"
    >
      <h2 className="m-0 text-sm font-bold text-red-400">
        {t('collection.uploadFailedTitle', { count: failures.length })}
      </h2>
      <ul tabIndex={0} className="list-none m-0 mt-3 p-0 max-h-48 overflow-y-auto flex flex-col gap-1.5">
        {failures.map(({ key, file, reason }) => (
          <li key={key} className="flex flex-wrap justify-between gap-x-4 text-[13px]">
            <span className="text-white/90 break-all">{file.name}</span>
            <span className="text-white/60">{t(`collection.uploadFailedReason.${reason}`)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 mt-4">
        {canRetry && (
          <Button variant="primary" onClick={onRetry} disabled={isBusy}>
            {t('collection.uploadRetry')}
          </Button>
        )}
        <Button variant="secondary" onClick={onDismiss} disabled={isBusy}>
          {t('common.close')}
        </Button>
      </div>
    </section>
  );
}

export default UploadFailures;
