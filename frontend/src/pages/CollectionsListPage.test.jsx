import { beforeEach, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { render, screen, waitFor, within } from '../__tests__/utils/test-utils';
import { api } from '../lib/api';
import CollectionsListPage from './CollectionsListPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), promise: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { plan: 'PRO' } }) }));
vi.mock('../lib/api', () => ({ api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

let rows;
const mark = (name) => screen.getByRole('button', { name, pressed: false });

beforeEach(() => {
  vi.clearAllMocks();
  rows = [
    { id: 'a', name: 'Draft one', status: 'DRAFT' },
    { id: 'b', name: 'Sent one', status: 'DELIVERED' },
    { id: 'c', name: 'Done one', status: 'DOWNLOADED' },
    { id: 'd', name: 'Old one', status: 'ARCHIVED' },
  ].map((row) => ({ ...row, createdAt: '2026-01-01', photoCount: 1 }));
  api.get.mockImplementation(async (path) => {
    const archived = new URLSearchParams(path.split('?')[1]).get('archived') === '1';
    const collections = rows.filter((row) => (row.status === 'ARCHIVED') === archived);
    return { data: { status: 'OK', collections, pagination: { total: collections.length, page: 1, limit: 12, totalPages: 1 } }, error: null };
  });
  api.patch.mockImplementation(async (path, { status }) => {
    rows = rows.map((row) => (path === `/collections/${row.id}` ? { ...row, status } : row));
    return { data: { status: 'OK' }, error: null };
  });
});

it('archives the marked collections after a warning about the clients', async () => {
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  expect(screen.getByRole('button', { name: /Draft one/ })).toBeDisabled();

  const bar = within(screen.getByRole('toolbar'));
  expect(bar.getByRole('button', { name: 'Archive' })).toBeDisabled();
  await userEvent.click(bar.getByRole('button', { name: 'Select all' }));
  await userEvent.click(bar.getByRole('button', { name: 'Archive' }));
  expect(api.patch).not.toHaveBeenCalled();

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Archive 2 collections?')).toBeInTheDocument();
  expect(dialog.getByText('1 of them has not been downloaded by the client yet.')).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Archive' }));

  await waitFor(() => expect(screen.queryByText('Sent one')).not.toBeInTheDocument());
  expect(api.patch.mock.calls).toEqual([['/collections/b', { status: 'ARCHIVED' }], ['/collections/c', { status: 'ARCHIVED' }]]);
  expect(toast.success).toHaveBeenCalledWith('2 collections archived.');
  expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
});

it('restores archived collections', async () => {
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Archived' }));
  await screen.findByText('Old one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  await userEvent.click(mark(/Old one/));
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Restore' }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Restore' }));

  expect(await screen.findByText('The archive is empty')).toBeInTheDocument();
  expect(api.patch.mock.calls).toEqual([['/collections/d', { status: 'DOWNLOADED' }]]);
});

it('keeps what could not be archived marked for another try', async () => {
  const archive = api.patch.getMockImplementation();
  api.patch.mockImplementationOnce(archive).mockResolvedValueOnce({ data: null, error: 'Server error', status: 500 });
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  await userEvent.click(mark(/Sent one/));
  await userEvent.click(mark(/Done one/));
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Archive' }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive' }));

  await waitFor(() => expect(screen.queryByText('Sent one')).not.toBeInTheDocument());
  expect(toast.success).toHaveBeenCalledWith('1 collection archived.');
  expect(toast.error).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: /Done one/, pressed: true })).toBeInTheDocument();
});
