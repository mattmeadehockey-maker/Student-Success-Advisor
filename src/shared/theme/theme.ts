/**
 * Light or dark. Until the student picks one, the app follows the device's setting; a pick is remembered in this
 * browser (localStorage). The `dark` class on <html> switches every colour token (globals.css).
 */

export type Theme = "light" | "dark";

/** localStorage key for the picked theme (shared by the root layout's script and the theme button). */
export const THEME_STORAGE_KEY = "theme";

/** The saved pick, if it is one; anything else means "follow the device". */
export function savedTheme(value: unknown): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** The theme to show: the saved pick, else the device's preference. */
export function resolveTheme(saved: unknown, deviceDark: boolean): Theme {
  return savedTheme(saved) ?? (deviceDark ? "dark" : "light");
}

/** Applies the theme before first paint, so a dark page never flashes white. Runs as an inline script in <head>. */
export const applyThemeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}`;
