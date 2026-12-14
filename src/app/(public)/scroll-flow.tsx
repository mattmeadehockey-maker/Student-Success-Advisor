"use client";

import { useEffect } from "react";

/**
 * Turns on the scroll-in motion for the page it sits in. Elements marked data-reveal start hidden (see globals.css) and
 * get data-in the first time they are about 15% in view. Nothing is hidden until this runs, so with scripts off, or if
 * it fails, every section simply shows; with reduced motion on, the stylesheet ignores all of it.
 */
export function ScrollFlow() {
  useEffect(() => {
    const root = document.documentElement;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            (e.target as HTMLElement).setAttribute("data-in", "");
            seen.unobserve(e.target);
          }
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    root.classList.add("reveal-on");
    for (const el of els) seen.observe(el);
    return () => {
      seen.disconnect();
      root.classList.remove("reveal-on");
    };
  }, []);
  return null;
}
