/** Header with the gallery password. Encoded, because a browser refuses headers with letters such as "š". */
export const galleryPasswordHeader = (password) => ({ 'X-Collection-Password': encodeURIComponent(password) });
