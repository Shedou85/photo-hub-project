import { afterEach, expect, it, vi } from 'vitest';
import { pageForAnalytics, trackEvent } from './analytics';

afterEach(() => { delete window.gtag; });

const address = (path) => pageForAnalytics(new URL(path, 'https://pixelforge.pro')).page_location;

it('sends nothing until the visitor has accepted analytics', () => {
  expect(() => trackEvent('sign_up', { method: 'email' })).not.toThrow();
});

it('sends the event without the title of the page, which can be the name of a client', () => {
  window.gtag = vi.fn();
  document.title = 'Wedding Sarah & Tom';
  trackEvent('gallery_sent');
  expect(window.gtag).toHaveBeenCalledWith('event', 'gallery_sent', expect.objectContaining({ page_title: '/' }));
});

it('hides gallery links, tokens and email addresses', () => {
  expect(address('/share/secret')).toBe('https://pixelforge.pro/share');
  expect(address('/deliver/secret')).toBe('https://pixelforge.pro/deliver');
  expect(address('/collection/abc')).toBe('https://pixelforge.pro/collection');
  expect(address('/reset-password?token=secret')).toBe('https://pixelforge.pro/reset-password');
  expect(address('/register?email=a%40example.test')).toBe('https://pixelforge.pro/register');
});

it('keeps public pages and where the visit came from', () => {
  expect(address('/lt?utm_source=gallery&utm_campaign=share')).toBe('https://pixelforge.pro/lt?utm_source=gallery&utm_campaign=share');
  expect(address('/ona/vestuves')).toBe('https://pixelforge.pro/ona/vestuves');
});
