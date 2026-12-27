import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SEO from '../components/SEO';
import PublicPageStatus from '../components/PublicPageStatus';
import OptimizedImage from '../components/primitives/OptimizedImage';
import { usePublicData } from '../hooks/usePublicData';

const LINK_CLASSES = 'px-4 py-2 rounded-lg text-sm bg-white/[0.06] border border-white/10 text-white/70 hover:bg-white/[0.1] hover:text-white transition-colors truncate max-w-full';

function PublicProfilePage() {
  const { username } = useParams();
  const { t } = useTranslation();
  const { state, data } = usePublicData(`/u/${encodeURIComponent(username)}`);

  if (state !== 'ready') return <PublicPageStatus state={state} />;

  const { profile, collections } = data;
  const name = profile.name || profile.username;
  const details = [profile.specialties, profile.location].filter(Boolean).join(' · ');

  return (
    <div className="min-h-screen bg-surface-darker font-sans">
      <SEO
        title={`${name} – ${t('publicProfile.seoSuffix')}`}
        description={profile.tagline || profile.bio?.slice(0, 155) || details || undefined}
        path={`/${profile.username}`}
        image={collections[0]?.coverUrl || undefined}
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <header className="mb-12 text-center flex flex-col items-center">
          {profile.logoUrl && (
            <img src={profile.logoUrl} alt="" className="max-h-20 max-w-[220px] object-contain mb-6" />
          )}
          <h1 className="text-3xl sm:text-4xl font-bold text-white break-words max-w-full">{name}</h1>
          <span
            className="block w-12 h-1 rounded-full mt-4 bg-indigo-500"
            style={profile.accentColor ? { backgroundColor: profile.accentColor } : undefined}
          />
          {profile.tagline && <p className="mt-4 text-lg text-white/70">{profile.tagline}</p>}
          {details && <p className="mt-2 text-sm text-white/50">{details}</p>}
          {profile.bio && (
            <p className="mt-5 text-white/60 leading-relaxed max-w-2xl whitespace-pre-line break-words">{profile.bio}</p>
          )}
          {(profile.websiteUrl || profile.instagramUrl) && (
            <div className="mt-6 flex flex-wrap justify-center gap-3 max-w-full">
              {profile.websiteUrl && (
                <a href={profile.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className={LINK_CLASSES}>
                  {profile.websiteUrl.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                </a>
              )}
              {profile.instagramUrl && (
                <a href={profile.instagramUrl} target="_blank" rel="noopener noreferrer nofollow" className={LINK_CLASSES}>
                  Instagram
                </a>
              )}
            </div>
          )}
        </header>

        <h2 className="text-white/60 uppercase tracking-[0.05em] text-xs font-semibold mb-4">
          {t('publicProfile.portfolio')}
        </h2>
        {collections.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {collections.map((collection) => (
              <Link
                key={collection.id}
                to={`/${profile.username}/${collection.id}`}
                className="group block rounded-xl overflow-hidden bg-white/[0.04] border border-white/10 hover:border-white/25 transition-colors"
              >
                <OptimizedImage
                  src={collection.coverUrl}
                  alt=""
                  containerClassName="aspect-[4/3]"
                  className="w-full h-full object-cover group-hover:scale-105"
                />
                <div className="px-4 py-3">
                  <h3 className="text-white font-medium truncate">{collection.title}</h3>
                  <p className="text-white/50 text-xs mt-1">
                    {t('publicProfile.photoCount', { count: collection.photoCount })}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-center py-16 text-white/50 text-sm">{t('publicProfile.noPortfolio')}</p>
        )}

        <footer className="mt-16 pt-6 border-t border-white/[0.06] text-center">
          <Link to="/" className="text-xs text-white/50 hover:text-white/70 transition-colors">
            {t('publicProfile.poweredBy')}
          </Link>
        </footer>
      </main>
    </div>
  );
}

export default PublicProfilePage;
