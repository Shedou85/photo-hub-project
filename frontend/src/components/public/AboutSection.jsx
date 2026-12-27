import { useTranslation } from 'react-i18next';
import { languageName } from '../../utils/languageName';

/** Portrait, bio and the facts clients ask first. Renders nothing when all are empty. */
function AboutSection({ profile, name, className }) {
  const { t, i18n } = useTranslation();
  const facts = [
    [t('publicProfile.location'), profile.location],
    [t('publicProfile.languages'), profile.languages.map((code) => languageName(code, i18n.language)).join(', ')],
  ].filter(([, value]) => value);

  if (!profile.portraitUrl && !profile.bio && facts.length === 0) return null;

  return (
    <section aria-label={t('publicProfile.about')} className={className}>
      <div className="flex flex-col md:flex-row gap-8 md:gap-14">
        {profile.portraitUrl && (
          <img
            src={profile.portraitUrl}
            alt={name}
            className="w-40 md:w-56 aspect-[3/4] shrink-0 self-start object-cover rounded-lg border border-white/15"
          />
        )}
        {profile.bio && (
          <p className="flex-1 min-w-0 text-lg sm:text-xl !leading-relaxed text-white/90 max-w-[62ch] whitespace-pre-line break-words">
            {profile.bio}
          </p>
        )}
        {facts.length > 0 && (
          <dl className="space-y-5 min-w-0 md:w-56 shrink-0 md:ml-auto">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-viewer-muted">{label}</dt>
                <dd className="mt-1 text-white break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

export default AboutSection;
