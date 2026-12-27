import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import LinkButtons, { BUTTON_CLASSES } from './LinkButtons';
import { directContacts, externalLinks } from './contactLinks';
import { downloadContactCard } from '../../utils/contactCard';

/** Phone and email in large type, a contact card to save, and links to other pages. */
function ContactSection({ profile, headingFont, className }) {
  const { t } = useTranslation();
  const direct = directContacts(profile, t);
  const external = externalLinks(profile, t);

  if (direct.length === 0 && external.length === 0) return null;

  return (
    <section className={className}>
      <h2 className={clsx('text-3xl sm:text-4xl mb-6 sm:mb-8', headingFont)}>{t('publicProfile.contactTitle')}</h2>
      {direct.length > 0 && (
        <div className="mb-8 flex flex-col items-start gap-3">
          {direct.map(({ href, text }) => (
            <a
              key={href}
              href={href}
              className="max-w-full text-xl sm:text-3xl text-white break-words underline underline-offset-8 decoration-1 decoration-white/30 hover:decoration-white transition-colors"
            >
              {text}
            </a>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {direct.length > 0 && (
          <button type="button" onClick={() => downloadContactCard(profile)} className={clsx(BUTTON_CLASSES, 'bg-white text-black')}>
            {t('publicProfile.saveContact')}
          </button>
        )}
        <LinkButtons links={external} className="flex-wrap" />
      </div>
    </section>
  );
}

export default ContactSection;
