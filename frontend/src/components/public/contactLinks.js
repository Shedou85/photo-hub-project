import { phoneHref } from '../../utils/contactCard';

/** Buttons at the top of the page and in the bar on phones. The form replaces writing an email. */
export function mainActions(profile, t) {
  const direct = directContacts(profile, t);
  return profile.inquiriesEnabled
    ? [{ href: '#inquiry', label: t('inquiry.open') }, ...direct.filter(({ href }) => href.startsWith('tel:'))]
    : direct;
}

/** Ways to reach the photographer, the most direct first. */
export function directContacts(profile, t) {
  return [
    profile.contactPhone && { href: phoneHref(profile.contactPhone), label: t('publicProfile.call'), text: profile.contactPhone },
    profile.contactEmail && { href: `mailto:${profile.contactEmail}`, label: t('publicProfile.write'), text: profile.contactEmail },
  ].filter(Boolean);
}

/** The photographer's pages elsewhere. */
export function externalLinks(profile, t) {
  return [
    profile.websiteUrl && { href: profile.websiteUrl, label: t('publicProfile.visitWebsite'), external: true },
    profile.instagramUrl && { href: profile.instagramUrl, label: 'Instagram', external: true },
    profile.facebookUrl && { href: profile.facebookUrl, label: 'Facebook', external: true },
  ].filter(Boolean);
}
