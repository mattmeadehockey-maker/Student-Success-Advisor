import type { MetadataRoute } from "next";

/**
 * Lets a phone "Add to Home Screen" the site as an app: its own name and icon, no browser bar. Colours are the light
 * theme's page and accent colours in src/app/globals.css. Served at /manifest.webmanifest, open without a session.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Student Success Advisor",
    short_name: "SS Advisor",
    description: "Know where every grade stands.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#7d6035",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // The mark sits inside the middle 60%, so a phone can crop the icon to a circle or rounded square.
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
