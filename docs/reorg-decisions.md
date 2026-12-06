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

## Stage 4: feature folders

Written before any file moved.

- **Layout.** Routes stay in `src/app/` (Next.js needs them there). Everything else moves to
  `src/features/<feature>/` (`home`, `courses`, `insights`, `journal`, `planner`, `data`) or `src/shared/`. Inside a
  feature: `components/` for React, `lib/` for pure logic, `data/` for server loaders, and a named folder for a
  sub-area that already had one (`planner/plan`, `planner/plan-advice`, `courses/syllabus`, `data/canvas`,
  `data/transcript`). Tests move with their module.
- **Who owns what (by where the brief's site map puts it, not where it sits today):**
  - _home_ — the headline strip and Overview boxes, the course-standing math (`standing.ts`), the setup checklist.
  - _courses_ — the course page and dashboard components, course editing actions, syllabus upload/review/filing.
  - _insights_ — the Statistics page's components and the trend, driver, lost-points, records and career math.
  - _journal_ — the journal button and panel, entry list and dialog, journal math and loader.
  - _planner_ — the plan components, the Calendar's views, the scheduling and plan-advice engines, Targets and the
    GPA path (`next.ts`), the outlook boxes, the plan/today/timeline loaders.
  - _data_ — the gradebook audit, Canvas (client, sync, review, controls), transcript import (the backfill tool),
    backups.
  - _shared_ — UI kit, app shell, auth and settings forms, database, config, grade engine, GPA, the base statistics
    every feature reads (scored items, numbers, types, confidence), semesters, Claude key, secrets, cross-feature
    loaders (courses, account, statistics context, GPA scale), and small helpers (dates, utils, format).
- **Decisions.** `src/features/` plus `src/shared/` rather than seven folders straight under `src/`, so the routes
  folder isn't lost among them. Settings and auth have no feature in the brief, so they are _shared_. The
  `/statistics` page itself stays where it is until Stage 7 retires it; only its parts move. The CLI scripts'
  "am I run directly" checks, `package.json` scripts, `drizzle.config.ts`, `next.config.ts`, `components.json` and the
  isolation test's "nothing imports the seed script" check are updated to the new paths (the check's pattern is
  updated, not loosened).

<details><summary>Every file: old path → new path (325 files)</summary>

| Old                                               | New                                                             |
| ------------------------------------------------- | --------------------------------------------------------------- |
| `src/components/app-shell/breadcrumb.tsx`         | `src/shared/app-shell/breadcrumb.tsx`                           |
| `src/components/app-shell/nav-state.test.ts`      | `src/shared/app-shell/nav-state.test.ts`                        |
| `src/components/app-shell/nav-state.ts`           | `src/shared/app-shell/nav-state.ts`                             |
| `src/components/app-shell/nav.tsx`                | `src/shared/app-shell/nav.tsx`                                  |
| `src/components/app-shell/no-data.tsx`            | `src/shared/app-shell/no-data.tsx`                              |
| `src/components/app-shell/page-header.tsx`        | `src/shared/app-shell/page-header.tsx`                          |
| `src/components/app-shell/url-tabs.tsx`           | `src/shared/app-shell/url-tabs.tsx`                             |
| `src/components/auth/auth-forms.tsx`              | `src/shared/auth/auth-forms.tsx`                                |
| `src/components/calendar/calendar-views.tsx`      | `src/features/planner/components/calendar-views.tsx`            |
| `src/components/canvas/canvas-controls.tsx`       | `src/features/data/canvas/components/canvas-controls.tsx`       |
| `src/components/canvas/connection-form.tsx`       | `src/features/data/canvas/components/connection-form.tsx`       |
| `src/components/canvas/needs-review.tsx`          | `src/features/data/canvas/components/needs-review.tsx`          |
| `src/components/course-chip.tsx`                  | `src/shared/components/course-chip.tsx`                         |
| `src/components/courses/course-workbench.tsx`     | `src/features/courses/components/course-workbench.tsx`          |
| `src/components/courses/dashboard-tab-bar.tsx`    | `src/features/courses/components/dashboard-tab-bar.tsx`         |
| `src/components/courses/dashboard-tabs.test.ts`   | `src/features/courses/components/dashboard-tabs.test.ts`        |
| `src/components/courses/dashboard-tabs.ts`        | `src/features/courses/components/dashboard-tabs.ts`             |
| `src/components/courses/gap-bar.tsx`              | `src/features/courses/components/gap-bar.tsx`                   |
| `src/components/courses/gpa-cards.tsx`            | `src/features/courses/components/gpa-cards.tsx`                 |
| `src/components/courses/grade-chart.tsx`          | `src/features/courses/components/grade-chart.tsx`               |
| `src/components/courses/semester-list.tsx`        | `src/features/courses/components/semester-list.tsx`             |
| `src/components/grades/standing-badge.tsx`        | `src/shared/components/standing-badge.tsx`                      |
| `src/components/journal/journal-fab.tsx`          | `src/features/journal/components/journal-fab.tsx`               |
| `src/components/journal/journal-launcher.tsx`     | `src/features/journal/components/journal-launcher.tsx`          |
| `src/components/plan/check-in.tsx`                | `src/features/planner/components/check-in.tsx`                  |
| `src/components/plan/class-targets.tsx`           | `src/features/planner/components/class-targets.tsx`             |
| `src/components/plan/empty-box.tsx`               | `src/features/planner/components/empty-box.tsx`                 |
| `src/components/plan/exam-prep-dates.tsx`         | `src/features/planner/components/exam-prep-dates.tsx`           |
| `src/components/plan/focus-of-week.tsx`           | `src/features/planner/components/focus-of-week.tsx`             |
| `src/components/plan/load-label.tsx`              | `src/features/planner/components/load-label.tsx`                |
| `src/components/plan/month-tab.tsx`               | `src/features/planner/components/month-tab.tsx`                 |
| `src/components/plan/plan-status-bar.tsx`         | `src/features/planner/components/plan-status-bar.tsx`           |
| `src/components/plan/plan-status.tsx`             | `src/features/planner/components/plan-status.tsx`               |
| `src/components/plan/recommendation-actions.tsx`  | `src/features/planner/components/recommendation-actions.tsx`    |
| `src/components/plan/recommendation-card.tsx`     | `src/features/planner/components/recommendation-card.tsx`       |
| `src/components/plan/scorecard.tsx`               | `src/features/planner/components/scorecard.tsx`                 |
| `src/components/plan/semester-tab.tsx`            | `src/features/planner/components/semester-tab.tsx`              |
| `src/components/plan/week-recap.tsx`              | `src/features/planner/components/week-recap.tsx`                |
| `src/components/plan/week-tab.tsx`                | `src/features/planner/components/week-tab.tsx`                  |
| `src/components/settings/account-forms.tsx`       | `src/shared/settings/account-forms.tsx`                         |
| `src/components/settings/account-sections.tsx`    | `src/shared/settings/account-sections.tsx`                      |
| `src/components/settings/forms.tsx`               | `src/shared/settings/forms.tsx`                                 |
| `src/components/settings/grade-scale-form.tsx`    | `src/shared/settings/grade-scale-form.tsx`                      |
| `src/components/settings/parts.tsx`               | `src/shared/settings/parts.tsx`                                 |
| `src/components/settings/prior-gpa-form.tsx`      | `src/shared/settings/prior-gpa-form.tsx`                        |
| `src/components/statistics/audit-section.tsx`     | `src/features/data/components/audit-section.tsx`                |
| `src/components/statistics/canvas-boxes.tsx`      | `src/features/insights/components/canvas-boxes.tsx`             |
| `src/components/statistics/career-boxes.tsx`      | `src/features/insights/components/career-boxes.tsx`             |
| `src/components/statistics/career-chart.tsx`      | `src/features/insights/components/career-chart.tsx`             |
| `src/components/statistics/career-section.tsx`    | `src/features/insights/components/career-section.tsx`           |
| `src/components/statistics/confidence-label.tsx`  | `src/shared/components/confidence-label.tsx`                    |
| `src/components/statistics/direction-list.tsx`    | `src/features/insights/components/direction-list.tsx`           |
| `src/components/statistics/driver-parts.tsx`      | `src/features/insights/components/driver-parts.tsx`             |
| `src/components/statistics/empty-insights.tsx`    | `src/features/insights/components/empty-insights.tsx`           |
| `src/components/statistics/exam-boxes.tsx`        | `src/features/insights/components/exam-boxes.tsx`               |
| `src/components/statistics/gpa-path.tsx`          | `src/features/planner/components/gpa-path.tsx`                  |
| `src/components/statistics/habits-section.tsx`    | `src/features/insights/components/habits-section.tsx`           |
| `src/components/statistics/headline-section.tsx`  | `src/features/home/components/headline-section.tsx`             |
| `src/components/statistics/how-you-got-here.tsx`  | `src/features/insights/components/how-you-got-here.tsx`         |
| `src/components/statistics/journal-dialog.tsx`    | `src/features/journal/components/journal-dialog.tsx`            |
| `src/components/statistics/journal-list.tsx`      | `src/features/journal/components/journal-list.tsx`              |
| `src/components/statistics/journal-parts.tsx`     | `src/features/journal/components/journal-parts.tsx`             |
| `src/components/statistics/leaks-section.tsx`     | `src/features/insights/components/leaks-section.tsx`            |
| `src/components/statistics/next-section.tsx`      | `src/features/planner/components/next-section.tsx`              |
| `src/components/statistics/overview-boxes.tsx`    | `src/features/home/components/overview-boxes.tsx`               |
| `src/components/statistics/semester-picker.tsx`   | `src/shared/components/semester-picker.tsx`                     |
| `src/components/statistics/stat-box.tsx`          | `src/shared/components/stat-box.tsx`                            |
| `src/components/statistics/stats-header.tsx`      | `src/features/insights/components/stats-header.tsx`             |
| `src/components/statistics/stats-tab-bar.tsx`     | `src/features/insights/components/stats-tab-bar.tsx`            |
| `src/components/statistics/stats-tabs.tsx`        | `src/features/insights/components/stats-tabs.tsx`               |
| `src/components/statistics/tab-panel.tsx`         | `src/features/insights/components/tab-panel.tsx`                |
| `src/components/statistics/tabs.test.ts`          | `src/features/insights/components/tabs.test.ts`                 |
| `src/components/statistics/tabs.ts`               | `src/features/insights/components/tabs.ts`                      |
| `src/components/statistics/trajectory-charts.tsx` | `src/features/insights/components/trajectory-charts.tsx`        |
| `src/components/syllabus/claude-key-form.tsx`     | `src/shared/claude/claude-key-form.tsx`                         |
| `src/components/syllabus/doc-actions.tsx`         | `src/features/courses/syllabus/components/doc-actions.tsx`      |
| `src/components/syllabus/review-workbench.tsx`    | `src/features/courses/syllabus/components/review-workbench.tsx` |
| `src/components/syllabus/upload-form.tsx`         | `src/features/courses/syllabus/components/upload-form.tsx`      |
| `src/components/today/auto-plan.tsx`              | `src/features/planner/components/auto-plan.tsx`                 |
| `src/components/today/focus-list.tsx`             | `src/features/planner/components/focus-list.tsx`                |
| `src/components/today/setup-checklist.tsx`        | `src/features/home/components/setup-checklist.tsx`              |
| `src/components/today/week-strip.tsx`             | `src/features/planner/components/week-strip.tsx`                |
| `src/components/transcript/earlier-semesters.tsx` | `src/features/data/transcript/components/earlier-semesters.tsx` |
| `src/components/transcript/mismatch-controls.tsx` | `src/features/data/transcript/components/mismatch-controls.tsx` |
| `src/components/transcript/past-course-name.tsx`  | `src/features/data/transcript/components/past-course-name.tsx`  |
| `src/components/transcript/retry-buttons.tsx`     | `src/features/data/transcript/components/retry-buttons.tsx`     |
| `src/components/transcript/review.tsx`            | `src/features/data/transcript/components/review.tsx`            |
| `src/components/transcript/upload-form.tsx`       | `src/features/data/transcript/components/upload-form.tsx`       |
| `src/components/ui/badge.tsx`                     | `src/shared/ui/badge.tsx`                                       |
| `src/components/ui/button.tsx`                    | `src/shared/ui/button.tsx`                                      |
| `src/components/ui/card.tsx`                      | `src/shared/ui/card.tsx`                                        |
| `src/components/ui/checkbox.tsx`                  | `src/shared/ui/checkbox.tsx`                                    |
| `src/components/ui/dialog.tsx`                    | `src/shared/ui/dialog.tsx`                                      |
| `src/components/ui/hint.tsx`                      | `src/shared/ui/hint.tsx`                                        |
| `src/components/ui/input.tsx`                     | `src/shared/ui/input.tsx`                                       |
| `src/components/ui/label.tsx`                     | `src/shared/ui/label.tsx`                                       |
| `src/components/ui/native-select.tsx`             | `src/shared/ui/native-select.tsx`                               |
| `src/components/ui/progress.tsx`                  | `src/shared/ui/progress.tsx`                                    |
| `src/components/ui/scroll-area.tsx`               | `src/shared/ui/scroll-area.tsx`                                 |
| `src/components/ui/select.tsx`                    | `src/shared/ui/select.tsx`                                      |
| `src/components/ui/separator.tsx`                 | `src/shared/ui/separator.tsx`                                   |
| `src/components/ui/slider.tsx`                    | `src/shared/ui/slider.tsx`                                      |
| `src/components/ui/table.tsx`                     | `src/shared/ui/table.tsx`                                       |
| `src/components/ui/tabs.tsx`                      | `src/shared/ui/tabs.tsx`                                        |
| `src/components/ui/tooltip.tsx`                   | `src/shared/ui/tooltip.tsx`                                     |
| `src/lib/actions.ts`                              | `src/features/courses/actions.ts`                               |
| `src/lib/auth/account-actions.ts`                 | `src/shared/auth/account-actions.ts`                            |
| `src/lib/auth/accounts.ts`                        | `src/shared/auth/accounts.ts`                                   |
| `src/lib/auth/actions.ts`                         | `src/shared/auth/actions.ts`                                    |
| `src/lib/auth/auth.test.ts`                       | `src/shared/auth/auth.test.ts`                                  |
| `src/lib/auth/client-ip.ts`                       | `src/shared/auth/client-ip.ts`                                  |
| `src/lib/auth/constants.ts`                       | `src/shared/auth/constants.ts`                                  |
| `src/lib/auth/invites-cli.ts`                     | `src/shared/auth/invites-cli.ts`                                |
| `src/lib/auth/invites.ts`                         | `src/shared/auth/invites.ts`                                    |
| `src/lib/auth/password.ts`                        | `src/shared/auth/password.ts`                                   |
| `src/lib/auth/rate-limit.ts`                      | `src/shared/auth/rate-limit.ts`                                 |
| `src/lib/auth/recovery.test.ts`                   | `src/shared/auth/recovery.test.ts`                              |
| `src/lib/auth/reset-cli.ts`                       | `src/shared/auth/reset-cli.ts`                                  |
| `src/lib/auth/reset.ts`                           | `src/shared/auth/reset.ts`                                      |
| `src/lib/auth/session.ts`                         | `src/shared/auth/session.ts`                                    |
| `src/lib/auth/signup-policy.ts`                   | `src/shared/auth/signup-policy.ts`                              |
| `src/lib/auth/signup.test.ts`                     | `src/shared/auth/signup.test.ts`                                |
| `src/lib/auth/throttle.ts`                        | `src/shared/auth/throttle.ts`                                   |
| `src/lib/auth/validate.ts`                        | `src/shared/auth/validate.ts`                                   |
| `src/lib/backup-cli.ts`                           | `src/features/data/lib/backup-cli.ts`                           |
| `src/lib/backup.test.ts`                          | `src/features/data/lib/backup.test.ts`                          |
| `src/lib/backup.ts`                               | `src/features/data/lib/backup.ts`                               |
| `src/lib/calendar-line.test.ts`                   | `src/features/planner/lib/calendar-line.test.ts`                |
| `src/lib/calendar-line.ts`                        | `src/features/planner/lib/calendar-line.ts`                     |
| `src/lib/canvas/actions.ts`                       | `src/features/data/canvas/actions.ts`                           |
| `src/lib/canvas/canvas.test.ts`                   | `src/features/data/canvas/canvas.test.ts`                       |
| `src/lib/canvas/client.ts`                        | `src/features/data/canvas/client.ts`                            |
| `src/lib/canvas/config.ts`                        | `src/features/data/canvas/config.ts`                            |
| `src/lib/canvas/errors.ts`                        | `src/features/data/canvas/errors.ts`                            |
| `src/lib/canvas/freshness.test.ts`                | `src/features/data/canvas/freshness.test.ts`                    |
| `src/lib/canvas/freshness.ts`                     | `src/features/data/canvas/freshness.ts`                         |
| `src/lib/canvas/governed.test.ts`                 | `src/features/data/canvas/governed.test.ts`                     |
| `src/lib/canvas/ics.ts`                           | `src/features/data/canvas/ics.ts`                               |
| `src/lib/canvas/links.ts`                         | `src/features/data/canvas/links.ts`                             |
| `src/lib/canvas/outbound.ts`                      | `src/features/data/canvas/outbound.ts`                          |
| `src/lib/canvas/paste.test.ts`                    | `src/features/data/canvas/paste.test.ts`                        |
| `src/lib/canvas/paste.ts`                         | `src/features/data/canvas/paste.ts`                             |
| `src/lib/canvas/reconcile.ts`                     | `src/features/data/canvas/reconcile.ts`                         |
| `src/lib/canvas/review.ts`                        | `src/features/data/canvas/review.ts`                            |
| `src/lib/canvas/shapes.test.ts`                   | `src/features/data/canvas/shapes.test.ts`                       |
| `src/lib/canvas/sync.test.ts`                     | `src/features/data/canvas/sync.test.ts`                         |
| `src/lib/canvas/sync.ts`                          | `src/features/data/canvas/sync.ts`                              |
| `src/lib/canvas/types.ts`                         | `src/features/data/canvas/types.ts`                             |
| `src/lib/claude/actions.ts`                       | `src/shared/claude/actions.ts`                                  |
| `src/lib/claude/claude.test.ts`                   | `src/shared/claude/claude.test.ts`                              |
| `src/lib/claude/config.ts`                        | `src/shared/claude/config.ts`                                   |
| `src/lib/claude/key.ts`                           | `src/shared/claude/key.ts`                                      |
| `src/lib/claude/verify.ts`                        | `src/shared/claude/verify.ts`                                   |
| `src/lib/config.test.ts`                          | `src/shared/config.test.ts`                                     |
| `src/lib/config.ts`                               | `src/shared/config.ts`                                          |
| `src/lib/course-name.test.ts`                     | `src/shared/lib/course-name.test.ts`                            |
| `src/lib/course-name.ts`                          | `src/shared/lib/course-name.ts`                                 |
| `src/lib/data/account.ts`                         | `src/shared/data/account.ts`                                    |
| `src/lib/data/canvas.ts`                          | `src/features/data/data/canvas.ts`                              |
| `src/lib/data/courses.ts`                         | `src/shared/data/courses.ts`                                    |
| `src/lib/data/journal-panel.ts`                   | `src/features/journal/data/journal-panel.ts`                    |
| `src/lib/data/plan.ts`                            | `src/features/planner/data/plan.ts`                             |
| `src/lib/data/setup.ts`                           | `src/features/home/data/setup.ts`                               |
| `src/lib/data/statistics.ts`                      | `src/shared/data/statistics.ts`                                 |
| `src/lib/data/syllabus.ts`                        | `src/features/courses/data/syllabus.ts`                         |
| `src/lib/data/timeline.ts`                        | `src/features/planner/data/timeline.ts`                         |
| `src/lib/data/today.ts`                           | `src/features/planner/data/today.ts`                            |
| `src/lib/data/transcript.ts`                      | `src/features/data/data/transcript.ts`                          |
| `src/lib/dates.test.ts`                           | `src/shared/lib/dates.test.ts`                                  |
| `src/lib/dates.ts`                                | `src/shared/lib/dates.ts`                                       |
| `src/lib/db/client.ts`                            | `src/shared/db/client.ts`                                       |
| `src/lib/db/connection.ts`                        | `src/shared/db/connection.ts`                                   |
| `src/lib/db/mappers.test.ts`                      | `src/shared/db/mappers.test.ts`                                 |
| `src/lib/db/mappers.ts`                           | `src/shared/db/mappers.ts`                                      |
| `src/lib/db/schema.ts`                            | `src/shared/db/schema.ts`                                       |
| `src/lib/db/seed-data.ts`                         | `src/shared/db/seed-data.ts`                                    |
| `src/lib/db/seed.test.ts`                         | `src/shared/db/seed.test.ts`                                    |
| `src/lib/db/seed.ts`                              | `src/shared/db/seed.ts`                                         |
| `src/lib/deploy.test.ts`                          | `src/shared/deploy.test.ts`                                     |
| `src/lib/env.ts`                                  | `src/shared/lib/env.ts`                                         |
| `src/lib/filing.test.ts`                          | `src/features/courses/syllabus/filing.test.ts`                  |
| `src/lib/filing.ts`                               | `src/features/courses/syllabus/filing.ts`                       |
| `src/lib/format.ts`                               | `src/shared/lib/format.ts`                                      |
| `src/lib/gpa-store.ts`                            | `src/shared/data/gpa-store.ts`                                  |
| `src/lib/gpa/gpa.test.ts`                         | `src/shared/gpa/gpa.test.ts`                                    |
| `src/lib/gpa/gpa.ts`                              | `src/shared/gpa/gpa.ts`                                         |
| `src/lib/gpa/index.ts`                            | `src/shared/gpa/index.ts`                                       |
| `src/lib/gpa/scale.ts`                            | `src/shared/gpa/scale.ts`                                       |
| `src/lib/gpa/transcript.ts`                       | `src/shared/gpa/transcript.ts`                                  |
| `src/lib/grades/drop.ts`                          | `src/shared/grades/drop.ts`                                     |
| `src/lib/grades/engine.test.ts`                   | `src/shared/grades/engine.test.ts`                              |
| `src/lib/grades/engine.ts`                        | `src/shared/grades/engine.ts`                                   |
| `src/lib/grades/history.test.ts`                  | `src/shared/grades/history.test.ts`                             |
| `src/lib/grades/history.ts`                       | `src/shared/grades/history.ts`                                  |
| `src/lib/grades/index.ts`                         | `src/shared/grades/index.ts`                                    |
| `src/lib/grades/insights.test.ts`                 | `src/shared/grades/insights.test.ts`                            |
| `src/lib/grades/insights.ts`                      | `src/shared/grades/insights.ts`                                 |
| `src/lib/grades/narrative.ts`                     | `src/shared/grades/narrative.ts`                                |
| `src/lib/grades/scale.test.ts`                    | `src/shared/grades/scale.test.ts`                               |
| `src/lib/grades/scale.ts`                         | `src/shared/grades/scale.ts`                                    |
| `src/lib/grades/types.ts`                         | `src/shared/grades/types.ts`                                    |
| `src/lib/integrations/canvas-store.ts`            | `src/shared/integrations/canvas-store.ts`                       |
| `src/lib/integrations/claude-store.ts`            | `src/shared/integrations/claude-store.ts`                       |
| `src/lib/integrations/integrations.test.ts`       | `src/shared/integrations/integrations.test.ts`                  |
| `src/lib/integrations/owner.ts`                   | `src/shared/integrations/owner.ts`                              |
| `src/lib/isolation.test.ts`                       | `src/shared/isolation.test.ts`                                  |
| `src/lib/journal/actions.ts`                      | `src/features/journal/lib/actions.ts`                           |
| `src/lib/journal/journal.test.ts`                 | `src/features/journal/lib/journal.test.ts`                      |
| `src/lib/journal/journal.ts`                      | `src/features/journal/lib/journal.ts`                           |
| `src/lib/journal/limits.ts`                       | `src/features/journal/lib/limits.ts`                            |
| `src/lib/plan-advice/actions.ts`                  | `src/features/planner/plan-advice/actions.ts`                   |
| `src/lib/plan-advice/build.test.ts`               | `src/features/planner/plan-advice/build.test.ts`                |
| `src/lib/plan-advice/build.ts`                    | `src/features/planner/plan-advice/build.ts`                     |
| `src/lib/plan-advice/early.test.ts`               | `src/features/planner/plan-advice/early.test.ts`                |
| `src/lib/plan-advice/early.ts`                    | `src/features/planner/plan-advice/early.ts`                     |
| `src/lib/plan-advice/labels.test.ts`              | `src/features/planner/plan-advice/labels.test.ts`               |
| `src/lib/plan-advice/labels.ts`                   | `src/features/planner/plan-advice/labels.ts`                    |
| `src/lib/plan-advice/rank.ts`                     | `src/features/planner/plan-advice/rank.ts`                      |
| `src/lib/plan-advice/recap.test.ts`               | `src/features/planner/plan-advice/recap.test.ts`                |
| `src/lib/plan-advice/recap.ts`                    | `src/features/planner/plan-advice/recap.ts`                     |
| `src/lib/plan-advice/recipes.ts`                  | `src/features/planner/plan-advice/recipes.ts`                   |
| `src/lib/plan-advice/refresh.test.ts`             | `src/features/planner/plan-advice/refresh.test.ts`              |
| `src/lib/plan-advice/refresh.ts`                  | `src/features/planner/plan-advice/refresh.ts`                   |
| `src/lib/plan-advice/service.ts`                  | `src/features/planner/plan-advice/service.ts`                   |
| `src/lib/plan-advice/signals.ts`                  | `src/features/planner/plan-advice/signals.ts`                   |
| `src/lib/plan-advice/snapshots.test.ts`           | `src/features/planner/plan-advice/snapshots.test.ts`            |
| `src/lib/plan-advice/snapshots.ts`                | `src/features/planner/plan-advice/snapshots.ts`                 |
| `src/lib/plan-advice/store.test.ts`               | `src/features/planner/plan-advice/store.test.ts`                |
| `src/lib/plan-advice/store.ts`                    | `src/features/planner/plan-advice/store.ts`                     |
| `src/lib/plan-advice/task-limits.ts`              | `src/features/planner/plan-advice/task-limits.ts`               |
| `src/lib/plan-advice/types.ts`                    | `src/features/planner/plan-advice/types.ts`                     |
| `src/lib/plan-advice/writer.test.ts`              | `src/features/planner/plan-advice/writer.test.ts`               |
| `src/lib/plan-advice/writer.ts`                   | `src/features/planner/plan-advice/writer.ts`                    |
| `src/lib/plan/actions.ts`                         | `src/features/planner/plan/actions.ts`                          |
| `src/lib/plan/context.ts`                         | `src/features/planner/plan/context.ts`                          |
| `src/lib/plan/load.ts`                            | `src/features/planner/plan/load.ts`                             |
| `src/lib/plan/plan.test.ts`                       | `src/features/planner/plan/plan.test.ts`                        |
| `src/lib/plan/priority.ts`                        | `src/features/planner/plan/priority.ts`                         |
| `src/lib/plan/refine.ts`                          | `src/features/planner/plan/refine.ts`                           |
| `src/lib/plan/replan.test.ts`                     | `src/features/planner/plan/replan.test.ts`                      |
| `src/lib/plan/replan.ts`                          | `src/features/planner/plan/replan.ts`                           |
| `src/lib/plan/schedule.test.ts`                   | `src/features/planner/plan/schedule.test.ts`                    |
| `src/lib/plan/schedule.ts`                        | `src/features/planner/plan/schedule.ts`                         |
| `src/lib/plan/service.ts`                         | `src/features/planner/plan/service.ts`                          |
| `src/lib/plan/subtasks.ts`                        | `src/features/planner/plan/subtasks.ts`                         |
| `src/lib/plan/suggest.ts`                         | `src/features/planner/plan/suggest.ts`                          |
| `src/lib/secrets/crypto.ts`                       | `src/shared/secrets/crypto.ts`                                  |
| `src/lib/secrets/key.ts`                          | `src/shared/secrets/key.ts`                                     |
| `src/lib/security-headers.ts`                     | `src/shared/lib/security-headers.ts`                            |
| `src/lib/security.test.ts`                        | `src/shared/security.test.ts`                                   |
| `src/lib/semesters/actions.ts`                    | `src/shared/semesters/actions.ts`                               |
| `src/lib/semesters/limits.ts`                     | `src/shared/semesters/limits.ts`                                |
| `src/lib/semesters/semesters.test.ts`             | `src/shared/semesters/semesters.test.ts`                        |
| `src/lib/semesters/semesters.ts`                  | `src/shared/semesters/semesters.ts`                             |
| `src/lib/setup.test.ts`                           | `src/features/home/lib/setup.test.ts`                           |
| `src/lib/setup.ts`                                | `src/features/home/lib/setup.ts`                                |
| `src/lib/stats/assignment-type.test.ts`           | `src/shared/stats/assignment-type.test.ts`                      |
| `src/lib/stats/assignment-type.ts`                | `src/shared/stats/assignment-type.ts`                           |
| `src/lib/stats/audit.test.ts`                     | `src/features/data/lib/audit.test.ts`                           |
| `src/lib/stats/audit.ts`                          | `src/features/data/lib/audit.ts`                                |
| `src/lib/stats/canvas-data.test.ts`               | `src/features/insights/lib/canvas-data.test.ts`                 |
| `src/lib/stats/canvas-data.ts`                    | `src/features/insights/lib/canvas-data.ts`                      |
| `src/lib/stats/confidence.test.ts`                | `src/shared/stats/confidence.test.ts`                           |
| `src/lib/stats/confidence.ts`                     | `src/shared/stats/confidence.ts`                                |
| `src/lib/stats/direction.test.ts`                 | `src/features/insights/lib/direction.test.ts`                   |
| `src/lib/stats/direction.ts`                      | `src/features/insights/lib/direction.ts`                        |
| `src/lib/stats/drivers.test.ts`                   | `src/features/insights/lib/drivers.test.ts`                     |
| `src/lib/stats/drivers.ts`                        | `src/features/insights/lib/drivers.ts`                          |
| `src/lib/stats/from-bundle.ts`                    | `src/shared/stats/from-bundle.ts`                               |
| `src/lib/stats/gpa-course.ts`                     | `src/shared/stats/gpa-course.ts`                                |
| `src/lib/stats/headline.test.ts`                  | `src/features/home/lib/headline.test.ts`                        |
| `src/lib/stats/headline.ts`                       | `src/features/home/lib/headline.ts`                             |
| `src/lib/stats/history.test.ts`                   | `src/features/insights/lib/history.test.ts`                     |
| `src/lib/stats/history.ts`                        | `src/features/insights/lib/history.ts`                          |
| `src/lib/stats/journal-view.test.ts`              | `src/features/journal/lib/journal-view.test.ts`                 |
| `src/lib/stats/journal-view.ts`                   | `src/features/journal/lib/journal-view.ts`                      |
| `src/lib/stats/leaks.test.ts`                     | `src/features/insights/lib/leaks.test.ts`                       |
| `src/lib/stats/leaks.ts`                          | `src/features/insights/lib/leaks.ts`                            |
| `src/lib/stats/next.test.ts`                      | `src/features/planner/lib/next.test.ts`                         |
| `src/lib/stats/next.ts`                           | `src/features/planner/lib/next.ts`                              |
| `src/lib/stats/numbers.test.ts`                   | `src/shared/stats/numbers.test.ts`                              |
| `src/lib/stats/numbers.ts`                        | `src/shared/stats/numbers.ts`                                   |
| `src/lib/stats/outlook.test.ts`                   | `src/features/planner/lib/outlook.test.ts`                      |
| `src/lib/stats/outlook.ts`                        | `src/features/planner/lib/outlook.ts`                           |
| `src/lib/stats/records.test.ts`                   | `src/features/insights/lib/records.test.ts`                     |
| `src/lib/stats/records.ts`                        | `src/features/insights/lib/records.ts`                          |
| `src/lib/stats/scope.ts`                          | `src/shared/stats/scope.ts`                                     |
| `src/lib/stats/scored-items.test.ts`              | `src/shared/stats/scored-items.test.ts`                         |
| `src/lib/stats/scored-items.ts`                   | `src/shared/stats/scored-items.ts`                              |
| `src/lib/stats/standing.test.ts`                  | `src/features/home/lib/standing.test.ts`                        |
| `src/lib/stats/standing.ts`                       | `src/features/home/lib/standing.ts`                             |
| `src/lib/stats/test-fixtures.ts`                  | `src/shared/stats/test-fixtures.ts`                             |
| `src/lib/stats/trajectory.test.ts`                | `src/features/insights/lib/trajectory.test.ts`                  |
| `src/lib/stats/trajectory.ts`                     | `src/features/insights/lib/trajectory.ts`                       |
| `src/lib/stats/types.ts`                          | `src/shared/stats/types.ts`                                     |
| `src/lib/stats/weekday.test.ts`                   | `src/features/insights/lib/weekday.test.ts`                     |
| `src/lib/stats/weekday.ts`                        | `src/features/insights/lib/weekday.ts`                          |
| `src/lib/syllabus/actions.ts`                     | `src/features/courses/syllabus/actions.ts`                      |
| `src/lib/syllabus/apply.ts`                       | `src/features/courses/syllabus/apply.ts`                        |
| `src/lib/syllabus/draft-schema.ts`                | `src/features/courses/syllabus/draft-schema.ts`                 |
| `src/lib/syllabus/draft.ts`                       | `src/features/courses/syllabus/draft.ts`                        |
| `src/lib/syllabus/extract.ts`                     | `src/features/courses/syllabus/extract.ts`                      |
| `src/lib/syllabus/extraction-schema.ts`           | `src/features/courses/syllabus/extraction-schema.ts`            |
| `src/lib/syllabus/limits.ts`                      | `src/features/courses/syllabus/limits.ts`                       |
| `src/lib/syllabus/service.ts`                     | `src/features/courses/syllabus/service.ts`                      |
| `src/lib/syllabus/syllabus.test.ts`               | `src/features/courses/syllabus/syllabus.test.ts`                |
| `src/lib/syllabus/uploads.ts`                     | `src/features/courses/syllabus/uploads.ts`                      |
| `src/lib/text.ts`                                 | `src/shared/lib/text.ts`                                        |
| `src/lib/timezone.test.ts`                        | `src/shared/lib/timezone.test.ts`                               |
| `src/lib/timezone.ts`                             | `src/shared/lib/timezone.ts`                                    |
| `src/lib/transcript/actions.ts`                   | `src/features/data/transcript/actions.ts`                       |
| `src/lib/transcript/apply.ts`                     | `src/features/data/transcript/apply.ts`                         |
| `src/lib/transcript/crosscheck.test.ts`           | `src/features/data/transcript/crosscheck.test.ts`               |
| `src/lib/transcript/crosscheck.ts`                | `src/features/data/transcript/crosscheck.ts`                    |
| `src/lib/transcript/draft.ts`                     | `src/features/data/transcript/draft.ts`                         |
| `src/lib/transcript/extract.ts`                   | `src/features/data/transcript/extract.ts`                       |
| `src/lib/transcript/extraction-schema.ts`         | `src/features/data/transcript/extraction-schema.ts`             |
| `src/lib/transcript/history.ts`                   | `src/features/data/transcript/history.ts`                       |
| `src/lib/transcript/match.ts`                     | `src/features/data/transcript/match.ts`                         |
| `src/lib/transcript/service.ts`                   | `src/features/data/transcript/service.ts`                       |
| `src/lib/transcript/terms.ts`                     | `src/features/data/transcript/terms.ts`                         |
| `src/lib/transcript/test-fixtures.ts`             | `src/features/data/transcript/test-fixtures.ts`                 |
| `src/lib/transcript/transcript.test.ts`           | `src/features/data/transcript/transcript.test.ts`               |
| `src/lib/transcript/types.ts`                     | `src/features/data/transcript/types.ts`                         |
| `src/lib/utils.ts`                                | `src/shared/lib/utils.ts`                                       |

</details>

**Stage 4 result.** 325 files moved with `git mv` (history kept); 1,064 import paths in 254 files rewritten by a
script that resolves each import against the old tree. `tsc`, lint and all 972 tests pass; `next build` succeeds (run
in a separate throwaway checkout so the running dev server's `.next` folder is untouched); the seed CLI runs from its
new path; page text of all 37 checked addresses, Stage 3 vs Stage 4, on the copy of the real data: 0 lines differ.
A mistake in my own checking was caught and fixed here: the first build and comparison copied only unstaged files
into the throwaway checkout, so they ran the old code; both were redone on the full tree. (Stages 2 and 3 were not
affected: their changes were unstaged when compared.)

## Stage 5: Navigation and routes

**Audit (actual code before this stage).** Menu: Dashboard `/courses`, Calendar `/`, Statistics `/statistics`,
Settings `/settings` (`src/shared/app-shell/nav.tsx`, order saved in localStorage key `nav-order`). The Calendar was the
landing page at `/` (with the setup checklist and the Canvas "needs review" panel). Statistics had six `?tab=` tabs and
its own semester dropdown (`?semester=` / `?scope=all`, address only, nothing remembered). Existing redirects:
`/timeline` → `/`, `/syllabus/new` → `/settings/syllabi`, `/plan` → `/courses?tab=week|…`. Internal links to the old
addresses: the Calendar's own month/list links, Settings → Canvas "needs review" link, the Overview cards' links and the
plan-advice `stat()` links (`/statistics?tab=…#box`), and the journal action's `revalidatePath("/statistics")`.

**Decisions.**

| Choice                                | Taken                                                                                                                                                                                                                     | Why                                                                                                                                                                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu                                  | Home `/`, Courses `/courses`, Insights `/insights`, Journal `/journal`, Planner `/planner`, Data `/data`, then Settings                                                                                                   | Site map order. Settings is not in the site map but is still needed (account, syllabi, grading), so it stays as the last link.                                                                                                                                          |
| Saved menu order                      | localStorage key renamed `nav-order` → `nav-order-v2`                                                                                                                                                                     | An order saved for the old four links would otherwise put the new links at the end, out of the site map's order. Dragging to reorder still works.                                                                                                                       |
| Where the Calendar goes               | `/planner/calendar` (Planner section, menu shows Planner active)                                                                                                                                                          | `/` becomes Home. The Calendar is planning, so it lives under Planner. Its page is unchanged apart from its own links.                                                                                                                                                  |
| Where the old Statistics page goes    | `/insights/statistics`, unchanged except that it reads the shared semester choice and its dropdown moved to the top bar                                                                                                   | "Keep the current Statistics page working" until Stage 7 gives every section a new home.                                                                                                                                                                                |
| Insights tabs                         | Separate routes `/insights/trends`, `/drivers`, `/lost-points`, `/records` in a route group with one layout (title + link tab bar, `RouteTabs`)                                                                           | The brief asks for a separate route per tab. `/insights` redirects to Trends; the menu links straight to Trends.                                                                                                                                                        |
| Placeholder pages                     | Home, Journal, Planner, Data and the four Insights tabs say what will be built and link to where that content lives today                                                                                                 | No dead ends while the new pages are built (Stages 6–7).                                                                                                                                                                                                                |
| Shared semester choice                | `src/shared/semester/`: `choice.ts` (pure: address first, then cookie, then the default; malformed ids ignored), `server.ts` (reads the cookie), `semester-select.tsx` + `semester-bar.tsx` (one dropdown in the top bar) | "A shared place, persisted and in the URL." The address wins so links are exact; the `semester` cookie (400 days, path `/`, SameSite=Lax) remembers the last choice when the address has none. Opening a link that names a semester also updates the remembered choice. |
| Which pages show the dropdown         | Home, Insights, Journal, Planner, Data (not the Calendar, Courses, Settings, transcript)                                                                                                                                  | Those are the pages whose content depends on the semester. The Calendar lists every course's dates whatever the semester, so a dropdown there would do nothing.                                                                                                         |
| All semesters                         | Offered on Insights only; elsewhere a remembered "All semesters" shows the default semester                                                                                                                               | Only the Insights (Statistics) views have career-wide versions.                                                                                                                                                                                                         |
| Menu and tab links                    | Links to semester-aware pages carry the current `?semester=` (or `?scope=all` to Insights only)                                                                                                                           | The choice survives moving between pages even with cookies blocked.                                                                                                                                                                                                     |
| Logo link                             | `/` (Home) instead of `/courses`                                                                                                                                                                                          | Home is the landing page in the site map.                                                                                                                                                                                                                               |
| Sign-in landing                       | Left at `/courses` for now                                                                                                                                                                                                | Home is a placeholder until Stage 6, which switches sign-in and "already signed in" to land on Home.                                                                                                                                                                    |
| Redirects (all keep the query string) | `/statistics` → `/insights/statistics`; `/insights` → `/insights/trends`; `/timeline` and `/calendar` → `/planner/calendar`; `/?view=…` and `/?month=…` → `/planner/calendar` (old Calendar links); `/plan` unchanged     | Old bookmarks and links keep working. Per-tab redirects for `/insights/statistics?tab=…` come in Stage 7 when each tab has its new page.                                                                                                                                |
| Journal action revalidation           | `revalidatePath("/statistics")` → `revalidatePath("/insights", "layout")`                                                                                                                                                 | Covers every Insights page, including the moved Statistics page.                                                                                                                                                                                                        |
| Theme                                 | No theme switch exists yet (the `.dark` colours exist but nothing applies them); dark mode was tested by adding the `dark` class                                                                                          | A real light/dark switch belongs to Stage 10 (design tokens).                                                                                                                                                                                                           |

**Stage 5 result.** `tsc`, lint and all tests pass (67 files, 983 tests: 11 new for the semester choice); `next build`
succeeds with 29 routes. On the copy of the real data, all 37 checked addresses (old addresses, followed through the new
redirects) were compared with Stage 4: the only differences are the menu's labels and the semester dropdown's position
(now in the top bar); every number is identical. The Calendar at `/planner/calendar` matches the old `/` apart from the
menu. Browser checks on a throwaway copy of the demo data (a second, empty semester added to it): picking a semester
updates the address and the cookie; menu and Insights tab links carry it; leaving the address empty uses the remembered
semester (Statistics showed the empty semester); old links `/statistics?tab=costs&semester=…`, `/?view=list` and
`/insights` land on the right page and tab; "All semesters" is offered on Insights only and a Planner visit afterwards
shows the default semester; pages checked in light and dark and at phone width.

## Stage 6: Home

**Audit.** The headline cards lived in `src/features/home/components/headline-section.tsx` (Statistics → Overview):
three ranked cards "Top priority / Biggest risk / Biggest win" and a "When you do your best work" box, all from
`buildHeadline()` (`features/home/lib/headline.ts`), plus two more boxes "What's still worth the most" and "Where you're
headed". The per-course standing numbers already existed in `computeStanding()` (`features/home/lib/standing.ts`: grade,
graded share, share waiting for a score, points to the next letter, points before dropping one), but no page showed them
as a table any more (the old standing table was removed in an earlier Statistics rework; its layout was reused).
There was no single-semester "course standing table" on Statistics; the All-semesters "Career standing" box is a
career view and stays on Insights.

**Decisions.**

| Choice                             | Taken                                                                                                                                                                                                 | Why                                                                                                                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home contents                      | Setup checklist (until done or hidden), headline strip, Course standing table                                                                                                                         | Site map.                                                                                                                                                                                                              |
| Headline strip                     | Same `buildHeadline()` output, shown in the site map's order Win, Heads up, Do this, What's working, with those names; the 1-2-3 rank badges are gone                                                 | The site map names and orders the strip. The badges ranked the old order and would read 3-2-1. The card ids changed with the names (`#win`, `#heads-up`, `#do-this`, `#whats-working`); nothing linked to the old ids. |
| Course standing                    | New `CourseStanding` server component: course, grade + letter + standing badge, graded-so-far bar, waiting for a score, points to the next letter (and before dropping one), and an "All courses" row | Every number comes from `computeStanding()`; nothing is recalculated. A gap that rounds to 0.0 but isn't zero says "under 0.1 pts".                                                                                    |
| Semester                           | The shared choice (Stage 5); "All semesters" means the default semester here                                                                                                                          | Home is one semester at a glance. An empty semester says so and points to the picker and Courses.                                                                                                                      |
| Setup checklist                    | Moved from the Calendar to Home                                                                                                                                                                       | It belongs on the landing page, and Home is now the landing page.                                                                                                                                                      |
| Landing page                       | Signing in, signing up and opening /login while signed in now go to `/` (Home) instead of `/courses`                                                                                                  | Home is the first page of the site map. Tests updated to expect exactly `/`.                                                                                                                                           |
| Statistics Overview after the move | Keeps "What's still worth the most" and "Where you're headed" (they move to Planner in Stage 7) and a one-line pointer to Home                                                                        | The strip was removed only after Home was checked against it (below).                                                                                                                                                  |

**Stage 6 result.** Checked on the copy of the real data before removing anything from Statistics: Home's four cards
match the Statistics Overview cards word for word (same titles, sentences and links), and its course rows match the
course grades shown on Courses. After the removal, the remaining Overview boxes are identical to Stage 5. `tsc`, lint
and all 983 tests pass; `next build` succeeds. Browser (demo copy): Home in light and dark and at phone width (the table
scrolls sideways there), an empty semester's message, sign-in landing on Home.

## Stage 7: Journal, Insights, Planner, Data

**Audit.** Before this stage the four Insights tabs, Journal, Planner and Data were placeholders (Stage 5) pointing at
the old Statistics page (`/insights/statistics`, six `?tab=` tabs: Overview, Trends, Where you lose points, Habits,
Targets, Checks), the Dashboard's plan tabs (`/courses?tab=week|month|semester`) and the Calendar (`/planner/calendar`).
Journal entries were shown only in the floating "Add to journal" panel and as chart markers; the stored format is the
`journal_entries` table (date, tags, note, impact, optional course), unchanged here. Home's "Do this" card chose its
course inside `doThisCard()` (`features/home/lib/headline.ts`) by walking the Targets ranking (`rankNext()`,
`features/planner/lib/next.ts`). Records ("Personal bests"), the "Average score by week" arc and its journal markers had
been removed from Statistics in commit a1da0bf (before the reorganisation), though their calculations were still in
`features/insights/lib`.

**Decisions.**

| Choice                       | Taken                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Why                                                                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Journal page                 | Quick add at the top (the same short form as the floating panel, inline so it works on a phone without a pop-up), then every entry with tag, course and impact filters, a "Showing x of y" line, edit and delete, and the payoff line                                                                                                                                                                                                                                       | Site map. The stored data format is unchanged; only views were added (`entriesForList`, `coursesIn`, `entryAnchor`).                                                                                                                   |
| Journal and the semester     | Not semester-aware (shows every entry; no dropdown)                                                                                                                                                                                                                                                                                                                                                                                                                         | Entries are dated, not filed under a semester, and the old panel listed them all. Removed from the semester-aware pages.                                                                                                               |
| Marker links                 | Each entry has an anchor `#entry-N` (N = its marker number); a marker's panel on Trends links "Open entry N in the Journal" to `/journal#entry-N`                                                                                                                                                                                                                                                                                                                           | "Trends chart markers link to the matching entry."                                                                                                                                                                                     |
| Insights tabs                | Trends = Grade by class over time (with markers), Average score by week (semester arc), GPA over time, Improving or slipping; Drivers = Scores by day of the week, When you hand work in, Busy weeks vs light weeks, How one class affects another, How life events affect your scores, Exam warning; Lost points = GPA lost by class (waterfall), Scores by assignment type, Assignments that cost you the most (leaderboard), Exams vs homework; Records = Personal bests | Site map. Exam warning moved from "Where you lose points" to Drivers to make the six diagnostic boxes.                                                                                                                                 |
| Records and the semester arc | Restored from the parent of a1da0bf (components and chart; calculations were still present and tested)                                                                                                                                                                                                                                                                                                                                                                      | The site map lists Records and the semester arc. **Check by hand**: these had been removed on purpose before; if that was intended, delete `records-section.tsx` and the arc box.                                                      |
| All semesters on Insights    | Trends shows Career summary, Career standing and Career trends; the other tabs use every semester's graded work with the "Uses every semester" note, as before                                                                                                                                                                                                                                                                                                              | Same content as the old All-semesters tabs. The old "Targets look ahead…" and "Checks look at grades…" career notes were dropped: Targets and Checks are no longer Insights tabs.                                                      |
| One priority ranking         | New `topPriority(ranking)` in `features/planner/lib/next.ts`, the exact rule `doThisCard()` used (first row within reach with a next letter, else the first stretch row, skipping a kind whose first row's confidence is hidden). Home's "Do this" and the Planner's focus list both call it; the focus list marks that row "Do this first"                                                                                                                                 | One shared function. Test "one priority ranking for Home and Planner" checks both agree on the top item over four fixture semesters. The points-lost leaderboard keeps its own ranking.                                                |
| Planner                      | Tabs Focus (`/planner`), Week, Month, Semester, Calendar. Focus = Points needed for the next letter (with the GPA gain / loss column), Dropped scores, What's still worth the most, Where you're headed, and the cumulative GPA path calculator (moved from the Semester plan; nothing saved)                                                                                                                                                                               | Site map. The plan tabs moved from Courses (Dashboard) to the Planner; Courses now shows only the semesters and their courses.                                                                                                         |
| GPA sensitivity              | The existing "Possible GPA Gain / Loss" column of the focus table                                                                                                                                                                                                                                                                                                                                                                                                           | It already says how much the semester GPA moves if a course ends one letter up or down. The older stand-alone sensitivity box was not restored (it repeated that column).                                                              |
| Data page                    | Possible grading errors (audit, logic unchanged), Canvas sync and data health (last sync and errors per source, counts, courses without credits or Canvas link, open review items, link to Settings → Canvas), Backfill (link to the transcript import), Backups (latest backups and how many are kept)                                                                                                                                                                     | Site map. Everything here is read-only: the only things that change data are the existing Settings pages, which keep their own confirmation steps. "Backfill tool" was taken to be the transcript import (it fills in past semesters). |
| Stale grades notice          | `StaleGradesNotice` shown above the Insights tabs (moved from the old Statistics header)                                                                                                                                                                                                                                                                                                                                                                                    | Same notice, same condition.                                                                                                                                                                                                           |
| Old Statistics page          | Retired (page, header, tab bar deleted) after the checklist below was ticked; `/statistics?tab=…` and `/insights/statistics?tab=…` (and the older tab ids) redirect to each tab's new page, `scope=all` to the career views                                                                                                                                                                                                                                                 | Old bookmarks keep working. `old-statistics.ts` holds the map, used by the redirects and by the plan advice's "See the stat" links.                                                                                                    |
| Old plan addresses           | `/courses?tab=week                                                                                                                                                                                                                                                                                                                                                                                                                                                          | month                                                                                                                                                                                                                                  | semester`and`/plan?tab=…`→`/planner/week | month | semester`; bare `/plan`→`/planner/week` | Same as before, new home. |

**Checklist: every old section and its new home** (all ticked before the old page was deleted).

| Old place                           | Section                                                                                                                                        | New place                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Statistics → Overview               | Top priority / Biggest risk / Biggest win / When you do your best work                                                                         | Home → Do this / Heads up / Win / What's working (Stage 6) |
| Statistics → Overview               | What's still worth the most                                                                                                                    | Planner → Focus                                            |
| Statistics → Overview               | Where you're headed                                                                                                                            | Planner → Focus                                            |
| Statistics → Trends                 | Grade by class over time (with journal markers)                                                                                                | Insights → Trends                                          |
| Statistics → Trends                 | GPA over time                                                                                                                                  | Insights → Trends                                          |
| Statistics → Trends                 | Improving or slipping, by class                                                                                                                | Insights → Trends                                          |
| (removed in a1da0bf)                | Average score by week (semester arc, with markers)                                                                                             | Insights → Trends                                          |
| Statistics → Where you lose points  | Exam warning                                                                                                                                   | Insights → Drivers                                         |
| Statistics → Where you lose points  | GPA lost by class                                                                                                                              | Insights → Lost points                                     |
| Statistics → Where you lose points  | Scores by assignment type                                                                                                                      | Insights → Lost points                                     |
| Statistics → Where you lose points  | Assignments that cost you the most                                                                                                             | Insights → Lost points                                     |
| Statistics → Where you lose points  | Exams vs homework                                                                                                                              | Insights → Lost points                                     |
| Statistics → Habits                 | Scores by day of the week, When you hand work in, Busy weeks vs light weeks, How one class affects another, How life events affect your scores | Insights → Drivers                                         |
| (removed in a1da0bf)                | Personal bests                                                                                                                                 | Insights → Records                                         |
| Statistics → Targets                | Points needed for the next letter, Dropped scores                                                                                              | Planner → Focus                                            |
| Statistics → Checks                 | Possible grading errors                                                                                                                        | Data                                                       |
| Statistics, All semesters           | Career summary, Career standing, Career trends                                                                                                 | Insights → Trends (All semesters)                          |
| Statistics header                   | Stale grades notice                                                                                                                            | Insights (above the tabs)                                  |
| Dashboard → Week / Month / Semester | Plan status, focus of the week, the plan tabs                                                                                                  | Planner → Week / Month / Semester                          |
| Dashboard → Semester                | Path to your GPA goal                                                                                                                          | Planner → Focus                                            |
| Calendar                            | Setup checklist                                                                                                                                | Home (Stage 6)                                             |
| Floating journal panel              | Entry list                                                                                                                                     | Journal (the panel stays for quick adds anywhere)          |

**Stage 7 result.** `tsc`, lint and all tests pass (67 files, 997 tests: new tests for the journal views, the route
tabs, `topPriority` agreement and the old-Statistics map); `next build` succeeds. On the copy of the real data, every
content line of the six old Statistics tabs (single semester and All semesters) and of the three Dashboard plan tabs
appears on the new pages; the only lines gone are the old tab labels, page header and link texts and the two career
notes above. Browser checks on the throwaway demo copy: quick add on the Journal page at phone width (saved, listed with
its anchor), a Trends marker's link opening `/journal#entry-1`, Planner Focus's "Do this first" on the same course as
Home's "Do this", Drivers, Lost points, Records and Data in light and dark at phone width, and the old addresses
(`/statistics?tab=costs`, `/insights/statistics?tab=habits`, `/courses?tab=week`, `/plan`, `/?month=…`, `/insights`)
landing on their new pages. Noted for Stage 8: the saved-entry notice still says "the Statistics charts", the busy-weeks
note says "the Dashboard marks", and the audit says "4 classs".
