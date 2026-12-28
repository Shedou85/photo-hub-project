export const DEFAULT_ACCENT_COLOR = '#6366f1';

export const DEFAULT_BRANDING = { color: null, logoHeight: 60, logoPosition: 'center', fontFamily: 'sans' };

const TEXT_FIELDS = [
  'name', 'bio', 'profileTagline', 'location',
  'contactEmail', 'contactPhone', 'websiteUrl', 'instagramUrl', 'facebookUrl',
];

/** Form values from the GET /profile/public answer; empty fields become ''. */
export function toProfileForm(profile) {
  return {
    ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, profile[field] || ''])),
    isProfilePublic: profile.isProfilePublic,
    inquiriesEnabled: profile.inquiriesEnabled,
    username: profile.username || profile.suggestedUsername || '',
    languages: profile.languages,
    sessionTypes: profile.sessionTypes,
    cover: profile.cover || null,
  };
}

export function toBrandingForm(user) {
  const { logoHeight, logoPosition, fontFamily } = user?.brandingSettings || {};
  return {
    color: user?.brandingColor || null,
    logoHeight: logoHeight || DEFAULT_BRANDING.logoHeight,
    logoPosition: logoPosition || DEFAULT_BRANDING.logoPosition,
    fontFamily: fontFamily || DEFAULT_BRANDING.fontFamily,
  };
}

export const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
