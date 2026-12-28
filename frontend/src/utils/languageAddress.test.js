import { expect, it } from 'vitest';
import { languageAddress, parseLanguageAddress } from './languageAddress';

it('recognises the pages that have an address per language', () => {
  expect(parseLanguageAddress('/')).toEqual({ page: '/', language: null });
  expect(parseLanguageAddress('/lt/')).toEqual({ page: '/', language: 'lt' });
  expect(parseLanguageAddress('/LT')).toEqual({ page: '/', language: 'lt' });
  expect(parseLanguageAddress('/ru/faq')).toEqual({ page: '/faq', language: 'ru' });
});

it('leaves photographers and app pages alone', () => {
  for (const path of ['/ru-photo', '/lt-studio', '/ona', '/lt/collections', '/en', '/collections']) {
    expect(parseLanguageAddress(path)).toBeNull();
  }
});

it('builds addresses, with English at the plain one', () => {
  expect(languageAddress('/', 'lt')).toBe('/lt');
  expect(languageAddress('/faq', 'ru')).toBe('/ru/faq');
  expect(languageAddress('/faq', 'en')).toBe('/faq');
});
