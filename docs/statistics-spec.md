# Statistics page: spec

Saved from the user's prompt so later sessions can refer back to it. Status of each phase is tracked at the bottom.

## Goal

A page that tells a student a story about their grades, in this order: where they really stand → how they got here → what drives their grades → where points leak → what to do next. Every stat should lead to something the student can act on. The page adds NEW views of the data. It does not repeat what the Dashboard, course pages or Calendar already show; it links to them instead.

The user approved one new top-level nav item: "Statistics" in the LINKS list in `src/components/app-shell/nav.tsx`. New route: `src/app/(app)/statistics/page.tsx`.

## Project rules (still apply)

- Read AGENTS.md and `node_modules/next/dist/docs/` before using any Next.js API. Next 16.5 has breaking changes.
- cacheComponents is on: the page uses `await connection()`, and anything that reads cookies or the database sits inside `<Suspense>`. Give each section its own Suspense boundary and skeleton so the page loads in pieces.
- Scope every query to the signed-in student. Any new table must be added to `src/lib/isolation.test.ts` and pass it.
- Keep the grade engine (`src/lib/grades/`) and the Canvas client (`src/lib/canvas/`) isolated. All statistics math goes in a new pure module that reuses the engine (engine.ts, insights.ts, history.ts, scale.ts, drop.ts) and gpa.ts. Never duplicate their math, and never put math in UI components.
- Secrets stay server-side.
- Don't add features outside this spec without asking.
- The user is not an experienced programmer. Explain things simply.

## Phase 0: discovery and plan (no code yet)

1. Read the schema, the grade engine, gpa.ts, src/lib/plan/, the Canvas client, src/lib/data/courses.ts, GradeChart, StandingBadge, CourseDot and CourseChip.
2. Make a data-availability table. For every feature below, list the data it needs, whether we already store it, and if not, what it would take (Canvas client change, schema column, migration). Check in particular whether we store:
   - submission times and late flags (Canvas submissions have submitted_at, late, points_deducted; verify)
   - submitted-but-not-graded status
   - class score statistics per assignment (Canvas can return min/mean/max, sometimes quartiles, when the instructor allows it; verify)
   - rubric assessments
   - course credit hours
   - semester start dates
   - past semesters' grades
3. Propose the file layout. Suggestion: `src/lib/grades/stats.ts` (or a stats/ folder) for the pure math, with Vitest tests; `src/lib/data/statistics.ts` for the server loader; `src/components/statistics/` for the UI.
4. Show the table and the plan in plain language, then wait for approval. Don't make any Canvas or schema changes until approved.

## Phase 1: shared building blocks

- Route, nav link and page header: "Statistics", a semester picker (default: current semester, using `getSemesterGroups()`), the last Canvas sync time, and a "+ Journal entry" button (wired up in the Journal phase).
- Section menu: on wide screens, a left sub-menu like the course page's left menu, listing sections 1–8 and jumping to each one. On phones, a horizontal row of links at the top.
- A reusable stat box: title, one-line subtitle, a confidence label in the top right, the chart or number, a bold one-line plain-English takeaway at the bottom built from the data (e.g. "Exams run 7.6 pts below homework"), and an optional link to the related existing page.
- Confidence labels, computed in the stats module from how many grades a stat uses: under 5 = hide the stat and show "Not enough data yet"; 5–14 = Low; 15–29 = Medium; 30+ = High. Keep the thresholds in one constant.
- Shared rules in the stats module: a score's % = points earned / points possible; skip excused, ungraded and dropped items (use drop.ts); week of semester counts from the semester start date; assignment type comes from the category name (exam, quiz, homework, project, participation, else Other), using keyword matching in one place.
- Test data for a realistic semester across 4–5 courses, including edge cases: no grades yet, a single course, missing categories, extra credit.

## The sections (in page order)

### 0. Headline strip (build LAST, since it summarizes the others)

- Three boxes: Win, Heads up, Do this. Each one picks the strongest high-confidence finding from the sections below using simple rules, not AI calls.
- One full-width "What's working" box: one sentence combining the best timing, workload and journal patterns, plus 2–3 key numbers.

### 1. Where you stand: is your grade telling the truth?

Do NOT repeat the Dashboard's GPA cards or big course grades. Instead, show one cross-course table, with CourseDot and the course name linking to /courses/[id]:

- Current letter (small, using StandingBadge)
- % of final-grade weight graded so far, as a small bar
- Categories that carry weight but have nothing posted (e.g. "Participation 10% not posted")
- Pending: weight submitted but not graded yet (if we have that data)
- Gap to the next letter, and cushion before dropping a letter (from the engine and scale.ts)
- Momentum badge: average of the last 3 scores vs that course's average (Rising / Flat / Slipping)
- Consistency badge: standard deviation of scores in that course (Steady / Up-and-down)
- A total row: % of all final-grade weight graded across courses

Example takeaway: "Only 64% of your grades are in, and exams make up most of what's left."

### 2. How you got here

- Running grade by course: all courses on one line chart over the semester, in course colors. The course page shows one course at a time; this is the overlay. Use history.ts, and reuse or extend GradeChart rather than starting from scratch.
- Semester arc: average score by week of the semester across all courses (bar chart), with heavy-workload weeks drawn darker. Use the same study-load logic as the Calendar (src/lib/plan/) so the two agree. Heavy week = that week's load is above the student's median for the semester.
- GPA trajectory: semester GPA by week, with a toggle to overlay last semester at the same week (if that data exists). If there are 2+ past semesters, also show a semester-over-semester view.
- Difficulty-adjusted trend (only if class averages are available): split the change in the student's raw average since midterms into "class got harder" vs "you slipped," using their score minus the class average.
- Journal entries appear as numbered markers (vertical reference lines with a number label) on the running-grade and semester-arc charts. Clicking a marker shows the entry.

### 3. What drives your grades

- Exam vs homework gap: average exam % minus average homework %, per course and overall.
- Crunch penalty: average score on work due in heavy weeks vs light weeks (same definition of heavy as above). Link to the Calendar.
- Submission timing (needs submission times): average score by how early the work was submitted, in buckets: under 2 hrs, 2–24 hrs, 1–3 days, 3+ days.
- Bounce-back: after a score below the student's average in a course, the average change in their next score in that course. Show the best and weakest course.
- Spillover: for each pair of courses A → B, compare B's scores in weeks when A has a heavy load with B's scores in other weeks. Show the top 2 pairs that meet the minimum sample.
- Early warning: per course, whether the quiz and homework average before each exam came within ±4 pts of the exam score. Flag a course when its last 3 quizzes trend down 3+ pts and an exam is coming up (use keyDates).
- Your real strengths (needs class averages): per course, the student's average minus the class average, as a diverging bar chart. Expanding a course shows the class low, median and high per assignment, with the student's score marked.
- Journal insights: for each journal tag, the average of (score − the student's normal in that course) on work due in the 7 days after entries with that tag. Always show the note "A pattern, not proof of cause."

### 4. Where points leak

- GPA waterfall: start at the top of the student's GPA scale and step down course by course (credit-weighted) to the current semester GPA. Use gpa.ts and scale.ts; don't hardcode 4.0.
- Points lost leaderboard: the top 5 graded assignments across all courses by final-grade points lost = (100% − score%) × the assignment's effective weight in the final grade (from the engine). Each one links to that course's Assignments view.
- Performance by assignment type across all courses (exams, quizzes, homework, projects, participation, other).
- Rubric weak spots (needs rubric data): the criteria where the student lost points most often, across all courses.

### 5. What to do next

- Focus ranking: one table ranking courses by where effort pays off most. Columns:
  - course
  - next letter
  - gap in pts
  - average needed on remaining work (the engine's required average)
  - the student's recent average on similar work
  - a realism label: Within reach (needed ≤ recent + 2), Stretch (≤ recent + 6), Unlikely (above that), or Safe (already at the top letter; show the minimum average needed to keep it)
  - GPA gain from moving up one letter

  Sort Within reach first, then by GPA gain. Each row links to that course's "Summary & plan". If insights.ts already ranks levers, build on it.
- Safety nets: for courses with drop-lowest rules (drop.ts), say which score is currently dropped and what that means for the next one, e.g. "Quiz 3 (68%) is being dropped, so anything under 68% on Quiz 10 can't hurt you."
- GPA sensitivity table: the semester GPA if each course finishes one letter lower or higher.
- Cumulative GPA path: the term GPA needed in the remaining semesters to reach a target cumulative GPA. If no target is stored, use a simple input on the card that isn't saved, and ask before adding storage.
- No workload heatmap: the Calendar already shows weekly load, so link to it instead.

### 6. Gradebook audit

A list of possible errors, each with a severity (High / Medium / Low), a plain-English explanation and a link to where to check:

- Canvas category weights that don't match the weights extracted from the syllabus
- A late penalty on work submitted before the deadline (needs submission data)
- Submitted work still ungraded after 14+ days (needs submission status)
- A score more than 2 standard deviations below the student's average in that course, worth checking for a grading error

Only show the checks we have data for.

### 7. Journal (the one approved new table and migration)

- Table `journal_entries`: id, student_id, created_at (UTC), note (required, up to 500 characters), tag, impact (positive / neutral / negative, optional), and linked courses (optional, any number; a join table is fine).
- Tags: Busy week, Light week, Travel, Sick, Team/sports, Work shift, Exam cluster, Personal, or a custom tag.
- Every row is scoped to the student. Add the table to isolation.test.ts.
- Server actions to create, edit and delete entries, each one checking ownership.
- Quick add: the "+ Journal entry" button in the page header opens a dialog with an automatic date and time stamp (shown in the student's local time), a note box, tag chips, an impact toggle, optional course chips and a Save button. Statistics page only for now; ask before adding it anywhere else.
- An entries list section with a tag filter, edit and delete. Entry numbers match the chart markers.

### 8. Personal records (a small row at the bottom)

- Best score, longest streak of scores at 90%+, and most improved course (first-half vs second-half average).

## Design (match the existing app, not a new look)

- Use the existing tokens in `src/app/globals.css`: Lato, slate text, the one blue for links and buttons, flat thin-bordered boxes with small corners, light-gray table headers, `label-caps` for small labels and `figure` for numbers.
- Per-course series use each course's own color (CourseDot for dots). Good / warning / bad use the existing status colors (green / orange / red).
- Charts use Recharts and match GradeChart's style.
- Layout: a 2–3 column grid of stat boxes on wide screens, 1 column on phones. Wide tables scroll sideways inside their box.
- Check the dark theme and phone width for every section.
- Every stat box has a clear empty state.

## Build order

Do one phase at a time. After each phase, run the tests and lint, give plain-language steps to check it in the browser, and wait for the go-ahead.

- Phase 0: discovery, data table and plan (no code)
- Phase 1: shared building blocks
- Phase 2: Section 1, Where you stand
- Phase 3: Section 2, How you got here (without journal markers)
- Phase 4: Section 7, Journal (migration, actions, dialog, list), plus the markers on the Section 2 charts
- Phase 5: Section 3, What drives your grades (the parts our data supports)
- Phase 6: Section 4, Where points leak
- Phase 7: Section 5, What to do next
- Phase 8: Section 6, Gradebook audit (the parts our data supports)
- Phase 9: any Canvas data additions approved in Phase 0, then the features waiting on them (strengths vs class, difficulty-adjusted trend, submission timing, rubric weak spots, remaining audit checks)
- Phase 10: headline strip, What's working, personal records, and a final polish pass

## Progress

- Phase 0: done and approved (2026-12-03). Decisions: use the Calendar's heavy-week rule (weekLoad().heavy, 18+ hours or 2+ exams); Canvas additions (a) submission times and late info and (b) class score statistics approved for Phase 9, (c) rubrics not approved; cumulative GPA path uses two unsaved inputs (target GPA, credits still to take).
- Phase 1: done (2026-12-03). Pure module src/lib/stats/ (constants, confidence, assignment-type, shared rules, from-bundle, test fixtures, 35 tests); loader src/lib/data/statistics.ts (getStatisticsContext, cached per request, covered by the isolation test); route /statistics with header, semester picker, section menu, StatBox, skeletons and placeholders; nav link added.
- Phase 2: done (2026-12-04). Section 1 "Where you stand": pure src/lib/stats/standing.ts (computeStanding, letterGap, momentumOf, consistencyOf, standingTakeaway; 21 tests) and src/components/statistics/standing-section.tsx wired into /statistics. Graded share uses the engine's itemShareOfFinal, ignores dropped items, and counts a missing assignment as graded. Total row averages courses equally (credits ignored). Momentum and Consistency need 5+ scores.
- Phase 3: done (2026-12-04). Section 2 "How you got here" without journal markers: pure src/lib/stats/trajectory.ts (runningGrades, semesterArc, gpaByWeek; 17 tests) and src/components/statistics/{how-you-got-here,trajectory-charts}.tsx. Running grade uses gradeHistory; heavy weeks use weekLoad plus exam key dates, as the Calendar does; GPA by week uses computeGpa with the student scale, with an optional overlay of another semester and a semester-over-semester bar list (3+ semesters). Loader now also returns scaleRows, examDates, otherSemesters. Difficulty-adjusted trend is left out until class averages exist (Phase 9).
- Phase 4: done (2026-12-04). Journal: migration drizzle/0014_journal.sql (journal_entries + journal_entry_courses); src/lib/journal/ (limits, journal.ts with checks and db functions, actions.ts with create/update/delete, 14 tests); src/lib/stats/journal-view.ts (numbering, tag filter, week and day grouping); isolation tests extended; new ui/dialog.tsx; "+ Journal entry" dialog in the header, Section 7 list with tag filter, edit and delete, and numbered click-to-open markers on the running-grade and semester-arc charts. Entries are numbered oldest first across the whole journal. Tag is required; impact and courses are optional.
- Phase 5: done (2026-12-04). Section 3 "What drives your grades" (parts our data supports): pure src/lib/stats/drivers.ts (examVsHomework, crunchPenalty, bounceBack, spillover, earlyWarning, journalInsights; 28 tests) and src/components/statistics/{drivers-section,driver-parts}.tsx. Loader now also returns examKeyDates (exam key dates with course and title). Left for Phase 9: submission timing and real strengths vs class. Choices: spillover calls a course busy in a week with an exam or more hours of work than its usual week; early warning flags a course when its last 3 quizzes fall 3+ pts and an exam (key date, or ungraded exam-like item) is still ahead; journal insights only count work due within 7 days after an entry, in the entry's own courses when it names some. A comparison needs 3 scores per side; a box with nothing to show reports 0 sample and says "not enough data".
- Phase 6: done (2026-12-04). Section 4 "Where points leak" (rubric weak spots left out: rubrics were not approved): pure src/lib/stats/leaks.ts (gpaWaterfall, lostItems, pointsLost, performanceByType; 18 tests) and src/components/statistics/leaks-section.tsx. Points lost = what the course's final grade would gain had the assignment been perfect, taken from the grade engine's whatIf (so weights, drops and extra credit follow the engine). GPA waterfall uses computeGpa and the top of the student's own scale. Course page now opens a tab from ?tab= (plan, breakdown, assignments), used by the leaderboard links.
- Phase 7: done (2026-12-04). Section 5 "What to do next": pure src/lib/stats/next.ts (focusRanking, safetyNets, gpaSensitivity, cumulativeBase, gpaPath; 23 tests), components next-section.tsx and gpa-path.tsx (client, two unsaved inputs). Loader now also returns `cumulative` (cumulative GPA, credits, quality points over all courses plus the earlier GPA); GpaResult gained `qualityPoints`. Focus ranking: Needed = engine requiredAverage for the next letter; Recent = last 3 scores in the categories still to come, weighted by what is left; Within reach <= recent+2, Stretch <= recent+6, else Unlikely; Safe = already top letter (shows the average needed to keep it); Pass / Fail courses are left out. Safety nets say a score below the dropped one counts the same as it, because the lowest is dropped either way. No workload heatmap; the Calendar is linked instead.
- Phase 8: done (2026-12-04). Section 6 "Gradebook audit" (the checks our data supports): pure src/lib/stats/audit.ts (weights vs Canvas, low outliers; 14 tests) and src/components/statistics/audit-section.tsx. StatsCourse gained `weights` (each category's weight here and Canvas's last-reported weight). Weights check runs only for weighted courses where Canvas reports a non-zero weight for some group, and skips empty Canvas groups that weigh 0 here (the syllabus replaced them); severity High at 10+ points apart, Medium 3+, Low under that. Outlier check: score more than 2 SD and at least 10 points below the course average, needs 5+ scores; High 3+ SD, Medium 2.5+, Low otherwise. Not built: late penalty on early work and ungraded 14+ days (need Canvas submission dates, Phase 9). The box lists which checks ran.
- Phase 9: done (2026-12-04). Canvas additions (a) submission times and late info and (b) class score statistics (rubrics not built). Migration 0015 adds nine nullable columns to `assignments` (submitted_at, seconds_late, points_deducted, class_min/q1/median/q3/max/mean). Canvas owns them: the sync copies them every time, with no snapshot or review (`SubmissionDetail` in reconcile.ts; the client now asks for `include[]=score_statistics`). Seconds late only counts when there is a submission (Canvas sends nonsense otherwise). Pure src/lib/stats/canvas-data.ts (submissionTiming, realStrengths, difficultyTrend; 15 tests) and src/components/statistics/canvas-boxes.tsx. Difficulty-adjusted trend splits the semester at its middle week and uses only assignments with class stats, so raw change = class change + you against the class. Audit gained two checks (late penalty on work handed in on time; submitted, worth points, ungraded 14+ days; Medium 21+, High 28+ days), 5 more tests. Real data: the Fall 2026 copy came through the Canvas connector, not the token, so a one-time backfill filled 69 submission times and class stats on 13 assignments (FIN 9, MKT 4; AQM and OIM share none). No late penalties exist in the real data. Backup before the backfill: scratchpad app-before-phase9.db.
- Phase S2: done (2026-12-04). Tab bar, renames and stable ids (see "Tabs, names and links" below). No calculation changed.
- Phase 10: done (2026-12-04). Headline strip (Win / Heads up / Do this, plus What's working) and Section 8 personal records. Pure src/lib/stats/headline.ts and records.ts (18 tests), components headline-section.tsx and records-section.tsx. Choices are in docs/decisions.md; browser steps in docs/progress.md.

## Tabs, names and links (Phase S2, 2026-12-04)

The page is now a tab bar under the header instead of a side menu and numbered sections. Only the open tab loads.
The tab is in the address: `/statistics?tab=patterns`. A missing or unknown tab shows Summary. Every stat box has a
stable id, so `/statistics?tab=patterns#busy-weeks` opens the tab and scrolls to that box. The semester picker keeps
the open tab. Tabs are defined in `src/components/statistics/tabs.ts`.

| Tab | URL | Stat | Link id |
|---|---|---|---|
| Summary | `?tab=summary` (default) | Biggest win | `#biggest-win` |
| | | Biggest risk | `#biggest-risk` |
| | | Top priority | `#top-priority` |
| | | When you do your best work | `#best-work` |
| | | Personal bests | `#personal-bests` |
| Current standing | `?tab=standing` | Grade status by class | `#grade-status` |
| Trends | `?tab=trends` | Grade by class over time | `#grade-over-time` |
| | | Average score by week | `#weekly-average` |
| | | GPA over time | `#gpa-over-time` |
| | | Did the work get harder, or did you change? | `#difficulty` |
| Patterns | `?tab=patterns` | Exams vs homework | `#exams-vs-homework` |
| | | Busy weeks vs light weeks | `#busy-weeks` |
| | | Scores by how early you submit | `#early-submission` |
| | | Recovery after a low score | `#recovery` |
| | | How one class affects another | `#class-spillover` |
| | | Do your quizzes predict your exams? | `#quiz-vs-exam` |
| | | You vs the class average | `#vs-class` |
| | | How life events affect your scores | `#life-events` |
| Lost points | `?tab=lost-points` | GPA lost by class | `#gpa-lost` |
| | | Assignments that cost you the most | `#costliest-assignments` |
| | | Scores by assignment type | `#assignment-types` |
| Grade targets | `?tab=targets` | Points needed for the next letter | `#next-letter` |
| | | Dropped scores | `#dropped-scores` |
| | | GPA if a grade changes | `#gpa-what-if` |
| | | Path to your GPA goal | `#gpa-goal` |
| Error check (n) | `?tab=errors` | Possible grading errors | `#grading-errors` |
| Journal | `?tab=journal` | New entry | `#new-entry` |
| | | Your entries | `#entries` |

"Where you lose rubric points" (Lost points) is not built, because rubrics were not approved. Error check shows the
number of open flags in its label.

### Old name → new name

| Old (sections 0 to 8) | New |
|---|---|
| 0. Headline strip: Win / Heads up / Do this / What's working | Summary: Biggest win / Biggest risk / Top priority / When you do your best work |
| 1. Where you stand | Current standing (Grade status by class) |
| 2. How you got here | Trends |
| Running grade by course / Semester arc / GPA trajectory | Grade by class over time / Average score by week / GPA over time |
| Difficulty-adjusted trend ("Class got harder, or you slipped?") | Did the work get harder, or did you change? |
| 3. What drives your grades | Patterns |
| Crunch penalty / Submission timing / Bounce-back / Spillover | Busy weeks vs light weeks / Scores by how early you submit / Recovery after a low score / How one class affects another |
| Early warning / Your real strengths / Journal insights | Do your quizzes predict your exams? / You vs the class average / How life events affect your scores |
| 4. Where points leak | Lost points |
| GPA waterfall / Points lost leaderboard / Performance by type of work | GPA lost by class / Assignments that cost you the most / Scores by assignment type |
| 5. What to do next | Grade targets (numbers only; advice comes from Plan) |
| Where to focus / Safety nets / GPA sensitivity / Cumulative GPA path | Points needed for the next letter / Dropped scores / GPA if a grade changes / Path to your GPA goal |
| 6. Gradebook audit | Error check (Possible grading errors) |
| 7. Journal | Journal |
| 8. Personal records | Personal bests (on Summary) |
| Columns: Not posted / Waiting on grade / Distance to a letter / Momentum / Consistency | Not posted yet / Waiting to be graded / Points to next letter and Points before dropping a letter (two columns) / Recent direction / Score consistency |
| Confidence: High / Medium / Low | Strong data · N grades / Some data · N grades / Limited data · N grades |

Links that used to point at the Calendar ("See your heavy weeks on the Calendar", and the other week and exam links) now point at Plan (`/plan?tab=month` or `/plan?tab=week`), because the weekly load moved there.

Code names (`crunchPenalty`, `earlyWarning`, …) are unchanged, so tests and older notes still match.

## Phase 0 findings (2026-12-03)

### What is stored today

- `assignments`: title, categoryId, dueAt, pointsPossible, score, status (upcoming / submitted / graded / missing / excused), isExtraCredit, neverDrop, source, canvasAssignmentId, canvasSnapshot, estimatedHours, gradedAt.
- Not stored: submission time, late flag, seconds late, points deducted, class score statistics, rubric data.
- `courses`: termStartDate (per course), gradedCredits (null for pass/fail), targetGrade, color, canvasCurrentScore. `semesters` has only name and position (no start date).
- `grading_categories`: weight, dropLowest, canvasSnapshot (the weight and drop rule Canvas last reported, so the syllabus-vs-Canvas weight check needs no new data).
- `students`: priorGpa and priorCredits (one hand-entered number for everything before the tracked courses), gradeScale, timezone.
- `key_dates`: type is exam / no-class / other.
- Canvas client (`src/lib/canvas/client.ts`) asks for `assignment_groups?include[]=assignments&include[]=submission`. Its submission schema already parses submitted_at, graded_at, workflow_state, excused, missing and score, but only score, status and graded_at are saved.
- Real data today (one student): 1 semester, 4 courses, 96 assignments (64 graded, 11 submitted-not-graded), estimatedHours empty on every assignment, 2 categories with drop-lowest, key dates have no "exam" type (exams are found by title words).

### Data-availability table

| Feature | Needs | Stored? | What it takes |
|---|---|---|---|
| 1 Where you stand (all columns) | scores, weights, scale, status | Yes | nothing |
| 1 Pending (submitted, not graded) | status "submitted" | Yes | nothing |
| 2 Running grade overlay | gradedAt, history.ts | Yes | nothing |
| 2 Semester arc by week | dueAt or gradedAt, term start, weekLoad | Yes | nothing (week 1 = earliest termStartDate of the semester's courses) |
| 2 GPA trajectory, this semester | history per course, credits | Yes | nothing |
| 2 GPA overlay of last semester, semester-over-semester | past semesters' grades | No (only one prior GPA number) | empty state until earlier semesters are added as semesters with courses |
| 2 Difficulty-adjusted trend | class mean per assignment | No | Canvas change (score_statistics) |
| 3 Exam vs homework, bounce-back, spillover, early warning, crunch | scores, categories, due dates, load, key dates | Yes | nothing (exam detection falls back to title words) |
| 3 Submission timing | submitted_at | Read but not saved | Canvas sync change plus assignments column |
| 3 Real strengths vs class | class mean, min, median, max | No | Canvas change plus column (some instructors hide it) |
| 3 Journal insights | journal entries | No | new journal tables (approved) |
| 4 GPA waterfall, points lost, by type | credits, scale, engine shares | Yes | nothing |
| 4 Rubric weak spots | rubric assessments | No | Canvas change plus storage (largest change) |
| 5 Focus ranking, safety nets, GPA sensitivity | engine, drop notes, credits | Yes | nothing |
| 5 Cumulative GPA path | target, credits still to take | Target and remaining credits not stored | two unsaved inputs on the card |
| 6 Weights mismatch | categories.weight vs canvasSnapshot.weight | Yes | nothing |
| 6 Late penalty on early work | submitted_at, late, points_deducted | No | same Canvas change as submission timing |
| 6 Submitted but ungraded 14+ days | submission date | Status only | same Canvas change |
| 6 Score far below course average | scores | Yes | nothing |
| 7 Journal | new tables | No | migration (approved) |
| 8 Personal records | scores, gradedAt | Yes | nothing |

### Decisions needed

- Heavy-week rule: the Calendar uses a fixed rule (18+ estimated hours or 2+ exams in a week), the spec says "above the student's median". Recommendation: use the Calendar's rule so the two always agree.
- Canvas additions for Phase 9: (a) submission times and late info, (b) class score statistics, (c) rubric assessments.

### Planned file layout

- `src/lib/stats/` (pure math, one file per section, tests beside them, shared constants and a realistic test semester)
- `src/lib/data/statistics.ts` (server loader, one function per section)
- `src/lib/journal/` (journal reads and server actions)
- `src/components/statistics/` (stat box, confidence label, section menu, semester picker, one file per section, Recharts client components)
- `src/app/(app)/statistics/page.tsx`
