import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import './mocks/i18n';
import FeedbackModal from '../components/primitives/FeedbackModal';
import BrandingFields from '../components/settings/profile/BrandingFields';

const branding = { color: null, logoHeight: 48, logoPosition: 'left', fontFamily: 'sans' };
const showBranding = (user) => render(
  <MemoryRouter><BrandingFields user={user} isPro value={branding} onChange={vi.fn()} onUserChange={vi.fn()} /></MemoryRouter>
);

it('the feedback window and its fields have names', () => {
  render(<FeedbackModal onClose={vi.fn()} />);
  expect(screen.getByRole('dialog')).toHaveAccessibleName();
  const [subject, description] = screen.getAllByRole('textbox');
  expect(subject.labels).toHaveLength(1);
  expect(description.labels).toHaveLength(1);
  fireEvent.click(screen.getAllByRole('button', { pressed: false })[0]);
  expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
});

it('the logo settings have names', () => {
  showBranding({ brandingLogoUrl: 'logo.png' });
  expect(screen.getByRole('slider')).toHaveAccessibleName(/48/);
  for (const group of screen.getAllByRole('group')) expect(group).toHaveAccessibleName();
});

it('the logo can be chosen with the keyboard', () => {
  const { container } = showBranding({ brandingLogoUrl: null });
  const openFiles = vi.spyOn(container.querySelector('input[type=file]'), 'click').mockImplementation(() => {});
  fireEvent.keyDown(screen.getByRole('button', { name: /upload/i }), { key: 'Enter' });
  expect(openFiles).toHaveBeenCalledOnce();
});
