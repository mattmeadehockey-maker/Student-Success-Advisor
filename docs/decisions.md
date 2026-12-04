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
