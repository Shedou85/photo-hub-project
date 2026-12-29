import { expect, it } from 'vitest';
import { render, screen } from '../__tests__/utils/test-utils';
import i18n from '../__tests__/mocks/i18n';
import GalleryCredit from './GalleryCredit';

it('links to the homepage in the language of the gallery and says where the visit came from', async () => {
  await i18n.changeLanguage('lt');
  render(<GalleryCredit gallery="delivery" />);
  const link = screen.getByRole('link');
  expect(link).toHaveAttribute('href', '/lt?utm_source=gallery&utm_medium=referral&utm_campaign=delivery');
  expect(link).toHaveAttribute('target', '_blank');
});
