import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '../../__tests__/mocks/i18n';
import { LinkExpiryForm } from './LinkExpiry';

it.each([
  [{ emailNotifications: true, clientEmail: 'a@example.test' }, /email both of you/],
  [{ emailNotifications: true, clientEmail: null }, /email you a reminder/],
  [{ emailNotifications: false, clientEmail: 'a@example.test' }, /No reminders/],
])('says who will be reminded: %o', (settings, text) => {
  render(<LinkExpiryForm collection={{ id: 'c', status: 'SELECTING', expiresOn: null, ...settings }} onSaved={() => {}} onClose={() => {}} />);
  expect(screen.getByText(text)).toBeInTheDocument();
});
