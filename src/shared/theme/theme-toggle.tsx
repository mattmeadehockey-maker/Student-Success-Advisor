"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { resolveTheme, THEME_STORAGE_KEY, type Theme } from "./theme";

const DEVICE_DARK = "(prefers-color-scheme: dark)";
const CHANGED = "themechange";

function apply(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

/** Remembers a pick ("system" forgets it, so the page follows the device again) and applies it at once. */
export function chooseTheme(choice: Theme | "system") {
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Not remembered, but still switched for this page.
  }
  apply(choice === "system" ? (window.matchMedia(DEVICE_DARK).matches ? "dark" : "light") : choice);
  window.dispatchEvent(new Event(CHANGED));
}

/** What the student picked in this browser, or "system" when they haven't. */
export function themeChoice(): Theme | "system" {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function subscribeTheme(onChange: () => void) {
  return subscribe(onChange);
}

function current(): Theme {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Storage blocked: follow the device.
  }
  return resolveTheme(saved, window.matchMedia(DEVICE_DARK).matches);
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DEVICE_DARK);
  // With no pick saved, a change of the device's setting changes the page too.
  const onDevice = () => {
    apply(current());
    onChange();
  };
  media.addEventListener("change", onDevice);
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onDevice);
  return () => {
    media.removeEventListener("change", onDevice);
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onDevice);
  };
}

/** The top bar's light / dark switch. One click switches and remembers the pick in this browser. */
export function ThemeToggle() {
  // Before hydration the server can't know the theme; the button then says what the light theme would.
  const theme = useSyncExternalStore(subscribe, current, () => "light" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => chooseTheme(next)}
      aria-label={next === "dark" ? "Switch to the dark theme" : "Switch to the light theme"}
      title={next === "dark" ? "Dark theme" : "Light theme"}
      className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      {theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  );
}
