import { useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import SEO from '../components/SEO';
import LanguageSwitcher from '../components/LanguageSwitcher';
import AboutSection from '../components/public/AboutSection';
import AlbumSpread from '../components/public/AlbumSpread';
import ContactSection from '../components/public/ContactSection';
import LinkButtons from '../components/public/LinkButtons';
import { externalLinks, mainActions } from '../components/public/contactLinks';
import ProfileNav from '../components/public/ProfileNav';
import SessionsSection from '../components/public/SessionsSection';
import PortfolioPhoto from '../components/public/PortfolioPhoto';
import PublicFooter from '../components/public/PublicFooter';
import PublicPageStatus from '../components/public/PublicPageStatus';
import { usePublicData } from '../hooks/usePublicData';
import { displayFont } from '../utils/displayFont';
import { languageName } from '../utils/languageName';
import { portfolioPreviewUrl } from '../utils/photoUrl';

/**
 * The photo at the top: uploaded, chosen from a collection, or else the newest collection's first.
 * @returns {{photo: object, collectionId?: string, title: string, imageUrl: string, focus?: object}|null}
 */
function resolveCover({ profile, cover, collections: [newest] }, name) {
  if (cover?.imageUrl) {
    const { imageUrl, smallUrl, focus } = cover;
    return { photo: { thumbnailUrl: smallUrl, srcSet: `${smallUrl} 900w, ${imageUrl} 2000w` }, title: name, imageUrl, focus };
  }
  const chosen = cover || (newest && { collectionId: newest.id, title: newest.title, photo: newest.photos[0] });
  return chosen
    ? { ...chosen, imageUrl: portfolioPreviewUrl(profile.username, chosen.collectionId, chosen.photo.id) }
    : null;
}

const CONTAINER_CLASSES = 'w-full max-w-[1400px] mx-auto px-4 sm:px-8';
// The space above each heading also keeps it clear of the bar with the page links
const SECTION_CLASSES = `${CONTAINER_CLASSES} pt-14 sm:pt-20`;

function PublicProfilePage() {
  const { username } = useParams();
  const { t, i18n } = useTranslation();
  const headerRef = useRef(null);
  const { state, data } = usePublicData(`/u/${encodeURIComponent(username)}`);

  if (state !== 'ready') return <PublicPageStatus state={state} />;

  const { profile, collections } = data;
  const name = profile.name || profile.username;
  const headingFont = displayFont(profile.fontFamily);
  const cover = resolveCover(data, name);
  const actions = mainActions(profile, t);
  const external = externalLinks(profile, t);
  const accentColor = profile.accentColor || '#ffffff';
  const languages = profile.languages.map((code) => languageName(code, i18n.language)).join(', ');

  // The cover is not repeated below, unless it is the only photo of its collection
  const spreadPhotos = ({ photos }) => {
    const others = photos.filter(({ id }) => id !== cover.photo.id);
    return others.length > 0 ? others : photos;
  };

  const sections = [
    collections.length > 0 && { id: 'works', title: t('publicProfile.portfolio') },
    (profile.bio || profile.portraitUrl) && { id: 'about', title: t('publicProfile.about') },
    profile.sessionTypes.length > 0 && { id: 'sessions', title: t('publicProfile.sessions') },
    (actions.length > 0 || external.length > 0) && { id: 'contacts', title: t('publicProfile.contacts') },
  ].filter(Boolean);
  const has = (sectionId) => sections.some(({ id }) => id === sectionId);

  return (
    <div className={clsx('min-h-screen bg-viewer font-sans text-white', actions.length > 0 && 'pb-20 sm:pb-0')}>
      <SEO
        title={`${name} – ${t('publicProfile.seoSuffix')}`}
        description={profile.tagline || profile.bio?.slice(0, 155) || profile.sessionTypes.map(({ title }) => title).join(', ') || undefined}
        path={`/${profile.username}`}
        image={cover?.imageUrl}
      />

      {sections.length > 1 && (
        <ProfileNav
          name={name}
          sections={sections}
          headerRef={headerRef}
          label={t('publicProfile.pageSections')}
          titleClassName={headingFont}
        />
      )}

      <header ref={headerRef} className={clsx('relative flex flex-col overflow-hidden', cover && 'min-h-[min(92svh,1000px)]')}>
        {cover && (
          <>
            <PortfolioPhoto
              username={profile.username}
              collectionId={cover.collectionId}
              photo={cover.photo}
              alt={cover.title}
              focus={cover.focus}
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
          {(profile.location || languages) && (
            <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-white/90">
              {profile.location && <span className="break-words min-w-0">{profile.location}</span>}
              {languages && <span><span className="sr-only">{t('publicProfile.languages')}: </span>{languages}</span>}
            </p>
          )}
          <LinkButtons
            links={actions.length > 0 ? actions : external}
            accentColor={accentColor}
            // On phones the bar at the bottom of the screen already has these
            className={clsx('mt-7 flex-wrap', actions.length > 0 && 'max-sm:hidden')}
          />
        </div>
      </header>

      <main>
        <section id="works" className={SECTION_CLASSES}>
          <h2 className={clsx('text-2xl sm:text-3xl mb-6 sm:mb-8', headingFont)}>{t('publicProfile.portfolio')}</h2>
          {collections.length > 0 ? (
            <div className="grid gap-5 sm:gap-6 md:grid-cols-2">
              {collections.map((collection, index) => {
                // The last of an odd number would stand alone in its row
                const isWide = index === collections.length - 1 && index % 2 === 0;
                return (
                  <div key={collection.id} className={clsx('min-w-0', isWide && 'md:col-span-2')}>
                    <AlbumSpread
                      username={profile.username}
                      collection={collection}
                      photos={spreadPhotos(collection)}
                      wide={isWide}
                      titleClassName={headingFont}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-viewer-muted">{t('publicProfile.noPortfolio')}</p>
          )}
        </section>

        {has('about') && (
          <AboutSection id="about" profile={profile} name={name} headingFont={headingFont} className={SECTION_CLASSES} />
        )}
        {has('sessions') && (
          <SessionsSection id="sessions" sessionTypes={profile.sessionTypes} headingFont={headingFont} className={SECTION_CLASSES} />
        )}
        {has('contacts') && (
          <ContactSection id="contacts" profile={profile} headingFont={headingFont} accentColor={accentColor} className={SECTION_CLASSES} />
        )}
      </main>

      <PublicFooter />

      {actions.length > 0 && (
        <nav
          aria-label={t('publicProfile.contacts')}
          className="sm:hidden fixed inset-x-0 bottom-0 z-40 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] bg-viewer border-t border-white/15"
        >
          <LinkButtons links={actions} accentColor={accentColor} buttonClassName="flex-auto !px-3 whitespace-nowrap" />
        </nav>
      )}
    </div>
  );
}

export default PublicProfilePage;
