import { expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, useLocation } from 'react-router-dom';
import i18n from '../__tests__/mocks/i18n';
import LanguageSwitcher from './LanguageSwitcher';
import SEO from './SEO';

const Address = () => <output>{useLocation().pathname}</output>;
const open = (path, page) => render(
  <HelmetProvider>
    <MemoryRouter initialEntries={[path]}>
      <LanguageSwitcher />
      <Address />
      {page && <SEO title="Test" path={page} />}
    </MemoryRouter>
  </HelmetProvider>
);

it('moves between the addresses of a translated page', () => {
  open('/lt/faq');
  fireEvent.click(screen.getByRole('radio', { name: 'RU' }));
  expect(screen.getByRole('status')).toHaveTextContent('/ru/faq');
  fireEvent.click(screen.getByRole('radio', { name: 'EN' }));
  expect(screen.getByRole('status')).toHaveTextContent(/^\/faq$/);
  expect(i18n.language).toBe('en');
});

it('changes only the language elsewhere', () => {
  open('/login');
  fireEvent.click(screen.getByRole('radio', { name: 'LT' }));
  expect(screen.getByRole('status')).toHaveTextContent('/login');
  expect(i18n.language).toBe('lt');
});

it('gives a translated page its own canonical address and links to the others', async () => {
  open('/lt', '/');
  await waitFor(() => expect(document.querySelector('link[rel=canonical]')?.href).toBe('https://pixelforge.pro/lt'));
  const alternates = [...document.querySelectorAll('link[rel=alternate]')].map((link) => `${link.hreflang} ${link.href}`);
  expect(alternates).toEqual([
    'x-default https://pixelforge.pro/', 'en https://pixelforge.pro/', 'lt https://pixelforge.pro/lt', 'ru https://pixelforge.pro/ru',
  ]);
});
