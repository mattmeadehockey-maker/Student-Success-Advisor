import { describe, expect, it } from "vitest";
import { applyThemeScript, resolveTheme, savedTheme, THEME_STORAGE_KEY } from "./theme";

/** Runs the head script against a stand-in page: what it saved, what the device prefers. */
function runScript(saved: string | null, deviceDark: boolean, storageThrows = false) {
  const classes = new Set<string>();
  const root = {
    classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
    style: { colorScheme: "" },
  };
  const localStorage = {
    getItem: (k: string) => {
      if (storageThrows) throw new Error("blocked");
      return k === THEME_STORAGE_KEY ? saved : null;
    },
  };
  const matchMedia = (q: string) => ({ matches: q === "(prefers-color-scheme: dark)" && deviceDark });
  new Function("localStorage", "matchMedia", "document", applyThemeScript)(localStorage, matchMedia, {
    documentElement: root,
  });
  return { dark: classes.has("dark"), colorScheme: root.style.colorScheme };
}

describe("theme", () => {
  it("follows the device until a theme is picked, then the pick", () => {
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("ignores a saved value that isn't a theme", () => {
    expect(savedTheme("purple")).toBeNull();
    expect(resolveTheme("purple", true)).toBe("dark");
  });

  it("applies the same rule before first paint", () => {
    expect(runScript(null, false)).toEqual({ dark: false, colorScheme: "light" });
    expect(runScript(null, true)).toEqual({ dark: true, colorScheme: "dark" });
    expect(runScript("light", true)).toEqual({ dark: false, colorScheme: "light" });
    expect(runScript("dark", false)).toEqual({ dark: true, colorScheme: "dark" });
  });

  it("leaves the page alone when storage is blocked, rather than failing", () => {
    expect(runScript(null, true, true)).toEqual({ dark: false, colorScheme: "" });
  });
});
