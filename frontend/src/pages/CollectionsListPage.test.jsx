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
    { id: 'a', name: 'Draft one', status: 'DRAFT', photoCount: 0 },
    { id: 'b', name: 'Sent one', status: 'DELIVERED' },
    { id: 'c', name: 'Done one', status: 'DOWNLOADED' },
    { id: 'd', name: 'Old one', status: 'ARCHIVED' },
  ].map((row) => ({ createdAt: '2026-01-01', photoCount: 1, editedCount: 0, ...row }));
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

it('moves each marked collection to its own next stage and names who gets an email', async () => {
  const row = { createdAt: '2026-01-01', photoCount: 3, editedCount: 0, emailNotifications: 1 };
  rows.push(
    { ...row, id: 'e', name: 'Ready draft', status: 'DRAFT', clientEmail: 'ann@example.test' },
    { ...row, id: 'f', name: 'Quiet draft', status: 'DRAFT', clientEmail: 'quiet@example.test', emailNotifications: 0 },
    { ...row, id: 'g', name: 'Finished', status: 'REVIEWING', clientEmail: null, editedCount: 2 },
    { ...row, id: 'h', name: 'Unfinished', status: 'REVIEWING' },
    { ...row, id: 'i', name: 'Choosing', status: 'SELECTING' },
  );
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  for (const name of [/Draft one/, /Unfinished/, /Choosing/]) expect(screen.getByRole('button', { name })).toBeDisabled();
  await userEvent.click(mark(/Ready draft/));
  await userEvent.click(mark(/Quiet draft/));
  await userEvent.click(mark(/Finished/));

  const bar = within(screen.getByRole('toolbar'));
  expect(bar.getByRole('button', { name: 'Archive' })).toBeDisabled();
  await userEvent.click(bar.getByRole('button', { name: 'Send for selection (2)' }));
  let dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Ready draft: ann@example.test')).toBeInTheDocument();
  expect(dialog.getByText('No email for these, please send the link yourself:').parentElement).toHaveTextContent(/yourself:Quiet draft$/);
  expect(api.patch).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole('button', { name: 'Send for selection' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(api.patch.mock.calls).toEqual([['/collections/e', { status: 'SELECTING' }], ['/collections/f', { status: 'SELECTING' }]]);
  expect(toast.success).toHaveBeenCalledWith('2 collections sent for selection.');

  // The one with another next stage is still marked
  await userEvent.click(bar.getByRole('button', { name: 'Deliver (1)' }));
  dialog = within(screen.getByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'Deliver' }));
  await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());
  expect(api.patch).toHaveBeenLastCalledWith('/collections/g', { status: 'DELIVERED' });
  expect(api.patch).toHaveBeenCalledTimes(3);
});

it('keeps the list when the connection is lost while saving', async () => {
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  await userEvent.click(mark(/Sent one/));
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Archive' }));
  const offline = { data: null, error: 'Network error', status: 0 };
  api.patch.mockResolvedValueOnce(offline);
  api.get.mockResolvedValueOnce(offline);
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: /Sent one/, pressed: true })).toBeInTheDocument();
  expect(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Archive' })).toBeEnabled();
});

it('sends nothing when the dialog is cancelled', async () => {
  rows = [{ ...rows[0], photoCount: 1 }];
  render(<CollectionsListPage />);
  await screen.findByText('Draft one');
  await userEvent.click(screen.getByRole('button', { name: 'Select collections' }));
  await userEvent.click(mark(/Draft one/));
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Send for selection' }));
  const dialog = within(screen.getByRole('dialog', { description: /These clients|No email for these/ }));
  expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  await userEvent.tab();
  expect(dialog.getByRole('button', { name: 'Send for selection' })).toHaveFocus();
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(api.patch).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /Draft one/, pressed: true })).toBeInTheDocument();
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
