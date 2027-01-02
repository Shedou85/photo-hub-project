import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import i18n from '../__tests__/mocks/i18n';
import SharePage from './SharePage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
let sent;
let refuse;

beforeEach(async () => {
  vi.clearAllMocks();
  sent = [];
  refuse = () => false;
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn(async (url, { method = 'GET', headers, body } = {}) => {
    if (method === 'GET') {
      const photos = ['p1', 'p2', 'p3'].map((id) => ({ id, filename: `${id}.jpg` }));
      const collection = { id: 'c', shareId: 'abc', name: 'Wedding Ann', status: 'SELECTING', selectionLimit: 2, photos, selections: [] };
      return answer(200, { status: 'OK', collection, shareToken: 'tok' });
    }
    const request = { method, path: url.replace(/^.*\/share/, '/share'), ...(body && JSON.parse(body)) };
    if (refuse(request)) return answer(500, { error: 'Server error' });
    sent.push([request, headers['X-Share-Token']]);
    return answer(200, { status: 'OK' });
  }));
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/share/abc']}>
        <Routes><Route path="/share/:shareId" element={<SharePage />} /></Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
  await screen.findAllByRole('img', { name: /^p\d/ });
});
afterEach(() => vi.unstubAllGlobals());

const choose = (index) => fireEvent.click(screen.getAllByRole('button', { name: i18n.t('share.labelSelected') })[index]);
const button = (key, options) => screen.queryByRole('button', { name: i18n.t(key, options) });

it('sends every choice, and then the whole selection', async () => {
  choose(0);
  choose(1);
  await waitFor(() => expect(sent).toHaveLength(2));
  choose(1); // Changed their mind
  await waitFor(() => expect(sent).toHaveLength(3));
  fireEvent.click(button('share.submitSelections', { count: 1 }));
  fireEvent.click(button('share.confirmSelection'));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith(i18n.t('share.submitSelectionsSuccess')));

  expect(sent).toEqual([
    [{ method: 'POST', path: '/share/abc/selections', photoId: 'p1', label: 'SELECTED' }, 'tok'],
    [{ method: 'POST', path: '/share/abc/selections', photoId: 'p2', label: 'SELECTED' }, 'tok'],
    [{ method: 'DELETE', path: '/share/abc/selections/p2' }, 'tok'],
    [{ method: 'PATCH', path: '/share/abc', status: 'REVIEWING' }, 'tok'],
  ]);
  expect(button('share.submitSelections', { count: 1 })).toBeNull();
});

it('takes back a choice that was not saved', async () => {
  refuse = ({ photoId }) => photoId === 'p2';
  choose(0);
  choose(1);
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(i18n.t('share.selectionError')));
  expect(button('share.submitSelections', { count: 1 })).not.toBeNull();
});

it('can be sent again when sending failed', async () => {
  refuse = ({ method }) => method === 'PATCH';
  choose(0);
  await waitFor(() => expect(sent).toHaveLength(1));
  fireEvent.click(button('share.submitSelections', { count: 1 }));
  fireEvent.click(button('share.confirmSelection'));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(i18n.t('share.submitSelectionsError')));
  expect(button('share.confirmSelection')).toBeEnabled();

  refuse = () => false;
  fireEvent.click(button('share.confirmSelection'));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
});
