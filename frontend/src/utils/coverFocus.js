/** Part of the cover kept visible until the photographer chooses another: faces are mostly in the upper half. */
export const DEFAULT_COVER_FOCUS = { x: 50, y: 30 };

/** Style that keeps the chosen point in view when `object-cover` crops the photo. */
export function focusPosition(focus) {
  const { x, y } = focus || DEFAULT_COVER_FOCUS;
  return { objectPosition: `${x}% ${y}%` };
}
