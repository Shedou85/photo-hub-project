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
const jpeg = (name) => new File(['x'], name, { type: 'image/jpeg' });
const sentNames = () => api.post.mock.calls.map(([, body]) => body.get('file').name);

const start = (photos = []) => renderHook(() => {
  const [collection, setCollection] = useState({ id: 'c', coverPhotoId: 'p1' });
  const upload = usePhotoUpload('c', collection, setCollection);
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
  await act(() => result.current.uploadFiles([jpeg('a.jpg'), new File(['x'], 'b.gif', { type: 'image/gif' }), large]));

  expect(sentNames()).toEqual(['a.jpg']);
  expect(result.current.validationErrors).toBe(2);
  expect(result.current.photos).toEqual([{ id: 'new' }]);
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current.validationErrors).toBe(0);
});

it('uploads three photos at a time', async () => {
  const { waiting, finishOne } = holdUploads();
  const { result } = start();
  act(() => { result.current.uploadFiles(['1', '2', '3', '4', '5'].map(jpeg)); });
  expect(waiting).toHaveLength(3);
  await finishOne();
  expect(sentNames()).toEqual(['1', '2', '3', '4']);
  expect(result.current.uploadProgress).toEqual({ completed: 1, total: 5 });
  while (waiting.length) await finishOne();
  expect(result.current.uploadProgress).toEqual({ completed: 5, total: 5 });
  expect(result.current.anyUploading).toBe(false);
});

it('goes on after a failed photo, and takes the cover that the server chose', async () => {
  api.post.mockResolvedValueOnce(failed()).mockResolvedValueOnce(ok({ autoSetCover: true, photo: { id: 'p9' } }));
  const { result } = start();
  const closeZone = vi.fn();
  await act(() => result.current.uploadFiles([jpeg('a.jpg'), jpeg('b.jpg')], closeZone));
  expect(result.current.uploadErrors).toBe(1);
  expect(result.current.collection.coverPhotoId).toBe('p9');
  expect(closeZone).toHaveBeenCalledWith(false);
});

it('keeps the upload zone open when nothing was uploaded', async () => {
  api.post.mockResolvedValue(failed());
  const { result } = start();
  const closeZone = vi.fn();
  await act(() => result.current.uploadFiles([jpeg('a.jpg')], closeZone));
  expect(closeZone).not.toHaveBeenCalled();
  expect(toast.success).not.toHaveBeenCalled();
});

it.each([
  ['uploadFiles', 'uploadProgress'],
  ['uploadEditedFiles', 'editedUploadProgress'],
])('%s counts photos added during an upload together with the first ones', async (upload, progress) => {
  const { waiting, finishOne } = holdUploads();
  const { result } = start();
  act(() => { result.current[upload]([jpeg('1'), jpeg('2')]); });
  await finishOne();
  act(() => { result.current[upload]([jpeg('3')]); });
  expect(result.current[progress]).toEqual({ completed: 1, total: 3 });

  // The first ones are done, and the clean-up after them must not hide the one still going
  await finishOne();
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current[progress]).toEqual({ completed: 2, total: 3 });
  while (waiting.length) await finishOne();
  expect(result.current[progress]).toEqual({ completed: 3, total: 3 });
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current[progress]).toEqual({ completed: 0, total: 0 });
});

it('closes the upload zone only after the last of the photos added one after another', async () => {
  const { finishOne } = holdUploads();
  const { result } = start();
  const closeZone = vi.fn();
  act(() => { result.current.uploadFiles([jpeg('1')], closeZone); });
  act(() => { result.current.uploadFiles([jpeg('2')], closeZone); });
  await finishOne();
  expect(closeZone).not.toHaveBeenCalled();
  await finishOne();
  expect(closeZone).toHaveBeenCalledOnce();
});

it('sends edited photos to their own address', async () => {
  const { result } = start();
  const fetchEdited = vi.fn();
  await act(() => result.current.uploadEditedFiles([jpeg('a.jpg')], fetchEdited));
  expect(api.post.mock.calls[0][0]).toBe('/collections/c/edited');
  expect(fetchEdited).toHaveBeenCalledOnce();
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
