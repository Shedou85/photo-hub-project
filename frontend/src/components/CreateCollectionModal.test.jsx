import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '../__tests__/mocks/i18n';
import CreateCollectionModal from './CreateCollectionModal';

const copied = { id: 'c', name: 'Wedding', isPortfolioOnly: 0, selectionLimit: null };

it.each([
  ['a new collection', null, true],
  ['a copy of a collection with emails on', { ...copied, emailNotifications: '1' }, true],
  ['a copy of a collection with emails off', { ...copied, emailNotifications: '0' }, false],
])('says whether the client gets an email: %s', (_, copyFrom, sendsEmails) => {
  render(<CreateCollectionModal copyFrom={copyFrom} onClose={vi.fn()} onSubmit={vi.fn()} />);
  expect(screen.queryAllByText(/gets an email with the link/)).toHaveLength(sendsEmails ? 1 : 0);
  expect(screen.queryAllByText(/Email notifications: off/)).toHaveLength(sendsEmails ? 0 : 1);
});
