import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import InquiryForm from './InquiryForm';
import { api } from '../../lib/api';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => [key].flat()[0], i18n: { language: 'lt-LT' } }),
}));
vi.mock('../../lib/api', () => ({ api: { post: vi.fn() } }));

const type = (name, value) =>
  fireEvent.change(document.querySelector(`[name="${name}"]`), { target: { value } });

beforeEach(() => {
  api.post.mockReset();
  render(
    <MemoryRouter>
      <InquiryForm username="jonas" sessionTypes={[{ title: 'Family', description: '' }]} accentColor="#ffffff" />
    </MemoryRouter>
  );
  type('name', 'Eve');
  type('email', 'eve@example.test');
  type('sessionType', 'Family');
  type('message', 'Hello');
});

it('sends what was typed and confirms it', async () => {
  api.post.mockResolvedValue({ status: 200, error: null });
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
  expect(api.post).toHaveBeenCalledWith('/u/jonas/inquiry', {
    name: 'Eve', email: 'eve@example.test', phone: '', date: '', sessionType: 'Family', message: 'Hello', extra: '', locale: 'lt',
  });
});

it('keeps the text when sending fails', async () => {
  api.post.mockResolvedValue({ status: 429, error: 'RATE_LIMITED' });
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByRole('alert')).toHaveTextContent('inquiry.errors.RATE_LIMITED');
  expect(document.querySelector('[name="message"]')).toHaveValue('Hello');
});
