"use client";

import { useEffect } from "react";

/** Reports one visit to the page it sits on, once per tab. Sends the page, any ?ref= code and the referring address. */
export function VisitMark() {
  useEffect(() => {
    const page = window.location.pathname;
    const key = `ssa-visit:${page}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked: count it, at worst once per load.
    }
    const ref = new URLSearchParams(window.location.search).get("ref");
    void fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page, ref, referrer: document.referrer }),
      keepalive: true,
    }).catch(() => {});
  }, []);
  return null;
}
