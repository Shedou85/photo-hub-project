import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import SEO from '../components/SEO';
import LanguageSwitcher from '../components/LanguageSwitcher';
import AlbumSpread from '../components/public/AlbumSpread';
import PortfolioPhoto from '../components/public/PortfolioPhoto';
import ProfileLinks from '../components/public/ProfileLinks';
import PublicFooter from '../components/public/PublicFooter';
import PublicPageStatus from '../components/public/PublicPageStatus';
import { usePublicData } from '../hooks/usePublicData';
import { displayFont } from '../utils/displayFont';
import { portfolioPreviewUrl } from '../utils/photoUrl';

const CONTAINER_CLASSES = 'w-full max-w-[1400px] mx-auto px-4 sm:px-8';

function PublicProfilePage() {
  const { username } = useParams();
  const { t } = useTranslation();
  const { state, data } = usePublicData(`/u/${encodeURIComponent(username)}`);

  if (state !== 'ready') return <PublicPageStatus state={state} />;

  const { profile, collections } = data;
  const name = profile.name || profile.username;
  const headingFont = displayFont(profile.fontFamily);
  const [newest] = collections;
  const heroPhoto = newest?.photos[0];
  const hasLinks = Boolean(profile.websiteUrl || profile.instagramUrl);
  const facts = [
    [t('publicProfile.specialties'), profile.specialties],
    [t('publicProfile.location'), profile.location],
  ].filter(([, value]) => value);

  // The opening photo is not repeated below when the album has enough others
  const spreadPhotos = (collection) =>
    collection === newest && collection.photos.length > 3 ? collection.photos.slice(1) : collection.photos;

  // A single collection with a full set of photos spans the page
  const isWide = collections.length === 1 && spreadPhotos(newest).length >= 3;

  return (
    <div className="min-h-screen bg-viewer font-sans text-white">
      <SEO
        title={`${name} – ${t('publicProfile.seoSuffix')}`}
        description={profile.tagline || profile.bio?.slice(0, 155) || profile.specialties || undefined}
        path={`/${profile.username}`}
        image={heroPhoto ? portfolioPreviewUrl(profile.username, newest.id, heroPhoto.id) : undefined}
      />

      <header className={clsx('relative flex flex-col overflow-hidden', heroPhoto && 'min-h-[min(92svh,1000px)]')}>
        {heroPhoto && (
          <>
            <PortfolioPhoto
              username={profile.username}
              collectionId={newest.id}
              photo={heroPhoto}
              sizes="100vw"
              priority
            />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.45)_0%,transparent_22%,transparent_40%,rgba(0,0,0,0.8)_100%)]" />
          </>
        )}

        <div className={clsx(CONTAINER_CLASSES, 'relative flex items-start justify-between gap-6 pt-5 sm:pt-7')}>
          {profile.logoUrl ? (
            <img src={profile.logoUrl} alt="" className="max-h-14 sm:max-h-16 max-w-[180px] object-contain object-left" />
          ) : <span />}
          <LanguageSwitcher className="!bg-black/50" />
        </div>

        <div className={clsx(CONTAINER_CLASSES, 'relative mt-auto pt-24 pb-10 sm:pb-14')}>
          <h1 className={clsx('text-[clamp(2.75rem,9vw,7rem)] leading-[0.98] break-words [text-wrap:balance]', headingFont)}>
            {name}
          </h1>
          {profile.tagline && (
            <p className="mt-4 text-lg sm:text-xl text-white/90 max-w-[40ch] break-words">{profile.tagline}</p>
          )}
          {hasLinks && <div className="mt-7"><ProfileLinks profile={profile} /></div>}
        </div>
      </header>

      <main>
        {(profile.bio || facts.length > 0) && (
          <section aria-label={t('publicProfile.about')} className={clsx(CONTAINER_CLASSES, 'pt-14 sm:pt-20 grid gap-10 md:grid-cols-3')}>
            {profile.bio && (
              <p className="md:col-span-2 text-lg sm:text-xl !leading-relaxed text-white/90 max-w-[62ch] whitespace-pre-line break-words">
                {profile.bio}
              </p>
            )}
            {facts.length > 0 && (
              <dl className="space-y-5 min-w-0">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-viewer-muted">{label}</dt>
                    <dd className="mt-1 text-white break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        <section className={clsx(CONTAINER_CLASSES, 'pt-16 sm:pt-24')}>
          <h2 className={clsx('text-2xl sm:text-3xl mb-6 sm:mb-8', headingFont)}>{t('publicProfile.portfolio')}</h2>
          {collections.length > 0 ? (
            <div className={clsx('grid gap-5 sm:gap-6', !isWide && 'md:grid-cols-2')}>
              {collections.map((collection) => (
                <AlbumSpread
                  key={collection.id}
                  username={profile.username}
                  collection={collection}
                  photos={spreadPhotos(collection)}
                  wide={isWide}
                  titleClassName={headingFont}
                />
              ))}
            </div>
          ) : (
            <p className="text-viewer-muted">{t('publicProfile.noPortfolio')}</p>
          )}
        </section>

        {hasLinks && collections.length > 0 && (
          <section className={clsx(CONTAINER_CLASSES, 'pt-20 sm:pt-32')}>
            <h2 className={clsx('text-3xl sm:text-4xl mb-6', headingFont)}>{t('publicProfile.contactTitle')}</h2>
            <ProfileLinks profile={profile} />
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}

export default PublicProfilePage;
