# Decisions made while you were away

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

| Tab (`?tab=`) | Old name | New name | Link id |
|---|---|---|---|
| Summary (`summary`, the default) | Win | Biggest win | `biggest-win` |
| | Heads up | Biggest risk | `biggest-risk` |
| | Do this | Top priority | `top-priority` |
| | What's working | When you do your best work | `best-work` |
| | Personal records (section 8) | Personal bests | `personal-bests` |
| Current standing (`standing`) | Where each course stands (section 1) | Grade status by class | `grade-status` |
| Trends (`trends`) | Running grade by course | Grade by class over time | `grade-over-time` |
| | Semester arc | Average score by week | `weekly-average` |
| | GPA trajectory | GPA over time | `gpa-over-time` |
| | Class got harder, or you slipped? | Class difficulty vs your performance | `difficulty` |
| Patterns (`patterns`) | Exams vs homework | Exams vs homework | `exams-vs-homework` |
| | Crunch penalty | Busy weeks vs light weeks | `busy-weeks` |
| | Submission timing | Scores by how early you submit | `early-submission` |
| | Bounce-back | Recovery after a low score | `recovery` |
| | Spillover between courses | How one class affects another | `class-spillover` |
| | Early warning before exams | Do your quizzes predict your exams? | `quiz-vs-exam` |
| | Your real strengths | You vs the class average | `vs-class` |
| | Journal insights | How life events affect your scores | `life-events` |
| Lost points (`lost-points`) | GPA waterfall | GPA lost by class | `gpa-lost` |
| | Points lost leaderboard | Assignments that cost you the most | `costliest-assignments` |
| | Performance by type of work | Scores by assignment type | `assignment-types` |
| | Rubric weak spots | Where you lose rubric points | not built (rubrics were not approved), so no box and no id |
| Grade targets (`targets`) | Where to focus | Points needed for the next letter | `next-letter` |
| | Safety nets | Dropped scores | `dropped-scores` |
| | GPA sensitivity | GPA if a grade changes | `gpa-what-if` |
| | Cumulative GPA path | Path to your GPA goal | `gpa-goal` |
| Error check (`errors`) | Possible gradebook errors | Possible grading errors | `grading-errors` |
| Journal (`journal`) | (header button) + Your entries | New entry + Your entries | `new-entry`, `entries` |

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
