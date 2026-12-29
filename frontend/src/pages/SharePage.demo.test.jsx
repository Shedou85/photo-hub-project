import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '../__tests__/utils/test-utils';
import i18n from '../__tests__/mocks/i18n';
import SharePage from './SharePage';

afterEach(() => vi.unstubAllGlobals());

it('lets a visitor choose and submit in the demo without sending anything', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('scrollTo', vi.fn());
  render(<SharePage demo />);

  expect(screen.getAllByRole('img', { name: /^wedding-/ })).toHaveLength(20);
  fireEvent.click(screen.getAllByRole('button', { name: i18n.t('share.labelSelected') })[0]);
  fireEvent.click(screen.getByRole('button', { name: i18n.t('share.submitSelections', { count: 1 }) }));
  fireEvent.click(screen.getByRole('button', { name: i18n.t('share.confirmSelection') }));

  expect(screen.getByText(i18n.t('demo.submittedMessage', { count: 1 }))).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});
