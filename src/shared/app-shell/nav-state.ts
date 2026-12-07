/** localStorage key for the menu's open/closed state (shared by the layout's script and NavToggle). */
export const NAV_STORAGE_KEY = "nav";

/**
 * localStorage key for the order of the menu's links (a JSON array of their addresses). "-v2" since the menu became
 * Home, Courses, Insights, Journal, Planner, Data (it is now Home, Courses, Planner, Journal, Settings; saved addresses that are no longer links are dropped): an order saved for the old four links starts over from the new one.
 */
export const NAV_ORDER_KEY = "nav-order-v2";

/**
 * The menu's links in the order the student chose. Saved addresses that are no longer links are dropped, repeats are
 * ignored, and any link the saved order doesn't mention (a new one) goes at the end in its default position.
 */
export function orderedHrefs(defaults: readonly string[], saved: unknown): string[] {
  const known = new Set(defaults);
  const out: string[] = [];
  if (Array.isArray(saved)) {
    for (const h of saved) if (typeof h === "string" && known.has(h) && !out.includes(h)) out.push(h);
  }
  for (const h of defaults) if (!out.includes(h)) out.push(h);
  return out;
}

/** The order after moving `href` to position `to` (clamped to the ends). Unchanged if `href` isn't in it. */
export function moveHref(order: readonly string[], href: string, to: number): string[] {
  const from = order.indexOf(href);
  if (from < 0) return [...order];
  const next = order.slice();
  next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, href);
  return next;
}
