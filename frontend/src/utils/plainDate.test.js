import { expect, it } from 'vitest';
import { formatPlainDate, plainDateIn } from './plainDate';

it('writes the date in the interface language', () => {
  expect(formatPlainDate('2027-01-10', 'en')).toBe('January 10, 2027');
});

it('counts days over the end of a month and a year', () => {
  expect(plainDateIn(7, new Date(2026, 11, 28, 23, 59))).toBe('2027-01-04');
  expect(plainDateIn(0, new Date(2026, 0, 5))).toBe('2026-01-05');
});
