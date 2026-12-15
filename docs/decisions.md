# Decisions made while you were away

> **Note (Dec 2026):** PDFs (syllabi, transcripts) are now read by Google Gemini with each student's own free key, and the plan features also run on Gemini; mentions of Claude/Anthropic below describe earlier decisions. Paths such as `src/lib/...` predate the move to `src/features` and `src/shared`.

You asked me to work without waiting for approval and to write down every choice. Work is on the branch
`statistics-and-plan`, one commit per phase, nothing pushed or deployed.

## Setup

- **The "Canvas-style visual redesign" commit (e21e19e) also contains Statistics phases 1 to 9.** They were all
  uncommitted together, so I committed them as one with your message rather than splitting history I would have to
  invent. Checked first: no `.env` files, API keys, Canvas tokens or database files were in it.
- **`.gitignore`**: `.env*` and `/data/` were already covered. I added `/backups/`, `*.db`, `*.db-shm`, `*.db-wal`,
  `*.sqlite` and `*.key` as extra safety.
- **Backup**: `backups/app-2026-12-04-before-statistics-and-plan.db` (git-ignored).

## Phase 10

- **Nothing beyond Phase 10 exists in the Statistics spec.** `docs/multi-user-plan.md` has item 2.7, which is the
  deploy, and that is on your "stop before" list, so I did not touch it.
- **Headline picking rules (no AI, as the spec says).** Each card takes the most trusted finding first
  (confidence from the number of graded scores), then a fixed order of kinds, then the biggest effect.
  - Win order: most improved course, beating the class by 2+ points, a rising course, a streak of 3+ at 90%+.
  - Heads up order: High audit finding, early warning (quizzes sliding before an exam), a slipping course, trailing
    the class by 2+ points, Medium audit finding.
  - Do this: the first course "within reach" of its next letter in the Section 5 ranking, else the first "stretch".
- **"High-confidence" in the spec became "best available".** With 50 scores total, many findings are Low or Medium.
  Showing nothing would make the strip useless, so a card is shown if it has at least 5 scores, and carries its own
  confidence label. Under 5 scores a finding is never picked.
- **What's working** combines up to three patterns, each only when it clears a bar: the best submission-timing group
  beats the weakest by 2+ points; heavy weeks cost no more than 2 points; a journal tag's following week beats your
  normal by 2+ points. Its confidence is that of the smallest sample used. With none, it says no habit stands out yet.
- **Personal records.** Extra credit and undated work are left out. Best score: highest percent, ties go to the
  bigger assignment, then the most recent. Streak: consecutive scores at 90%+ across all courses in date order
  (needs 2+). Most improved course: second half of its scores vs first half, 3+ scores per half, only if it
  improved by 1+ point; otherwise it says no course is ahead of its first half.
- **Not built**: the "syllabus weights add up to 100" audit check mentioned in the spec's discussion; it needs
  syllabus data we don't store.

## Things I did not do

- No deploy, no `git push`, no production data touched, nothing deleted, no schema or Canvas change. The only
  database use this session was reading `data/app.db` into throwaway copies for browser checks (deleted after).

---

# Round 2 (Statistics tabs and the Plan section)

## Phase S1: what is on the Statistics page today, and where it goes

Every stat box, label and section name found in the code, with its new name, tab and stable link id. A link looks like
`/statistics?tab=patterns#busy-weeks`.

| Tab (`?tab=`)                    | Old name                             | New name                                    | Link id                                                    |
| -------------------------------- | ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------- |
| Summary (`summary`, the default) | Win                                  | Biggest win                                 | `biggest-win`                                              |
|                                  | Heads up                             | Biggest risk                                | `biggest-risk`                                             |
|                                  | Do this                              | Top priority                                | `top-priority`                                             |
|                                  | What's working                       | When you do your best work                  | `best-work`                                                |
|                                  | Personal records (section 8)         | Personal bests                              | `personal-bests`                                           |
| Current standing (`standing`)    | Where each course stands (section 1) | Grade status by class                       | `grade-status`                                             |
| Trends (`trends`)                | Running grade by course              | Grade by class over time                    | `grade-over-time`                                          |
|                                  | Semester arc                         | Average score by week                       | `weekly-average`                                           |
|                                  | GPA trajectory                       | GPA over time                               | `gpa-over-time`                                            |
|                                  | Class got harder, or you slipped?    | Did the work get harder, or did you change? | `difficulty`                                               |
| Patterns (`patterns`)            | Exams vs homework                    | Exams vs homework                           | `exams-vs-homework`                                        |
|                                  | Crunch penalty                       | Busy weeks vs light weeks                   | `busy-weeks`                                               |
|                                  | Submission timing                    | Scores by how early you submit              | `early-submission`                                         |
|                                  | Bounce-back                          | Recovery after a low score                  | `recovery`                                                 |
|                                  | Spillover between courses            | How one class affects another               | `class-spillover`                                          |
|                                  | Early warning before exams           | Do your quizzes predict your exams?         | `quiz-vs-exam`                                             |
|                                  | Your real strengths                  | You vs the class average                    | `vs-class`                                                 |
|                                  | Journal insights                     | How life events affect your scores          | `life-events`                                              |
| Lost points (`lost-points`)      | GPA waterfall                        | GPA lost by class                           | `gpa-lost`                                                 |
|                                  | Points lost leaderboard              | Assignments that cost you the most          | `costliest-assignments`                                    |
|                                  | Performance by type of work          | Scores by assignment type                   | `assignment-types`                                         |
|                                  | Rubric weak spots                    | Where you lose rubric points                | not built (rubrics were not approved), so no box and no id |
| Grade targets (`targets`)        | Where to focus                       | Points needed for the next letter           | `next-letter`                                              |
|                                  | Safety nets                          | Dropped scores                              | `dropped-scores`                                           |
|                                  | GPA sensitivity                      | GPA if a grade changes                      | `gpa-what-if`                                              |
|                                  | Cumulative GPA path                  | Path to your GPA goal                       | `gpa-goal`                                                 |
| Error check (`errors`)           | Possible gradebook errors            | Possible grading errors                     | `grading-errors`                                           |
| Journal (`journal`)              | (header button) + Your entries       | New entry + Your entries                    | `new-entry`, `entries`                                     |

Choices:

- **Tab ids are short and stable** (`summary`, `standing`, `trends`, `patterns`, `lost-points`, `targets`, `errors`,
  `journal`). An unknown or missing `?tab=` shows Summary.
- **The "+ Journal entry" button stays in the page header** (you listed it there), and the Journal tab also has a
  "New entry" button that opens the same dialog.
- **"Where you lose rubric points" is not built**, because rubrics were not approved in Phase 0. The tab simply has
  three boxes. It will appear when rubrics are approved.
- **Table column renames** in Grade status by class: Graded so far, Not posted yet, Waiting to be graded, Points to
  next letter, Points before dropping a letter, Recent direction, Score consistency.
- **Confidence labels** become "Strong data · 38 grades", "Some data · 14 grades", "Limited data · 6 grades".
  The thresholds (5 / 15 / 30) don't change.
- **Code identifiers** (function names such as `crunchPenalty`) stay as they are, so the tests and older notes keep
  working. Only display text and navigation change.

## Phase S2: choices

- **Arrow keys move focus between tabs; Enter or Space opens one.** That is how the app's tab component (base-ui)
  works and is the standard accessible pattern.
- **Confidence wording follows the existing thresholds** (under 5 grades hidden, 5 to 14 Limited, 15 to 29 Some,
  30+ Strong). Your examples (such as "Some data · 14 grades") were illustrations, and changing the thresholds would
  change what the page shows, so I kept them.
- **The Calendar-heavy-week sentence now says "busy week"** to match the new name. The rule is unchanged.
- **"Points to next letter" and "Points before dropping a letter" are now two columns** (they were one column with
  two lines). The numbers are the same.
- **The old headline "Do this" link** now points at `/statistics?tab=targets#next-letter`.
- **Journal tab has two boxes**: New entry (a button that opens the same dialog as the header button) and Your entries.

## Plan, Phase 0: discovery

**Statistics that already exist** (all with tests; Plan reads these, it does not copy their math): Busy weeks vs light
weeks (`crunchPenalty`), Scores by how early you submit (`submissionTiming`), Exams vs homework (`examVsHomework`),
How one class affects another (`spillover`), Recovery after a low score (`bounceBack`), Do your quizzes predict your
exams? (`earlyWarning`), Average score by week (`semesterArc`), You vs the class average (`realStrengths`), Points
needed for the next letter with realism labels (`focusRanking`), Dropped scores (`safetyNets`), Path to your GPA goal
(`gpaPath`), Possible grading errors (`gradebookAudit`), journal insights by tag (`journalInsights`). **Not available**:
"Where you lose rubric points" (rubrics were not approved), so the "recent low score" recipe uses Recovery after a
low score only. All of them work per semester, so last semester's signals come from the same functions.

**What the Calendar page (`src/app/(app)/page.tsx`) holds today, and where each piece goes**

| Piece                                                                                                  | Where it goes                                                                    |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Month view and List view, month navigation, course legend                                              | Stay on the Calendar                                                             |
| Weekly "Load" column (`LoadLabel`, amber row tint) and the "Heavy week" legend                         | Plan (day strip and 4-week strip)                                                |
| One-line due summary (`calendarLine`)                                                                  | Plan, under the header                                                           |
| `AutoPlan` (asks Claude for sub-task steps on big items)                                               | Plan (daily-plan feature)                                                        |
| Daily task list (`FocusList`, `getTodayView().entries`) and the 7-day `WeekStrip` with planned minutes | Plan, This week (they exist as components but the Calendar no longer shows them) |
| Setup checklist and the Canvas "needs review" panel                                                    | Stay on the Calendar: they are app setup and sync items, not advice              |

The load rule itself (`src/lib/plan/load.ts`, `weekLoad`) is untouched; the Calendar's heavy-week tint is removed
with the column. The Statistics "Busy weeks vs light weeks" link changes from the Calendar to Plan.

**Tasks and sub-tasks**: `tasks` (course, optional assignment, title, scheduledFor, estimatedMinutes, done,
planStep) and `subtask_plans` (Claude's steps per assignment). Tasks with a `planStep` are made and moved by the plan
engine. A task created from a Plan card has `planStep` null, so the engine never moves it.

**Syllabus details we actually capture** (`SyllabusExtractionSchema`): categories with weights and drop-lowest counts,
the grade scale, assignments, key dates (exam / no-class / other), free-text `rules` with a source quote (these hold late
policies, cumulative finals, regrade windows and so on, but as sentences, not numbers), and warnings. Not captured as
numbers: late-penalty size, extra-credit amount, curve, attendance. Early-semester mode therefore compares what is
structured (participation or attendance weight from category names, drop-lowest counts, exam weights) and quotes
the free-text rules (late policy, cumulative final) as written rather than inventing a figure like "10% per day".

**Claude client**: `resolveClaude(studentId)` (`src/lib/claude/config.ts`) gives the saved key or `.env.local` key and
the one app-wide model; calls use `@anthropic-ai/sdk` with `zodOutputFormat`, as `src/lib/plan/suggest.ts` does.
Plan's writing layer follows that pattern exactly.

**Choices**

- Plan's pure logic goes in `src/lib/plan-advice/` (signals, recipes, ranking, text), separate from the existing
  `src/lib/plan/` study-load code, which stays as is.
- The Setup checklist and review panel stay on the Calendar (see table).
- Claude gets structured facts only, never journal notes.

## Plan, Phase 1: choices

- **Calendar now holds** the month and list views, month navigation, the course legend, the setup checklist and the
  Canvas "needs review" panel. The load column, row tint, heavy-week legend, one-line summary and the background
  sub-task step (`AutoPlan`) moved to Plan. The list view lost its per-week load label and "Heavy week" tint.
- **The Plan week strip is now Monday to Sunday** (it used to be today plus six days), as the spec says. Each day shows
  the hours due and the planned study time. The one-line summary only lists work due from today on.
- **Shared tab bar**: `UrlTabs` (`src/components/app-shell/url-tabs.tsx`) now drives both Statistics and Plan, so the
  two look and behave the same. Plan's tab ids are `week` (default), `month`, `semester`.
- **Placeholders**: recommendations, exam prep dates and the semester targets show "will appear here" boxes until
  their phases.
- **Nav**: Dashboard, Plan, Calendar, Statistics, Settings (the Plan icon is a compass).

## Plan, Phase 2: choices

- **Migration 0016** adds `event_start` and `event_end` (text dates, both optional) to `journal_entries`, and two new
  tables, `plan_snapshots` and `plan_feedback`. Both new tables belong to a student and are removed with the account.
- **`event_start` is left empty on old entries and means "the day it was written".** I did not backfill it, because
  turning a saved time into a calendar day needs the student's time zone and an empty value says exactly the same
  thing. New entries from the journal box also stay empty unless you pick a date.
- **Where event dates are used**: the Statistics chart markers and the weekly markers sit on the event day; "How life
  events affect your scores" counts work from the event's first day to 7 days after its last day (it used to be 7 days
  after the entry was written). The list still shows when each entry was written, plus an "Event Dec 12" label when
  the event is on a different day.
- **Limits**: an event can last up to 120 days and start up to 366 days ahead.
- **Check-in** ("Anything unusual coming up?") is on Plan, This week. It saves a normal journal entry with a future
  event date; the note is optional and falls back to the tag.
- **Snapshots**: the newest 8 per student and time frame are kept; older ones are deleted when a new one is saved.
  **Feedback** is one row per student and recommendation key; changing your mind updates it. "Not useful" keeps a
  recommendation out of new plans for 21 days.

## Plan, Phase 3: choices

- **Where it lives**: `src/lib/plan-advice/` (`signals.ts`, `recipes.ts`, `rank.ts`, `build.ts`). It calls the same
  functions the Statistics tabs call (busy weeks, early submission, exams vs homework, class spillover, recovery,
  early warning, next letter, dropped scores, grading errors, journal) and does no grade math of its own.
- **"This week" means today plus six days** (the page strip is Monday to Sunday, but advice starts from today). "This
  month" is the next 28 days. Advice dates never fall in the past: if the ideal day has passed, it says "today".
- **Score = payoff x urgency x confidence.** Payoff is in final-grade points (the effect the statistic measured, times
  the share of the final grade the work is worth). A change in semester GPA counts 0.1 GPA as 1 point
  (`PLAN_GPA_TO_POINTS`), so letter-grade advice and assignment advice can be ranked together. Urgency is
  1 / (1 + days / 3) for the week and 1 / (1 + days / 14) for the month; semester advice has urgency 1. Confidence
  weights: Limited 0.5, Some 0.75, Strong 1.
- **Flat payoff estimates** are used only where the statistics can't measure the effect: a grading error or ungraded
  work (1.5 or 0.75 pts), a dropped score (0.5), and an event or busy week with no history (2). They live in
  `constants.ts` so they are easy to change.
- **Thresholds**: a pattern is only used when it moves scores by at least 2 points (`PLAN_MIN_EFFECT`); exams are
  "below homework" at 5 points (`PLAN_EXAM_GAP`); a "recent low score" is 10 or more points under the course average
  in the last 10 days. Exam prep starts 7 days ahead, plus 3 days for each warning sign (falling quizzes, exams below
  homework), up to 14.
- **Limits per frame**: 5 this week, 3 this month, 3 this semester. One card per assignment, one "habit" for the
  semester, no repeats of a key, nothing marked "Not useful" in the last 21 days, and month cards skip assignments
  already used by a week card.
- **Every number on a card is in that card's evidence list** (a test checks it). That list is also what the writing
  layer in Phase 6 will be allowed to use.
- **Check-in events**: an event with no scores behind it gets "Limited data" and a "calendar" source; with past
  entries of the same tag it uses their average effect.
- **No database change in this phase.** The engine is pure, so there is nothing new for the isolation test.

## Plan, Phase 4: choices

- **Where the week cards come from**: for now the plan is built fresh on each visit from the template engine
  (`getPlanView` in `src/lib/data/plan.ts`). Phase 6 adds saved snapshots, so the page will read a saved plan instead.
- **Card order on This week**: strip, check-in, recommendations, today's tasks. The "Focus of the week" sentence sits
  under the page header, above the tabs, and is the top card's focus phrase ("This week, follow up on a possible
  grading error in OIM 2000."). With nothing to recommend it says to keep your normal routine.
- **Done / Not useful**: "Done" keeps the card on the page, dimmed, with Undo. "Not useful" removes the card at once and
  keeps that recommendation out of new plans for 21 days. There is no undo for it once it's gone, which is the intent.
- **Add to my tasks** opens a preview (name, course, day, minutes, all editable). Nothing is created until Confirm.
  The task is an ordinary task (no plan step), so the daily plan never moves it. Limits: name up to 120 characters,
  5 to 480 minutes, today or later, only on your own courses.
- **Adding a task counts as acting on the recommendation.** The saved mark is "done" with the task linked (I didn't add a
  third status because that would be a database change you haven't approved). The card reads "In your tasks" until you
  tick the task off, then "Done".
- **Wording**: grading-error follow-ups say "Ask your COURSE professor about this: ..." and the focus phrase is
  "follow up on a possible grading error in COURSE" (or "ungraded work").
- **Isolation**: the new store functions (`addRecommendationToTasks`, `feedbackStates`) are in the isolation test: a
  task can't be added to another student's course and other students' marks are never listed.

## Plan, Phase 5: choices

- **This month**: the four-week strip, then "Exam prep start dates" (every exam in the next six weeks from the course
  key dates or exam-like assignments, with when to start and why it is earlier than 7 days), then up to 3 cards.
- **This semester**: "Targets by class" (Push, Protect or Accept for each course, with the number), up to 3 cards (push,
  protect, accept and one habit to change), and "Path to your GPA goal", which is the same calculator as on Statistics
  and saves nothing. The plan scorecard waits for Phase 8 (it stays hidden until 10 recommendations were followed).
- **"See your plan"**: the "Points needed for the next letter" box on Statistics now links to Plan, This semester.
- **A recommendation's saved key no longer changes day to day.** If the ideal start date has already passed, the card
  says "Today" but its key still uses the ideal date, so a "Done" or "Not useful" mark isn't lost overnight. Follow-up
  and "after a low score" cards use the audit finding or the low score's day in their key for the same reason. A test
  covers this.
- **"Limited data · N grades" on cards**: a recommendation built on fewer than 5 scores shows "Limited data" instead of
  "Not enough data yet" (it already exists, so "not enough" would contradict it). Its ranking weight is the lowest.
- **Wording**: "an A-" / "a B" (article matches the letter).
- The focus-class card has no date chip (it is about the whole month).
- `src/components/plan/empty-box.tsx` (a Phase 1 placeholder) is no longer used. I left it in place because you didn't
  ask me to delete anything; it can be removed later.

## Plan, Phase 6: choices

- **The plan is saved, not rebuilt on every visit.** Each rebuild saves three snapshots (week, month, semester) in the
  existing `plan_snapshots` table (no schema change). The Plan page only reads the newest ones. If nothing is saved
  yet, it shows the standard-wording plan built in memory and starts an update.
- **Claude only rewords.** The numbers, dates, ranking and "why" evidence come from the plan engine. Claude gets
  structured card facts only (no names, ids, keys or free-text notes), returns JSON in a fixed shape, and every
  sentence is checked: no number that is not in that card's evidence, no more than 40 words, no formatting, no
  medical advice. A sentence that fails keeps the standard wording; if the whole call fails or there is no API key,
  the whole plan keeps the standard wording. Partial rejections are not logged (the app never logs) and not shown.
- **Sample size counts as evidence.** The "Strong data · 41 grades" line is something Claude is told, so it may
  mention the 41. (Found while testing against the real Claude: those were being rejected.)
- **Updates start from the page, once.** A small client component asks the server to update when the saved plan is
  stale (first visit of a new week, a grade moved by 1 point or more, a new grade worth 5% or more of the final, a
  new check-in, or a newly approved syllabus). The old plan stays visible with "Updating…". Only one update per
  student runs at a time.
- **Refresh button:** once an hour. Any rebuild counts toward that hour, and the message says when it can be used
  again. The model name is recorded on a snapshot only when Claude's wording was actually used.
- **Not-useful cards stay hidden** when reading a saved plan, and the focus line is recomputed if its top card was hidden.
- **Real-Claude check:** while verifying in the browser on a throwaway copy of the database, the plan really called
  Claude (two requests, card facts only, no names or notes).

## Plan, Phase 7: choices

- **When early-semester mode applies:** per class, when it has fewer than 5 graded items, or for every class before
  week 3 of the semester. Advice that is about the whole plan (no single class) is early before week 3 or when the
  whole semester has fewer than 5 graded items.
- **What changes for an early class:** the pattern-based cards that need many scores from this semester (start early,
  submit early, one class affecting another, life events, front-load, habit) are dropped. Cards that come from the grade
  math or the calendar (push / protect / accept, exam prep, low score, dropped score, possible grading errors) stay.
- **Last semester's patterns:** the newest other semester's busy-week effect and submission timing are used, through the
  same recipes as before, so the wording and numbers are identical in form. The card says "Based on last semester". It is
  only used when that semester has at least 5 scores for that statistic. Its exam dates are not used (not loaded).
- **Syllabus comparison:** one card at most, "Give <category> in <class> extra time from the start", when an early class
  puts at least 10 points more on its biggest category than any other class puts on theirs. Source: "From your
  syllabus". I stopped at category weights; comparing drop-lowest rules did not give advice that was clearly useful.
- **"Limited data":** every card built in early-semester mode (last semester or syllabus) is marked "Limited data" and
  ranks with the lowest confidence weight. A line under "Focus of the week" says why and names the sources.
- **With no earlier semester:** only the syllabus and calendar cards are added, as the spec says.
- No schema change: `early` is stored inside the saved card, and the note is worked out when the page is read.

## Plan, Phase 8: choices

- **Last week's recap** (This week, closed by default, under the recommendations): what was due Monday to Sunday of
  last week, how many have a score and their average, how many are marked missing or were handed in late, and how many
  recommendations you marked Done that week. Averages use the same scored items as Statistics (dropped and excused work
  are left out). It says "Nothing was due last week." when that is true.
- **Plan scorecard** (This semester, last box): hidden until 10 recommendations are marked Done. It shows plain counts:
  followed, became tasks, tasks finished, marked not useful, and the share of answered recommendations you followed.
  It does **not** claim the plan raised your grades. Linking each followed recommendation to the score that came after
  needs the recommendation's item stored with the mark (a schema change), so I left it out. Say if you want it.
- **No new tables or columns.** Both read the existing feedback marks (their last-changed time for the recap).
- **Polish checked** in the browser: light and dark themes and a phone-width window (no sideways scrolling).
- `src/components/plan/empty-box.tsx` is still unused and still in place (you did not ask me to delete anything).

## Statistics: "Did the work get harder, or did you change?" (was "Class difficulty vs your performance")

- You said the box was unclear, so I kept the calculation (same numbers, same tests) and rewrote how it reads.
- New title and subtitle say what it compares: the first half of the semester with the second, using only assignments
  where Canvas shows the class average.
- The table now says "Your average", "Class average" and "You compared with the class" ("2.1 below the class", not −2.1).
- The three bars are replaced by three plain lines: your average, the class's average, and how you compared with the
  class, each with the before and after numbers. The headline no longer says "+0 points"; when nothing moved it says
  both averages "barely moved".
- The link id `#difficulty` is unchanged.

## Statistics: "Possible grading errors" wording

- The low-score flag used to say "X% against a course average of Y% (N standard deviations lower)". It now says
  "You scored X% on this, while your other scores in <class> average Y%." The Y is the average of your other scored
  work in that class (a plain average, no weights), so the flagged score does not pull its own comparison down.
- Which scores get flagged is unchanged (more than 2 standard deviations below your average in the class and at least
  10 points under it, with 5 or more scores); only the sentence changed.
- Two more places said "your course average". Recovery after a low score now says "a score below your own average in
  that class", and the Recent direction tooltip says "compared with your average across all your scores in that class".
  The calculations are unchanged.

## Course display names

- **Column:** `courses.display_name` (nullable text), migration `0017_course_display_name`. Empty means "use the
  official name". Only the new `updateDisplayName` action writes it. Canvas sync, linking and syllabus imports never
  touch it (a test for each).
- **What "official name" means here:** the course code ("FIN 3520"). The app names a course by its code almost
  everywhere, with Canvas's long name ("2026Fall-FIN3520-01") as a small subtitle, so the display name replaces the code.
  Where a screen showed the long name as the title (the Current standing table), it now shows the display name instead.
- **One helper:** `src/lib/course-name.ts` (`courseLabel`, `courseFullName`, `officialLine`, `checkDisplayName`,
  `matchesCourseQuery`, `withCourseLabel`). Loaders call it once: `getCourseBundles`, the course page, and the Canvas and
  syllabus loaders hand the screens a course whose `code` is already the name to show, plus `officialCode`. Components
  and the statistics and Plan code did not change their fallback logic; they just print `code`. Never match on `code`.
- **Validation:** spaces trimmed (and runs of spaces made one), 60 characters at most, empty or only spaces clears it.
  Reset to official name is a link in the same form.
- **Where it shows:** Dashboard cards (display name large, official code small underneath), course page title and
  breadcrumb, Calendar, Statistics, Plan (including what Claude writes), the course pickers, the syllabus pages and the
  Canvas review list. A course chip shows the official code on hover.
- **Plan:** renaming a course rebuilds the saved plan, because its sentences use the name. Plans saved before this
  feature rebuild once, for the same reason.
- **Canvas matching:** the suggested Canvas course for a local one still uses the official code. The Canvas link picker
  shows the display name with the official code in brackets, so a course is easy to match.
- **Canvas nicknames:** the app does not read them. They need a separate Canvas call (`/users/self/course_nicknames`),
  which I did not add without asking. So a display name only comes from the student.
- **Search and filters:** the app has no course search or text filter today, so there was nothing to change. The helper
  `matchesCourseQuery` (display name, code and official name) is ready and tested for when one is added.
- **The running dev server must be restarted** once so migration 0017 is applied to `data/app.db`.

## Transcript import: choices

Built on branch `statistics-and-plan` in five commits (phases 1 to 5). Nothing is pushed or deployed.

- **Where it lives:** Settings → Transcript (`/settings/transcript`) to upload, review and apply; `/transcript` for the
  history; "Earlier semesters (from your transcript)" under the semesters on the Dashboard. Migration
  `0018_transcript_history` adds `transcript_imports`, `transcript_terms`, `transcript_courses`. All three are in the
  isolation tests (seeded for both students, whole-database snapshots, account deletion).
- **The PDF is never stored.** It is read in memory and sent to Claude with the student's own key (the same pattern as
  syllabi: PDF → Claude → schema-checked draft → student reviews and edits → apply). Only the draft is kept, so a half
  finished review survives a reload. Nothing from the transcript is written to a log.
- **No student ID, no birth date.** The extraction schema has no field for them, the system prompt tells Claude never to
  copy them, and `scrubPersonal` also strips anything that looks like either from every text field before saving. A test
  checks the stored draft for the fake ID and fake birth date.
- **No key, or Claude can't read it:** "Enter it by hand" starts an empty draft in the same review screen.
- **Review is required.** Nothing reaches the history until the student presses Import. The review screen shows each
  term's own GPA and running GPA next to the "Period Totals" and "Cumulative Totals" the transcript printed, flags any
  term that doesn't add up, and refuses to apply with errors (blank term name, a letter grade not on the scale, and so
  on). A mismatch against the printed totals is a warning, not a block (a transcript may use a scale the student can't
  see).
- **Grade scale:** the student's own scale in the app (Babson: A 4.00, A- 3.67, B+ 3.33, B 3.00, B- 2.67, C+ 2.33, C 2.00,
  C- 1.67, D+ 1.33, D 1.00, F 0.00). It reproduces the 3.76 on the sample (see `test-fixtures.ts`). The transcript's own
  "Grade Points" column is used only for the self-check, never for the GPA, so the GPA maths stays in `src/lib/gpa.ts`.
- **How each grade type counts (`transcriptRowEffect`):** letter = attempted, earned (0 for F), in the GPA; pass/fail =
  attempted and earned, not in the GPA; withdrawal and incomplete = attempted, nothing earned, not in the GPA; transfer
  and AP/test = earned only; in progress and repeated = count for nothing. **Deviation to know about:** a withdrawal
  counts as credits _attempted_ but earns none; if the school doesn't count W as attempted the student can change the
  row's type in review.
- **Repeats are explicit.** The student marks the earlier try "Repeated (not counted)". The app doesn't guess which of
  two rows with the same code is the replaced one (it only lists them in the review notes).
- **Hand-entered "earlier GPA" is ignored once a transcript exists.** The transcript is the better source, and
  counting both would double the same semesters. The grading settings page says so.
- **Nothing is counted twice.** A transcript row that matches a current app course replaces that course in the
  cumulative GPA (`replacedCourseIds`); an in-progress row never replaces anything and is hidden from the history while
  it matches a current course. App courses the transcript doesn't list still count at today's standings.
- **Matching:** by term (season and year, from the semester name or the course's own term text) plus normalized course
  code. Never the display name. If two app courses would match, the row stays unmatched. Links are refreshed whenever the
  history is read, so a course added later is picked up.
- **Cross-check and overrides:** the final grade and the credits are compared (letters ignore case and spacing). A
  difference shows an amber warning on the row with two buttons: keep the transcript's value or use the app's. The
  choice is saved (`grade_choice`/`credits_choice`) with a snapshot of the app's value at that moment, shows as
  "Overridden" (or "Checked"), has an Undo, and the history's totals use the chosen value. The app's value is read on the
  server, never taken from the browser.
- **Re-importing** replaces the previous applied import but carries over each course's display name and the
  keep-which-value choices by term + code. Limits: 10 uploads a day, 20 imports stored.
- **Display names** work on past courses too (same helper as the rest of the app).
- **Statistics "All semesters":** a "Show" dropdown at the top (`?scope=all`; "This semester" is the default and the URL
  stays clean). The page passes the value `"all"` where a semester id normally goes (`ALL_SEMESTERS` in
  `src/lib/stats/scope.ts`). Per tab: Summary shows the career box and the usual records; Current standing shows
  "Term by term" (courses, credits, term GPA, cumulative GPA); Trends shows the GPA-by-term chart; Patterns, Lost points
  and Journal run on every course with a note saying so; Grade targets and Error check say they look forward from today
  and so only make sense for This semester. The tab bar's flag counts still describe the picked semester.
  The semester picker is hidden in all mode. The maths is `src/lib/stats/history.ts`, which reuses `gpa.ts`.
- **Not touched:** Canvas calls and client, the grade engine, Plan, Calendar, and the current-semester Dashboard cards
  (apart from the cumulative GPA and credits-earned numbers, which now include the transcript).
- **Restart needed:** the running `npm run dev` must be restarted once so migration 0018 applies to `data/app.db`.
- **Late fix found while testing in the browser:** after "Use the app's value", the history row still printed the
  transcript's grade even though the totals used the app's. The row now prints the value that counts.

## Statistics: leaving out likely mistakes

- A score counts as a likely mistake when it is 40 or more points below the mean of the course's other scores (25 for
  participation or attendance, which are often placeholder zeros), and the course has at least 3 other scores.
  Extra credit is never flagged. Chosen so one stray 0% does not become a "biggest risk" while a bad exam still does.
- Flagged scores are skipped by insights (drivers, standing momentum and consistency, records, trends, class
  comparison) but not by the grade engine, the Checks tab or the lost-points list, because those describe what
  actually happened to the grade.

## Statistics: no class averages, and what replaced them

Canvas does not share class averages for this student's classes, so every box that compared the student with the class
was removed rather than left empty. "Did the work get harder, or did you change?" became **Improving or slipping, by
class**, which only uses the student's own scores (older half against newer half). The database column and the loader
still carry the class numbers, so nothing needs migrating if they come back.

## Plan lives on the Dashboard

Plan and the Dashboard repeated each other (the class path line, the GPA goal). Plan is now three tabs on the
Dashboard (This week, This month, This semester), next to Classes. The old addresses redirect; a bare `/plan` opens
This week. The path to a GPA goal exists only in This semester; Statistics → Targets keeps the table of what each
class needs.

## Targets: keeping a letter, and Pass / Fail

"Possible GPA Gain / Loss" shows both directions because dropping a letter costs about as much as gaining one helps.
"To keep what you have" uses the same recent-average idea as Outlook: Safe means what it takes is 5 or more points
below your recent scores, At risk means above them. A Pass / Fail class has no letters, so its row shows the passing
line and what the rest of the work must average to stay above it, and says it is not in the GPA. Plan advice still
ignores Pass / Fail rows (it talks about letters).

## Home on one screen, Plan without calendar strips

- **Home** is one screen at 1366x768: four tiles (average grade, due this week, waiting for a score, closest letter
  jump), a compact course list, "Coming up", then Win / Heads up / Do this and a four-week load chart
  (`features/home/components/home-overview.tsx`). The name and "about you" prompts sit below it.
- **Plan puts the calendar first, then condenses.** A header band (focus sentence, Week / Month / Semester switch,
  update status) sits over the calendar: the Monday to Sunday strip for This week, four week cards for This month and
  This semester. Below it, the top three recommendations ("Show N more" for the rest) sit beside the week's numbers
  (due, hours, exams, hours per day) and today's tasks, or beside exam prep dates and course targets. Each
  recommendation is two lines with Done / Add task / Not useful; confidence, source and the stat link are under
  "Why this?". The semester's focus ranking, "worth the most" and GPA path are in a closed "More detail" section.

## Insights as one ranked list

- **Planner → Insights is one vertical, numbered list**, strongest finding first (`features/insights/components/insights-list.tsx`).
  Each row is a stat box: the finding in one line, the chart or table behind "Show detail". Trends and "What drives your
  grades" are no longer separate sections.
- **Order is computed per student** (`features/insights/lib/rank.ts`): confidence from the sample size (low 0.5, medium
  0.75, high 1) x kind (something to act on 1.0, descriptive 0.6) x how big the finding is (a 10 point gap is full
  strength). An exam within two weeks in a course whose exams run 3+ points under its homework counts as 0.9; a quiz
  slide with an exam ahead counts as 1. Under 5 scores an insight is left out and joins "more insights will appear".
  Equal scores keep the old "most actionable first" order. Element ids are unchanged, so deep links still work.
- All semesters leads with the three career boxes, then ranks the rest.

## Premium redesign (branch `premium-redesign`)

- **Direction:** a calm, light, premium look; each page asks one question and shows one big visual; at most three tabs;
  every figure has a plain-language definition. No game mechanics.
- **Today** was three rings (goals on pace, study hours, on-time submissions); it was replaced by **Advisor** (below).
- **Outlook** (course page) starts each remaining assignment's slider at the student's usual score for that kind of
  work and shows what that item must score to reach the goal, given the others.
- **Plan** has two views, This week and Semester ("This month" folded into Semester). This week plots study time the
  plan scheduled per day against the daily limit; hour estimates come from `effectiveHours` (the student's own hours,
  else a typical amount by kind of work) and can be edited inline.
- **Progress** replaces the Insights tab: Goals (needed vs usual), GPA (honors lines, credits, GPA still needed) and
  Habits. The honors cutoffs (suggested 3.30 / 3.50 / 3.75) and credits to graduate are the student's own settings;
  the app names no school as the default.
- The name and "About you" cards moved from Today to Settings > Account.

## Advisor (2026-12-07, branch `premium-redesign`)

- The home page (`/`) is **Advisor**: a chat about the student's own grades, replacing Today. Answers stream from Gemini
  with the student's own key. The model reads a fact sheet the app works out first (`src/features/chat/lib/brief.ts`:
  grades, what each letter needs, upcoming work, GPA, honors, other semesters, transcript), so it never does the maths.
  Journal entries are left out. One rolling conversation per student (`chat_messages`), cleared with "New chat".
- A floating sparkle button opens the same conversation as a pop-up on every other page; on a course page it knows the
  course and suggests that course's questions.
- Removed because the chat answers the same questions: the All findings (Insights) list, the Progress Goals tab, the
  Plan page's "What to do next" and "Where you're headed" boxes, and Gemini rewording of the plan (the plan keeps its
  template wording; Gemini still reads PDFs, suggests study steps and runs the chat).
- The course Outlook drops its summary sentence; its what-if sliders keep a sticky result bar and a goal mark on each
  slider.

## Gradebook and a shorter menu (2026-12-08, branch `gradebook`)

- The menu is Advisor, Gradebook, Calendar, Journal, Settings (and Admin). With the Advisor chat answering questions,
  the Courses, Plan and Progress items went.
- **Gradebook** (`/gradebook`) is one page with tabs: **Courses** (the old Courses page), **GPA** and **Habits** (the old
  Progress tabs). In the sidebar it expands to each course; course pages keep their `/courses/<id>` address, so the
  chat and journal pop-ups and every course link still work.
- **Calendar** is its own page at `/calendar` (was `/planner/calendar`).
- **The study plan is gone**: the week plan (auto-planned study sessions, hours per day), the semester view, Settings →
  Plan preferences and the scheduling engine that filled them. The GPA path chart was already on the GPA tab. Adding a
  calendar event no longer rebuilds study tasks. Hour estimates stay, for the Calendar's busy weeks.
- The `tasks`, `subtask_plans`, `plan_snapshots` and `plan_feedback` tables and `students.daily_hours_cap` are left in
  the database, unused, so nothing is deleted from live data; a later migration can drop them.
- Config constants that only the removed Plan and Insights code used were deleted.
- Old addresses redirect: `/courses` and `/progress` to the Gradebook, `/planner/*` and `/plan` to the Calendar,
  `/settings/plan` to Settings.

## Advisor chats and the daily habit (2026-12-09, Phase 1 of the Advisor/Gradebook/Settings overhaul)

- **Saved chats.** The Advisor keeps many chats (`chat_conversations`, migration 0042) instead of one rolling thread.
  The migration files each student's existing messages under one chat titled "Earlier chat", so nothing is lost.
  A chat's title is its first question cut to about 60 characters; the student can rename it.
- **Pinned, Recent, Archive.** Up to 3 pinned chats stay on the Advisor page; a fourth pin is refused. Recent shows the
  newest 3 unpinned chats with a message in the last 24 hours. Everything else is archived: hidden behind "Archive (n)"
  but still openable, and a new message brings an archived chat back to Recent. "New chat" deletes nothing any more;
  chats are deleted one at a time from their menu.
- **Every visit starts empty.** An open chat is screen state only. The app keeps pages mounted between visits (React
  Activity, with `cacheComponents`), so the Advisor resets itself when hidden; nothing ever auto-opens the last chat.
- **The model sees one chat.** `/api/chat` takes a `conversationId` (a fresh chat is created when Gemini starts
  answering, and its id comes back in `X-Conversation-Id`); the history sent to the model comes from that chat only. A
  chat id that isn't the student's is refused with 404. The pop-up starts a fresh chat every time it opens, filed under
  the course on a course page, and `GET /api/chat` no longer returns old messages.
- **Recall across chats.** Every chat except the one being asked in is indexed for search, titled
  "Earlier chat, <date> (<title>)". This is wider than "archived only": recall from a pinned or recent chat helps too.
- **Greeting, suggestion and habit rotate by visit.** A plain cookie (`ssa_visit`, a number, no personal data) counts
  visits; the server picks the greeting line (40 built in, `chat/lib/greetings.ts`), one suggested question and the
  habit by that number, so nothing repeats until a list runs out and there is no flash after load. The page moves the
  counter on once shown. The session cookie is renewed on every request, which makes Next redraw the page after any
  server action; that redraw counts as the same visit (`next-action` header), and the habit card holds still for the
  visit so saving it doesn't swap it.
- **The subtitle is an info button.** "Ask about your grades, deadlines, GPA or what you need on the next exam." sits
  behind an "i" beside the input. The empty screen shows 1 suggested question instead of 4.
- **Daily habit replaces the Habits tab.** About 60 research-backed habits (`habits/lib/habit-bank.ts`, each with a
  source) plus personal ones from the student's own patterns (`personal-habits.ts`, from the timing, busy-week, kind of
  work and by-month analyses; an analysis without enough graded work or a clear gap gives none). Personal and general
  habits take turns; saved ones are skipped. Built in, no AI call.
- **Saved habits live in the journal.** `journal_entries.kind` ('note' | 'habit') and `habit_id` (migration 0043).
  Habits show under Journal → My habits and stay out of the entry list, statistics and the journal payoff line; they
  share the 1000-entry cap. A habit's text is looked up again on the server from its id when saved. With the journal
  switch on, the Advisor can find saved habits in search.
- **Gradebook** has two tabs, Courses and GPA. `/gradebook?tab=habits` redirects to GPA; `habits-tab.tsx` is gone.
- **Empty-state layout (mockup Version A, tidied).** One centered column, top to bottom: "Hi {name}," with the greeting
  line under it, the composer with the ⓘ button inside it, one suggestion chip, the habit card (bronze tint, "Today's
  habit · from your data / · study habit"), then one "Your chats" panel with Pinned (n of 3) and Recent side by side
  and a single footer holding the archive note and "Archive (n)". Pins show by their place in the list, not an icon.
  Inside a chat the sticky header is "← All chats", the title, the pin and a primary "+ New chat".

- **Drop-lowest checked against Canvas (Q4, Dec 2026).** `selectKept` (src/shared/grades/drop.ts) already picks the drops that
  leave the highest category percent, the way Canvas does it, so no code changed. New tests (`drop.test.ts`) pin the rule:
  a 10-point and a 100-point quiz, equal points, drop 2 of 5 with mixed points, ties (the earlier item is kept), extra
  credit, excused work, never-drop items, never dropping everything, and 300 random cases checked against trying every
  possible set of drops. The rule in plain words is in the glossary under "drop-lowest rule".

## Logo swap (branch logo-swap)

- Logo swap: `statistics-and-plan` was already merged into master and `docs/progress.md` did not exist, so work is on a new branch `logo-swap` from master and these two files were created.
- The zip was unzipped one folder deeper (`Downloads\ssa-logo-files\ssa-logo\`); files were taken from there.
- The Logo component lives in `src/shared/brand/` because the project keeps shared code under `src/shared`.
- Two images swapped by the `dark` class (not inline currentColor) so the SVG files stay untouched.
- The remaining cap icons (Babson feature card, demo card) were not logos; replaced with Award and UserRound so no cap is left.
- Emails and the share image use the 192px PNG icon (SVG is unreliable in email and in the image renderer), with the name as real text.

## Paste your grades (branch grade-paste, Dec 2026)

Why: the calendar link brings in due dates but no scores, and most students can't or won't make a Canvas key. This lets
them copy the course site's Grades page and paste it, so they type nothing.

- **Where:** course page, Assignments tab, a "Paste your grades" box above "Add an assignment". Settings > School site now
  points to it.
- **No AI, no limit:** a plain-code reader (`features/courses/lib/paste-grades.ts`) turns the text into rows. It accepts
  three shapes because the copied text depends on the browser: tab-separated rows, "18 / 20" or "18 out of 20" on one line,
  and the stacked layout with one cell per line. A line it can't read is counted and shown, never guessed. **Not yet tried
  against a real copy of a Canvas Grades page**; add real pastes to `paste-grades.test.ts` when we have them.
- **Preview first:** "Check what it found" changes nothing. The student ticks rows and saves. The save re-reads the paste on
  the server and applies only the ticked keys, so the browser never sends scores to be trusted.
- **Matching:** same words ignoring case and punctuation, then one assignment that holds the other as whole words (so
  "Quiz 1" never matches "Quiz 10"). A real match wins over a category of the same name ("Final Exam"); an unmatched row named
  like a category or "Total" is a group total and is left out.
- **What starts ticked:** a score for an empty assignment, excused work, and new graded work. Not ticked: a score that
  differs from one already saved (the student's own edit wins, as in the Canvas sync), and work with no score yet. Not
  allowed: a row whose points differ from the course's points (scoring against the wrong total gives the wrong percent).
  Excused sets the status only.
- **New assignments** are filed with `suggestCategory` and saved with source "manual". The syllabus still decides
  categories, weights and drops.
- **Missing and late are not read.** Canvas shows them but counts them by each teacher's policy; guessing would change grades.
- **Two fixes found while testing:** (1) `AssignmentsList` crashed the page when an assignment appeared while it was open (a
  new one had no local score entry); it now falls back to the assignment's own values. This also fixes "Add an assignment".
  (2) The open course page keeps its own copy of scores, so after saving the page reloads on the Assignments tab to show them.

### Paste your grades in setup, and screenshots (same branch)

- **Setup, last screen:** a "Bring in your current scores" card sits under the file drop, open, with a course picker and the
  same paste panel. It does not need a Canvas key. The Canvas-key block below it is now "Or have scores come in by
  themselves". The Courses screen, Settings > School site, and the Moodle/Blackboard/Brightspace/Google guides now point to
  pasting instead of "type scores in yourself". Saving there passes `quiet` so the setup screens are not redrawn.
- **Screenshots:** "Upload a screenshot" (PNG, JPG or WebP, 5 MB) is in the same panel on the course page and in setup. Gemini
  copies the table into tab-separated text (`read-grades-image.ts`), and the same reader, preview and save as a paste take
  over, so there is one path to check. It costs one document read from the student's allowance, is refused for demo
  visitors, and checks the real file type from its first bytes. The result comes back as text the student can see before
  anything is saved; the saved scores are re-planned from that text, with no second read.
- **Gemini change (small, backward-compatible):** `GenerateJsonRequest.fileMime` (default `application/pdf`) so the client can
  send an image. A test checks both.
- **When pictures are off** (no key at all, e.g. a self-hosted copy): the screenshot tile is greyed with a line saying so;
  paste still works. The live site has an admin-chosen site key (`conn:gemini` in `site_settings`), so screenshots work there with
  the same key and allowance as PDFs; no `HOSTED_GEMINI_API_KEY` secret is needed. **The screenshot reader has not been run against the real Gemini API or a real Canvas screenshot.**

## Demo "first minute" (branch demo-first-minute, Dec 2026)

- **Three steps and a sign-up replace the seven-stop tour.** The old stops and their copy are deleted, not hidden. The
  intro is a card in the page (not a pop-up), a centred card up to 560px wide, one screen per step on a 375px phone.
- **No new maths.** The hook sentence (`src/features/demo/lib/hook.ts`) is built from `neededForGoal`, `minPercentFor`
  and `currentGrade`, the functions behind the course page's "What do I need on…" box. The slider's grade is
  `compareScenario(...).after`, the course page's What-if grade. The GPA is `whatIfGpa`, the GPA tab's "Try different
  letters", with the other courses at their likely letter and CHEM 201 at the slider's letter. So at the same score
  the intro and the course page show the same grade (checked: 100% on the final gives 84.3%, B, on both).
- **The slider and the hook are two different questions, as on the course page.** The hook ("A B needs 95%") holds
  the other open scores at the student's usual; the slider's grade leaves ungraded work out. Same as the course page's
  "What do I need" box next to its What-if panel, so they were not forced to agree.
- **The starting GPA (3.17) is not the Gradebook's "Semester GPA 3.24".** The slider's GPA starts from each course's
  likely letter, like the GPA tab's letter what-if, not from today's letters.
- **The hook handles three cases.** Reachable ("You need X% on Final Exam to keep a B+ in CHEM 201."), safe ("You're
  on track for a B+ … Even 0% on Final Exam still keeps it.") and out of reach ("A B+ is out of reach … A B needs
  X%."; the next letter down that is still possible, else the best case). It says "on Final Exam", the same way the course
  page does, with the percent rounded up to a tenth. "Here's your cushion" was not used: showing a cushion would need
  a new figure, and the course page's own wording for this case is "even with 0%". CHEM is picked by code prefix; if
  there is none, the course with the worst goal status. A course with no goal, a Pass goal or nothing left to score
  is skipped. The sample dates move, so today the sample is out of reach (B needs 95%); the tests cover all three.
- **The engine does not model "the final replaces your lowest midterm".** The course page lists it as "1 grading
  rule not modeled" and says the grades ignore it. The slider shows exactly what the What-if panel shows, and carries
  the same note under it (rule text from the course's own rule list). The rule is not modelled in this task.
  Modelling it later means changing `computeGrade` and the course page together, then this intro follows.
- **Step 3 never reaches Gemini.** The sample answer is worked out on the server by `demoAnswer` while the intro is
  loaded and handed to the browser; tapping shows it. No request, no AI limit, no saved chat, whatever key is set.
  "What should I focus on this week?" lands in the `this week` branch of `demoAnswer` (next due dates).
- **Who sees it.** Only the sample-student demo (not "Brand-new account", not the admin's demo mode). A signed-in
  student peeking at the demo sees "Back to my account" and "This is a sample." instead of the sign-up card.
- **Shows once per browser, marked done when it starts.** New key `ssa_demo_intro_done` in localStorage, so the old
  `ssa_tour_done` doesn't hide it. It is marked at the start, not the end, so a reload mid-way doesn't bring it
  back. The Guide button replays it. Close (X) and "Look around the sample account" do the same thing; Look around
  also goes to the Advisor home.
- **Sign-up links carry `?ref=demo`**: the intro button, the "Like how that works?" nudge and the demo bar's
  "Create an account". The existing ref cookie and Admin sign-up sources count it under "demo" (a second test
  account got `signup_ref = demo`). The very first account on an empty database got null; that one is the
  set-up account, not a campus sign-up, and was left alone.
- **Rate limit.** `DEMO_STARTS` goes from 6 to 60 an hour per connection, because a campus can sit behind one
  address. Nothing else about limits changed. Cleanup still works: the hourly job (`backup-cli.ts`) calls
  `deleteStaleVisitorDemos`, which removes visitor demos older than 24 hours; a new test removes 60 at once.
  Worst case from one connection is 60 an hour for a day, about 1,440 sample students at once, each a few hundred
  rows. Fine for the volume. If bots ever do this, lower the number or add a global cap.

## Screenshot-first "Your current grades" (branch grade-screenshots, Dec 2026)

- **Setup is 5 steps** (About you, School site, Courses, **Your grades**, Your files). `SETUP_DONE` is 6. Migration 0064 moves
  accounts that finished the old setup (stored 5) to 6 so they don't get a "Finish setup" bar. Old step 4 lands on the new
  grades step.
- **Two big tiles** in `PasteGradesPanel`: upload a screenshot (drop, click, or Ctrl+V a picture; marked "Easiest") and paste text.
  `ScoresByCourse` does one course at a time with "Do the next course" and an "N of M courses have scores" line.
- **Pointers:** Advisor home card (only while no course has a score; "Not now" hides it 7 days, kept in localStorage), course
  page (`?grades=1` opens the box; Outlook note when no scores), Files page card, welcome page and demo guide lines.
- Not run against real Gemini; verify once live with a real screenshot.

## Screenshots v2: every row, several pictures, visible progress (branch grade-shots-v2, Dec 2026)

- **Why:** the first live try found only a couple of rows. The reader returned loose text that the paste parser dropped lines from,
  one screenshot shows only part of Canvas's long Grades page, and the wait had no feedback.
- **Structured reader:** Gemini returns `{rows:[{name, score, outOf, excused}]}`; `rowsToText` turns it into the tab-separated shape
  the paste reader already trusts. Prompt says list every row, never stop early. Rows with no points are left out and counted.
- **Several screenshots per course** (up to 8): each is read on its own (`readGradesPicture`, one document read each), rows are combined
  by `mergePictureTexts` (a line seen in an earlier picture is dropped), then one free preview.
- **Bug found by the round-trip test:** the paste reader's noise filter dropped any row titled "Assignment N". Now only a lone
  "Assignment(s)" or "Total" line is skipped.
- **Progress:** per picture, Uploading / Reading the rows / Matching steps with seconds elapsed. **Paste:** Ctrl+V works anywhere while
  the panel shows, plus a "Paste from clipboard" button. Big pictures are shrunk in the browser first (`prepareImage`).

## Paste option removed (Dec 2026)

- The "Paste your grades" tile and text box are gone from the grades panel: screenshots are the one way in (several per course).
  The paste reader (`parseGradesPaste`, `planPaste`, `previewPastedGrades`, `applyPastedGrades`) stays, since the screenshot reader
  feeds it. Consequence: no way in when no Gemini key is set, and the demo can't try it (pictures are refused there).

## Degree progress and plan to graduation (branches degree-progress, degree-planner, Dec 2026)

- **Degree progress (live):** the student uploads Workday's "View My Academic Progress" PDF on Files; Gemini reads it into
  requirements (`features/data/degree`). Checked against a real Babson report: 30 requirements, every course, transfer credit
  (grade "TR") and totals read exactly. Gradebook → Degree shows it; the Advisor's fact sheet gets a "Degree progress" section.
- **Plan to graduation:** a Plan section under the requirements on the Degree tab (not its own tab or page). The student picks a
  graduation term (default: their profile's expected graduation, else enough terms for the credits left) and credits per term
  (16); the AI drafts the courses for each term; the student moves, removes or adds courses, or redrafts. What-if
  (adding a concentration) is a later step.
- **Terms:** fall and spring only. The term under way is never planned (its courses are registered and counted); planning
  starts with the next term still open to new courses (`firstPlannableTerm`).
- **Inputs to the draft:** open requirements (not satisfied, no status, or in progress but still listing "remaining"), every course
  already on the report (never planned again), each term's registered courses, and library passages found by keyword search
  for each open requirement and requirement group (no embedding cost). The model is the PDF model (`GEMINI_DOC_MODEL`).
- **A course can fill several requirements** (`fills` is a list), as the report shows Workday double counting (a FIN course counts
  toward the Finance concentration and the general electives). Requirement names from the AI are matched leniently
  (`matchRequirement`) and dropped when they match none or more than one.
- **Checks need no AI:** requirements nothing covers, terms below 12 or above 20 credits, credits by graduation, and courses
  already taken or planned twice.
- **Limits:** 5 drafts a day per student, and each draft counts as one hosted chat. Cost meter feature "plan"; usage feature
  "degree-plan". Stored one row per student in `degree_plans` (migration 0066).

## Talk to a human advisor (2026-12-12)

- The Advisor suggests a human advisor only on high-stakes moves (dropping below full-time, withdrawing, changing a major or concentration, probation, graduation risk, aid/visa/eligibility). It adds `[[do:advisor|topic]]`, which shows a card instead of a one-tap action; `runAction` refuses it.
- The card drafts a brief with Gemini from that conversation and the student's fact sheet, in the student's voice, with no name or contact details. The student edits it, copies it and opens their school's booking page. The app sends nothing; how a brief might reach the advisor directly (private link or email) is still undecided.
- Booking pages are data (`school_settings`, Admin → Library), matched to the profile school. Babson's Advisor Link (https://advising.babson.edu) is seeded by migration 0067.

## Docs refresh: Privacy, Terms, project docs (2026-12-14)

- **Privacy and Terms.** Wording on school access and email tracking was drafted, shown to Matt and approved before it went in. Everything else in them came from the code.
- **Transcript PDFs "not kept".** True for the PDF only: the courses and grades read from it are stored. Privacy says both. Degree-report PDFs behave the same way (no file is saved by their upload path).
- **Workday.** No code outside tests reads a student's Workday record, so Privacy says nothing does today, and that this page will change if it does.
- **Resend tracking.** The code adds no open-tracking pixel and records only a first click per email (`/e/<id>`) and a return visit within 3 days. Resend's own dashboard setting could not be checked from the code; listed as an open decision in `docs/progress.md`.
- **Minimum age left at 18.** Listed in `docs/progress.md` as Matt's decision.
- **Usernames.** Sign-in still takes an email or a username (`findAccountByLogin`), and the Account page already says so, so the field was left alone: it is not unused. Admin's People search already reads "Name, username, email...".
- **Journal "Habits tab" wording.** The only text was a code comment that read as if Habits lived elsewhere. Journal does have a Habits tab (`?tab=habits`); the comment now says so. The Gradebook's old Habits tab redirects to GPA.
- **Calendar feed and custom domain.** Both are live; removed as "not deployed" from the docs. The `custom-domain` branch (1 commit) and `claude/advisor-premium-phase2` (the Stripe premium work, 1 commit) are unmerged; I did not delete them.
- **README.md** was not touched here: its refresh is on the `readme-refresh` branch.
- **Overview section order.** "For schools" became section 7 and "Where to read more" section 8.

## Docs rule (2026-12-14)

- **Placed above the generated Next.js block** in `AGENTS.md`, because `next dev` rewrites that block. The rule is 5 lines of text plus a heading.
- **No `CLAUDE.md` exists**, so nothing was repeated there.
- **"Hosting guide"** is taken to mean both `docs/running-the-site.md` and `docs/deploy.md`.
- **Checklist wording for to-do items** covers `docs/owner-todo.md` as well as `docs/progress.md`.

## README refresh (2026-12-14)

- **Demo.** The request said to describe the new 4-step demo. Master no longer has it: commit 250bf61 removed
  `demo-guide.tsx` and `intro.ts` ("tour removed"). The README describes the demo as the code does today (sample student
  or new account, one bar with a way back) and says the tour and 4-step intro are gone.
- **Username sign-in.** Not fully gone: sign-up is email only, but the sign-in box accepts an email or a username for
  older accounts. The README says exactly that.
- **Setup step names.** The README uses the request's names for steps 4 and 5; the code's labels are "Your grades" and
  "Your files" (screens "Your current grades" and "Teach your Advisor").
- **Dismissed warnings.** The old "Settings → Warnings → Show hidden warnings" does not exist; it is now
  "Dismissed warnings" on Settings → Checks and backups.
- **Left alone.** The GPA and Canvas-sync sections were only renamed, not re-audited line by line.

## Institutions, Administrators, Advisors and Students: restructure plan (2026-12-14)

- **The plan is `docs/org/roles-restructure-plan.md`.** Section 2 lists 40 decisions (D1 to D40), each marked with who
  made it. Nothing is built yet.
- **The model:** a Student belongs to one Institution and one Advisor; an Advisor belongs to one Institution; one
  primary Administrator (plus co-Administrators, who may also advise) runs each Institution; Matt is the Owner. Staff
  accounts stop being student accounts.
- **Privacy and Terms wording approved by Matt (D40),** as drafted in section 11 of the plan. Under AGENTS.md rule 2
  the wording is approved, but the live pages are **not** edited yet: each paragraph goes live in the same deploy as
  the feature it describes, so the pages never promise something the site doesn't do. Today's live Privacy page still
  says a student keeps their account as an individual when a license ends. That stays true until the license-end
  feature (Phase 8) ships with the new wording.
- **AI is paid by the Institution (D39):** its own paid Gemini key, no fallback to the site's key for its students.
- **Still open:** advisor notes when a student graduates, Babson's AI provider, and Babson IT's answers on the
  Workday fields and a Canvas Developer Key (plan section 16).

## Institution words and the individual freeze (2026-12-15)

- "Institution" is the licensing customer in code, tables, routes and screens; "school" stays for a student's own school
  and school sign-in. Stored strings that existing data depends on keep their old spelling (the `school:` notification key
  prefix, the `school` notification kind, the `school_settings`, `school_dates`, `shared_syllabi` and `school_advisors` tables).
- The owner area is `/owner`, labelled **Owner**, because the Administrator role now belongs to each Institution.
- Classmate invite links were switched off rather than kept for individuals (plan D1, D23). Open ones were expired in the
  migration. Owner-made codes are the only way to add an individual until the Babson pilot has been judged.
