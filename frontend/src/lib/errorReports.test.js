import { expect, it } from 'vitest';
import { isOwnError } from './errorReports';

const withStack = (stack, name = 'TypeError') => Object.assign(new Error('x'), { name, stack });

it('tells the site\'s own errors from those of other scripts', () => {
  const own = `at f (${window.location.origin}/assets/index-abc.js:1:2)`;
  expect(isOwnError(withStack(own))).toBe(true);
  expect(isOwnError(withStack(own, 'AbortError'))).toBe(false);
  expect(isOwnError(withStack('at chrome-extension://abc/content.js:1:2'))).toBe(false);
  expect(isOwnError(null)).toBe(false);
  expect(isOwnError('text')).toBe(false);
});
