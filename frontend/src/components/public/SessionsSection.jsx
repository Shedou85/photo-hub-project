import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

/** Photo sessions on offer. Without descriptions the names fit in one short line. */
function SessionsSection({ id, sessionTypes, headingFont, className }) {
  const { t } = useTranslation();
  const hasDescriptions = sessionTypes.some(({ description }) => description);

  return (
    <section id={id} className={className}>
      <h2 className={clsx('text-2xl sm:text-3xl', hasDescriptions ? 'mb-6 sm:mb-8' : 'mb-4', headingFont)}>
        {t('publicProfile.sessions')}
      </h2>
      {hasDescriptions ? (
        <dl className={clsx('grid gap-x-10 sm:gap-x-14', sessionTypes.length > 1 && 'sm:grid-cols-2')}>
          {sessionTypes.map(({ title, description }, index) => (
            <div key={index} className="py-5 border-t border-white/15 min-w-0">
              <dt className="text-lg font-medium text-white break-words">{title}</dt>
              {description && <dd className="mt-1.5 text-viewer-muted leading-relaxed max-w-[55ch] break-words">{description}</dd>}
            </div>
          ))}
        </dl>
      ) : (
        <ul className="list-none m-0 p-0 flex flex-wrap gap-x-8 gap-y-2 text-lg text-white/90">
          {sessionTypes.map(({ title }, index) => <li key={index} className="min-w-0 break-words">{title}</li>)}
        </ul>
      )}
    </section>
  );
}

export default SessionsSection;
