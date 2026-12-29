import { useTranslation } from 'react-i18next';
import { languageAddress } from '../utils/languageAddress';

/**
 * "Powered by PixelForge" under a client's gallery. Opens in a new tab, because the client may be
 * in the middle of choosing photos.
 *
 * @param {'share'|'delivery'} props.gallery - Also names the gallery in the visit statistics
 */
export default function GalleryCredit({ gallery }) {
  const { t, i18n } = useTranslation();
  const home = languageAddress('/', i18n.resolvedLanguage);

  return (
    <a
      href={`${home}?utm_source=gallery&utm_medium=referral&utm_campaign=${gallery}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center min-h-[44px] px-3 text-[12px] text-white/50 hover:text-white transition-colors"
    >
      {t(`${gallery}.poweredBy`)}
    </a>
  );
}
