/** The email colours and type, taken from the site's theme (src/app/globals.css) so mail looks like the product. */

export const COLORS = {
  page: "#f5f5f7",
  card: "#ffffff",
  border: "#e6e2d8",
  text: "#1d1d1f",
  muted: "#6e6e73",
  primary: "#7d6035",
  onPrimary: "#ffffff",
  accent: "#f1eadb",
  // Dark mode (clients that honour prefers-color-scheme; others keep the light look).
  darkPage: "#0a0a0c",
  darkCard: "#17171a",
  darkBorder: "#2a2a2e",
  darkText: "#f5f5f7",
  darkMuted: "#a1a1a6",
  darkPrimary: "#c9a96e",
  darkOnPrimary: "#1d1d1f",
  darkAccent: "#26221a",
} as const;

export const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const APP_NAME = "Student Success Advisor";
export const CARD_WIDTH = 560;
