import { useState, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { trackEvent } from '../lib/analytics';

/** The next step of a collection, under the same conditions as on its own page. `send` and `deliver` email the client. */
const ACTIONS = {
  send: { status: 'SELECTING', fits: (c) => c.status === 'DRAFT' && Number(c.photoCount) > 0 },
  deliver: { status: 'DELIVERED', fits: (c) => c.status === 'REVIEWING' && Number(c.editedCount) > 0 },
  archive: { status: 'ARCHIVED', fits: (c) => ['DELIVERED', 'DOWNLOADED'].includes(c.status) },
  // Unlike DELIVERED, this sends no email
  restore: { status: 'DOWNLOADED', fits: (c) => c.status === 'ARCHIVED' },
};
const DONE_TEXT = { send: 'bulkSent', deliver: 'bulkDelivered', archive: 'bulkArchived', restore: 'bulkRestored' };
const ERROR_TEXT = { send: 'bulkStatusError', deliver: 'bulkStatusError', archive: 'bulkArchiveError', restore: 'bulkRestoreError' };

const actionOf = (collection) => Object.keys(ACTIONS).find((name) => ACTIONS[name].fits(collection));

/**
 * Marking collections in the list and moving them to their next stage together.
 *
 * Only collections on the current page count as marked. `onDone` gets the number of archived or restored
 * collections and loads the list again.
 */
export function useBulkStatus({ collections, isArchive, onDone }) {
  const { t } = useTranslation();
  const [isMarkMode, setIsMarkMode] = useState(false);
  const [marked, setMarked] = useState(() => new Set());
  const [isSaving, setIsSaving] = useState(false);

  const markable = useMemo(() => collections.filter(actionOf), [collections]);
  const markedCount = markable.filter((c) => marked.has(c.id)).length;
  /** The steps possible on this page, each with the marked collections it applies to. */
  const actions = useMemo(() => Object.keys(ACTIONS)
    .filter((name) => markable.some((c) => actionOf(c) === name))
    .map((name) => ({ name, collections: markable.filter((c) => marked.has(c.id) && actionOf(c) === name) })), [markable, marked]);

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
  const saveMarked = async (action, asked) => {
    setIsSaving(true);
    const done = new Set();
    let failure = null;
    for (const { id } of asked) {
      const { data, error } = await api.patch(`/collections/${id}`, { status: ACTIONS[action].status });
      if (error || data?.status !== 'OK') {
        failure = data ?? {};
        break;
      }
      done.add(id);
      if (action === 'send') trackEvent('gallery_sent');
    }

    // The ones that were not saved stay marked for another try, and so do those waiting for another step
    setMarked((prev) => new Set([...prev].filter((id) => !done.has(id))));
    if (done.size > 0) toast.success(t(`collections.${DONE_TEXT[action]}`, { count: done.size }));
    // After a failure too: the server may have saved the change although its answer was lost
    await onDone(['archive', 'restore'].includes(action) ? done.size : 0);
    setIsSaving(false);

    if (!failure) {
      if (asked.length === markedCount) exitMarkMode();
    } else if (failure.error === 'ARCHIVE_LIMIT_REACHED') toast.error(t('collection.archiveLimitReached', { limit: failure.limit }));
    else if (failure.error === 'UNARCHIVE_FREE_BLOCKED') toast.error(t('collection.unarchiveFreeBlocked'));
    else toast.error(t(`collections.${ERROR_TEXT[action]}`));
  };

  return {
    isMarkMode, isSaving, markedCount, actions, hasMarkable: markable.length > 0,
    isMarkable: (collection) => Boolean(actionOf(collection)),
    isMarked: (id) => marked.has(id),
    enterMarkMode, exitMarkMode, toggleMark, markAll, saveMarked,
  };
}
