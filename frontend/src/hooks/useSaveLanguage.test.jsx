import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../i18n';
import { api } from '../lib/api';
import { useSaveLanguage } from './useSaveLanguage';

let user;
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));
vi.mock('../lib/api', () => ({ api: { patch: vi.fn() } }));

const start = (address = '/collections') => renderHook(() => useSaveLanguage(), {
  wrapper: ({ children }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>,
});

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('lt');
});

it('saves the language only when it differs from the stored one', async () => {
  user = { id: 'a', locale: 'lt' };
  start();
  expect(api.patch).not.toHaveBeenCalled();

  await act(() => i18n.changeLanguage('ru'));
  await act(() => i18n.changeLanguage('lt'));
  expect(api.patch.mock.calls).toEqual([
    ['/profile/me', { locale: 'ru' }],
    ['/profile/me', { locale: 'lt' }],
  ]);
});

it('saves nothing for visitors', async () => {
  user = null;
  start();
  await act(() => i18n.changeLanguage('en'));
  expect(api.patch).not.toHaveBeenCalled();
});

it('does not save the language of a /ru link', async () => {
  user = { id: 'a', locale: 'lt' };
  await i18n.changeLanguage('ru');
  start('/ru/faq');
  expect(api.patch).not.toHaveBeenCalled();
});
