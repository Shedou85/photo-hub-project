import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { toast } from 'sonner';
import '../__tests__/mocks/i18n';
import { api } from '../lib/api';
import { usePhotoUpload } from './usePhotoUpload';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const ok = (data = {}) => ({ data, error: null, status: 200 });
const failed = (data = null) => ({ data, error: 'Server error', status: 500 });
const lost = () => ({ data: null, error: 'Failed to fetch', status: 0 });
const jpeg = (name) => new File(['x'], name, { type: 'image/jpeg' });
const sentNames = () => api.post.mock.calls.map(([, body]) => body.get('file').name);

const reloadEdited = vi.fn();

const start = (photos = []) => renderHook(() => {
  const [collection, setCollection] = useState({ id: 'c', coverPhotoId: 'p1' });
  const upload = usePhotoUpload('c', collection, setCollection, { photos: [], reload: reloadEdited });
  const { setPhotos } = upload;
  useState(() => setPhotos(photos));
  return { collection, ...upload };
});

/** Uploads that end when the test says so. */
const holdUploads = () => {
  const waiting = [];
  api.post.mockImplementation(() => new Promise((resolve) => waiting.push(() => resolve(ok()))));
  return { waiting, finishOne: () => act(async () => waiting.shift()()) };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  reloadEdited.mockResolvedValue([]);
  api.get.mockResolvedValue(ok({ status: 'OK', photos: [{ id: 'new' }] }));
  api.post.mockResolvedValue(ok());
  api.patch.mockResolvedValue(ok());
  api.delete.mockResolvedValue(ok());
});
afterEach(() => vi.useRealTimers());

it('sends only photos of an allowed type and size', async () => {
  const { result } = start();
  const large = jpeg('large.jpg');
  Object.defineProperty(large, 'size', { value: 20 * 1024 * 1024 + 1 });
  await act(() => result.current.originals.upload([jpeg('a.jpg'), new File(['x'], 'b.gif', { type: 'image/gif' }), large]));

  expect(sentNames()).toEqual(['a.jpg']);
  expect(result.current.originals.failures.map(({ file, reason, canRetry }) => [file.name, reason, canRetry]))
    .toEqual([['b.gif', 'type', false], ['large.jpg', 'size', false]]);
  expect(toast.success).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith('Uploaded 1 of 3 photos.');
  expect(result.current.photos).toEqual([{ id: 'new' }]);
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current.originals.failures).toHaveLength(2);
  act(() => result.current.originals.dismissFailures());
  expect(result.current.originals.failures).toEqual([]);
});

it('uploads three photos at a time', async () => {
  const { waiting, finishOne } = holdUploads();
  const { result } = start();
  await act(async () => { result.current.originals.upload(['1', '2', '3', '4', '5'].map(jpeg)); });
  expect(waiting).toHaveLength(3);
  await finishOne();
  expect(sentNames()).toEqual(['1', '2', '3', '4']);
  expect(result.current.originals.progress).toEqual({ completed: 1, total: 5 });
  while (waiting.length) await finishOne();
  expect(result.current.originals.progress).toEqual({ completed: 5, total: 5 });
  expect(result.current.originals.isUploading).toBe(false);
});

it('goes on after a failed photo, and takes the cover that the server chose', async () => {
  api.post.mockResolvedValueOnce(failed()).mockResolvedValueOnce(ok({ autoSetCover: true, photo: { id: 'p9' } }));
  const { result } = start();
  const onFinished = vi.fn();
  await act(() => result.current.originals.upload([jpeg('a.jpg'), jpeg('b.jpg')], onFinished));
  expect(result.current.originals.failures.map((failure) => failure.file.name)).toEqual(['a.jpg']);
  expect(result.current.collection.coverPhotoId).toBe('p9');
  expect(onFinished).toHaveBeenCalledWith({ uploadedCount: 1, isLast: true });
  expect(toast.success).not.toHaveBeenCalled();
});

it('sends only the failed photos again', async () => {
  api.post.mockResolvedValueOnce(failed()).mockResolvedValueOnce(ok());
  const { result } = start();
  await act(() => result.current.originals.upload([jpeg('a.jpg'), jpeg('b.jpg'), new File(['x'], 'c.gif', { type: 'image/gif' })]));
  api.post.mockClear();
  await act(() => result.current.originals.retry());
  expect(sentNames()).toEqual(['a.jpg']);
  expect(result.current.originals.failures.map((failure) => failure.file.name)).toEqual(['c.gif']);
  expect(toast.success).toHaveBeenCalledOnce();
});

it('does not send a photo again when it was saved but the answer was lost', async () => {
  const list = (...photos) => ok({ status: 'OK', photos });
  const old = { id: 'old', filename: 'a.jpg' };
  api.get.mockResolvedValue(list(old));
  const { result } = start();
  await act(() => result.current.fetchPhotos());

  // The connection is still down after the upload, so nobody knows yet
  api.post.mockResolvedValue(lost());
  api.get.mockResolvedValue(lost());
  await act(() => result.current.originals.upload([jpeg('a.jpg'), jpeg('b.jpg')]));
  await act(() => result.current.originals.retry());
  expect(toast.error).toHaveBeenLastCalledWith('No connection to the server. Try again a little later.');
  expect(result.current.originals.failures).toHaveLength(2);

  // b.jpg is there. The only a.jpg is the one from before
  api.post.mockClear();
  api.post.mockResolvedValue(ok());
  api.get.mockResolvedValue(list(old, { id: 'new', filename: 'b.jpg' }));
  await act(() => result.current.originals.retry());
  expect(sentNames()).toEqual(['a.jpg']);
  expect(result.current.originals.failures).toEqual([]);
});

it('keeps both photos with the same name when only one of them is on the server', async () => {
  const { result } = start();
  api.get.mockResolvedValue(ok({ status: 'OK', photos: [] }));
  await act(() => result.current.fetchPhotos());
  api.post.mockResolvedValue(lost());
  api.get.mockResolvedValue(ok({ status: 'OK', photos: [{ id: 'new', filename: 'a.jpg' }] }));
  await act(() => result.current.originals.upload([jpeg('a.jpg'), jpeg('a.jpg')]));
  expect(result.current.originals.failures).toHaveLength(2);
});

it('is busy until the list after the upload has come', async () => {
  const { result } = start();
  let finishList;
  api.get.mockReturnValue(new Promise((resolve) => { finishList = () => resolve(ok({ status: 'OK', photos: [] })); }));
  await act(async () => { result.current.originals.upload([new File(['x'], 'a.pdf', { type: 'application/pdf' })]); });
  expect(result.current.originals.isBusy).toBe(true);
  await act(async () => finishList());
  expect(result.current.originals.isBusy).toBe(false);
  expect(toast.success).not.toHaveBeenCalled();
});

it.each(['originals', 'finals'])('%s: photos added during an upload are counted together with the first ones', async (queue) => {
  const { waiting, finishOne } = holdUploads();
  const { result } = start();
  await act(async () => { result.current[queue].upload([jpeg('1'), jpeg('2')]); });
  await finishOne();
  await act(async () => { result.current[queue].upload([jpeg('3')]); });
  expect(result.current[queue].progress).toEqual({ completed: 1, total: 3 });

  // The first ones are done, and the clean-up after them must not hide the one still going
  await finishOne();
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current[queue].progress).toEqual({ completed: 2, total: 3 });
  while (waiting.length) await finishOne();
  expect(result.current[queue].progress).toEqual({ completed: 3, total: 3 });
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current[queue].progress).toEqual({ completed: 0, total: 0 });
});

it('tells which of the photos added one after another were the last', async () => {
  const { finishOne } = holdUploads();
  const { result } = start();
  const onFinished = vi.fn();
  await act(async () => { result.current.originals.upload([jpeg('1')], onFinished); });
  await act(async () => { result.current.originals.upload([jpeg('2')], onFinished); });
  await finishOne();
  await finishOne();
  expect(onFinished.mock.calls.map(([{ isLast }]) => isLast)).toEqual([false, true]);
});

it('sends edited photos to their own address', async () => {
  const { result } = start();
  await act(() => result.current.finals.upload([jpeg('a.jpg')]));
  expect(api.post.mock.calls[0][0]).toBe('/collections/c/edited');
  expect(reloadEdited).toHaveBeenCalledOnce();
});

it('deletes a photo only after a confirmation, and gives the cover to the next one', async () => {
  const { result } = start([{ id: 'p1' }, { id: 'p2' }]);
  act(() => result.current.handleDeletePhoto('p1'));
  expect(api.delete).not.toHaveBeenCalled();
  await act(async () => toast.mock.calls[0][1].action.onClick());
  expect(api.delete).toHaveBeenCalledWith('/collections/c/photos/p1');
  expect(result.current.photos).toEqual([{ id: 'p2' }]);
  expect(result.current.collection.coverPhotoId).toBe('p2');
});

it('keeps the photo and the cover when the server refuses', async () => {
  api.delete.mockResolvedValue(failed());
  api.patch.mockResolvedValue(failed());
  const { result } = start([{ id: 'p1' }, { id: 'p2' }]);
  act(() => result.current.handleDeletePhoto('p1'));
  await act(async () => toast.mock.calls[0][1].action.onClick());
  await act(() => result.current.handleSetCover('p2'));
  expect(result.current.photos).toHaveLength(2);
  expect(result.current.collection.coverPhotoId).toBe('p1');
  expect(toast.error).toHaveBeenCalledTimes(2);
});
