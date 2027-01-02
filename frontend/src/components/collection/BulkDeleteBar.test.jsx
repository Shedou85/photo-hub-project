import { expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import '../../__tests__/mocks/i18n';
import BulkDeleteBar from './BulkDeleteBar';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const show = (props) => {
  const onDelete = vi.fn();
  render(<BulkDeleteBar markedCount={12} chosenByClientCount={0} isDeleting={false} onMarkAll={vi.fn()} onCancel={vi.fn()} onBeforeConfirm={async () => true} onDelete={onDelete} {...props} />);
  return onDelete;
};

it('deletes only after a confirmation that warns about photos the client chose', async () => {
  const onDelete = show({ chosenByClientCount: 4 });
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(onDelete).not.toHaveBeenCalled();

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Delete 12 photos?')).toBeInTheDocument();
  expect(dialog.getByText('The client chose 4 of them.')).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Delete' }));
  expect(onDelete).toHaveBeenCalledOnce();
});

it('has nothing to delete until a photo is marked', () => {
  show({ markedCount: 0 });
  expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
});

it('does not ask when the choices of the client could not be loaded', async () => {
  show({ onBeforeConfirm: async () => false });
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(toast.error).toHaveBeenCalledOnce();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
