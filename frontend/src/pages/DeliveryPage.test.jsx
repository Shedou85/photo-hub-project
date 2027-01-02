import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '../__tests__/mocks/i18n';
import DeliveryPage from './DeliveryPage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = (photos) => {
  const collection = { name: 'Wedding', photos };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'OK', collection }) }));
  const opened = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { opened.push([this.href, this.download]); });
  render(
    <MemoryRouter initialEntries={['/deliver/tok']}>
      <Routes><Route path="/deliver/:deliveryToken" element={<DeliveryPage />} /></Routes>
    </MemoryRouter>
  );
  return opened;
};
const photo = (id) => ({ id, filename: `${id}.jpg`, storagePath: `${id}.jpg` });

it('downloads the ZIP in full size or in web size', async () => {
  const opened = open([photo('p1')]);
  fireEvent.click(await screen.findByRole('button', { name: /Download All as ZIP/ }));
  fireEvent.click(screen.getByRole('button', { name: /Download smaller photos/ }));

  expect(opened[0][0]).toMatch(/\/deliver\/tok\/zip$/);
  expect(opened[1][0]).toMatch(/\/deliver\/tok\/zip\?size=web$/);
});

it('downloads the photo whose button was pressed', async () => {
  const opened = open([photo('p1'), photo('p2')]);
  fireEvent.click((await screen.findAllByRole('button', { name: i18n.t('delivery.downloadPhoto') }))[1]);
  expect(opened).toEqual([[expect.stringMatching(/\/deliver\/tok\/photo\/p2$/), 'p2.jpg']]);
});
