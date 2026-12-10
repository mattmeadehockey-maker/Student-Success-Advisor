# Progress: new logo (branch logo-swap)

## Old logo, found before changing anything
- lucide `GraduationCap` in: `src/shared/app-shell/nav.tsx` (sidebar brand, mobile header logo), `src/app/(auth)/layout.tsx` (sign-in/sign-up),
  `src/app/(public)/landing.tsx` (/welcome and /babson header), `src/app/(public)/advisor-preview.tsx` (laptop picture on /welcome),
  `src/app/(public)/babson/page.tsx` (a feature icon, not the logo), `src/app/(app)/preview/page.tsx` (demo card icon, not the logo).
- `src/app/icon.png`, `src/app/apple-icon.png`, `src/app/favicon.ico`, `public/icons/icon-192.png`, `public/icons/icon-512.png` (tab, iPhone, manifest; `public/sw.js` uses icon-192 for notifications).
- `src/app/share-image.tsx`: a plain "S" circle in the social share image (used by opengraph-image and twitter-image).
- `src/shared/email/templates.ts`: name as text only, no picture.
- Nothing baked into an image that could not be regenerated.

## Files changed
- New: `src/shared/brand/logo.tsx` (Logo component), `public/brand/mark-light.svg`, `mark-dark.svg`, `mark-currentcolor.svg` (unused for now), `src/app/icon.svg`.
- Replaced: `src/app/favicon.ico`, `src/app/apple-icon.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`. Removed: `src/app/icon.png`.
- Edited: nav.tsx, (auth)/layout.tsx, landing.tsx, advisor-preview.tsx, share-image.tsx, email/templates.ts; babson/page.tsx and (app)/preview/page.tsx (cap icon swapped for Award / UserRound).
- Not used: the horizontal logo SVGs (real text is used in the app; emails and the share image use the 192px PNG icon + real text).

## Browser steps (demo database, dev-demo on port 3100)
1. /welcome light: new A mark in the header and in the laptop picture. Toggling the `dark` class swaps both to mark-dark.svg.
2. /babson, /login, /signup, /demo HTML: new mark present, no graduation-cap icon.
3. In-app header (via /demo) in dark theme shows the dark mark.
4. Head links: icon.svg, favicon.ico, apple-icon.png all return 200; manifest lists the new 192/512 icons; /opengraph-image returns 200.
5. tsc, eslint and vitest (1315 tests) pass.
6. A hard refresh is still the owner's check: browsers cache favicons for a long time (file names carry a hash, so the new one should load).
