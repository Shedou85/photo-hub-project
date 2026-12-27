import { describe, it, expect } from 'vitest';
import { buildPhotoRows, lqipRatio } from './photoRows';
import { readableTextColor } from './brandingUtils';

const jpeg = (width, height) => {
  const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, height, 0, width, 1, 0, 0, 0];
  return `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
};

describe('lqipRatio', () => {
  it('reads the size from the JPEG header', () => {
    expect(lqipRatio(jpeg(20, 30))).toBeCloseTo(2 / 3);
  });

  it('falls back to 3:2 without a usable placeholder', () => {
    expect(lqipRatio(null)).toBe(1.5);
    expect(lqipRatio('data:image/jpeg;base64,AAAA')).toBe(1.5);
  });
});

describe('buildPhotoRows', () => {
  it('keeps every photo once and in order', () => {
    const ratios = Array.from({ length: 23 }, (_, i) => (i % 3 ? 1.5 : 0.67));
    const indices = buildPhotoRows(ratios, 3.4).flat().map((photo) => photo.index);
    expect(indices).toEqual(ratios.map((_, i) => i));
  });

  it('splits four landscape photos into two even rows', () => {
    expect(buildPhotoRows([1.5, 1.5, 1.5, 1.5], 3.4).map((row) => row.length)).toEqual([2, 2]);
  });

  it('handles one photo and none', () => {
    expect(buildPhotoRows([0.67], 3.4)).toHaveLength(1);
    expect(buildPhotoRows([], 3.4)).toEqual([]);
  });
});

describe('readableTextColor', () => {
  it('picks the text color with more contrast', () => {
    expect(readableTextColor('#ffff00')).toBe('#000000');
    expect(readableTextColor('#fff')).toBe('#000000');
    expect(readableTextColor('#1e3a8aff')).toBe('#ffffff');
  });
});
