import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import LinkButtons, { BUTTON_CLASSES } from './LinkButtons';
import InquiryForm from './InquiryForm';
import { directContacts, externalLinks } from './contactLinks';
import { downloadContactCard } from '../../utils/contactCard';

/** Phone and email in large type, a contact card to save, links to other pages and the inquiry form. Needs at least one of them. */
function ContactSection({ id, profile, headingFont, accentColor, className }) {
  const { t } = useTranslation();
  const direct = directContacts(profile, t);
  const external = externalLinks(profile, t);

  const contacts = (direct.length > 0 || external.length > 0) && (
    <div className="min-w-0">
      {direct.length > 0 && (
        <div className="mb-8 flex flex-col items-start gap-3">
          {direct.map(({ href, text }) => (
            <a
              key={href}
              href={href}
              className={clsx(
                'max-w-full text-xl text-white break-words underline underline-offset-8 decoration-1 decoration-white/30 hover:decoration-white transition-colors',
                profile.inquiriesEnabled ? 'sm:text-2xl' : 'sm:text-3xl'
              )}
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
    </div>
  );

  return (
    <section id={id} className={className}>
      <h2 className={clsx('text-3xl sm:text-4xl mb-6 sm:mb-8', headingFont)}>{t('publicProfile.contactTitle')}</h2>
      {profile.inquiriesEnabled ? (
        <div className={clsx('grid gap-12 lg:gap-16', contacts ? 'lg:grid-cols-[2fr_3fr]' : 'max-w-3xl')}>
          {/* Clears the bar with the page links */}
          <div id="inquiry" className="relative min-w-0 scroll-mt-20 lg:order-last">
            <InquiryForm username={profile.username} sessionTypes={profile.sessionTypes} accentColor={accentColor} />
          </div>
          {contacts}
        </div>
      ) : contacts}
    </section>
  );
}

export default ContactSection;
