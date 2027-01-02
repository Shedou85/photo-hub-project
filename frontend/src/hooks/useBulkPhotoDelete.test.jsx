import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { toast } from 'sonner';
import '../__tests__/mocks/i18n';
import { api } from '../lib/api';
import { useBulkPhotoDelete } from './useBulkPhotoDelete';

vi.mock('../lib/api', () => ({ api: { post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const makePhotos = (count) => Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}` }));
const deleteAll = async (url, { photoIds }) => ({ data: { deletedIds: photoIds, coverPhotoId: 'cover' }, error: null });

const start = (count = 5) => renderHook(({ hidden, status }) => {
  const [photos, setPhotos] = useState(() => makePhotos(count));
  const [selections, setSelections] = useState([{ photoId: 'p1' }, { photoId: 'p5' }]);
  const [collection, setCollection] = useState({ id: 'c', coverPhotoId: 'p1' });
  const visiblePhotos = photos.filter((p) => !hidden.includes(p.id));
  return { photos, selections, collection, ...useBulkPhotoDelete('c', { status, visiblePhotos, setPhotos, setCollection, setSelections }) };
}, { initialProps: { hidden: [] } });

const marked = (result) => [...result.current.markedIds];

beforeEach(() => {
  vi.clearAllMocks();
  api.post.mockImplementation(deleteAll);
});

it('marks one by one, and a range with Shift in both directions', () => {
  const { result } = start();
  act(() => result.current.toggleMark('p4'));
  act(() => result.current.toggleMark('p2', true));
  expect(marked(result)).toEqual(['p2', 'p3', 'p4']);
  act(() => result.current.toggleMark('p3'));
  expect(marked(result)).toEqual(['p2', 'p4']);
});

it('never deletes a photo that the filter hides', async () => {
  const { result, rerender } = start();
  act(() => result.current.markAll());
  rerender({ hidden: ['p1', 'p2'] });
  expect(marked(result)).toEqual(['p3', 'p4', 'p5']);

  await act(() => result.current.deleteMarked());
  expect(api.post.mock.calls).toEqual([['/collections/c/photos/delete', { photoIds: ['p3', 'p4', 'p5'] }]]);
});

it('removes the photos with their selections, takes the new cover and leaves mark mode', async () => {
  const { result } = start();
  act(() => result.current.enterMarkMode());
  act(() => result.current.toggleMark('p1'));
  await act(() => result.current.deleteMarked());

  expect(result.current.photos.map((p) => p.id)).toEqual(['p2', 'p3', 'p4', 'p5']);
  expect(result.current.selections).toEqual([{ photoId: 'p5' }]);
  expect(result.current.collection.coverPhotoId).toBe('cover');
  expect(result.current.isMarkMode).toBe(false);
  expect(toast.success).toHaveBeenCalledWith('1 photo deleted');
});

it('sends large lists in parts and keeps what failed marked', async () => {
  api.post.mockImplementationOnce(deleteAll).mockResolvedValueOnce({ data: null, error: 'Server error' });
  const { result } = start(1200);
  act(() => result.current.enterMarkMode());
  act(() => result.current.markAll());
  await act(() => result.current.deleteMarked());

  expect(api.post.mock.calls.map(([, body]) => body.photoIds.length)).toEqual([500, 500]);
  expect(result.current.photos).toHaveLength(700);
  expect(result.current.markedIds.size).toBe(700);
  expect(result.current.isMarkMode).toBe(true);
  expect(toast.error).toHaveBeenCalledOnce();
});

it('leaves mark mode when the collection moves to another stage', () => {
  const { result, rerender } = start();
  act(() => result.current.enterMarkMode());
  act(() => result.current.markAll());
  rerender({ hidden: [], status: 'DELIVERED' });
  expect(result.current.isMarkMode).toBe(false);
  expect(result.current.markedIds.size).toBe(0);
});

it('survives an answer that cannot be read', async () => {
  api.post.mockResolvedValueOnce({ data: null, error: null });
  const { result } = start();
  act(() => result.current.markAll());
  await act(() => result.current.deleteMarked());
  expect(result.current.isDeleting).toBe(false);
  expect(result.current.photos).toHaveLength(5);
  expect(toast.error).toHaveBeenCalledOnce();
});
