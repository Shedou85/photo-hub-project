import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { trackEvent } from '../lib/analytics';

export function useCollectionData(id) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [collection, setCollection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selections, setSelections] = useState([]);
  const [editedPhotos, setEditedPhotos] = useState([]);

  const fetchCollection = useCallback(async () => {
    const { data, error: fetchError } = await api.get(`/collections/${id}`);
    if (!fetchError && data?.status === "OK") {
      setCollection(data.collection);
    } else {
      setError(fetchError || data?.error || "An unknown error occurred.");
    }
    setLoading(false);
  }, [id]);

  const fetchSelections = useCallback(async () => {
    const { data, error: fetchError } = await api.get(`/collections/${id}/selections`);
    if (!fetchError && data?.status === "OK") {
      setSelections(data.selections || []);
      return true;
    }
    return false;
  }, [id]);

  const fetchEditedPhotos = useCallback(async () => {
    const { data, error: fetchError } = await api.get(`/collections/${id}/edited`);
    if (!fetchError && data?.status === "OK") {
      setEditedPhotos(data.editedPhotos || []);
    }
  }, [id]);

  const handleStartSelecting = useCallback(async () => {
    const { data, error: fetchError } = await api.patch(`/collections/${id}`, { status: 'SELECTING' });
    if (!fetchError && data?.status === 'OK') {
      setCollection(data.collection);
      trackEvent('gallery_sent');
      toast.success(t('collection.statusUpdated'));
      const c = data.collection;
      if (c.emailNotifications && c.clientEmail) {
        toast.info(t('collection.shareLinkSentByEmail'));
      }
    } else {
      toast.error(t('collection.statusUpdateError'));
    }
  }, [id, t]);

  const handleArchive = useCallback(async () => {
    const { data, error: fetchError } = await api.patch(`/collections/${id}`, { status: 'ARCHIVED' });
    if (!fetchError && data?.status === 'OK') {
      navigate('/collections');
      toast.success(t('collection.collectionArchived'));
    } else if (data?.error === 'ARCHIVE_LIMIT_REACHED') {
      toast.error(t('collection.archiveLimitReached', { limit: data.limit }));
    } else {
      toast.error(t('collection.archiveError'));
    }
  }, [id, navigate, t]);

  const handleUnarchive = useCallback(async () => {
    const { data, error: fetchError } = await api.patch(`/collections/${id}`, { status: 'DOWNLOADED' });
    if (!fetchError && data?.status === 'OK') {
      setCollection(data.collection);
      toast.success(t('collection.collectionUnarchived'));
    } else if (data?.error === 'UNARCHIVE_FREE_BLOCKED') {
      toast.error(t('collection.unarchiveFreeBlocked'));
    } else {
      toast.error(t('collection.unarchiveError'));
    }
  }, [id, t]);

  const doDeleteCollection = useCallback(async () => {
    const { error: fetchError } = await api.delete(`/collections/${id}`);
    if (!fetchError) {
      navigate('/collections');
      toast.success(t('collection.collectionDeleted'));
    } else {
      toast.error(t('collection.collectionDeleteError'));
    }
  }, [id, navigate, t]);

  const handleSaveEdit = useCallback(async (editData) => {
    // Save previous state for rollback via functional updater
    let previousCollection = null;
    setCollection((prev) => { previousCollection = prev; return prev; });

    const { data, error: fetchError } = await api.patch(`/collections/${id}`, editData);
    if (!fetchError) {
      setCollection(data.collection);
      toast.success(t('collection.collectionUpdated'));
      return true;
    } else {
      // Rollback on failure
      setCollection(previousCollection);
      toast.error(t(fetchError === 'CLIENT_EMAIL_INVALID' ? 'collection.clientEmailInvalid' : 'collection.saveError'));
      return false;
    }
  }, [id, t]);

  // Initial fetch
  useEffect(() => {
    fetchCollection();
    fetchSelections();
  }, [fetchCollection, fetchSelections]);

  // Fetch edited photos when REVIEWING, DELIVERED, DOWNLOADED, or ARCHIVED
  useEffect(() => {
    if (collection && ['REVIEWING', 'DELIVERED', 'DOWNLOADED', 'ARCHIVED'].includes(collection.status)) {
      fetchEditedPhotos();
    }
  }, [collection, fetchEditedPhotos]);

  return {
    collection, setCollection,
    loading, error,
    selections, setSelections, fetchSelections,
    editedPhotos, setEditedPhotos, fetchEditedPhotos,
    handleStartSelecting,
    handleArchive,
    handleUnarchive,
    doDeleteCollection,
    handleSaveEdit,
  };
}
