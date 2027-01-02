import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import i18n from '../__tests__/mocks/i18n';
import { api } from '../lib/api';
import { useCollectionData } from './useCollectionData';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const ok = (data = {}) => ({ data: { status: 'OK', ...data }, error: null });
const refused = (error, data = {}) => ({ data: { error, ...data }, error });

const open = async (status = 'DRAFT') => {
  api.get.mockImplementation(async (url) => {
    if (url.endsWith('/selections')) return ok({ selections: [{ photoId: 'p1' }] });
    if (url.endsWith('/edited')) return ok({ editedPhotos: [{ id: 'e1' }] });
    return ok({ collection: { id: 'c', name: 'Wedding', status } });
  });
  const { result } = renderHook(() => ({ ...useCollectionData('c'), address: useLocation().pathname }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={['/collection/c']}>{children}</MemoryRouter>,
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  await act(async () => {});
  return result;
};
const asked = () => api.get.mock.calls.map(([url]) => url);

beforeEach(() => vi.resetAllMocks());

it.each([
  ['DRAFT', false], ['SELECTING', false], ['REVIEWING', true], ['DELIVERED', true], ['DOWNLOADED', true], ['ARCHIVED', true],
])('loads a %s collection, with edited photos: %s', async (status, hasEdited) => {
  const result = await open(status);
  expect(result.current.collection.name).toBe('Wedding');
  expect(result.current.selections).toEqual([{ photoId: 'p1' }]);
  expect(asked().includes('/collections/c/edited')).toBe(hasEdited);
  expect(result.current.editedPhotos).toHaveLength(hasEdited ? 1 : 0);
});

it('tells when the collection cannot be loaded', async () => {
  api.get.mockResolvedValue(refused('Collection not found.'));
  const { result } = renderHook(() => useCollectionData('c'), { wrapper: MemoryRouter });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBe('Collection not found.');
  expect(result.current.collection).toBeNull();
});

it('starts the selection, and mentions the email only when one was sent', async () => {
  const result = await open();
  api.patch.mockResolvedValueOnce(ok({ collection: { status: 'SELECTING', emailNotifications: 1, clientEmail: null } }));
  await act(() => result.current.handleStartSelecting());
  expect(api.patch).toHaveBeenCalledWith('/collections/c', { status: 'SELECTING' });
  expect(result.current.collection.status).toBe('SELECTING');
  expect(toast.info).not.toHaveBeenCalled();

  api.patch.mockResolvedValueOnce(ok({ collection: { status: 'SELECTING', emailNotifications: 1, clientEmail: 'a@example.test' } }));
  await act(() => result.current.handleStartSelecting());
  expect(toast.info).toHaveBeenCalledWith(i18n.t('collection.shareLinkSentByEmail'));
});

it.each([
  ['handleArchive', 'patch'],
  ['doDeleteCollection', 'delete'],
])('%s goes back to the list only when it worked', async (action, method) => {
  const result = await open('DELIVERED');
  api[method].mockResolvedValueOnce(refused('Server error'));
  await act(() => result.current[action]());
  expect(result.current.address).toBe('/collection/c');
  expect(toast.error).toHaveBeenCalledOnce();

  api[method].mockResolvedValueOnce(ok());
  await act(() => result.current[action]());
  expect(result.current.address).toBe('/collections');
});

it('takes the stage that the server gives to a restored collection', async () => {
  const result = await open('ARCHIVED');
  api.patch.mockResolvedValueOnce(ok({ collection: { status: 'DELIVERED' } }));
  await act(() => result.current.handleUnarchive());
  expect(result.current.collection.status).toBe('DELIVERED');
});

it('keeps the old details when saving fails', async () => {
  const result = await open();
  api.patch.mockResolvedValueOnce(refused('CLIENT_EMAIL_INVALID'));
  let saved;
  await act(async () => { saved = await result.current.handleSaveEdit({ clientEmail: 'x' }); });
  expect(saved).toBe(false);
  expect(result.current.collection.name).toBe('Wedding');
  expect(toast.error).toHaveBeenCalledWith(i18n.t('collection.clientEmailInvalid'));

  api.patch.mockResolvedValueOnce(ok({ collection: { name: 'New' } }));
  await act(async () => { saved = await result.current.handleSaveEdit({ name: 'New' }); });
  expect(saved).toBe(true);
  expect(result.current.collection.name).toBe('New');
});
