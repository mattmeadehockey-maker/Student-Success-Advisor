/** localStorage key holding the ids of the warnings the student has hidden (a JSON array of strings). */
export const HIDDEN_STORAGE_KEY = "hidden-warnings";

/** Fired on window when a warning is hidden or the hidden ones are restored. */
export const HIDDEN_EVENT = "hidden-warnings-change";

/** The id of the <style> element that hides them; the script below creates it and Hideable keeps it current. */
export const HIDDEN_STYLE_ID = "hidden-warnings-style";

/** Ids are written into a CSS selector, so only these characters are allowed. */
export const safeId = (id: string) => id.replace(/[^a-zA-Z0-9:_-]/g, "-");

/** The CSS that hides each warning with one of these ids. */
export const hiddenCss = (ids: readonly string[]) =>
  ids.map((id) => `[data-hideable="${safeId(id)}"]{display:none!important}`).join("");

/**
 * Hides the saved warnings before first paint (the root layout runs it), so a hidden warning never flashes. It writes
 * the same rules `hiddenCss` does.
 */
export const restoreHiddenScript = `try{var h=JSON.parse(localStorage.getItem(${JSON.stringify(HIDDEN_STORAGE_KEY)})||"[]");var s=document.createElement("style");s.id=${JSON.stringify(HIDDEN_STYLE_ID)};s.textContent=h.map(function(i){return '[data-hideable="'+String(i).replace(/[^a-zA-Z0-9:_-]/g,"-")+'"]{display:none!important}'}).join("");document.head.appendChild(s)}catch(e){}`;

export function readHidden(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(HIDDEN_STORAGE_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Saves the list, updates the page's hiding rules at once, and tells every Hideable and the restore button. */
export function writeHidden(ids: string[]) {
  try {
    localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Private mode etc.: it still hides for this visit.
  }
  let style = document.getElementById(HIDDEN_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = HIDDEN_STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = hiddenCss(ids);
  window.dispatchEvent(new Event(HIDDEN_EVENT));
}
