import { useState, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';

/** The server archives finished collections only. */
const canMark = (collection, isArchive) => (isArchive
  ? collection.status === 'ARCHIVED'
  : ['DELIVERED', 'DOWNLOADED'].includes(collection.status));

/**
 * Marking collections in the list and archiving them together, or restoring them in the archive.
 *
 * Only collections on the current page count as marked. `onDone` loads the list again.
 */
export function useBulkArchive({ collections, isArchive, onDone }) {
  const { t } = useTranslation();
  const [isMarkMode, setIsMarkMode] = useState(false);
  const [marked, setMarked] = useState(() => new Set());
  const [isSaving, setIsSaving] = useState(false);

  const markable = useMemo(() => collections.filter((c) => canMark(c, isArchive)), [collections, isArchive]);
  const markedCollections = useMemo(() => markable.filter((c) => marked.has(c.id)), [markable, marked]);

  const exitMarkMode = useCallback(() => {
    setIsMarkMode(false);
    setMarked(new Set());
  }, []);
  const enterMarkMode = useCallback(() => setIsMarkMode(true), []);

  useEffect(() => exitMarkMode, [isArchive, exitMarkMode]);

  const toggleMark = useCallback((id) => setMarked((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  const markAll = useCallback(() => setMarked(new Set(markable.map((c) => c.id))), [markable]);

  /** Takes the collections the dialog asked about, because the list can change while it is open. */
  const saveMarked = async (asked) => {
    setIsSaving(true);
    let count = 0;
    let failure = null;
    for (const { id } of asked) {
      const { data, error } = await api.patch(`/collections/${id}`, { status: isArchive ? 'DOWNLOADED' : 'ARCHIVED' });
      if (error || data?.status !== 'OK') {
        failure = data ?? {};
        break;
      }
      count++;
    }

    if (count > 0) {
      toast.success(t(isArchive ? 'collections.bulkRestored' : 'collections.bulkArchived', { count }));
      await onDone(count);
    }
    setIsSaving(false);

    // The ones that were not saved stay marked for another try
    if (!failure) exitMarkMode();
    else if (failure.error === 'ARCHIVE_LIMIT_REACHED') toast.error(t('collection.archiveLimitReached', { limit: failure.limit }));
    else if (failure.error === 'UNARCHIVE_FREE_BLOCKED') toast.error(t('collection.unarchiveFreeBlocked'));
    else toast.error(t(isArchive ? 'collections.bulkRestoreError' : 'collections.bulkArchiveError'));
  };

  return {
    isMarkMode, isSaving, markedCollections, hasMarkable: markable.length > 0,
    isMarkable: (collection) => canMark(collection, isArchive),
    isMarked: (id) => marked.has(id),
    enterMarkMode, exitMarkMode, toggleMark, markAll, saveMarked,
  };
}
