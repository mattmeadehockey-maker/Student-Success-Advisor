import { useEffect, type RefObject } from "react";

/** The widths where the Advisor is a bottom sheet (Tailwind's max-md). */
export const PHONE_QUERY = "(max-width: 767px)";

/**
 * Keeps the phone's bottom sheet inside what is actually visible. Normally it fills about 90% of the screen; when the
 * keyboard opens the visual viewport shrinks, and the sheet shrinks with it so the message box stays above the
 * keyboard. Sets inline styles on the element (no re-render on every scroll); a larger screen gets none.
 */
export function useSheetViewport(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const vv = window.visualViewport;
    if (!el || !vv) return;
    const phone = window.matchMedia(PHONE_QUERY);
    const apply = () => {
      if (!phone.matches) {
        el.style.removeProperty("top");
        el.style.removeProperty("height");
        el.style.removeProperty("bottom");
        return;
      }
      // Keyboard open: the visual viewport is much shorter than the window. Fill it; otherwise leave a strip of page above.
      const keyboard = window.innerHeight - vv.height > 120;
      const height = keyboard ? vv.height : Math.round(vv.height * 0.9);
      el.style.height = `${height}px`;
      el.style.top = `${vv.offsetTop + vv.height - height}px`;
      el.style.bottom = "auto";
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    phone.addEventListener("change", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      phone.removeEventListener("change", apply);
    };
  }, [ref]);
}
