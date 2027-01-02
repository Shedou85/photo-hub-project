import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB
const MAX_CONCURRENT_UPLOADS = 3;
const PROGRESS_CLEANUP_DELAY = 3000;
const NO_PROGRESS = { completed: 0, total: 0 };

/** Why a file cannot be sent at all, or null when it can. */
const refusalOf = (file) => {
  if (!ALLOWED_TYPES.includes(file.type)) return 'type';
  return file.size > MAX_FILE_SIZE ? 'size' : null;
};

/**
 * Uploads photos three at a time and remembers the ones that failed until they are sent again or dismissed.
 *
 * A failure is `{ key, file, reason, canRetry, maybeSaved }`. `maybeSaved` means that the answer was lost,
 * so the server may have the photo. Such a photo is looked for in the list before it is sent again.
 *
 * @param {string} endpoint - where the files go
 * @param {object} options
 * @param {{id: string}[] | null} options.existing - photos already on the server, null while not known
 * @param {() => Promise<object[] | null>} options.reload - loads the list again, null when that fails
 * @param {(data: object) => void} [options.onUploaded] - called with the server's answer for each photo
 * @param {string} options.successMessage
 */
export function useUploadQueue(endpoint, { existing, reload, onUploaded, successMessage }) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(NO_PROGRESS);
  const [failures, setFailures] = useState([]);
  const [isSettling, setIsSettling] = useState(false); // from the start until it is known what failed
  const [isRetrying, setIsRetrying] = useState(false);
  const failuresRef = useRef([]);
  const knownIds = useRef(null);
  const lastKey = useRef(0);
  const active = useRef(0);
  const unsettled = useRef(0);
  const timers = useRef([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const changeFailures = useCallback((change) => {
    failuresRef.current = change(failuresRef.current);
    setFailures(failuresRef.current);
  }, []);

  /** Forgets the failures that turn out to be on the server. */
  const dropSaved = useCallback((list) => {
    if (knownIds.current) {
      const unexpected = list.filter((photo) => !knownIds.current.has(photo.id)).map((photo) => photo.filename);
      const countOf = (names, name) => names.filter((other) => other === name).length;
      changeFailures((prev) => {
        const unsure = prev.filter((failure) => failure.maybeSaved).map((failure) => failure.file.name);
        // Different photos can have the same name. When only some of them are there, nobody knows
        // which ones, so all stay: a photo sent twice is better than a lost one.
        const isSaved = ({ maybeSaved, file }) => maybeSaved && countOf(unexpected, file.name) >= countOf(unsure, file.name);
        return prev.filter((failure) => !isSaved(failure));
      });
    }
    knownIds.current = new Set([...(knownIds.current ?? []), ...list.map((photo) => photo.id)]);
  }, [changeFailures]);

  /** @returns {Promise<number>} how many photos were uploaded */
  const upload = useCallback(async (files, onFinished) => {
    const batch = Array.from(files, (file) => ({ key: ++lastKey.current, file }));
    if (!batch.length) return 0;
    unsettled.current++;
    setIsSettling(true);

    const isInBatch = (failure) => batch.some(({ key }) => key === failure.key);
    const fail = (item, details) => changeFailures((prev) => [...prev, { ...item, ...details }]);
    const queue = [];
    for (const item of batch) {
      const reason = refusalOf(item.file);
      if (reason) fail(item, { reason, canRetry: false, maybeSaved: false });
      else queue.push(item);
    }

    if (queue.length > 0) {
      if (!knownIds.current && existing) knownIds.current = new Set(existing.map((photo) => photo.id));
      // Photos added during an upload join the ones that are already going
      const joins = active.current > 0;
      const added = queue.length;
      setProgress((prev) => ({ completed: joins ? prev.completed : 0, total: (joins ? prev.total : 0) + added }));
    }
    active.current++;

    // Without the list from before the upload, a saved photo could not be told from a new one later
    if (queue.length > 0 && !knownIds.current) {
      const list = await reload();
      if (list && !knownIds.current) knownIds.current = new Set(list.map((photo) => photo.id));
    }

    const sendNext = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const formData = new FormData();
        formData.append("file", item.file);
        const { data, error, status } = await api.post(endpoint, formData);
        if (!error && status >= 200 && status < 300) {
          const savedId = (data?.photo ?? data?.editedPhoto)?.id;
          if (savedId) knownIds.current?.add(savedId);
          onUploaded?.(data);
        } else {
          const isLimit = data?.error === 'PHOTO_LIMIT_REACHED' || data?.error === 'ACCOUNT_PHOTO_LIMIT_REACHED';
          if (data?.error === 'PHOTO_LIMIT_REACHED') {
            toast.error(t('plans.limitReachedPhotos') + ' ' + t('plans.upgradeHint'), { id: 'photo-limit' });
          }
          if (data?.error === 'ACCOUNT_PHOTO_LIMIT_REACHED') {
            toast.error(t('collection.accountPhotoLimit', { limit: data.limit }), { id: 'account-photo-limit' });
          }
          fail(item, {
            reason: isLimit ? 'limit' : status === 0 ? 'network' : 'server',
            canRetry: true,
            maybeSaved: status === 0 || status >= 500,
          });
        }
        setProgress((prev) => ({ ...prev, completed: prev.completed + 1 }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_UPLOADS, queue.length) }, sendNext));
    active.current--;

    const list = await reload();
    // While other photos are going, one of them could be taken for a failed photo with the same name
    if (list && active.current === 0) dropSaved(list);

    const failedCount = failuresRef.current.filter(isInBatch).length;
    unsettled.current--;
    if (unsettled.current === 0) setIsSettling(false);
    const uploadedCount = batch.length - failedCount;
    if (failedCount > 0) {
      toast.error(t('collection.uploadPartly', { done: uploadedCount, total: batch.length }));
    } else {
      toast.success(successMessage);
    }
    onFinished?.({ uploadedCount, isLast: active.current === 0 });

    timers.current.push(setTimeout(() => {
      if (active.current === 0) setProgress(NO_PROGRESS);
    }, PROGRESS_CLEANUP_DELAY));
    return uploadedCount;
  }, [endpoint, existing, reload, onUploaded, successMessage, t, changeFailures, dropSaved]);

  const retry = useCallback(async (onFinished) => {
    setIsRetrying(true);
    try {
      if (failuresRef.current.some((failure) => failure.maybeSaved)) {
        const list = await reload();
        if (!list) {
          toast.error(t('collection.uploadNoConnection'));
          return;
        }
        dropSaved(list);
      }
      const files = failuresRef.current.filter((failure) => failure.canRetry).map((failure) => failure.file);
      changeFailures((prev) => prev.filter((failure) => !failure.canRetry));
      if (files.length > 0) await upload(files, onFinished);
      else toast.success(successMessage);
    } finally {
      setIsRetrying(false);
    }
  }, [reload, dropSaved, changeFailures, upload, successMessage, t]);

  const dismissFailures = useCallback(() => changeFailures(() => []), [changeFailures]);

  return {
    upload, retry, dismissFailures,
    progress, failures,
    isUploading: progress.completed < progress.total,
    isBusy: isSettling || isRetrying,
  };
}
