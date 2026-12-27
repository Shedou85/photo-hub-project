const escapeValue = (value) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');

/** 'tel:' link for a phone number written with spaces, dashes or brackets. */
export const phoneHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * The photographer as a vCard 3.0, the format phones import into contacts.
 * @param {object} profile - profile from GET /u/{username}
 * @param {string} pageUrl - address of the public page
 */
export function buildContactCard(profile, pageUrl) {
  const name = escapeValue(profile.name || profile.username);
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${name};;;`,
    `FN:${name}`,
    profile.tagline && `NOTE:${escapeValue(profile.tagline)}`,
    profile.contactPhone && `TEL;TYPE=CELL:${phoneHref(profile.contactPhone).slice(4)}`,
    profile.contactEmail && `EMAIL;TYPE=INTERNET:${escapeValue(profile.contactEmail)}`,
    `URL:${pageUrl}`,
    profile.websiteUrl && `URL:${profile.websiteUrl}`,
    'END:VCARD',
    '',
  ].filter((line) => line !== null && line !== undefined && line !== false).join('\r\n');
}

export function downloadContactCard(profile) {
  const card = buildContactCard(profile, `${window.location.origin}/${profile.username}`);
  const url = URL.createObjectURL(new Blob([card], { type: 'text/vcard;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${profile.username}.vcf`;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari still reads the file for a moment after the click
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
