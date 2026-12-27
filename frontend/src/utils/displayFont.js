const DISPLAY_FONTS = {
  sans: 'font-sans font-semibold tracking-[-0.03em]',
  'serif-display': 'font-serif-display font-semibold tracking-[-0.01em]',
  mono: 'font-mono font-bold tracking-[-0.05em]',
};

/** Heading classes for the typeface the photographer chose in branding settings. */
export const displayFont = (fontFamily) => DISPLAY_FONTS[fontFamily] || DISPLAY_FONTS.sans;
