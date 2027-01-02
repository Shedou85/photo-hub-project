import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import '../../__tests__/mocks/i18n';
import { api } from '../../lib/api';
import ClientEmailStatus from './ClientEmailStatus';

vi.mock('../../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const email = (status) => ({ status, at: '2027-01-02T10:00:00Z', to: 'a@example.test' });
const open = (details) => {
  const Page = () => {
    const [collection, setCollection] = useState({ id: 'c', clientEmail: 'a@example.test', lastClientEmail: null, ...details });
    const change = useCallback((lastClientEmail) => setCollection((prev) => ({ ...prev, lastClientEmail })), []);
    return <ClientEmailStatus collection={collection} onChange={change} />;
  };
  return render(<Page />);
};
const button = (name) => screen.getByRole('button', { name });

beforeEach(() => { vi.useFakeTimers(); vi.resetAllMocks(); });
afterEach(() => vi.useRealTimers());

it.each([
  ['SENT', /Email sent to a@example\.test/],
  ['FAILED', /could not be sent/],
  ['LIMIT', /daily email limit/],
])('shows an email that is %s, and can send it again', (status, text) => {
  open({ lastClientEmail: email(status) });
  expect(screen.getByRole('status')).toHaveTextContent(text);
  expect(button('Send again')).toBeEnabled();
});

it('asks for the result while the email is being sent', async () => {
  open({ lastClientEmail: email('SENDING') });
  expect(button('Send again')).toBeDisabled();
  api.get.mockResolvedValueOnce({ data: null, error: 'Network' })
    .mockResolvedValueOnce({ data: { status: 'OK', collection: { lastClientEmail: email('SENDING') } } })
    .mockResolvedValueOnce({ data: { status: 'OK', collection: { lastClientEmail: email('SENT') } } });
  for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(api.get).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('status')).toHaveTextContent(/Email sent/);
});

it('sends an email and shows what became of it', async () => {
  open();
  api.post.mockResolvedValueOnce({ data: { error: 'LINK_EXPIRED' }, error: 'LINK_EXPIRED' });
  await act(async () => fireEvent.click(button('Email the link to the client')));
  expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/no longer works/));

  api.post.mockResolvedValueOnce({ data: { status: 'OK', lastClientEmail: email('FAILED') }, error: null });
  await act(async () => fireEvent.click(button('Email the link to the client')));
  expect(api.post).toHaveBeenLastCalledWith('/collections/c/client-email');
  expect(screen.getByRole('status')).toHaveTextContent(/could not be sent/);
});

it.each([[409, 'CLIENT_EMAIL_SENDING'], [0, 'Network error']])('looks at the server when sending ends with %s', async (status, error) => {
  open({ lastClientEmail: email('FAILED') });
  api.post.mockResolvedValueOnce({ data: status ? { error } : null, error, status });
  api.get.mockResolvedValueOnce({ data: { status: 'OK', collection: { lastClientEmail: email('SENDING') } } })
    .mockResolvedValueOnce({ data: { status: 'OK', collection: { lastClientEmail: email('SENT') } } });
  await act(async () => fireEvent.click(button('Send again')));
  expect(screen.getByRole('status')).toHaveTextContent(/Sending/);
  await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(screen.getByRole('status')).toHaveTextContent(/Email sent/);
});

it('stops asking when the page is left or the server never answers', async () => {
  api.get.mockResolvedValue({ data: null, error: 'Network error', status: 0 });
  const { unmount } = open({ lastClientEmail: email('SENDING') });
  unmount();
  await act(() => vi.advanceTimersByTimeAsync(9000));
  expect(api.get).not.toHaveBeenCalled();

  open({ lastClientEmail: email('SENDING') });
  for (let i = 0; i < 60; i++) await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(api.get).toHaveBeenCalledTimes(50);
  expect(button('Send again')).toBeEnabled();
});

it('says that there is no address', () => {
  open({ clientEmail: null });
  expect(screen.getByText(/no client email/i)).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});
