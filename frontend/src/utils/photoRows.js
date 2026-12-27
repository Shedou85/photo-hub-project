const DEFAULT_RATIO = 1.5;

/**
 * Width / height of a photo, read from the JPEG header of its tiny placeholder.
 * The API has no photo dimensions; this gives them before any image loads,
 * so the gallery never jumps.
 * @param {string|null} lqip - 'data:image/jpeg;base64,...'
 * @returns {number}
 */
export function lqipRatio(lqip) {
  try {
    const bytes = Uint8Array.from(atob(lqip.split(',')[1]), (c) => c.charCodeAt(0));
    let i = 2;
    while (i + 8 < bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1];
      // SOF0–SOF2 hold the image size
      if (marker >= 0xc0 && marker <= 0xc2) {
        const height = bytes[i + 5] * 256 + bytes[i + 6];
        const width = bytes[i + 7] * 256 + bytes[i + 8];
        return width && height ? width / height : DEFAULT_RATIO;
      }
      i += 2 + bytes[i + 2] * 256 + bytes[i + 3];
    }
  } catch { /* no or broken placeholder */ }
  return DEFAULT_RATIO;
}

/**
 * Split photos, in order, into rows of similar height that all fill the full width.
 * @param {number[]} ratios - width / height of every photo
 * @param {number} rowRatio - wanted sum of ratios in a row: higher means lower rows
 * @returns {{index: number, ratio: number}[][]}
 */
export function buildPhotoRows(ratios, rowRatio) {
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  const rowCount = Math.max(1, Math.round(total / rowRatio));
  const rows = Array.from({ length: rowCount }, () => []);
  let before = 0;
  ratios.forEach((ratio, index) => {
    const row = Math.floor(((before + ratio / 2) / total) * rowCount);
    rows[Math.min(row, rowCount - 1)].push({ index, ratio });
    before += ratio;
  });
  return rows.filter((row) => row.length > 0);
}
