import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';

const MAX_PHOTOS_PER_REQUEST = 500; // Same as MAX_PHOTOS_PER_DELETE in backend/collections/photos.php

/**
 * Marking photos in the grid and deleting them together.
 *
 * Only photos that are on screen count as marked, so a filter can never hide a photo
 * that is about to be deleted.
 */
export function useBulkPhotoDelete(collectionId, { status, visiblePhotos, setPhotos, setCollection, setSelections }) {
  const { t } = useTranslation();
  const [isMarkMode, setIsMarkMode] = useState(false);
  const [marked, setMarked] = useState(() => new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const lastClickedId = useRef(null);

  const markedIds = useMemo(
    () => new Set(visiblePhotos.filter((p) => marked.has(p.id)).map((p) => p.id)),
    [visiblePhotos, marked]
  );

  const exitMarkMode = useCallback(() => {
    setIsMarkMode(false);
    setMarked(new Set());
    lastClickedId.current = null;
  }, []);

  const enterMarkMode = useCallback(() => setIsMarkMode(true), []);

  // Another stage can hide the grid, so nothing stays marked
  useEffect(() => exitMarkMode, [collectionId, status, exitMarkMode]);

  /** With `extend` (Shift), everything between the last clicked photo and this one is marked. */
  const toggleMark = useCallback((photoId, extend = false) => {
    const from = visiblePhotos.findIndex((p) => p.id === lastClickedId.current);
    const to = visiblePhotos.findIndex((p) => p.id === photoId);
    lastClickedId.current = photoId;

    setMarked((prev) => {
      const next = new Set(prev);
      if (extend && from !== -1) {
        visiblePhotos.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((p) => next.add(p.id));
      } else if (!next.delete(photoId)) {
        next.add(photoId);
      }
      return next;
    });
  }, [visiblePhotos]);

  const markAll = useCallback(() => setMarked(new Set(visiblePhotos.map((p) => p.id))), [visiblePhotos]);

  const deleteMarked = useCallback(async () => {
    const ids = [...markedIds];
    setIsDeleting(true);

    let deletedCount = 0;
    let failed = false;
    for (let i = 0; i < ids.length && !failed; i += MAX_PHOTOS_PER_REQUEST) {
      const photoIds = ids.slice(i, i + MAX_PHOTOS_PER_REQUEST);
      const { data, error } = await api.post(`/collections/${collectionId}/photos/delete`, { photoIds });
      if (error || !data?.deletedIds) {
        failed = true;
      } else {
        const gone = new Set(photoIds);
        deletedCount += data.deletedIds.length;
        setPhotos((prev) => prev.filter((p) => !gone.has(p.id)));
        setSelections((prev) => prev.filter((s) => !gone.has(s.photoId)));
        setCollection((prev) => ({ ...prev, coverPhotoId: data.coverPhotoId }));
      }
    }

    setIsDeleting(false);
    if (deletedCount > 0) toast.success(t('collection.photosDeleted', { count: deletedCount }));
    // The photos that were not deleted stay marked for another try
    if (failed) toast.error(t('collection.photosDeleteError'));
    else exitMarkMode();
  }, [collectionId, markedIds, setPhotos, setSelections, setCollection, exitMarkMode, t]);

  return { isMarkMode, markedIds, isDeleting, enterMarkMode, exitMarkMode, toggleMark, markAll, deleteMarked };
}
