import { useTranslation } from 'react-i18next';
import { readableTextColor } from '../../utils/brandingUtils';

const BUTTON_CLASSES = 'inline-flex items-center min-h-[48px] px-6 rounded-sm font-medium transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/** The photographer's website and Instagram; the first one is the main action. */
function ProfileLinks({ profile }) {
  const { t } = useTranslation();
  const accent = profile.accentColor || '#ffffff';
  const links = [
    profile.websiteUrl && { href: profile.websiteUrl, label: t('publicProfile.visitWebsite') },
    profile.instagramUrl && { href: profile.instagramUrl, label: 'Instagram' },
  ].filter(Boolean);

  if (links.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {links.map((link, index) => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={index === 0 ? BUTTON_CLASSES : `${BUTTON_CLASSES} bg-black/40 text-white border border-white/40`}
          style={index === 0 ? { backgroundColor: accent, color: readableTextColor(accent) } : undefined}
        >
          {link.label}
        </a>
      ))}
    </div>
  );
}

export default ProfileLinks;
