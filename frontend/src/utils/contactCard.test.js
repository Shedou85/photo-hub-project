import { describe, it, expect } from 'vitest';
import { buildContactCard, phoneHref } from './contactCard';

describe('buildContactCard', () => {
  it('lists the contacts and escapes special characters', () => {
    const card = buildContactCard(
      { name: 'Ona; Foto, UAB', username: 'ona', tagline: 'A\nB', contactPhone: '+370 (600) 00-000', contactEmail: 'ona@x.lt' },
      'https://pixelforge.pro/ona'
    );
    expect(card.split('\r\n')).toEqual([
      'BEGIN:VCARD', 'VERSION:3.0', 'N:;Ona\\; Foto\\, UAB;;;', 'FN:Ona\\; Foto\\, UAB', 'NOTE:A\\nB',
      'TEL;TYPE=CELL:+37060000000', 'EMAIL;TYPE=INTERNET:ona@x.lt', 'URL:https://pixelforge.pro/ona', 'END:VCARD', '',
    ]);
  });

  it('leaves out what the photographer did not fill in', () => {
    const card = buildContactCard({ name: null, username: 'ona', contactPhone: null }, 'https://pixelforge.pro/ona');
    expect(card).toContain('FN:ona');
    expect(card).not.toMatch(/TEL|EMAIL|NOTE/);
  });
});

describe('phoneHref', () => {
  it('keeps only digits and the plus', () => {
    expect(phoneHref('8 (600) 12-345')).toBe('tel:860012345');
  });
});
