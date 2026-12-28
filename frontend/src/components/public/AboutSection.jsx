import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

/** Portrait and bio. */
function AboutSection({ id, profile, name, headingFont, className }) {
  const { t } = useTranslation();

  return (
    <section id={id} className={className}>
      <div className="flex flex-col md:flex-row gap-8 md:gap-14 md:items-center">
        {profile.portraitUrl && (
          <img
            src={profile.portraitUrl}
            alt={name}
            loading="lazy"
            className="w-40 md:w-56 aspect-[3/4] shrink-0 object-cover rounded-lg border border-white/15"
          />
        )}
        <div className="min-w-0">
          <h2 className={clsx('text-2xl sm:text-3xl mb-4', headingFont)}>{t('publicProfile.about')}</h2>
          {profile.bio && (
            <p className="text-lg sm:text-xl !leading-relaxed text-white/90 max-w-[62ch] whitespace-pre-line break-words">
              {profile.bio}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default AboutSection;
