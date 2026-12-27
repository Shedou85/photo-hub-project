import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Switch, TextField } from './formControls';

/** Every collection with final photos with a switch and the title visitors will see. */
function PortfolioPicker({ value, onChange }) {
  const { t } = useTranslation();

  const uploadLink = (
    <Link
      to="/collections"
      state={{ createReady: true }}
      className="mt-4 inline-flex items-center min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white no-underline hover:bg-white/[0.08] transition-colors"
    >
      {t('publicProfile.uploadReady')}
    </Link>
  );

  if (value.length === 0) {
    return (
      <>
        <p className="m-0 text-sm text-white/70">{t('publicProfile.worksEmpty')}</p>
        {uploadLink}
      </>
    );
  }

  const update = (id, change) =>
    onChange(value.map((collection) => (collection.id === id ? { ...collection, ...change } : collection)));

  return (
    <>
      <p className="m-0 mb-4 rounded-lg px-4 py-3 bg-amber-500/10 border border-amber-500/20 text-sm text-amber-200">
        {t('publicProfile.consent')}
      </p>
      <ul className="list-none m-0 p-0 divide-y divide-white/10">
        {value.map((collection) => (
          <li key={collection.id} className="py-4 first:pt-0 last:pb-0 flex gap-4">
            <div className="w-20 h-14 shrink-0 rounded-lg overflow-hidden bg-white/[0.06]">
              {collection.thumbnailUrl && (
                <img src={collection.thumbnailUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1 md:grid md:grid-cols-2 md:gap-6">
              <div className="min-w-0">
                <Link to={`/collection/${collection.id}`} className="block text-sm font-semibold text-white truncate hover:underline">
                  {collection.name}
                </Link>
                <p className="m-0 mt-0.5 text-xs text-white/60">{t('publicProfile.photoCount', { count: collection.photoCount })}</p>
                <Switch checked={collection.isPublic} onChange={(isPublic) => update(collection.id, { isPublic })}>
                  {t('publicProfile.portfolioToggle')}
                </Switch>
              </div>
              {collection.isPublic && (
                <TextField
                  id={`portfolio-title-${collection.id}`}
                  label={t('publicProfile.publicTitle')}
                  hint={t('publicProfile.publicTitleHint')}
                  placeholder={t('publicProfile.publicTitlePlaceholder')}
                  maxLength={120}
                  required
                  value={collection.title}
                  onChange={(title) => update(collection.id, { title })}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      {uploadLink}
    </>
  );
}

export default PortfolioPicker;
