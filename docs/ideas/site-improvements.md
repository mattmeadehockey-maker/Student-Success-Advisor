# Ways to improve Student Success Advisor

Written 2026-12-09 and revised the same day after the owner answered a round of questions. It is based on the code of
`ux-overhaul` (commit 11f52aa): `src/`, `drizzle/` (migrations to `0038_course_goals`), `package.json`, `fly.toml`,
`Dockerfile`, `deploy/` and the docs. It assumes `ux-overhaul` and the saved-chats branch (migrations 0039 and 0040)
are both merged and live, as planned.

## What this list is for

- **Goal for the next 3 months: more students.** Start at Babson and stay usable at any Canvas school. There is no
  fixed launch date, so ship things as they're ready.
- **Budget: up to about $20 a month.** Every idea with a running cost says what it costs. The main list costs about
  $10 a month in total (see [Running costs](#running-costs)).
- **Who acts on it:** the owner, through Claude sessions, about 15+ hours a week. Each idea in the main list has a
  brief you can paste into a new session.
- **Rules:** the app should feel calm and premium. "At most 3 tabs" and "one question per page" are guidelines now,
  not hard rules. Ideas that were ruled out before (streaks, third-party analytics, sharing) are now judged on their
  merits. Three things stay removed: the study plan and its scheduler, Insights and Statistics, and "vs the class"
  comparisons.
- **Live site:** `master` deploys to Fly. The repository's default branch is `main`, but that is not what's live.

**Key.** Effort: **S** = up to a day, **M** = a few days, **L** = a week or more. Impact: **low**, **med** or
**high**, judged against the goal. **$** = running cost per month, when there is one.

## Shared rules for every brief

Every brief ends with "Follow the shared rules in docs/ideas/site-improvements.md". These are the rules it means:

1. Read `AGENTS.md`. Before changing framework-level code, read the guide for this Next.js version in
   `node_modules/next/dist/docs/`.
2. Scope every query on student data by `student_id`. Any new table that belongs to a student must be seeded and
   checked in `src/shared/isolation.test.ts`, and deleted when the account is.
3. Use the words in `docs/glossary.md` in labels, messages and code names.
4. New migrations come after `0040`. Never touch `data/app.db` from tests.
5. Edit files with the editor tools, not PowerShell. Run `npx prettier --write --print-width 120` on the files you
   touched, and no others.
6. Before committing, run `npm run typecheck`, `npm run lint` and `npm test`. Check visible changes in the browser
   against a copy of `data/demo.db`.
7. Commit on your own branch. Don't push and don't deploy: `master` is the live site, and deploying is the owner's
   step.

---

## Top 10 to do first

| #   | Idea                                                   | Effort | Impact | $    | Why now                                                                                            |
| --- | ------------------------------------------------------ | ------ | ------ | ---- | -------------------------------------------------------------------------------------------------- |
| 1   | [G10](#g10) Switch to studentsuccessadvisor.com        | S      | high   | 0    | It loads on campus now. A real domain is the first thing a new student judges.                     |
| 2   | [I1](#i1) A public landing page, with a Babson version | M      | high   | 0    | Today a shared link lands on a sign-in form with no explanation.                                   |
| 3   | [I3](#i3) Guided Gemini key setup                      | S      | high   | 0    | Making a Google key is the hardest step for a new student. `verifyGeminiKey` already exists.       |
| 4   | [M1](#m1) Web app manifest and real icons              | S      | high   | 0    | Students use phones. "Add to Home Screen" should give an app, not a bookmark.                      |
| 5   | [I2](#i2) A demo anyone can try, without signing up    | M      | high   | 0    | Demo mode already exists for admins. Opening it to visitors turns the pitch into a click.          |
| 6   | [D1](#d1) Activation funnel in Admin                   | S      | high   | 0    | With under 10 users, it shows exactly where each one stalled, from tables that already exist.      |
| 7   | [N1](#n1) Weekly email digest                          | M      | high   | 0    | One calm email a week brings students back. Resend's free tier covers it.                          |
| 8   | [G1](#g1) Off-site backups                             | M      | high   | ~0–1 | Every backup sits on the same volume as the live database. Growth means more data to lose.         |
| 9   | [G2](#g2) CI on every push                             | S      | high   | 0    | There is no `.github/`, and more sessions shipping growth work means more chances to break things. |
| 10  | [I6](#i6) A Babson preset at sign-up                   | M      | med    | 0    | Babson students get their honors lines and rules without typing them in.                           |

Close behind: [N2](#n2) calendar feed, [I5](#i5) invite a classmate, [K1](#k1) rate an answer.

## Contents

**Main list (40 ideas, each with a brief)**

1. [Launch basics](#launch-basics)
2. [Growth and onboarding](#growth-and-onboarding)
3. [Reaching students between visits](#reaching-students-between-visits)
4. [Mobile](#mobile)
5. [Learning from use](#learning-from-use)
6. [Trust](#trust)
7. [Safety basics](#safety-basics)
8. [Advisor quality](#advisor-quality)
9. [Grade maths](#grade-maths)

**Appendix (115 ideas, one line each)**: [audits](#appendix-audits), [features](#appendix-features),
[analytics](#appendix-analytics), [architecture](#appendix-architecture), [efficiency and
cost](#appendix-efficiency-and-cost), [ops](#appendix-ops), [testing](#appendix-testing),
[growth](#appendix-growth), [mobile](#appendix-mobile), [Advisor](#appendix-advisor),
[design](#appendix-design), [docs](#appendix-docs), [trust](#appendix-trust).

[Running costs](#running-costs) · [Open questions](#open-questions)

---

# Main list

## Launch basics

<a id="g10"></a>

### G10. Switch to studentsuccessadvisor.com · S · high · $0

The domain now loads on campus Wi-Fi. A link that reads `studentsuccessadvisor.com` looks like a product, and email
links that match the sending domain (`mail.studentsuccessadvisor.com`) are less likely to land in spam. Branch
`custom-domain` (commit 4b2e98b) has the switch-over: `src/shared/lib/canonical-host.ts`, its test, `APP_URL` and
`REDIRECT_FROM_HOSTS`. That branch is older than `master`, so it needs rebasing first.

```text
Task: bring branch custom-domain up to date with master so the site can move to studentsuccessadvisor.com.
Files: src/shared/lib/canonical-host.ts and its test (from custom-domain), fly.toml (APP_URL, REDIRECT_FROM_HOSTS),
src/proxy.ts or wherever the branch wires the redirect, docs/running-the-site.md, docs/project-overview.md.
Steps: make a new branch from master, cherry-pick or re-apply 4b2e98b, resolve conflicts, keep /healthz answering on
fly.dev (Fly's health check calls it there) and confirm email links use APP_URL.
Done when: tests pass; a unit test shows fly.dev and www redirect 307 to the apex while /healthz does not; the docs
say the domain is live; the overview's "Custom domain" row and open item are updated.
Verify: npm test; read the redirect code path for /healthz.
Do not deploy: list the owner's deploy steps at the end of your report.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="m1"></a>

### M1. Web app manifest and real icons · S · high · $0

Students live on their phones. With a manifest, "Add to Home Screen" gives an icon, a name and a full-screen window,
and the app feels installed. Today `public/` holds only the create-next-app SVGs (`next.svg`, `vercel.svg`,
`file.svg`, `globe.svg`, `window.svg`), and `src/app/favicon.ico` may still be the default.

```text
Task: make the site installable on phones and give it its own icons.
Files: new src/app/manifest.ts (name "Student Success Advisor", short_name "SS Advisor", start_url "/", display
"standalone", theme and background colours from src/app/globals.css), new src/app/icon.png (512) and
src/app/apple-icon.png (180), replace src/app/favicon.ico if it is Next's default, delete the unused starter SVGs in
public/ (grep first to confirm nothing uses them), src/app/layout.tsx (themeColor via the viewport export if needed).
Make the icon simple and calm (a monogram or a small mark in the app's accent colour); show it to the owner as an
image before committing.
Done when: /manifest.webmanifest is served without a session (check the proxy matcher in src/proxy.ts skips it, as
it skips paths with a dot), Chrome's Application panel shows the manifest as installable, the starter SVGs are gone.
Verify: npm run build && npm start, open the browser pane, read the manifest, screenshot the installed-app prompt or
the Application panel.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i7"></a>

### I7. Link previews that show the product · S · med · $0

Students share links in group chats, and a blank preview card gets ignored. An Open Graph image and title make the
link look like what it is.

```text
Task: add an Open Graph image and metadata so shared links show a proper card.
Files: new src/app/opengraph-image.tsx (Next's ImageResponse: app name, one line "Know where every grade stands",
calm background), src/app/layout.tsx (metadata.openGraph and twitter card; also fix metadata.description, which
still says "What to work on today", a removed plan feature). If the landing page (I1) exists, give it its own image.
Done when: /opengraph-image returns a PNG without a session; the description matches today's app.
Verify: npm run build; fetch the image in the browser pane and screenshot it.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Growth and onboarding

<a id="i1"></a>

### I1. A public landing page, with a Babson version · M · high · $0

Anyone without a session is sent from `/` to `/login` (`src/proxy.ts`). Before signing up, a visitor should see:

- three lines on what the app does
- one real screenshot taken from the demo
- what data goes where (your own Gemini key, encrypted Canvas token)
- "Create an account" and "Try the demo"

A `/babson` version can name Babson's grade scale and honors lines, so a Babson student sees it was built for them.

```text
Task: add a public landing page at /welcome and a Babson version at /babson, and send signed-out visitors there.
Files: src/proxy.ts (PUBLIC_PATHS: add /welcome, /babson; when there is no session and the path is "/", redirect to
/welcome instead of /login), new route group src/app/(public)/ with layout.tsx, welcome/page.tsx, babson/page.tsx,
src/app/(auth)/layout.tsx (link back to /welcome). Content: what it does, a screenshot from data/demo.db (put the
image in public/), privacy in two lines (link /privacy), buttons to /signup and to the demo (I2) if it exists.
Keep it to one screen on desktop and calm; Babson page names Babson but not with Babson's logo or branding.
Done when: a signed-out visit to / lands on /welcome; signed-in / is still the Advisor; /babson renders;
/login and /signup still work; no page under (app) became public.
Verify: unit test for the proxy rule (signed-out "/" → /welcome, other private paths → /login); browser pane
signed out and signed in, phone width and desktop; screenshots.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i2"></a>

### I2. A demo anyone can try, without signing up · M · high · $0

Demo mode already exists, but only for admins. `src/shared/data/demo.ts` has `createDemoStudent`, the `ssa_demo`
cookie and `deleteDemoStudents`. Opening a read-only demo to visitors lets them see a full Gradebook, course Outlook
and Calendar before handing over a Canvas token.

```text
Task: let a signed-out visitor open a read-only demo from the landing page.
Files: src/shared/data/demo.ts (today admin-only via activeDemoStudent(isAdmin)), src/proxy.ts (a /demo entry path
and the demo cookie counting as access to (app) pages), src/shared/data/courses.ts (getCurrentStudent returns the
demo student for a demo visitor), every server action entry point (refuse writes in demo; find one shared place,
e.g. a guard used by getCurrentStudent's callers in actions), src/app/(app)/layout.tsx (a "You're in the demo —
create an account" banner), src/shared/auth/rate-limit.ts (cap demo creations per IP), a nightly cleanup calling
deleteDemoStudents for demos older than a day (hook into the backup loop in src/features/data/lib/backup-cli.ts).
Rules: the demo never calls Gemini (show a sample answer or a "needs your own key" note), never syncs Canvas, never
sends email; demo rows never appear in Admin counts.
Done when: /demo opens Gradebook as "Demo Student"; any attempt to save shows "This is the demo"; isolation test
covers demo students; old demos are deleted by the nightly job.
Verify: tests for the write guard and cleanup; browser pane signed out → /demo → click around → try to edit a score.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i3"></a>

### I3. Guided Gemini key setup · S · high · $0

To make a key, a new student has to leave the app, open Google AI Studio and paste the key back. This is the hardest
step in sign-up. A short guide with screenshots, a test button that calls the existing `verifyGeminiKey`, and a plain
line ("free on Google's free tier; here's what it can see") keeps students moving.

```text
Task: turn the AI key page into a three-step guide that ends with a tested key.
Files: src/app/(app)/settings/ai/page.tsx, src/shared/gemini/gemini-key-form.tsx, src/shared/gemini/verify.ts
(verifyGeminiKey, reuse), src/shared/gemini/needs-key-note.tsx (link to the guide), src/features/home/lib/setup.ts
(the setup step's wording). Steps: 1 open AI Studio (link opens in a new tab), 2 create a key (one screenshot per
step, stored in public/help/), 3 paste and test. Show the result in words ("Key works — the Advisor is ready").
State what is sent to Google and that free-tier prompts may be used by Google to improve its products (check
Google's current terms and link them).
Done when: a new student can follow it without leaving confused; a bad key shows what to fix.
Verify: browser pane with a fake key (expect the clear error); test the form's states if logic was added.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i4"></a>

### I4. Show grades before the syllabus is in · S · med · $0

A student who links Canvas but hasn't uploaded syllabi should still see their courses and scores at once, using
Canvas's own assignment groups and marked "until your syllabus is in". The first visit then shows something useful,
not a to-do list.

```text
Task: when a course has Canvas data but no confirmed syllabus, show its grade from Canvas's groups, clearly labelled.
Files: src/features/data/canvas/reconcile.ts (Canvas groups and apply_assignment_group_weights), src/features/
courses/components/courses-tab.tsx and course pages, src/shared/grades/engine.ts (no change to the maths; feed it
Canvas weights as a provisional source), src/features/home/lib/setup.ts. The syllabus stays the source of truth:
the moment a syllabus is confirmed, its categories replace the provisional ones.
Done when: a Canvas-only course shows a grade with "From Canvas — upload the syllabus to confirm"; nothing is written
to grading_categories until a syllabus is applied (or say clearly if the current design already writes them).
Verify: tests on a course with Canvas groups and no syllabus; browser check on demo data with one syllabus removed.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i5"></a>

### I5. Invite a classmate · S · med · $0

Word of mouth is how a campus app spreads. Settings gets an "Invite a classmate" link built on the existing invites
code (`createInvite`, `consumeInvite` in `src/shared/auth/invites.ts`). It works even when sign-up is open, and it
records `heard_from = "invite"`. The inviter sees only "accepted" or "not yet".

```text
Task: let a student make a personal invite link and see whether it was used.
Files: src/shared/auth/invites.ts (reuse createInvite/consumeInvite/listInvites; add an inviter id if missing, with
a migration after 0040), src/app/(app)/settings/account/page.tsx (a small card), src/app/(auth)/signup/page.tsx
(accept ?invite=CODE when sign-up is open, prefill heard_from "invite"), src/shared/auth/signup-policy.ts (an invite
still works in "open" mode). Limit: 20 open invites per student. Copy button, no email sending.
Done when: a link from student A lets B sign up with heard_from "invite"; A sees "accepted"; A never sees B's data.
Verify: tests for invite creation, use, the cap and isolation; browser flow on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i6"></a>

### I6. A Babson preset at sign-up · M · med · $0

The GPA scale already defaults to Babson's. The honors lines (suggested 3.30, 3.50 and 3.75), the credits to
graduate and the withdrawal and repeat rules are typed in by each student. Offering "I'm at Babson" as a choice at
sign-up fills them in, and the profile already stores `account_profiles.school`. Other schools stay neutral, as
decided.

```text
Task: add an optional "Babson preset" that fills the honors lines, credits to graduate and grade rules.
Files: new src/shared/gpa/presets.ts (one preset object; the owner must confirm every number — leave TODO values and
list them in your report if not given), src/shared/gpa/honors.ts (DEFAULT_HONORS, gpaLines), src/shared/gpa/scale.ts
(DEFAULT_SCALE_ROWS), the profile step in src/features/home/components/profile-form.tsx or sign-up, src/app/(app)/
settings/grading (an "Apply Babson preset" button that shows what will change before applying).
Never overwrite values the student already set without showing them first.
Done when: a new Babson student gets the lines filled; an existing student can apply it with a preview; non-Babson
students see no change.
Verify: unit tests for applying the preset over empty and filled settings; browser check.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i8"></a>

### I8. Empty states that teach one thing · S · med · $0

New students meet empty pages. Each one should name the next action and link to it ("No courses yet: link Canvas or
upload a syllabus"). That way, no first visit ends at a blank page.

```text
Task: give every page that can be empty a one-line next step with a link.
Files: src/shared/app-shell/no-data.tsx, src/shared/semester/empty-semester.tsx, the Gradebook tabs
(src/features/courses/components/courses-tab.tsx, src/features/progress/components/gpa-tab.tsx, habits-tab.tsx),
src/app/(app)/calendar/page.tsx, src/app/(app)/journal/page.tsx, src/app/(app)/notifications/page.tsx.
Use src/features/home/lib/setup.ts (nextStep) so the suggested action matches the setup checklist.
Done when: each page with no data shows one sentence and one link; wording follows docs/glossary.md.
Verify: run against an empty account on a copy of demo.db (npm run db:fresh on a copy) and screenshot each page.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i9"></a>

### I9. A campus kit · S · med · $0

A one-page handout and a 60-second clip for RAs, tutors, orientation leaders and club presidents. It covers what the
app does, that the student owns their data, and that it's free. The recorded pitch demo is the starting point. This
is writing, not code.

```text
Task: write a campus kit the owner can hand out at Babson.
Files: new docs/growth/campus-kit.md: a one-page flyer text (headline, three benefits, privacy line, link with a ref
code), a 60-second script for a short clip, three message templates (group chat, club email, RA board), and a
checklist of Babson channels to try (see I11). Use the app's real features only; check them against the code.
Done when: the owner can copy each piece as is. No app code changes.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="i11"></a>

### I11. Track which campus channels work · S · med · $0

With growth starting at Babson, the owner needs to know which channel brought each sign-up: a club email, an
orientation table, a professor's mention. A `?ref=` code on links, kept with the profile's `heard_from_note`, and a
weekly table in Admin answer that without tracking anyone.

```text
Task: let links carry a short ref code and show sign-ups by code in Admin.
Files: src/app/(auth)/signup/page.tsx (read ?ref=, keep it through sign-up in a short-lived cookie or hidden field),
src/shared/db/schema.ts (account_profiles.heard_from / heard_from_note already exist; add a ref column only if the
note is the wrong place), src/app/(app)/admin/scoreboard/page.tsx (sign-ups by ref and by heard_from, per week).
Ref codes are plain words (e.g. "orientation", "finclub"); limit to 32 safe characters.
Done when: signing up via /welcome?ref=finclub shows under "finclub" in Admin.
Verify: unit test for ref parsing; browser flow on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Reaching students between visits

<a id="n1"></a>

### N1. Weekly email digest · M · high · $0

One opt-in email on Sunday evening, in the app's calm voice:

- what's due this week
- scores posted since last week, and how each course moved
- any course whose likely finish crossed a letter

It brings students back without nagging. At under 10 users, Resend's free 3,000 emails a month is far more than
enough.

```text
Task: send an opt-in weekly digest by email.
Files: src/shared/email/templates.ts (new digestMessage; follow verifyEmailMessage's shape), src/shared/email/send.ts
(sendEmail, reuse), src/features/notifications/due.ts (dueNotifications, reuse for "what's due"), the grade engine
for course moves (src/shared/grades), a new setting in src/app/(app)/settings/account (off by default; time zone from
the student), a weekly job: add it next to the backup loop in src/features/data/lib/backup-cli.ts or the alert timer
in src/instrumentation-node.ts (one run per student per week; store last_sent to avoid repeats after a restart).
Include a one-click unsubscribe link (signed token) that works without signing in.
Done when: a test builds the digest for a seeded student; the job sends once per week per opted-in student and
never to unconfirmed emails; unsubscribe works.
Verify: tests with setTransportForTests; run the job once locally with consoleTransport and read the output.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="n2"></a>

### N2. A calendar feed for phones · M · high · $0

Students already live in Google or Apple Calendar. A private, revocable feed URL with every due date, exam and
personal event puts the app's dates where students already look.

```text
Task: add a private .ics feed of the student's due dates, exams and personal events.
Files: new src/app/feeds/[token]/route.ts (serves text/calendar; the proxy matcher in src/proxy.ts skips paths with
a dot, so /feeds/<token>.ics needs no session — the token is the only key), new table calendar_feeds (student_id,
token hash, created_at, revoked_at; migration after 0040), src/features/planner/data/timeline.ts (getTimelineView,
reuse for items), src/app/(app)/settings/canvas or settings/account (create, copy, revoke), src/shared/lib/timezone.ts.
Store only a hash of the token; compare in constant time; rate-limit fetches per token.
Done when: the feed opens in Google Calendar by URL; revoking stops it; isolation test covers calendar_feeds.
Verify: tests for the .ics text (all-day vs timed, time zones) and token checks; fetch the URL in the browser pane.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="n4"></a>

### N4. Score-posted alert with what it did to the course · S · high · $0

"Quiz 4 posted: 88%. COMM 1000 moved from 91.2% to 91.6% (A-)." This is the moment students care about most. The
`grade` notification kind already exists, so the change adds the before and after.

```text
Task: when a sync brings in a new score, add a notification that says how the course grade moved.
Files: src/features/data/canvas/sync.ts (keep each course's grade before the sync), src/features/notifications/
due.ts and store.ts (syncNotifications; the "grade" kind), src/shared/grades/engine.ts (currentGrade, reuse).
Group several scores from one sync into one notification per course. The digest (N1) and push (M3) can reuse it.
Done when: a sync that posts a score creates one notification per course with before/after and letter.
Verify: unit test with a fake sync; browser check of the bell on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="n5"></a>

### N5. Exam heads-up with the score it needs · S · med · $0

Seven days before an exam in `key_dates`: "OIM 2000 exam on Thursday. To keep a B+ you need about 78%." It reuses
the grade engine and needs no new page.

```text
Task: add an exam notification seven days ahead with the score needed to reach the course goal.
Files: src/features/notifications/due.ts (dueNotifications), src/features/planner/plan/exam-title.ts (exam
detection), src/shared/grades/engine.ts (requiredAverage / whatIf), src/shared/grades/goal.ts.
If no goal is set, say what keeps the current letter. If the needed score is above 100%, say so kindly.
Done when: tests cover goal set, no goal, out of reach; the notification resolves after the exam date.
Verify: npm test; bell on a copy of demo.db with an exam moved into next week.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="m3"></a>

### M3. Phone push alerts, opt-in · M · med · $0

A score posted (N4), an exam soon (N5), a Canvas sync that keeps failing. Each push uses the notification text that
already exists. It's off by default and free to send.

```text
Task: add opt-in web push for three notification kinds.
Files: new public/sw.js (push and notificationclick only), new table push_subscriptions (student_id, endpoint,
keys; migration after 0040), src/features/notifications/server.ts and store.ts (send when a new notification of an
allowed kind is saved), src/app/(app)/settings/account (turn on/off, per kind), VAPID keys as Fly secrets (document
in docs/running-the-site.md; ask the owner before adding the web-push package or write the small signing code).
iPhones need the app installed first (M1); say so in the setting.
Done when: a test sends to a fake endpoint; expired subscriptions are removed; isolation test covers the table.
Verify: npm test; browser pane on localhost: allow notifications, trigger one, screenshot.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="n10"></a>

### N10. A read-only link for an advisor or a parent · M · med · $0

Students already screenshot grades for advisor meetings. A time-limited link (7 days) shows the Gradebook's course
cards and GPA, never the journal or chats. Each viewer is a person who might tell another student about the app.

```text
Task: let a student share a read-only, expiring view of their grades.
Files: new table share_links (student_id, token hash, expires_at, revoked_at; migration after 0040), new
src/app/share/[token]/page.tsx (public; render course cards and GPA figures only; small "Made with Student Success
Advisor" footer linking to /welcome), src/proxy.ts (PUBLIC_PATHS prefix for /share/), src/app/(app)/settings/privacy
(create, copy, revoke, list). Never include the journal, chats, notes, uploads or Canvas details.
Done when: a link works until it expires or is revoked; isolation test covers share_links; the page sets no-store.
Verify: tests for token checks and what the page includes; browser pane signed out with a live and an expired link.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="e5"></a>

### E5. Reuse a classmate's confirmed syllabus for the same section · L · high · $0

If a classmate has already confirmed the syllabus for FIN 3520-01 in Fall 2026, the next student can start from that
setup (categories, weights, drops, scale) instead of uploading and reviewing from scratch. A syllabus isn't personal
data, so sharing is opt-in for the first student. The next student still reviews before applying. The more students
join, the better it gets.

```text
Task: let a confirmed syllabus setup be reused by other students in the same course section and term.
Files: src/features/courses/syllabus/service.ts and apply.ts (apply from a shared setup, through the same review
screen), new table shared_syllabi (school, course code, section, term, setup JSON, shared_by, confirmed count;
migration after 0040), src/features/courses/syllabus/components/review-workbench.tsx ("A classmate's setup — check it
against your syllabus"), src/shared/knowledge/library.ts (the school-tagged library is a model for school scoping).
Rules: share only the setup, never the PDF, scores or names; opt-in tick when confirming ("Let classmates start from
this setup"); match on school + normalized code + section + term, never display names; the student still reviews.
Done when: student A shares, student B in the same section sees the offer, applies after review; nothing personal
crosses; deleting A's account keeps the shared setup only if A agreed, without A's id.
Verify: tests for matching, consent and isolation; browser flow with two accounts on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="n15"></a>

### N15. "Weeks on track", a quiet streak · S · med · $0

The rules now allow game mechanics, so one calm one fits: the number of weeks in a row in which every assignment due
was handed in. It's shown as a plain line on the Habits tab, with no badges, confetti or penalty language. It gives
students a reason to come back and look. It can be turned off.

```text
Task: show "Weeks on track: N" on the Habits tab, computed from assignment statuses.
Files: new src/features/progress/lib/weeks-on-track.ts (pure: a week counts when every due assignment that week is
submitted or graded and none is missing; excused work is ignored; the current week counts only once it ends),
src/features/progress/components/habits-tab.tsx (one line with a short "how it's counted" note), a setting to hide it
(src/app/(app)/settings/account). Use the student's time zone for week boundaries (src/shared/lib/timezone.ts).
Done when: tests cover missing, excused, empty weeks and time zones; the line can be hidden.
Verify: npm test; browser check on demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Mobile

<a id="m2"></a>

### M2. One floating button on phones · S · med · $0

On a phone, the Advisor's sparkle button and the journal button both float over content and crowd the bottom of the
screen. One button that opens "Ask the Advisor" or "Add to journal" makes phone pages feel finished.

```text
Task: on narrow screens, merge the chat and journal floating buttons into one.
Files: src/features/chat/components/chat-launcher.tsx, src/features/journal/components/journal-fab.tsx,
journal-launcher.tsx, src/app/(app)/layout.tsx. Desktop keeps today's layout. Keep both actions reachable by
keyboard and screen reader; respect env(safe-area-inset-bottom).
Done when: at 375 px one button shows two choices; desktop unchanged.
Verify: browser pane resized to mobile and desktop; screenshots of both.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="m5"></a>

### M5. The Advisor as a bottom sheet on phones · S · med · $0

The pop-up chat should take most of the screen on a phone, keep the composer above the keyboard, and close with the
back button. Then the Advisor feels like an app.

```text
Task: make the pop-up Advisor a full-height bottom sheet on phones.
Files: src/features/chat/components/chat-launcher.tsx, chat-view.tsx, composer.tsx. Use the visual viewport so the
composer stays above the keyboard; the back button closes the sheet (history state); focus returns to the launcher.
Done when: at 375 px the sheet fills ~90% of the height, the composer is visible while typing, back closes it.
Verify: browser pane in the mobile preset; screenshots open and typing.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Learning from use

<a id="d1"></a>

### D1. Activation funnel in Admin · S · high · $0

Count students at each step:

1. signed up
2. confirmed their email
3. applied a first syllabus
4. linked Canvas
5. set a Gemini key
6. asked the Advisor a first question
7. came back in week 2

Every step can be read from tables the app already has. With under 10 users, it shows exactly where each new student
stalls, and that decides what to fix next.

```text
Task: show an activation funnel on the Admin scoreboard.
Files: new src/shared/usage/funnel.ts (pure, takes db; steps from accounts, email confirmation, syllabus_docs,
student_integrations, gemini key presence, usage_events "chat", return visits), src/app/(app)/admin/scoreboard/page.tsx,
src/features/admin/scoreboard-charts.tsx. Counts only; exclude demo students and admins.
Done when: Admin shows each step's count and the drop between steps, for all time and the last 30 days.
Verify: unit test on an in-memory db with seeded students at different steps; browser check of Admin.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="d2"></a>

### D2. Retention by sign-up week · S · med · $0

A small table of weekly active students by the week they signed up, built from `usage_events`. It answers the first
question any mentor or investor asks: do they come back?

```text
Task: add a cohort retention table to the Admin scoreboard.
Files: src/shared/usage/usage.ts (read helpers), src/app/(app)/admin/scoreboard/page.tsx, src/features/admin/
scoreboard-charts.tsx. Rows = sign-up week, columns = weeks 0–8, cells = share active. Hide cells under 3 students
while numbers are small (say so in a note).
Done when: the table renders from seeded usage; demo students are left out.
Verify: unit test of the cohort maths; browser check.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="d3"></a>

### D3. Count the features the redesign bets on · S · med · $0

`USAGE_FEATURES` still lists `plan`, which was removed. It has no counts for the what-if sliders, the GPA tab, the
notification bell, Library, saved chats or the new outreach (digest opens, feed fetches, invites). Without them, the
owner can't tell which features keep students.

```text
Task: update the usage feature list and record the new features.
Files: src/shared/usage/usage.ts (USAGE_FEATURES, USAGE_LABELS; keep "plan" readable for old rows but stop offering
it), the actions or route handlers to call recordUse from: what-if (course page), GPA tab view, notifications page,
Library add, chat pin/rename (saved chats), digest unsubscribe, feed fetch, invite created/used.
recordUse is best-effort and never throws; keep it that way.
Done when: each listed action increments its counter once per call; Admin shows the new labels.
Verify: unit tests for the list; click through on a copy of demo.db and read usage_events.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="d9"></a>

### D9. Privacy-friendly page analytics · S · med · ~$9

The rules now allow third-party analytics. A cookieless tool like Plausible (about $9 a month) shows which pages are
visited, where visitors come from and how the landing page converts, without personal data. That fills the gap
`usage_events` leaves for signed-out visitors.

```text
Task: add a cookieless analytics script to public pages first (landing, sign-up), optionally to the app.
Files: src/shared/lib/security-headers.ts (allow the provider's script and connect origins in script-src and
connect-src; keep everything else locked), src/app/(public)/layout.tsx and src/app/(auth)/layout.tsx (load the
script with next/script), src/app/privacy/page.tsx (name the provider and what it collects), an env var for the site
domain so local development sends nothing. Ask the owner which provider before adding it.
Done when: visits on production are counted; local and test runs send nothing; CSP still blocks everything else.
Verify: test of the CSP string in security-headers; network tab in the browser pane on a production build.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="k1"></a>

### K1. Rate an Advisor answer · S · high · $0

One tap for thumbs up or down, with an optional reason ("wrong number", "didn't answer", "too long"). The question
and answer are kept with the rating, as the Privacy page will say (P5). It's the only direct signal of whether the
Advisor helps, and it feeds the eval set.

```text
Task: let students rate each Advisor answer and show ratings in Admin.
Files: src/features/chat/components/message.tsx (two small buttons and an optional reason), src/features/chat/
actions.ts (save rating; only on the student's own message), chat_messages (rating, rating_reason, rated_at;
migration after 0040 — check the saved-chats schema first), src/app/(app)/admin/feedback/page.tsx (ratings with the
question and answer, newest first, student name hidden by default).
Done when: rating, changing and removing a rating work; Admin lists them; isolation test covers rating another
student's message (refused).
Verify: tests; browser check in the Advisor on a copy of demo.db (seed a chat if there is no key).
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Trust

<a id="x1"></a>

### X1. Terms of use · S · high · $0

There is a privacy page but no terms. Before growing past friends, the app needs a short, plain page covering:

- that it isn't official school advice
- that grades shown are estimates, and Canvas and the registrar are the official record
- acceptable use
- how account deletion works
- who may sign up

The age line is still open (see [Open questions](#open-questions)).

```text
Task: add a plain-language Terms page and link it from sign-up and the footer.
Files: new src/app/terms/page.tsx, src/proxy.ts (PUBLIC_PATHS add /terms), src/app/(auth)/signup/page.tsx ("By
creating an account you agree to the Terms and Privacy"), src/app/privacy/page.tsx (link). Leave the minimum age as
a clearly marked placeholder for the owner to decide; list it in your report. Not legal advice: say the owner should
have it reviewed when the site grows.
Done when: /terms renders signed out; sign-up links to it.
Verify: browser pane signed out.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="p1"></a>

### P1. Download my data · S · high · $0

"Your data is yours" is a strong promise for a student app, and an export proves it. Offer one ZIP with a JSON file
per table the student owns, plus their uploaded PDFs.

```text
Task: add "Download my data" to Settings → Privacy.
Files: new src/shared/data/export.ts (one function that lists every table with a student_id — build the list from
the same place src/shared/isolation.test.ts gets it, or add a test that fails when a student table is missing from
the export), a route handler that streams the ZIP (no-store; current student only), src/app/(app)/settings/privacy/
page.tsx and src/shared/settings/account-sections.tsx (YourDataCard). Leave out password hashes, session tokens and
encrypted secrets (say so in the file). Include uploads from data/uploads/<studentId>/.
Done when: the ZIP opens and has every student table; another student's rows never appear.
Verify: tests on an in-memory db with two students; download in the browser pane on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="p2"></a>

### P2. Say plainly what Google may do with free-tier data · S · high · $0

Students use free Gemini keys. Google's terms for unpaid API use allow prompts to be used to improve its products.
Saying so in one sentence beside the key form and on the Privacy page builds trust, and it lets careful students
choose.

```text
Task: add an honest line about Gemini free-tier data use.
Files: src/shared/gemini/gemini-key-form.tsx, src/app/(app)/settings/ai/page.tsx, src/app/privacy/page.tsx.
Check Google's current Gemini API terms first and quote nothing longer than a few words; link to them.
Done when: both pages carry the same short sentence and link.
Verify: browser check.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="p5"></a>

### P5. Name who processes data, and what is kept · S · med · $0

The Privacy page should name:

- Fly.io (hosting, US East)
- Resend (email)
- Google Gemini (only with the student's own key)
- the analytics provider, if D9 ships

It should also say that rated Advisor answers keep the question and answer (K1).

```text
Task: update the Privacy page with processors and what each receives, plus the chat-rating notice.
Files: src/app/privacy/page.tsx, src/shared/settings/account-sections.tsx (YourDataCard: keep the two in step).
Done when: each processor is named with one line on what it gets; the rating notice is present.
Verify: browser check signed out.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Safety basics

<a id="g1"></a>

### G1. Off-site backups · M · high · ~$0–1

The nightly `VACUUM INTO` copy and the 7 kept backups all live on the same `data` volume as the database. Today the
only off-site copy is a manual `fly ssh sftp get`. Pushing an encrypted copy of the database and the uploads to
object storage each night (Cloudflare R2 and Backblaze B2 are free or cents at this size) protects every new
student's data.

```text
Task: after the nightly backup, upload an encrypted copy of the database and uploads to S3-compatible storage.
Files: src/features/data/lib/backup.ts (backupDatabase, reuse), src/features/data/lib/backup-cli.ts (the --loop job),
new src/features/data/lib/offsite.ts (encrypt with AES-256-GCM using a BACKUP_KEY secret; upload with a small signed
PUT or an S3 client — ask the owner before adding a package), docs/deploy.md (how to set the secrets, how to
download and decrypt for a restore), src/shared/health/log.ts (log success or failure; Admin shows the last
off-site copy). Keep 30 daily copies, delete older ones.
Done when: a test encrypts and decrypts a backup round trip; the job logs success; restore steps are written down.
Verify: tests with a fake uploader; a dry run locally against a test bucket if the owner provides one.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="g2"></a>

### G2. CI on every push · S · high · $0

There is no `.github/` folder. A workflow that runs typecheck, lint, tests and a build on every push and pull
request protects the live site while more sessions ship growth work. GitHub Actions is free for this.

```text
Task: add a GitHub Actions workflow.
Files: new .github/workflows/ci.yml: Node 24, npm ci --ignore-scripts, node node_modules/esbuild/install.js (as the
README does), npm run typecheck, npm run lint, npm test, npm run build. Cache npm. Also add .github/dependabot.yml
for npm (weekly, grouped minor/patch).
Done when: the workflow file is valid (act or a careful read); the README names CI.
Verify: run the same commands locally in order; do not push (the owner will push to see it run).
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="g3"></a>

### G3. An uptime monitor that lives somewhere else · S · high · $0

The alert timer in `src/instrumentation-node.ts` runs inside the app, so it can't report that the app is down. A
free external check on `/healthz` every minute, which emails or texts the owner, closes that gap. `/healthz`
already reads the database.

```text
Task: document and prepare an external uptime monitor.
Files: docs/running-the-site.md (which service, free tier, the URL to watch — the custom domain once G10 is live —
what alerts to set), src/app/(app)/admin/site/page.tsx (an optional "External monitor" link field stored in
site_settings, so the owner can jump to it). The owner creates the account; do not sign up for anything.
Done when: the doc has exact steps; Admin can hold the link.
Verify: read-through; browser check of the field.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="g4"></a>

### G4. A deploy script that can't skip a step · S · high · $0

Deploys are done by hand from `master`. A script makes each one the same:

1. refuse unless on `master`, clean, and with tests passing
2. back up the live database and confirm the file exists
3. run `fly deploy --ha=false`
4. wait for `/healthz`
5. print the rollback command

It removes the riskiest moment in a growing site.

```text
Task: write a PowerShell deploy script for the owner to run.
Files: new scripts/deploy.ps1, docs/running-the-site.md (section 1 uses it), docs/project-overview.md (say master is
live and main is only git's default). The script runs tests locally, then fly ssh console -u node -C "npm run
backup", checks the backup file exists with fly ssh, deploys, polls /healthz for 2 minutes, prints fly releases and
the rollback line. Write it so it stops at the first failure.
Done when: the script exists and is read-through-correct; do not run the deploy part.
Verify: run it with a -DryRun switch that prints each step without calling fly.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Advisor quality

<a id="k2"></a>

### K2. Check every number in an answer · M · high · $0

A wrong grade, said with confidence, is the fastest way to lose a student's trust. After an answer streams, any
number that isn't in the fact sheet, a tool result or a cited passage gets a quiet "check this" mark, and the event
is counted. The old Plan writing layer used the same rule.

```text
Task: after an Advisor answer, find numbers that are not backed by the brief, tool results or sources.
Files: src/features/chat/lib/prompt.ts (parseReply), src/features/chat/lib/brief.ts (buildBrief output as the
evidence), src/app/(app)/api/chat/route.ts (collect tool results and passages for the check), src/features/chat/
components/message.tsx (a subtle mark with "This number isn't in your data — double-check it"), src/shared/health/
log.ts (count only). Allow obvious numbers (dates, course codes, "3 tabs") through a small allow-list.
Done when: unit tests cover backed, unbacked and allowed numbers; no false mark on a typical answer from the eval set.
Verify: npm test; npm run chat:eval with a key if available.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="k3"></a>

### K3. More grade-engine tools for the Advisor · M · high · $0

`src/features/chat/lib/tools.ts` offers three tools: `course_status`, `required_average` and `what_if`. Four more
would let the Advisor answer the common questions from the same code as the pages, instead of from text:

- `gpa_what_if`
- `drop_effect`
- `next_due`
- `semester_projection`, reusing `projectSemester`, as the wording audit suggested

```text
Task: add four tools to the Advisor, each calling existing code.
Files: src/features/chat/lib/tools.ts (TOOLS, runTool), src/features/progress/components/letter-what-if.tsx and its
lib for GPA what-if, src/shared/grades/drop.ts (selectKept) for drop effect, src/features/planner/data/timeline.ts
for next due, src/features/progress/lib/gpa-range.ts (projectSemester) for the semester projection. Keep tool output
short plain text, like the existing tools.
Done when: unit tests for each tool's output; the system prompt names when to use them.
Verify: npm test; chat:eval questions that need each tool.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="k5"></a>

### K5. Care, and campus resources · S · high · $0

Grades are stressful. If a student writes about distress, the Advisor should answer kindly, not diagnose, and give
the school's counselling contact and a crisis line. With more students, this has to be right.

```text
Task: add a careful response for distress and a per-school resource text set by the admin.
Files: src/features/chat/lib/prompt.ts (a short instruction: acknowledge, don't diagnose, give resources, offer to
keep helping with coursework), src/app/(app)/admin/site/page.tsx and site_settings (resource text; default: the US
988 Suicide & Crisis Lifeline and "your campus counselling centre"; the owner fills in Babson's), src/features/chat/
lib/brief.ts (include the resource text). Add eval questions to src/features/chat/eval-cli.ts.
Done when: the prompt and resources are in place; eval questions show the expected kind of answer.
Verify: npm test; chat:eval with a key if available.
Follow the shared rules in docs/ideas/site-improvements.md.
```

## Grade maths

<a id="q1"></a>

### Q1. Nightly check of the engine against Canvas · S · high · $0

`canvasCheck` compares one course with Canvas on one page. A nightly count across every course with a fresh
`canvasCurrentScore` (counts only, no names) would show maths or syllabus-reading bugs before a new student does. A
wrong grade is the fastest way to lose a student.

```text
Task: count, each night, how many courses differ from Canvas's own score by more than CANVAS_GAP_PTS.
Files: src/features/courses/lib/canvas-check.ts (canvasCheck, CANVAS_GAP_PTS, reuse), src/shared/health/daily.ts
(rollUp: add the count), daily_stats (new columns compared and differing; migration after 0040), src/shared/health/
status.ts and src/features/admin/health-strip.tsx (show "N of M courses differ from Canvas"). Only fresh Canvas
scores count; skip courses whose syllabus intentionally differs (if that is recorded).
Done when: a test with seeded courses gives the right counts; Admin shows the line.
Verify: npm test; Admin on a copy of demo.db.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="q4"></a>

### Q4. Drop-lowest when assignments are worth different points · S · high · $0

Canvas drops the score whose removal raises the grade most, which isn't always the lowest percent when point values
differ. If `selectKept` does it differently, students will see a grade that disagrees with Canvas, and Q1 will start
counting it.

```text
Task: check selectKept against Canvas's drop-lowest behaviour and fix it if needed.
Files: src/shared/grades/drop.ts (selectKept), its tests. Add cases: a 10-point and a 100-point quiz, ties, drop 2
of 5 with mixed points, extra credit in the group, excused items.
Done when: tests describe the intended rule in docs/glossary.md words; any change is noted in docs/decisions.md.
Verify: npm test.
Follow the shared rules in docs/ideas/site-improvements.md.
```

<a id="q11"></a>

### Q11. A "What if" tab on every course · M · high · $0

The Outlook tab already has sliders, but only for work still to come, and they start at the student's usual score.
Students also ask other questions: what if that exam gets regraded, what if I skip the next quiz, what if the
professor adds an extra-credit assignment, or what do I need on the final for a B+. A fourth tab, a sandbox, answers
all of them without touching the real grade. It is a good fit for growth too: "what do I need on the final" is the
question students search for, and a shareable answer is easy to show a friend.

**What already exists to build on**

- `src/features/courses/lib/what-if.ts` (`buildWhatIf`, `neededOn`) and `whatIf(live, overrides)` in the grade
  engine. These handle drops, weights and extra credit the same way the real grade does.
- `ScoreOverrides` in `src/shared/grades/types.ts`. A scenario is just a set of overrides.
- `COURSE_MENU` and the `?tab=` deep link in `course-workbench.tsx` and `courses/[id]/page.tsx`. Adding a tab is one
  menu entry.
- `src/features/progress/components/letter-what-if.tsx` already does what-ifs for the GPA, so the look can match.

**What the tab could hold** (pick 3 to 4 for the first version)

1. **Change any score.** Graded items included, for a regrade or a late fix. Tap a score and type a new one, or mark
   it excused or zero. Changed rows show the real score crossed out next to the new one.
2. **"What do I need on…"** Pick an item (usually the final), pick a target letter, and see the score needed. If it
   can't be done, say so plainly, and say what the best possible letter is. `neededOn` already does the maths.
3. **Add a pretend assignment.** Name, category, points. Covers extra credit, a surprise quiz, or a syllabus item
   Canvas hasn't posted yet. It only lives in the scenario.
4. **Quick presets.** "Everything left at my usual", "Everything left at 100%", "Everything left at 70%", "Skip one
   (score 0)". One tap fills every row.
5. **Before and after.** The real grade and the what-if grade side by side, with the letter change and the
   difference in GPA points, so a student sees what one exam is worth to their GPA.
6. **Drop rules shown.** When a drop-lowest rule decides which score counts, mark the dropped row, so it's clear why
   a bad score didn't hurt.
7. **Save and name scenarios** (later). "Best case" and "Worst case", kept per course. Needs a small table, which
   becomes migration 0047 or later, scoped by `student_id`. Start without saving: keep the scenario in the URL
   (`?tab=whatif&s=...`) so it survives a reload and can be shared.
8. **Ask the Advisor** (later). A "Talk this through" button sends the scenario to the chat, so the Advisor can
   explain it. The chat tools in `src/features/chat/lib/tools.ts` already run what-ifs.

**Design choices to settle**

- Merge or split. Either a new "What if" tab with the Outlook sliders moved into it (Outlook keeps the projection and
  the cushion), or a fourth tab beside them. The first keeps the course page to 3 tabs; the second is quicker.
- Make it obvious this is pretend: a tinted panel, a "What if" label on every figure, and a "Reset to real grades"
  button.
- Nothing in the sandbox is ever written to grades. Only saved scenarios (item 7) touch the database.

```text
Task: add a "What if" tab to the course page: a sandbox where the student can change any score (graded or not),
see the grade needed on one item for a target letter, and apply quick presets, without changing real grades.
Files: src/features/courses/components/course-workbench.tsx (COURSE_MENU, a new tab panel; split it into
src/features/courses/components/what-if-tab.tsx), src/features/courses/lib/what-if.ts (add pure helpers for
"score needed for letter X on item Y", presets, and graded overrides), what-if.test.ts.
Reuse: whatIf(live, overrides) and ScoreOverrides from src/shared/grades, neededOn, buildWhatIf, the letter scale
from the course, GradeLetter, the slider and figure styles from the Outlook tab, letter-what-if.tsx for the look.
State: keep the scenario in React state and mirror it to the URL (?tab=whatif&s=...). No database writes.
Done when: the tab opens from ?tab=whatif; editing a graded score moves the what-if grade and shows the real score
beside it; "What do I need on [item] for [letter]" gives a number, or says it can't be done and names the best letter;
presets fill every row; "Reset" returns to real grades; drops and extra credit agree with the real grade when no
overrides are set.
Verify: npm test (new cases: a graded override, the needed score including a drop rule, impossible targets, extra
credit), npm run typecheck and lint, then a browser check on a copy of data/demo.db with CHEM 201 at phone and
desktop widths.
Follow the shared rules in docs/ideas/site-improvements.md.
```

---

# Appendix

Each idea in one line: what it is, effort, impact, and where it would live. A Claude session can be briefed from the
line plus the shared rules.

<a id="appendix-audits"></a>

## Appendix: audits

**Accessibility**

- <a id="a1"></a>**A1.** Run axe on every route, light and dark, desktop and phone · M · high ·
  new `e2e/a11y.spec.ts`
- <a id="a2"></a>**A2.** Announce a finished streamed answer to screen readers (polite live region) · S · high ·
  `features/chat/components/chat-view.tsx`, `message.tsx`
- <a id="a3"></a>**A3.** Respect `prefers-reduced-motion`. There is no rule for it today, and Recharts animates by
  default · S · med · `src/app/globals.css`, `shared/components/chart-frame.tsx`
- <a id="a4"></a>**A4.** A text summary and a hidden table for every chart · M · high · `chart-frame.tsx`,
  `grade-chart.tsx`, `grade-plot.tsx`, `gpa-lines.tsx`
- <a id="a5"></a>**A5.** Don't let colour carry meaning alone (course colours, standing, letter zones) · S · med ·
  `standing-badge.tsx`, `course-chip.tsx`, `gap-bar.tsx`
- <a id="a6"></a>**A6.** What-if sliders read out "82 percent, a B-plus" (`aria-valuetext`) · S · med ·
  `shared/ui/slider.tsx`, `course-workbench.tsx`
- <a id="a7"></a>**A7.** Return focus after dialogs and saves · S · med · `journal-dialog.tsx`, `add-event.tsx`,
  `assignments-list.tsx`
- <a id="a8"></a>**A8.** Reflow at 200% zoom and 320 px wide · S · med · `shared/ui/table.tsx`, transcript
  `review.tsx`, `admin/user-row.tsx`
- <a id="a9"></a>**A9.** A skip link and named landmarks · S · low · `src/app/(app)/layout.tsx`, `app-shell/nav.tsx`

**Wording**

- <a id="w1"></a>**W1.** Fix copy that names removed or renamed places · S · med · `api/chat/route.ts`
  (`chatError` still says "Settings → Links & API connectors"), `README.md`
- <a id="w2"></a>**W2.** Second pass of the wording audit (Journal, Admin, public pages, the rest of Settings) · S ·
  med · `docs/audit-wording.md`
- <a id="w3"></a>**W3.** Settle the audit's open calls A to D · S · med · `habits-tab.tsx`, `course-workbench.tsx`,
  `seed-data.ts`
- <a id="w4"></a>**W4.** A glossary lint test for banned synonyms · M · med · new `src/shared/glossary.test.ts`
- <a id="w5"></a>**W5.** Every error message names the fix and where to make it · S · med · `gemini/client.ts`,
  `canvas/errors.ts`, `syllabus/limits.ts`
- <a id="w6"></a>**W6.** One way to write percents, GPAs and dates · S · med · `shared/lib/format.ts`, `dates.ts`

**Security**

- <a id="s1"></a>**S1.** Limit the env `GEMINI_API_KEY` fallback in `resolveGemini` to development or admins. It
  isn't set on Fly today, so this is a guard for later. If the AI key decision becomes "trial on the owner's key",
  build the cap here · S · med · `shared/gemini/config.ts`
- <a id="s2"></a>**S2.** Signed-in devices and "Sign out everywhere" (sessions last 400 days) · S · high ·
  `shared/auth/accounts.ts`, `sessions`, `settings/account`
- <a id="s3"></a>**S3.** Renew the session cookie at most daily (the proxy renews it on every request, which makes
  Next redraw the page after any server action) · S · med · `src/proxy.ts`
- <a id="s4"></a>**S4.** Two-step sign-in (TOTP) for admins, optional for students · M · med · `shared/auth/`
- <a id="s5"></a>**S5.** Rotatable encryption key with a key id on each value · M · med ·
  `shared/secrets/crypto.ts`, `key.ts`
- <a id="s6"></a>**S6.** Per-student rate limits on chat, Library fetch, extraction and "Sync now" · S · med ·
  `shared/auth/throttle.ts`, `api/chat/route.ts`
- <a id="s7"></a>**S7.** Close the DNS-rebinding gap between `assertPublic` and `fetch` · S · med ·
  `shared/knowledge/web-text.ts`, `canvas/outbound.ts`
- <a id="s8"></a>**S8.** Check PDF magic bytes, cap pages, set an uploads quota per student · S · med ·
  `syllabus/uploads.ts`, `limits.ts`
- <a id="s9"></a>**S9.** `npm audit` in CI plus Dependabot (Dependabot ships with G2) · S · med · `.github/`
- <a id="s10"></a>**S10.** A CSP violation report endpoint, before trying to tighten `unsafe-inline` · S · low ·
  `shared/lib/security-headers.ts`
- <a id="s11"></a>**S11.** Email all admins when someone is made an admin · S · low · `shared/auth/admin-actions.ts`

**Privacy**

- <a id="p3"></a>**P3.** A "What the Advisor sees" panel (the brief and passages for the last question) · M · med ·
  `chat/lib/brief.ts`, `chat-view.tsx`
- <a id="p4"></a>**P4.** Retention: a chat age limit the student picks; prune `health_events` after roll-up · S · med
  · `health/daily.ts`, `chat/data/messages.ts`
- <a id="p6"></a>**P6.** Run `scrubPersonal` on Library and syllabus passages before indexing · S · low ·
  `knowledge/sources.ts`
- <a id="p7"></a>**P7.** _(new)_ Opt-in "Share my data with support": a student lets the admin see their courses and
  chats for a limited time, to debug a problem · M · med · new `support_grants` table, `admin/user-row.tsx`

**Performance**

- <a id="f1"></a>**F1.** SQLite settings: `busy_timeout`, `synchronous = NORMAL`, a daily `optimize`. Only WAL and
  foreign keys are set today · S · med · `shared/db/connection.ts`
- <a id="f2"></a>**F2.** `Server-Timing` on the heavy loaders · S · med · `shared/data/courses.ts`, `cached-stats.ts`
- <a id="f3"></a>**F3.** Check indexes with `EXPLAIN QUERY PLAN` on a copy of live data · S · med · `schema.ts`, new
  migration
- <a id="f4"></a>**F4.** Load Recharts only on the tabs that show it · S · med · `gpa-tab.tsx`, `habits-tab.tsx`
- <a id="f5"></a>**F5.** A Web Vitals budget in CI · S · low · `.github/workflows/ci.yml`
- <a id="f6"></a>**F6.** Load test: how many students one machine holds (later; under 10 users today) · S · low · new
  `scripts/load-test.mjs`

**Grade maths**

- <a id="q2"></a>**Q2.** Golden tests from 10 to 20 anonymised real syllabi and gradebooks · M · high · new
  `shared/grades/golden/`
- <a id="q3"></a>**Q3.** Property tests: raising a score never lowers the grade, and the like · M · high ·
  `grades/engine.ts` (`fast-check`)
- <a id="q5"></a>**Q5.** Write down and test the edge cases: weight 0, extra credit above 100%, weights not adding to
  100, a category that hasn't started · S · high · `grades/engine.ts`
- <a id="q6"></a>**Q6.** Rounding rule per course ("89.5 rounds up") · M · high · `extraction-schema.ts`,
  `grades/scale.ts`
- <a id="q7"></a>**Q7.** Mark grade scales that weren't read from a syllabus (AQM 2000 is unverified) · S · med ·
  `grade_scale_entries`
- <a id="q8"></a>**Q8.** Time-zone and daylight-saving tests for due dates and busy weeks · S · med ·
  `shared/lib/timezone.ts`, `planner/plan/load.ts`
- <a id="q9"></a>**Q9.** GPA variants: A+ value, repeats, W attempted · S · med · `shared/gpa/scale.ts`, `gpa.ts`
- <a id="q10"></a>**Q10.** A late penalty as a number, for what-ifs · M · med · `extraction-schema.ts`, `grade_rules`

<a id="appendix-features"></a>

## Appendix: features

- <a id="n3"></a>**N3.** Delete a semester (an open item in the overview) · S · med · `shared/semesters/actions.ts`
- <a id="n6"></a>**N6.** Draft a regrade email from a gradebook-audit finding (copied, never sent) · S · med ·
  `data/lib/audit.ts`, `audit-section.tsx`
- <a id="n7"></a>**N7.** Office hours and contacts read from the syllabus · S · med · `extraction-schema.ts`, course
  page
- <a id="n8"></a>**N8.** Semester wrap-up when finals post · M · med · `notifications/due.ts`, `data/transcript/`
- <a id="n9"></a>**N9.** New-semester checklist on the first day of term · S · med · `home/lib/setup.ts`,
  `goal-prompt.ts`
- <a id="n11"></a>**N11.** Canvas course nicknames as suggested display names · S · low · `canvas/client.ts`,
  `course-name.ts`
- <a id="n12"></a>**N12.** Brightspace and Moodle score APIs beyond the ICS feed · L · med · `canvas/platforms.ts`
- <a id="n13"></a>**N13.** Show what changed when a revised syllabus is uploaded · M · med · `syllabus/apply.ts`,
  `review-workbench.tsx`
- <a id="n14"></a>**N14.** Print view for a course and the GPA tab · S · low · `globals.css`
- <a id="n16"></a>**N16.** _(new, a big change of tone)_ An opt-in leaderboard among friends, for example weeks on
  track. Rules now allow it, but it compares students, which the app has avoided. Try it with a few students first ·
  M · low · new `friend_links` table, `habits-tab.tsx`

<a id="appendix-analytics"></a>

## Appendix: analytics

- <a id="d4"></a>**D4.** Check how accurate "Likely finish" was: weekly snapshots compared with final grades · M ·
  high · new `projection_snapshots`, `health/daily.ts`
- <a id="d5"></a>**D5.** Hide counts under 5 students in Admin charts · S · med · `admin/scoreboard`
- <a id="d6"></a>**D6.** Group search misses by the kind of source that would have answered · S · med ·
  `knowledge/store.ts`
- <a id="d7"></a>**D7.** A monthly pulse question, at most once, after 3 visits · S · low ·
  `features/feedback/actions.ts` (`answerPulse`)
- <a id="d8"></a>**D8.** Reliability targets in the Admin health strip · S · med · `health/status.ts`

<a id="appendix-architecture"></a>

## Appendix: architecture

- <a id="r1"></a>**R1.** Drop the unused plan tables (`tasks`, `subtask_plans`, `plan_snapshots`, `plan_feedback`,
  `students.daily_hours_cap`). `knowledge/sources.ts` still reads `tasks`, and the migration must come after 0040 ·
  S · med · `schema.ts`, `drizzle/`
- <a id="r2"></a>**R2.** Find and delete dead code with `knip` · S · med · repo-wide
- <a id="r3"></a>**R3.** A `forStudent(db, id)` query helper and a lint rule against unscoped queries · M · high ·
  `shared/db/`
- <a id="r4"></a>**R4.** One small job runner for the backup, alerts, digest, sync and nightly checks · M · med ·
  `instrumentation-node.ts`, `backup-cli.ts`
- <a id="r5"></a>**R5.** Sync Canvas on the server overnight, not only on a visit. This makes N1, N4, N5 and M3
  timely · M · high · `canvas/actions.ts` (`autoSyncIfStale`), `sync.ts`
- <a id="r6"></a>**R6.** Store the prompt version and model with each answer · S · med · `chat/lib/prompt.ts`,
  `chat_messages`
- <a id="r7"></a>**R7.** Merge or explain `shared/semester` and `shared/semesters`, and the Canvas split · S · low
- <a id="r8"></a>**R8.** Stop at boot on missing production settings · S · low · `shared/lib/env.ts`

<a id="appendix-efficiency-and-cost"></a>

## Appendix: efficiency and cost

- <a id="e1"></a>**E1.** Measure and trim the Advisor's fact sheet, so free Gemini quota lasts longer · S · med ·
  `chat/lib/brief.ts`
- <a id="e2"></a>**E2.** A Flash-Lite model for suggestions and titles · S · med · `chat/lib/suggest.ts`
- <a id="e3"></a>**E3.** Skip the tool round-trip when no maths is needed · M · med · `api/chat/route.ts`
- <a id="e4"></a>**E4.** When the free tier runs out: say when to retry, fall back once, count it · S · med ·
  `gemini/client.ts`
- <a id="e6"></a>**E6.** Right-size the Fly machine after a month of memory data · S · low · `fly.toml`
- <a id="e7"></a>**E7.** Bundle the command-line tools and drop `src/` from the runtime image · S · low · `Dockerfile`
- <a id="e8"></a>**E8.** Cost per active student in Admin · S · low · `admin/costs`
- <a id="e9"></a>**E9.** _(new)_ Compare ways to fund AI: own key only (today), a capped trial on the owner's key, or
  the owner pays for everyone. Model the cost per student from `usage_events` "chat" counts · S · med ·
  `docs/ideas/`, `shared/gemini/config.ts`

<a id="appendix-ops"></a>

## Appendix: ops

- <a id="g5"></a>**G5.** Try pending migrations on a copy of the latest backup before deploying · S · high · new
  `scripts/check-migrations.ts`
- <a id="g6"></a>**G6.** A monthly restore drill (`backup --verify`) · S · high · `backup-cli.ts`
- <a id="g7"></a>**G7.** A staging app that stops when idle (~$0–3 a month) · M · med · new `fly.staging.toml`
- <a id="g8"></a>**G8.** An alert at 80% disk use · S · med · `health/facts.ts`, `alerts.ts`
- <a id="g9"></a>**G9.** Show the encryption key's fingerprint and a "saved in your password manager?" tick · S · med
  · `secrets/key.ts`, `admin/site`
- <a id="g11"></a>**G11.** `.nvmrc` and `npm run setup` for new developers · S · low · `package.json`, `README.md`

<a id="appendix-testing"></a>

## Appendix: testing

- <a id="t1"></a>**T1.** End-to-end smoke tests on the demo database with Playwright · M · high · new `e2e/`
- <a id="t2"></a>**T2.** Component tests for the composer, sliders and score editor · M · med · `vitest.config.mts`
- <a id="t3"></a>**T3.** Fail when a student table is missing from the isolation test · S · high ·
  `shared/isolation.test.ts`
- <a id="t4"></a>**T4.** Recorded Gemini replies as fixtures for extraction tests · S · med · `syllabus/extract.ts`,
  `transcript/extract.ts`
- <a id="t5"></a>**T5.** A self-scoring Advisor eval. It should also use the chat's model: the eval defaults to
  `gemini-2.5-flash`, the live chat to `gemini-3.6-flash` · M · high · `chat/eval-cli.ts`
- <a id="t6"></a>**T6.** Mutation testing on the grade and GPA engines · M · med · `shared/grades/`, `shared/gpa/`
- <a id="t7"></a>**T7.** Screenshot comparisons of key pages · M · med · `e2e/visual.spec.ts`
- <a id="t8"></a>**T8.** Tests for the background loops · S · med · `instrumentation-node.ts`, `backup-cli.ts`

<a id="appendix-growth"></a>

## Appendix: growth

- <a id="i10"></a>**I10.** "Where did you hear about us?" per week in Admin. I11 builds on it · S · low ·
  `admin/scoreboard`

<a id="appendix-mobile"></a>

## Appendix: mobile

- <a id="m4"></a>**M4.** Touch targets of at least 44 px, and safe areas · S · med · `globals.css`,
  `assignments-list.tsx`
- <a id="m6"></a>**M6.** Share a PDF from the phone into the app (`share_target`) · M · low · `app/manifest.ts`
- <a id="m7"></a>**M7.** A read-only offline Gradebook · M · low · `public/sw.js`

<a id="appendix-advisor"></a>

## Appendix: Advisor

- <a id="k4"></a>**K4.** Defend against instructions hidden in Library pages and syllabi · S · high ·
  `chat/lib/prompt.ts`, `knowledge/web-text.ts`
- <a id="k6"></a>**K6.** Fall back to a lighter model on 429 or 503 · S · med · `gemini/client.ts`
- <a id="k7"></a>**K7.** Confidence and source quotes on extracted weights and cutoffs · M · med ·
  `extraction-schema.ts`, `review-workbench.tsx`
- <a id="k8"></a>**K8.** One place for model names, and a changelog · S · med · `gemini/config.ts`
- <a id="k9"></a>**K9.** Suggested questions chosen from open notifications · S · med · `chat/lib/suggestions.ts`
- <a id="k10"></a>**K10.** "I don't know", with where the answer would come from · S · med · `chat/lib/prompt.ts`

<a id="appendix-design"></a>

## Appendix: design

- <a id="l1"></a>**L1.** `not-found.tsx`, `error.tsx` and `global-error.tsx` in the site's voice (none exist) · S ·
  med · `src/app/`
- <a id="l2"></a>**L2.** `loading.tsx` skeletons for Gradebook, Calendar, Journal and Settings · S · med ·
  `src/app/(app)/*/`
- <a id="l3"></a>**L3.** Tidy spacing, radius and type tokens · S · med · `globals.css`
- <a id="l4"></a>**L4.** Numbers count gently to their new value on what-ifs · S · low · `course-workbench.tsx`
- <a id="l5"></a>**L5.** Chart colours that hold up in dark mode · S · low · `grade-chart.tsx`, `gpa-lines.tsx`
- <a id="l6"></a>**L6.** The page's question as its heading, on every page · S · low · `app-shell/page-header.tsx`
- <a id="l7"></a>**L7.** A one-line "What's new" after a deploy · S · low · `shared/components/hideable.tsx`

<a id="appendix-docs"></a>

## Appendix: docs

- <a id="h1"></a>**H1.** Bring `project-overview.md` and `README.md` up to date (Claude SDK, the old look, old
  Settings, the site map) · S · med
- <a id="h2"></a>**H2.** Split `decisions.md` into short numbered records · S · low
- <a id="h3"></a>**H3.** Mark `plan-spec.md` and `statistics-spec.md` as history · S · low
- <a id="h4"></a>**H4.** Remove stale `src/lib/...` path comments. M1 covers the starter assets · S · low

<a id="appendix-trust"></a>

## Appendix: trust

- <a id="x2"></a>**X2.** "Estimates, not official grades" said once, everywhere it matters · S · med ·
  `course-workbench.tsx`, `chat/lib/prompt.ts`
- <a id="x3"></a>**X3.** An accessibility statement page · S · low · new `src/app/accessibility/page.tsx`
- <a id="x4"></a>**X4.** A Canvas developer key or LTI 1.3 path, for school IT offices · L · med ·
  `canvas/client.ts`, `connections/providers.ts`
- <a id="x5"></a>**X5.** A FERPA note: the student brings their own data · S · med · new `docs/ferpa.md`, privacy page
- <a id="x6"></a>**X6.** _(new)_ Pricing options to keep in mind (free for students and paid by schools; a premium
  tier; always free) and what each would need from the code · S · low · `docs/ideas/`

---

<a id="running-costs"></a>

## Running costs

| Item                                      | Idea | Per month                             |
| ----------------------------------------- | ---- | ------------------------------------- |
| Fly machine and volume (today)            | —    | as now (see Admin → Costs)            |
| Off-site backups (R2 or B2)               | G1   | ~$0–1                                 |
| Uptime monitor (free tier)                | G3   | $0                                    |
| Page analytics (Plausible or similar)     | D9   | ~$9                                   |
| Email digest (Resend free, 3,000 a month) | N1   | $0 until about 700 weekly readers     |
| Web push                                  | M3   | $0                                    |
| Staging app, stops when idle (appendix)   | G7   | ~$0–3                                 |
| **New spending**                          |      | **about $10–13, under the $20 limit** |

<a id="open-questions"></a>

## Open questions

1. **Minimum age.** 18+, or 13+ for dual-enrolment students? X1 leaves a placeholder. 13+ would need more care in
   the terms, analytics and sharing.
2. **Funding AI.** Keep "bring your own key", offer a capped trial on the owner's key, or pay for everyone? E9 lays
   out the options. I3 helps in every case.
3. **Revenue.** Undecided. X6 keeps the options visible, and nothing in the main list depends on it.
4. **Removed features** (the study plan, Insights and Statistics, "vs the class") stay removed. Say so if that
   changes.
5. **Numbers for the Babson preset** (honors lines, credits to graduate, W and repeat rules) need the owner to
   confirm them before I6 ships.

---

**Count:** 156 ideas: 41 in the main list and 115 in the appendix. That is the first list's 148 plus 8 new ones:
I11, N15, D9, P7, N16, E9, X6 and Q11.

**Summary**

- Growth comes first: the custom domain, a public landing page and demo, guided key setup, an installable app, and a
  Babson preset.
- Reaching students between visits: a weekly digest, a calendar feed, score and exam alerts, invites and shared
  syllabi. Each is opt-in, with about $10 a month of new spending.
- Each of the 40 main ideas has a paste-ready Claude session brief. The other 115 are kept as one-liners in the
  appendix.
