import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import SEO from '../components/SEO';
import LanguageSwitcher from '../components/LanguageSwitcher';
import AboutSection from '../components/public/AboutSection';
import AlbumSpread from '../components/public/AlbumSpread';
import ContactSection from '../components/public/ContactSection';
import LinkButtons from '../components/public/LinkButtons';
import { directContacts, externalLinks } from '../components/public/contactLinks';
import PortfolioPhoto from '../components/public/PortfolioPhoto';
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
  const direct = directContacts(profile, t);
  const accentColor = profile.accentColor || '#ffffff';

  // The opening photo is not repeated below when the album has enough others
  const spreadPhotos = (collection) =>
    collection === newest && collection.photos.length > 3 ? collection.photos.slice(1) : collection.photos;

  // A single collection with a full set of photos spans the page
  const isWide = collections.length === 1 && spreadPhotos(newest).length >= 3;

  return (
    <div className={clsx('min-h-screen bg-viewer font-sans text-white', direct.length > 0 && 'pb-20 sm:pb-0')}>
      <SEO
        title={`${name} – ${t('publicProfile.seoSuffix')}`}
        description={profile.tagline || profile.bio?.slice(0, 155) || profile.sessionTypes.map(({ title }) => title).join(', ') || undefined}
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
          <LinkButtons
            links={direct.length > 0 ? direct : externalLinks(profile, t)}
            accentColor={accentColor}
            // On phones the bar at the bottom of the screen already has these
            className={clsx('mt-7 flex-wrap', direct.length > 0 && 'max-sm:hidden')}
          />
        </div>
      </header>

      <main>
        <AboutSection profile={profile} name={name} className={clsx(CONTAINER_CLASSES, 'pt-14 sm:pt-20')} />

        {profile.sessionTypes.length > 0 && (
          <section className={clsx(CONTAINER_CLASSES, 'pt-16 sm:pt-24')}>
            <h2 className={clsx('text-2xl sm:text-3xl mb-6 sm:mb-8', headingFont)}>{t('publicProfile.sessions')}</h2>
            <dl className="grid gap-x-10 sm:gap-x-14 sm:grid-cols-2">
              {profile.sessionTypes.map(({ title, description }, index) => (
                <div key={index} className="py-5 border-t border-white/15 min-w-0">
                  <dt className="text-lg font-medium text-white break-words">{title}</dt>
                  {description && <dd className="mt-1.5 text-viewer-muted leading-relaxed max-w-[55ch] break-words">{description}</dd>}
                </div>
              ))}
            </dl>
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

        <ContactSection profile={profile} headingFont={headingFont} className={clsx(CONTAINER_CLASSES, 'pt-20 sm:pt-32')} />
      </main>

      <PublicFooter />

      {direct.length > 0 && (
        <nav
          aria-label={t('publicProfile.contacts')}
          className="sm:hidden fixed inset-x-0 bottom-0 z-40 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] bg-viewer border-t border-white/15"
        >
          <LinkButtons links={direct} accentColor={accentColor} buttonClassName="flex-1" />
        </nav>
      )}
    </div>
  );
}

export default PublicProfilePage;
