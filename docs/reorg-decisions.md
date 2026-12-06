# Site reorganisation: decisions log

Work on branch `site-reorg`, one commit per stage. Nothing pushed, nothing deployed. The real database
(`data/app.db`) was only ever read: every check ran on a throwaway copy or on the test semester
(`src/lib/stats/test-fixtures.ts`).

How "displayed numbers are identical" is checked: a throwaway `next dev` (port 3100, its own worktree, a copy of the
real database, a dummy encryption key so no Canvas or Claude call can go out) serves every page; a script fetches the
page text of 37 addresses (Dashboard tabs, Calendar, every Statistics tab in both scopes, every course tab, Settings,
transcript, old redirects) and the text is diffed between the commit before a stage and the commit after it, run
back to back so date-relative numbers can't drift. Two snapshots of the same commit differ by 0 lines.

## Stage 0: snapshot

- `git status` on `statistics-and-plan` was clean: nothing uncommitted, so no Phase 10 / WIP commit was needed. The
  newest commit is 6a7f135 ("Statistics rework…"). `site-reorg` starts from it.
- Type-check and lint passed. The full test suite had 2 failures out of 870, both timeouts, not wrong results:
  "the sign-in action > locks an address…" and "> doesn't count successful sign-ins" in
  `src/lib/auth/signup.test.ts`. Each loop hashes a password a dozen times on purpose slowly; alone the file passes
  in about 5 s per test, but in the full parallel run they pass the default 5 s limit. **Decision:** give those two
  tests a 30 s timeout (first commit on `site-reorg`). No assertion changed. After it: 870 / 870 pass.
- Database copy: `backups/app-2026-12-05-before-site-reorg.db`, written with SQLite `VACUUM INTO` from a read-only
  connection (a plain file copy would miss the unflushed `-wal` file). Integrity check: ok. The source was not
  modified.

## Stage 1: glossary

- Audit: a script parsed every `.ts`/`.tsx` file in `src/` (TypeScript compiler) and collected the user-visible text
  (JSX text and string literals that read as words; class names, ids, imports and test files left out): 2,256
  strings. Counts per variant are in `docs/glossary.md`.
- **Rule used (default):** the variant already used most in that wording wins. Results that matter most: _course_ over
  _class_ (123 vs 93), _semester_ over _term_ (74 vs 56), _category_ over _group_ (48 vs 10), _kind of work_ over
  _assignment type_ (7 vs 1), _target_ over _goal_ (32 vs 2), _due date_ over _deadline_ (59 vs 7), _busy week_ over
  _heavy week_ (26 vs 6).
- _Ungraded / unposted / waiting_ were two ideas, not one: an assignment that is due or handed in with no score
  (**waiting for a score**; no single variant was common, so the brief's own word "waiting" was used) and a category
  with no graded work yet (**not started**; `unposted` in the code).
- _Grade / score / percent_ were also kept apart: **grade** is a course's standing, **score** is one assignment's
  result; percent is a unit, not a concept.
- The brief's section names were from memory; the glossary maps the code's real names (Overview, Where you lose
  points, What affects your scores, Targets, Checks) to the new ones.
- **Calendar and Settings are not in the brief's menu.** Removing them would remove features. Decision: Calendar
  becomes part of Planner (a tab), Settings stays as a small link under the six main links.
- No code changed in this stage.

## Stage 2: central config

- **Audit.** Thresholds lived in 21 files: `src/lib/stats/constants.ts` (44), `stats/audit.ts`, `direction.ts`,
  `leaks.ts`, `next.ts`, `shared.ts`, `trajectory.ts`, `weekday.ts`, `outlook.ts`, `grades/scale.ts` (letter cutoffs),
  `gpa.ts` (GPA points), `grades/engine.ts`, `grades/narrative.ts`, `plan/load.ts`, `plan/priority.ts`,
  `plan/replan.ts`, `plan/schedule.ts`, `plan/subtasks.ts`, `plan-advice/refresh.ts`, `plan-advice/store.ts`,
  `canvas/freshness.ts`, `canvas/actions.ts`, `data/today.ts`. Another 17 were bare numbers inside functions (late
  penalty severity 10/3, "barely moved" 2, "in line" 2, "all grades in" 99.5, "mostly in" 85, best-semester credits
  3, last 3 quizzes, overall exams 2, the plan's 5 / 2 / 6 / 3, score-aim stretch 3, outlook 0.5, Canvas 6 h / 15 min,
  due-soon 48 h). Eleven empty-state messages repeated a threshold as a literal ("at least 5 graded scores").
- **Result.** `src/lib/config.ts`: 99 named, commented values in sections (letter cutoffs and GPA points, how much
  data a statistic needs, what a score means, momentum and direction, when a difference is real, targets, gradebook
  audit, submission timing, journal and busy weeks, lists, planner, freshness). The old definitions are gone and every
  import points at the config; the empty-state messages now print the config value. `src/lib/config.test.ts` pins
  each default (99 tests) and fails if a threshold is added without a pinned value.
- **Left out on purpose** (written in the module header): input and storage limits, security settings, limits on what
  is sent to Claude, rounding tolerances (`EPS`, 0.005), chart padding, and the keyword lists for kinds of work.
- **Same idea, different values.** The brief says to keep the most common value and log the others; doing that would
  change what the app shows, which this stage forbids. So every value was kept as it was, and these are logged for
  you to decide:
  - "A gap smaller than this is noise", in points: 2 in seven places (spillover, submission timing, What's working,
    direction, GPA-impact sentence, weekly averages, exam "in line"), but **3** for days of the week
    (`WEEKDAY_MIN_GAP`) and for momentum (`MOMENTUM_MARGIN`).
  - "Margin before a target is out of reach", in points: 3 for the course page's Watch and the course narrative, 2 / 6
    for Targets' Within reach / Stretch, 5 for Safe, 3 for a single assignment's aim.
  - "Enough scores to trust a course's average": 5 (`CONFIDENCE_THRESHOLDS.low`, outliers, the low-score plan step,
    early-semester mode), but 4 for Improving or slipping and 3 for a starting point (`IMPACT_START_SCORES`).
  - One true duplicate with the same value was merged: the plan's "timing group needs 3 scores" now reads
    `DRIVER_MIN_GROUP`, the same constant the statistic itself uses.
- **Same behaviour.** All 82 moved values were compared with their old definitions by script (0 differences); the 17
  formerly bare numbers were checked by hand. Page text of all 37 checked addresses, old commit vs new code, on the
  copy of the real data: 0 lines differ.

## Stage 3: split the math module

- **Audit.** There was no single math file; the shared math was spread over `src/lib/grades/` (the course grade
  engine, already split by concern), `src/lib/gpa.ts` (459 lines mixing the grade scale and its input checks, GPA
  arithmetic, and transcript totals and history) and `src/lib/stats/shared.ts` (the "which scores count" rules mixed
  with plain arithmetic and a GPA adapter). Personal records were already their own module
  (`src/lib/stats/records.ts`). Import graph (value imports, a script using the TypeScript parser): the only circular
  import was `canvas/client.ts` ↔ `canvas/outbound.ts`, not in the math.
- **Result.**
  - `src/lib/gpa/` — `scale.ts` (scale rows, defaults, checking a typed scale / credits / earlier GPA), `gpa.ts`
    (semester, newest-semester and cumulative GPA), `transcript.ts` (how transcript rows count, registrar totals and
    their self-check, history as an earlier GPA), `index.ts` (same public API, so every `@/lib/gpa` import is
    unchanged). `gpa.test.ts` moved beside it.
  - `src/lib/stats/numbers.ts` (mean, median, standard deviation — arithmetic only) and
    `src/lib/stats/scored-items.ts` (which scores count, suspect scores, weeks of the semester) replace `shared.ts`;
    its tests are split the same way (20 tests, same assertions). `src/lib/stats/gpa-course.ts` holds the one bridge
    from statistics to GPA (it was in `shared.ts`, which made the statistics rules depend on GPA types).
  - `src/lib/canvas/errors.ts` holds `CanvasError`, which breaks the client ↔ outbound cycle. Import cycles now: 0.
  - Every math module starts with a header saying what it owns (added to `grades/index.ts`, `grades/scale.ts`,
    `stats/confidence.ts`, `gpa-store.ts`, and the new files).
- **Decision:** `gpa-store.ts` (reads the saved scale from the database) stays out of `src/lib/gpa/` so that folder
  stays pure.
- Same behaviour: 972 tests pass, and page text of all 37 checked addresses, Stage 2 vs Stage 3, on the copy of the
  real data: 0 lines differ.
