# Site improvements, round 2: a fresh audit of the site as it is now

Written 2026-12-10 from `master` at `d5165ce` ("Site audit: demo shows real GPA..."). Round 1
(`docs/ideas/site-improvements.md`) is nearly all shipped: its top 10 and almost every one of its 40 main ideas are
live (see `docs/owner-todo.md`). This list starts again from what the site is today.

Same goal as round 1: **more students, Babson first**, on about $20 a month, built through Claude sessions.

## How this audit was done

- **Code.** I read the routes, `src/proxy.ts`, sign-in and rate limits, the Advisor chat route, the Gemini key and
  included-AI rules, the background jobs (`src/instrumentation-node.ts`, `deploy/docker-entrypoint.sh`), the schema,
  the data export, the usage and retention counts, the demo answers and the setup wizard.
- **Checks.** Typecheck, lint and tests all pass: 1,314 tests in 138 files.
- **Browser.** I ran the site locally on a throwaway copy of the pitch demo database. I looked at it at 1024, 1280
  and phone (375) widths. Pages covered: the landing page, the visitor demo (sample student and brand-new account),
  the Advisor, Gradebook, a course page, GPA, Calendar, Journal, Notifications, Settings, the setup wizard and the
  404 page. I made no live changes, and the copy was deleted afterwards.

Each idea has an id, a title, effort (S, M or L), impact (low, med or high), where it lives, and **what I found**.
The top 10 also have a session brief you can paste into a new session. Ids are new for this round (prefix `R2-`) so
they don't clash with round 1. Where a round-1 appendix idea comes back, its old id is given.

## What is working well (keep it that way)

- Every check is clean, and the isolation tests make sure each table is scoped to its student.
- Sign-in is careful. Passwords use scrypt with a decoy hash for unknown accounts. Session ids are stored hashed.
  There are per-address and per-account limits, and "Sign out everywhere" exists.
- The data export reads every table generically, so a new table can't be left out silently.
- The security headers and the outbound-address guard are in place. There is no raw HTML from the AI anywhere.
- The Gradebook cards and the Calendar list read well on a phone.

## Step 0: owner steps still open (about an hour, no code)

These are still unticked in `docs/owner-todo.md`. Each one makes something that is already built actually work.

1. **Off-site backups (G1).** Create the R2 bucket and set the secrets. Until then, every backup sits on the same
   1 GB volume as the database.
2. **CI (G2).** Push the repo to a GitHub remote. The workflow exists but has never run.
3. **Uptime monitor (G3).** Without it, nothing tells you when the site is down.
4. **Care contacts (K5).** Put Babson's counselling centre in Admin → Site → Support contacts.
5. **Minimum age (X1).** Decide it. The terms say 18, which is a placeholder.

## Top 10, ranked by impact over effort

| #   | Idea                                                                                         | Effort | Impact |
| --- | -------------------------------------------------------------------------------------------- | ------ | ------ |
| 1   | [R2-1](#r2-1) The demo Advisor answers the question that was asked                           | S      | high   |
| 2   | [R2-2](#r2-2) The sample student looks fully set up, and consistent                          | S      | high   |
| 3   | [R2-3](#r2-3) Fix the course page's three figures overlapping on laptop widths               | S      | high   |
| 4   | [R2-4](#r2-4) Sync Canvas on the server, so alerts, the digest and push work without a visit | M      | high   |
| 5   | [R2-5](#r2-5) Retention counts real visits, not calendar apps polling the feed               | S      | high   |
| 6   | [R2-6](#r2-6) Make "bring in your scores" the main path for Canvas schools, and count it     | S      | high   |
| 7   | [R2-7](#r2-7) Model "the final replaces your lowest midterm"                                 | M      | high   |
| 8   | [R2-8](#r2-8) A finals table: what each course needs on its final                            | S      | high   |
| 9   | [R2-9](#r2-9) Bring the docs that sessions read first up to date                             | S      | med    |
| 10  | [R2-10](#r2-10) A worktree setup that works on this machine                                  | S      | med    |

Close behind: [R2-11](#r2-11) skip the second Gemini call when no maths is needed, [R2-12](#r2-12) "since you were
last here" on the Advisor home, and [R2-13](#r2-13) the site's own 404 and error pages.

### Shared rules for every brief

Same as round 1:

- Read `AGENTS.md` and the matching guide in `node_modules/next/dist/docs/` before changing framework code.
- Scope every query by `student_id`, and add any new table to `src/shared/isolation.test.ts`.
- Follow `docs/glossary.md`. Take the next free migration number with a `when` later than every journal entry.
- Edit with the Edit and Write tools, and run Prettier with `--print-width 120` on the files you touched.
- Run typecheck, lint and tests, then check in the browser on a **copy** of `data/demo.db`.
- Commit on your own branch. No push, no deploy.

---

<a id="r2-1"></a>

### R2-1. The demo Advisor answers the question that was asked · S · high

**What I found.** In the visitor demo I asked "What do I need on the CHEM final to get a B?". The answer was the
generic "Here is each course at a glance" list, covering all four courses. The answer then ends with "With your own
account the Advisor answers any question the same way". `findCourseCode` in `src/features/chat/lib/demo-answer.ts`
only matches when the whole code is typed ("CHEM 201"). "CHEM", "chem" or "Organic Chemistry" fall through to the
default. A visitor's first question is the moment the demo has to win, and right now a natural question gets a
non-answer.

**Why it helps.** The demo is the landing page's second button. A precise answer to the visitor's own question is the
strongest proof the product works.

```text
Task: make the demo Advisor (src/features/chat/lib/demo-answer.ts) answer natural questions.
- Match a course by its full code, its subject alone when only one course has it ("CHEM"), its number alone ("201"),
  or a word from its name ("chemistry", "statistics"). Case and spaces don't matter.
- A letter with no course ("what do I need to get a B?") answers for every course in one short list, or asks which
  course when that reads better.
- "final" or "exam" with a course: say what that course needs on its final exam, using neededOn / required_average
  on the final item. Fall back to the remaining-work average when there is no item called a final.
- Say "1 item" / "3 items", not "item(s)" (src/features/chat/lib/tools.ts lines ~258 and ~274).
- Add tests in demo-answer.test.ts for each phrasing above.
Done when: those questions get the specific answer on a copy of demo.db (open /demo, ask them in the browser).
```

<a id="r2-2"></a>

### R2-2. The sample student looks fully set up, and consistent · S · high

**What I found.** The sample student contradicts itself:

- **Settings:** "School site: Not connected", "0 syllabi" and "Add your name".
- **CHEM 201 page:** "No syllabus yet. Grades follow Canvas's assignment groups", even though Canvas isn't connected.
  Right next to it, a warning says a syllabus rule ("final exam replaces your lowest midterm") is not modeled.

A visitor sees an account that looks half broken. They also never see the best state: Canvas connected, syllabi
confirmed, every grade exact.

```text
Task: make the visitor demo's sample student (src/shared/data/demo.ts, createDemoStudent) look like a student who
finished setup.
- Show Canvas as connected (a display-only connection with no token and no sync; sync and "Sync now" stay off in the
  demo) and a confirmed syllabus on file for each course. Use the sample syllabus already built for
  /demo/syllabus-sample if it fits.
- Give the student a first name. Keep "Brand-new account" for the empty view.
- Keep exactly one "not modeled" rule only if R2-7 hasn't shipped; otherwise model it.
- Check that Settings, the course pages and the Advisor all agree.
Done when: every Settings row for the sample student shows a set-up state, and no course page says "No syllabus yet".
```

<a id="r2-3"></a>

### R2-3. Fix the course page's three figures overlapping on laptop widths · S · high

**What I found.** At 1024 px wide (sidebar open), the Outlook tab's top card overlaps: "78.6%" runs into "SHORT OF
B+ −8.4", and the Goal box is squeezed. At 1280 px and on a phone it's fine. Smaller laptops, iPads in landscape and
any window narrower than full screen land in the broken range. This is the main card of the main page.

```text
Task: the Outlook tab's top card (Projected / Short of / Goal, in src/features/courses/components/course-workbench.tsx
or the component it renders) must not overlap at any width from 320 to 1440 px, sidebar open or closed.
- Let the three figures wrap to two rows, or step the number size down, at the width where they no longer fit,
  instead of shrinking the columns. Use a container query if the card's width (not the window's) is what matters.
- On phones, the "1 grading rule not modeled" warning wraps into a narrow column and cuts the rule off ("Final exam
  s…"). Let the rule text take the full width under the heading.
Done when: screenshots at 1024, 1180 and 1280 px with the sidebar open, and at 375 px, show no overlap and the full
rule text.
```

<a id="r2-4"></a>

### R2-4. Sync Canvas on the server, so alerts, the digest and push work without a visit · M · high

**What I found.** Canvas only syncs from the browser: `autoSyncIfStale` in `src/features/data/canvas/actions.ts` runs
when a page loads. Phone push for a new score (`onPosted` → `pushNew`) is only sent during that sync. So a student
gets the "new score" push only after they open the site, which is when they no longer need it. The same is true for
the score-posted line (N4), the exam heads-up's numbers (N5), the Sunday digest (N1) and the nightly Canvas check
(Q1, which counts only scores synced in the last 6 hours). This was round 1's R5, and it matters more now that four
shipped features depend on it.

```text
Task: add a server-side Canvas sync job.
- In src/instrumentation-node.ts, next to the alert and digest jobs (production only, unref'd timers), every 30
  minutes sync up to N students whose Canvas scores are older than CANVAS_AUTO_SYNC_AFTER_MS (6 h), oldest first,
  one at a time. Reuse the same sync function the server action uses, including onPosted → pushNew.
- Skip demo students, disabled accounts, accounts not signed in for 30+ days, and connections already in an error
  state (the existing "Canvas trouble" path tells the student).
- Back off a connection after repeated failures. Never call Canvas more than once per student per 6 hours from the job.
- Log one health event per run (count synced, count failed), never course names.
- Tests: the selection rule (who is due) as a pure function, run on an in-memory database.
Done when: on a copy of demo.db with a fake Canvas (as the sync tests use), the job picks the right students and a
new score creates the notification and a push call.
```

<a id="r2-5"></a>

### R2-5. Retention counts real visits, not calendar apps polling the feed · S · high

**What I found.** `src/app/feeds/[token]/route.ts` calls `recordUse(db, studentId, "calendar-feed")` on every fetch,
and calendar apps fetch every few hours on their own. `retentionByWeek` (`src/shared/usage/retention.ts`) counts a
student as active in a week if they have any usage event. So a student who added the feed once and never came back
shows up as retained every week. The weekly-email unsubscribe ("digest") is counted the same way. The "Do they come
back?" table is the main signal for the growth goal, so it needs to be right before there are enough students to
read it.

```text
Task: separate passive events from visits.
- In src/shared/usage/usage.ts, mark "calendar-feed" (and "digest") as passive. Keep counting them for the
  "Features used" card.
- retentionByWeek and the activation funnel (funnel.ts) count only non-passive events.
- Add a test: a student whose only events are feed fetches is not active.
Done when: tests pass and the Admin "Do they come back?" table no longer counts feed-only students.
```

<a id="r2-6"></a>

### R2-6. Make "bring in your scores" the main path for Canvas schools, and count it · S · high

**What I found.** In the setup wizard (`src/features/home/components/onboarding-wizard.tsx`), step 2 links only the
calendar feed (due dates). Scores, which are the product's core, sit in step 4 inside a folded "Bring in your scores
too · Canvas only · optional" panel. A Babson student who skips it gets a gradebook they have to type into by hand.
The activation funnel (D1) has no step for "scores connected", so we can't see how many students skip it.

```text
Task: for students who picked Canvas in step 2, show the scores panel open, right after the calendar link works,
with "Recommended" in place of "optional". Keep a plain "Skip" link. Other platforms are unchanged.
- Add a funnel step "Scores connected" (src/shared/usage/funnel.ts) between linking a school site and the first grade.
- Keep the honest line that some schools switch tokens off.
Done when: the wizard on a copy of demo.db (brand-new demo) shows the panel open for Canvas, and the Admin funnel shows
the new step.
```

<a id="r2-7"></a>

### R2-7. Model "the final replaces your lowest midterm" · M · high

**What I found.** The course page shows "1 grading rule not modeled — check manually" for this rule, and so does the
sample student. It's one of the most common syllabus rules, and when it applies, the projected grade and the "need X%
on the final" figure are both wrong. Round 1 shipped drops for unequal points (Q4) and a What-if tab (Q11), which
noted this rule as not modeled.

```text
Task: support "final replaces lowest midterm if higher" in the grade engine (src/shared/grades/engine.ts, drop.ts).
- Represent it as a course rule (category or item ids: which items can be replaced, which item replaces them, and the
  "only if higher" condition). Read it from the syllabus where the extraction already spots it (it is the text that
  feeds the "not modeled" warning).
- Current grade, projection, required average, what-if and itemShareOfFinal all apply it.
- Property tests: applying the rule never lowers the grade; with the final ungraded the rule does nothing to the
  current grade.
- The "not modeled" warning disappears for this rule; other rules keep it.
Done when: engine tests pass and CHEM 201 on a copy of demo.db shows the rule applied, with the needed-on-final figure
changing to match.
```

<a id="r2-8"></a>

### R2-8. A finals table: what each course needs on its final · S · high

**What I found.** It's finals season (the sample data has finals on Dec 17 and 22). The figure students want right now
is "what do I need on the final", course by course. Today they have to open each course's What-if tab, or ask the
Advisor once per course. The engine already has `neededOn`. Spring term starts in January, so this pays off now and
again in May.

```text
Task: on the Gradebook's Courses tab, when any course in the selected semester has an exam item due in the next 21
days, show a "Finals" card above the course cards. One row per such course: course, exam and date, the score needed
to keep the current letter, and the score needed for the goal (or "out of reach" / "already safe"). Use neededOn and
the same wording as the exam heads-up (N5). Hide the card after the last exam. Add it to the Advisor's suggested
questions ("What do I need on my finals?") with the next_due / required_average tools.
Done when: the card shows on a copy of demo.db with the right figures (spot-check two against the What-if tab).
```

<a id="r2-9"></a>

### R2-9. Bring the docs that sessions read first up to date · S · med

**What I found.** `docs/project-overview.md` still says:

- the custom domain is "not yet merged or deployed";
- the stack uses the "Claude SDK";
- the Habits feature lives in `habits`;
- Settings has "Overview / Account / Connections".

`docs/owner-todo.md` still lists "Weeks on track (N15, live v63)", which was later removed (commit `0c5c6d2`). Round 1's
`site-improvements.md` doesn't mark which ideas shipped. Every new session reads these first, so stale facts cost time
and lead to wrong changes. This was round 1's H1.

```text
Task: update docs/project-overview.md (where things stand, stack, code layout, navigation, Settings pages, jobs that
run on the server), mark shipped ideas in docs/ideas/site-improvements.md with "(live vNN)" next to each heading
using docs/owner-todo.md, and fix the N15 entry in docs/owner-todo.md. Docs only; check each claim against the code.
```

<a id="r2-10"></a>

### R2-10. A worktree setup that works on this machine · S · med

**What I found.** I hit this today, and every Claude session in a fresh worktree hits it too:

- `npm ci` fails because better-sqlite3 tries to compile and there is no Visual Studio.
- The workaround the other worktrees use is a `node_modules` junction to the main folder. With that junction, `next
dev` fails with "Could not find the Next.js package". Turbopack won't resolve outside the worktree unless
  `turbopack.root` is set.
- `.claude/launch.json` is tracked, so sessions edit it to add ports.

```text
Task: add scripts/worktree-setup.ps1 (and a short section in docs/running-the-site.md) that creates the node_modules
junction to the main checkout and copies data/demo.db to the worktree's data/ for browser checks. In next.config.ts,
set turbopack.root from an environment variable (for example NEXT_TURBOPACK_ROOT) only when it is set, so production
builds are unchanged. Add a launch.json entry that uses a free port and a copied database.
Done when: in a fresh worktree, the script plus `npm run dev` serves the site.
```

---

## Bugs and rough edges found while browsing

<a id="r2-14"></a>**R2-14.** GPA lines say "Below" when there is no GPA yet. A brand-new account sees Cum
laude, Magna and Summa all marked "Below" next to "No GPA yet". Show "Not yet" instead · S · low ·
`src/features/progress/components/gpa-lines.tsx:16`

<a id="r2-15"></a>**R2-15.** "Out of reach" is printed on each assignment row under "What you can still change", when
it's the goal that's out of reach, not the assignment. Say "Goal out of reach" once in the header, or show each row's
needed score · S · med · `course-workbench.tsx`

<a id="r2-16"></a>**R2-16.** The landing page says Moodle, Blackboard and Brightspace let "every course show its grade
now". Those sites bring due dates only (`src/features/data/canvas/platforms.ts`, top comment). Say "Canvas brings
your scores; the others bring your due dates" · S · med · `src/app/(public)/welcome/page.tsx`

<a id="r2-17"></a>**R2-17.** The "Brand-new account" demo shows the setup wizard full screen with no demo bar, so a
visitor can think they're making a real account. Keep the one-line demo bar above the wizard · S · med ·
`src/features/home/components/onboarding-wizard.tsx`, demo layout

<a id="r2-18"></a>**R2-18.** The Advisor's suggested question changed a few seconds after the page appeared ("Am I on
track for cum laude?" became "What should I work on first this week?"). Pick it once on the server, or wait to show
it until it's chosen · S · low · `src/features/chat/lib/visit.ts`, the Advisor home

<a id="r2-19"></a>**R2-19.** The "Like how that works? Create an account" card appeared on the demo's first page before
any change. The demo-edited cookie may have been left over from an earlier local session (localhost cookies are
shared across ports). Check the card only shows after a change in a clean browser · S · low · demo guide

<a id="r2-20"></a>**R2-20.** A course id that doesn't exist, or any unknown address, shows Next's bare "404 · This
page could not be found", with no menu and no way back. Covered by R2-13.

<a id="r2-21"></a>**R2-21.** Chat errors send students to "Settings → Advanced" for the AI key
(`src/app/(app)/api/chat/route.ts`, `chatError` and the no-key message). Check that's still the path after this
week's Settings rework, and point at the exact page (`/settings/ai`) with a link · S · low

## Growth and activation

<a id="r2-22"></a>**R2-22.** A real "how it works" section on the landing page: three steps with one readable
screenshot each. The current product shot is small enough that its text can't be read. There is an uncommitted
`docs/growth/how-it-works.md` in the main folder, so check with whoever is writing it first · M · high ·
`src/app/(public)/welcome/page.tsx`, `landing.tsx`

<a id="r2-23"></a>**R2-23.** One "finish setting up" email, 48 hours after a confirmed sign-up with no course yet, with a
link straight to the step where they stopped (from `setup_progress`, migration 0057). One email only, with an opt-out
· M · high · `src/shared/email`, a job next to the digest

<a id="r2-24"></a>**R2-24.** Work out the school from the verified email domain (`@babson.edu` → Babson College) and
use it for matching. Today `schoolsMatch` (`src/shared/knowledge/store.ts:100`) matches by leading words, so "Boston"
would match both "Boston College" and "Boston University" for shared setups and the school library · S · med

<a id="r2-25"></a>**R2-25.** Seed Babson's shared course setups from the owner's own confirmed syllabi, with the owner's
consent, so the first Babson students in those courses get "Use their setup" on day one (E5 waits for a first sharer)
· S · med · `src/features/courses/syllabus/shared-setup.ts`

<a id="r2-26"></a>**R2-26.** Offer the invite link at the first moment of value: right after the first Canvas sync
fills the gradebook, one quiet line, "Know someone in CHEM 201? Send them a link" · S · med · gradebook, I5 invite
helpers

<a id="r2-27"></a>**R2-27.** Keep what a visitor typed in the brand-new demo (name, school) when they press "Create an
account", so sign-up starts where the demo left off · S · low · demo, sign-up

## Reaching students between visits

<a id="r2-12"></a>**R2-12.** "Since you were last here" on the Advisor home: one or two lines above the box (new scores,
a course that moved a letter, the next exam). The home is an empty question box today, and nothing on it says how the
student is doing until they ask · M · high · `src/app/(app)/page.tsx`, notifications data

<a id="r2-28"></a>**R2-28.** Semester wrap-up when finals post: final letters, semester GPA, what changed in the
cumulative GPA, and "set up spring" (round 1's N8, now timely) · M · high · gradebook, digest

<a id="r2-29"></a>**R2-29.** New-semester checklist on the first day of spring term: add the new semester, link Canvas
again (the calendar link covers one term only), drop the new syllabi (round 1's N9) · S · high · setup wizard, Settings

<a id="r2-30"></a>**R2-30.** Delete a semester. It's still an open item in the overview, and spring will bring empty
or mistaken semesters (round 1's N3) · S · med · `src/shared/semesters/actions.ts`

## Learning from use

<a id="r2-31"></a>**R2-31.** Add "first Advisor answer" and "came back on a later day" to the funnel, so the path from
sign-up to habit is one table · S · med · `src/shared/usage/funnel.ts`

<a id="r2-32"></a>**R2-32.** Store the prompt version and model with each Advisor answer, so a thumbs-down (K1) can be
tied to what produced it (round 1's R6) · S · med · `chat_messages`, `route.ts`

<a id="r2-33"></a>**R2-33.** Count which kinds of "not modeled" syllabus rules appear, without names, so the next rule
to model (after R2-7) is chosen by how often students hit it · S · med · syllabus extraction, Admin

## Advisor quality and cost

<a id="r2-11"></a>**R2-11.** Skip the tool-planning call when the question needs no maths. Every Advisor question
makes two Gemini calls in a row (`callGeminiTools`, then the streamed answer), and the first word waits for both. On
the included-AI key this doubles the cost of every question. Use a cheap check (a course code, a letter, %, "need",
"GPA", "drop", "due" in the question or the last turn) before the first call, or one call with tools and streaming
(round 1's E3) · M · high · `src/app/(app)/api/chat/route.ts`

<a id="r2-34"></a>**R2-34.** Give the included-AI allowance back when Gemini fails before answering. `claimAi` runs
before the model is called, so a 5xx or quota error still uses up one of the student's included questions · S · med ·
`route.ts`, `src/shared/gemini/hosted.ts`

<a id="r2-35"></a>**R2-35.** Show "Working out the numbers…" while the tool pass runs, so the wait before the first word
doesn't look like a hang · S · med · Advisor composer

<a id="r2-36"></a>**R2-36.** Guard against instructions hidden in Library pages and syllabi that are searched into the
prompt (round 1's K4). Wrap sources as quoted data and tell the model to ignore instructions inside them · S · med ·
`src/features/chat/lib/prompt.ts`

## Grade maths

<a id="r2-37"></a>**R2-37.** A rounding rule per course ("89.5 rounds up to an A-"), read from the syllabus when it says
so. It changes letters right at the boundary, which is where students look hardest (round 1's Q6) · M · med ·
`src/shared/grades/scale.ts`

<a id="r2-38"></a>**R2-38.** Golden tests from a handful of real, anonymised Babson syllabi and gradebooks, checked
against Canvas's own totals (round 1's Q2). The Q1 nightly check reports differences but nothing pins them down · M ·
high · `src/shared/grades`

## Reliability and operations

<a id="r2-13"></a>**R2-13.** The site's own `not-found.tsx`, `error.tsx` and `global-error.tsx`, in the site's voice
with a way back to the Advisor and Gradebook. None exist yet (round 1's L1) · S · med · `src/app`, `src/app/(app)`

<a id="r2-39"></a>**R2-39.** SQLite settings: `busy_timeout = 5000` and `synchronous = NORMAL` (WAL makes it safe).
Today there are two timers, the backup loop, R2-4's job and CLI commands over `fly ssh`, all on one file with no busy
timeout, so a write from another process can fail at once (round 1's F1) · S · med · `src/shared/db/connection.ts`

<a id="r2-40"></a>**R2-40.** One job runner. Today the backup runs as a shell loop in `deploy/docker-entrypoint.sh`,
and the alerts and digest run as `setInterval`s, with R2-4 to come. One place gives one "last ran" list on Admin and
one alert if a job stops (round 1's R4) · M · med · `src/instrumentation-node.ts`

<a id="r2-41"></a>**R2-41.** Alert by email when the newest backup is older than 36 hours or the last off-site copy is
older than 2 days. Check what the alert check covers today and add whatever is missing · S · med ·
`src/shared/health/alerts.ts`

<a id="r2-42"></a>**R2-42.** Loading skeletons for the Gradebook, a course page and Settings, so a slow first load shows
the page's shape (round 1's L2) · S · low · `loading.tsx` files

## Security and privacy

<a id="r2-43"></a>**R2-43.** Anyone who knows a student's email can lock them out for 15 minutes by typing five wrong
passwords. The lock in `src/shared/auth/throttle.ts` is keyed by username only. Key it by username and address
together (the per-address limit already stops wide guessing), or slow sign-in down instead of locking it · S · med

<a id="r2-44"></a>**R2-44.** Drop the tables left from the removed study plan: `subtask_plans`, `plan_snapshots` and
`plan_feedback` aren't used anywhere in `src/`, but they still hold old student rows and appear in every data export
(round 1's R1) · S · med · new migration, `schema.ts`

<a id="r2-45"></a>**R2-45.** Per-student limits on "Sync now", syllabus reading and chat for students on their own key,
to protect their free quota from a stuck button or a script (round 1's S6) · S · low · `rate-limit.ts`

<a id="r2-46"></a>**R2-46.** Renew the session cookie at most once a day. The proxy sets it again on every request,
including each prefetch (round 1's S3) · S · low · `src/proxy.ts`

<a id="r2-47"></a>**R2-47.** The canonical-host redirect skips any path with a dot (the proxy matcher), so
`ssadvisor.fly.dev/robots.txt`, the manifest and icons still answer on the old host. Redirect those too, or serve a
`robots.txt` that blocks the old host · S · low · `src/proxy.ts`, `canonical-host.ts`

## Accessibility and design

<a id="r2-48"></a>**R2-48.** A "Skip to content" link and named landmarks. Keyboard users tab through the whole sidebar
on every page (round 1's A9) · S · med · `src/app/(app)/layout.tsx`

<a id="r2-49"></a>**R2-49.** Respect reduced motion everywhere. Only the greeting's word fade checks it
(`globals.css:445`). The bottom sheet, chart animations and other transitions don't (round 1's A3) · S · med

<a id="r2-50"></a>**R2-50.** Run axe on every page at desktop and phone widths in light and dark, and fix what it finds
(round 1's A1). Worth doing once before the spring push · M · med

## Development workflow

<a id="r2-51"></a>**R2-51.** Commit or ignore `.claude/launch.json` per session. It's tracked, and sessions add their own
ports to it, which leaves stray diffs in a shared checkout. Keep one shared entry and let sessions use a git-ignored
local file · S · low

<a id="r2-52"></a>**R2-52.** Move `@types/web-push` and `shadcn` (a CLI) from `dependencies` to `devDependencies`. The
Docker image prunes dev packages, so this trims the runtime image · S · low · `package.json`

---

## Count

52 entries and 51 distinct ideas (R2-20 is covered by R2-13): the top 10 with briefs (R2-1 to R2-10), three close
behind (R2-11 to R2-13), and the rest by area. Twenty come back from round 1's appendix, each noted with its old id.

- **Fix what visitors see first:** the demo Advisor's answers (R2-1), the half-set-up sample student (R2-2) and the
  overlapping course card (R2-3).
- **Make the shipped features work between visits:** a server-side Canvas sync (R2-4). Alerts, push, the digest and
  the Canvas check all wait on it.
- **Measure and activate honestly:** count real visits only (R2-5), put scores first in setup (R2-6), and model the
  most common grading rule (R2-7) before the spring term.
