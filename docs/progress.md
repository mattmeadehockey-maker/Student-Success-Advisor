# Progress: demo first minute (branch demo-first-minute)

Status: all four phases built and checked in the browser on a copy of the demo database. Not pushed, not deployed.

## Commits
1. Pure hook-sentence function and tests (reachable, safe, out of reach, fallback to the worst course).
2. and 3. The four-step intro in `src/features/demo/components/demo-guide.tsx`, data in
   `src/features/demo/data/intro.ts`, wired into `DemoGuideSlot` in `src/app/(app)/layout.tsx`. Old seven stops
   removed. (Phases 2 and 3 landed in one commit: the intro was not worth showing without the slider and the answer.)
4. `DEMO_STARTS` 6 to 60 an hour, a cleanup test, the demo bar's sign-up link, docs.

Checks: tsc, eslint and vitest pass (160+ files).

## Browser steps (dev server on port 3300, copy of data/demo.db)
1. 375px, /demo: intro starts on step 1 by itself; the sentence is about CHEM 201 and matches the course page
   ("A B+ is out of reach in CHEM 201. A B needs 95% on Final Exam.").
2. Step 2: Home and End keys on the slider: 0% gives 59.3% F, GPA 2.50; 100% gives 84.3% B, GPA 3.36. The course
   page's What-if gives 84.3% (B) for 100%. Same numbers announced in an `aria-live` region, rule note shown.
3. Step 3: tap the question: the sample answer shows at once with the "sample answer" line, fits the screen.
4. Step 4: Create an account links to `/signup?ref=demo`. Look around closes it and stays on `/`. Reload: it does not
   return. The Guide button brings it back.
5. 1280px: same steps; the card is 560px wide and centred.
6. "Brand-new account": no intro and no Guide button.
7. Signed in, /demo?peek=1: step 4 says "This is a sample." with "Back to my account" (`/demo/exit`).
8. /demo opened 8 times in a row without cookies: all 303, no "Too many demos".
9. Admin counts: a second test account that came through `/signup?ref=demo` stored `signup_ref = demo`.
   (The first account on an empty database stores none: it is the set-up account.) Dev mode prints emails, nothing
   was sent.

## Not checked
- Dark mode and the 44px thumb were looked at only in the phone-sized screenshots, not measured in code (the CSS asks
  for 44px). Safari and real touch were not tried.
- Reduced motion: the intro has no animation at all, so there is nothing to switch off.

## README refresh (branch readme-refresh, 2026-12-14)

README.md only; no code changed. Each section was checked against the code, not the old docs.
- Menu, Gradebook tabs (Courses, GPA, Degree; Habits now in Journal), Settings page names (`menu.ts`, `gradebook/routes.ts`).
- Accounts: sign-up is email and password; the sign-in box still takes a username for older accounts (`auth/actions.ts`).
- Setup is 5 steps (`home/lib/setup-steps.ts`). Pasting grades is gone; screenshots only.
- Added sections: Course finished and graded, Degree (and plan), Files, The Advisor (sources, human-advisor brief),
  Email (11 kinds, levels, off by default), For schools, Admin (Home, Organizations, People, Platform), Demo.
- Env table: added `HOSTED_GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBED_MODEL`, `BACKUP_KEY`,
  `RESEND_WEBHOOK_SECRET`, `VAPID_*`; moved Admin → Site to Admin → Platform → Site.
- Not checked in a running app: only read from code. Microsoft sign-in, Workday and school Canvas are stated as untested.
