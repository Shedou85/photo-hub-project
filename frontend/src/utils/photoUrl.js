export const photoUrl = (storagePath) => {
  if (!storagePath) return null;
  // Part of the site itself, not of the storage
  if (storagePath.startsWith('/demo-gallery/')) return storagePath;
  const base = import.meta.env.VITE_MEDIA_BASE_URL;
  const path = storagePath.startsWith('/') ? storagePath.slice(1) : storagePath;
  return `${base}/${path}`;
};

/** Reduced-size photo (1600px wide) of a public portfolio collection. */
export const portfolioPreviewUrl = (username, collectionId, photoId) =>
  `${import.meta.env.VITE_API_BASE_URL}/u/${username}/${collectionId}/${photoId}`;

/** srcset for page layouts: the 400px thumbnail, or the preview where the photo is shown larger. */
export const portfolioSrcSet = (username, collectionId, photo) => {
  if (photo.srcSet) return photo.srcSet;
  const preview = photo.previewUrl || `${portfolioPreviewUrl(username, collectionId, photo.id)}?grid`;
  return photo.thumbnailUrl ? `${photo.thumbnailUrl} 400w, ${preview} 1600w` : `${preview} 1600w`;
};

export const watermarkedPreviewUrl = (shareId, photoId, shareToken = null) => {
  const base = import.meta.env.VITE_API_BASE_URL;
  let url = `${base}/share/${shareId}/preview/${photoId}`;
  if (shareToken) url += `?token=${encodeURIComponent(shareToken)}`;
  return url;
};

/** Small photo on the client's selection page. Watermarked collections come without clean paths. */
export const shareThumbnailUrl = (collection, photo) => {
  if (!collection.watermarked) return photoUrl(photo.thumbnailPath ?? photo.storagePath);
  return photo.watermarkedThumbnailPath
    ? photoUrl(photo.watermarkedThumbnailPath)
    : watermarkedPreviewUrl(collection.shareId, photo.id);
};

/** For onError: the watermarked thumbnail may not exist yet, the preview is made on request. */
export const showSharePreview = (img, collection, photo) => {
  const preview = watermarkedPreviewUrl(collection.shareId, photo.id);
  if (collection.watermarked && img.src !== preview) img.src = preview;
};
