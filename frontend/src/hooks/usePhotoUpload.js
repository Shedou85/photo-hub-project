import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useUploadQueue } from './useUploadQueue';

const DELETE_CONFIRM_DURATION = 8000;

/** `edited` holds the finished photos: `{ photos, reload }`, where `photos` is null until they are loaded. */
export function usePhotoUpload(id, collection, setCollection, edited) {
  const { t } = useTranslation();
  const [photos, setPhotos] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const fetchPhotos = useCallback(async () => {
    const { data } = await api.get(`/collections/${id}/photos`);
    if (data?.status !== "OK") return null;
    setPhotos(data.photos || []);
    setIsLoaded(true);
    return data.photos || [];
  }, [id]);

  const takeCover = useCallback((data) => {
    if (data?.autoSetCover && data.photo?.id) {
      setCollection((prev) => ({ ...prev, coverPhotoId: data.photo.id }));
    }
  }, [setCollection]);

  const originals = useUploadQueue(`/collections/${id}/photos`, {
    existing: isLoaded ? photos : null,
    reload: fetchPhotos,
    onUploaded: takeCover,
    successMessage: t("collection.uploadSuccess"),
  });
  const finals = useUploadQueue(`/collections/${id}/edited`, {
    existing: edited.photos,
    reload: edited.reload,
    successMessage: t("collection.editedUploadSuccess"),
  });

  const doDeletePhoto = useCallback(async (photoId) => {
    // Save previous states for rollback
    const previousPhotos = photos;
    const previousCoverPhotoId = collection?.coverPhotoId;

    try {
      const { error } = await api.delete(`/collections/${id}/photos/${photoId}`);
      if (!error) {
        setPhotos(prev => {
          const remaining = prev.filter((p) => p.id !== photoId);

          // Handle cover photo logic
          if (collection?.coverPhotoId === photoId && remaining.length > 0) {
            const deletedIndex = prev.findIndex((p) => p.id === photoId);
            const promotedIndex = deletedIndex < remaining.length ? deletedIndex : 0;
            const promotedId = remaining[promotedIndex].id;
            setCollection((c) => ({ ...c, coverPhotoId: promotedId }));

            // Persist cover change (fire-and-forget)
            api.patch(`/collections/${id}/cover`, { photoId: promotedId }).catch(() => {});
          } else if (collection?.coverPhotoId === photoId) {
            setCollection((c) => ({ ...c, coverPhotoId: null }));
          }

          return remaining;
        });
      } else {
        toast.error(t("collection.deleteError"));
      }
    } catch {
      // Rollback on failure
      setPhotos(previousPhotos);
      setCollection((c) => ({ ...c, coverPhotoId: previousCoverPhotoId }));
      toast.error(t("collection.deleteError"));
    }
  }, [id, collection?.coverPhotoId, t, setCollection, photos]);

  const handleSetCover = useCallback(async (photoId) => {
    // Save previous state for rollback
    const previousCoverPhotoId = collection?.coverPhotoId;

    // Optimistic update
    setCollection((prev) => ({ ...prev, coverPhotoId: photoId }));

    try {
      const { error } = await api.patch(`/collections/${id}/cover`, { photoId });
      if (error) {
        throw new Error("Failed to set cover");
      }
    } catch {
      // Rollback on failure
      setCollection((prev) => ({ ...prev, coverPhotoId: previousCoverPhotoId }));
      toast.error(t("collection.setCoverError"));
    }
  }, [id, t, setCollection, collection?.coverPhotoId]);

  const handleDeletePhoto = useCallback((photoId) => {
    toast(t("collection.confirmDelete"), {
      position: "bottom-center",
      action: {
        label: t("collection.deletePhoto"),
        onClick: () => doDeletePhoto(photoId),
      },
      cancel: {
        label: t("common.cancel"),
        onClick: () => {},
      },
      duration: DELETE_CONFIRM_DURATION,
    });
  }, [t, doDeletePhoto]);

  return {
    photos, setPhotos, fetchPhotos,
    handleDeletePhoto, handleSetCover,
    originals, finals,
  };
}
