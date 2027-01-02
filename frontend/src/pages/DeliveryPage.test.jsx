import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../__tests__/mocks/i18n';
import DeliveryPage from './DeliveryPage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('downloads the ZIP in full size or in web size', async () => {
  const collection = { name: 'Wedding', photos: [{ id: 'p1', filename: 'a.jpg', storagePath: 'a.jpg' }] };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'OK', collection }) }));
  const opened = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { opened.push(this.href); });

  render(
    <MemoryRouter initialEntries={['/deliver/tok']}>
      <Routes><Route path="/deliver/:deliveryToken" element={<DeliveryPage />} /></Routes>
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByRole('button', { name: /Download All as ZIP/ }));
  fireEvent.click(screen.getByRole('button', { name: /Download smaller photos/ }));

  expect(opened[0]).toMatch(/\/deliver\/tok\/zip$/);
  expect(opened[1]).toMatch(/\/deliver\/tok\/zip\?size=web$/);
});
