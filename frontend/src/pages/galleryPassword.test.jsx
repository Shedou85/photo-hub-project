import { afterEach, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import '../__tests__/mocks/i18n';
import DeliveryPage from './DeliveryPage';
import SharePage from './SharePage';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['/share/:shareId', '/share/abc', SharePage],
  ['/deliver/:deliveryToken', '/deliver/abc', DeliveryPage],
])('%s opens with a password that has letters a header cannot carry', async (path, address, Page) => {
  const collection = { id: 'c', name: 'Wedding Ann', status: 'SELECTING', photos: [], selections: [] };
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    // Like a real browser, throws when a header has such letters
    const password = new Headers(options?.headers).get('X-Collection-Password');
    const isOpen = password !== null && decodeURIComponent(password) === 'šeima ш';
    return isOpen
      ? { ok: true, status: 200, json: async () => ({ status: 'OK', collection }) }
      : { ok: false, status: 401, json: async () => ({ passwordRequired: true }) };
  }));
  const { container } = render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[address]}>
        <Routes><Route path={path} element={<Page />} /></Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
  await vi.waitFor(() => expect(container.querySelector('input[type=password]')).not.toBeNull());
  await userEvent.type(container.querySelector('input[type=password]'), 'wrong{Enter}');
  // Stays on the page, also after the answers to any further requests
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(container).toHaveTextContent('Incorrect password');
  await userEvent.clear(container.querySelector('input[type=password]'));
  await userEvent.type(container.querySelector('input[type=password]'), 'šeima ш{Enter}');
  await vi.waitFor(() => expect(container).toHaveTextContent('Wedding Ann'));
});
