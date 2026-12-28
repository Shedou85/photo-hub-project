/** A YYYY-MM-DD date written out in the interface language. It has no time, so no time zone shifts it. */
export function formatPlainDate(date, locale) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' });
}

/** The local date some days from now, as YYYY-MM-DD. */
export function plainDateIn(days, from = new Date()) {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
