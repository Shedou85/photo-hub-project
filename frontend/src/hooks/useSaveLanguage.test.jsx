import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import i18n from '../i18n';
import { api } from '../lib/api';
import { useSaveLanguage } from './useSaveLanguage';

let user;
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));
vi.mock('../lib/api', () => ({ api: { patch: vi.fn() } }));

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('lt');
});

it('saves the language only when it differs from the stored one', async () => {
  user = { id: 'a', locale: 'lt' };
  renderHook(() => useSaveLanguage());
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
  renderHook(() => useSaveLanguage());
  await act(() => i18n.changeLanguage('en'));
  expect(api.patch).not.toHaveBeenCalled();
});
