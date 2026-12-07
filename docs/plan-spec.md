# Plan section: spec

> **Note (Dec 2026):** PDFs (syllabi, transcripts) are now read by Google Gemini with each student's own free key, and the plan features also run on Gemini; mentions of Claude/Anthropic below describe earlier decisions. Paths such as `src/lib/...` predate the move to `src/features` and `src/shared`.

Plan gives the student short, personal, actionable recommendations for a successful week, month and semester. It
looks ahead at the calendar, finds the days and weeks where the student's own track record says they will struggle,
and says what to do before they get there. Every recommendation is based on the student's own data. No generic study
tips. Plan only gives advice and never changes anything on its own. The one exception is adding a task, which always
needs the student's review and approval first.

## Approved changes to the app

- New nav item "Plan" (order: Dashboard, Plan, Calendar, Statistics, Settings), route `src/app/(app)/plan/page.tsx`.
- The Calendar becomes only a calendar (month and list views of dates). Its weekly load column, its one-line due
  summary and any daily-plan or task features move to Plan. The study-load logic in `src/lib/plan/` stays put.
- New stored data: journal event dates, plan snapshots, plan feedback.
- Plan gets its numbers from the grade engine, `gpa.ts` and the statistics module. A statistic Plan needs that does
  not exist is added to the statistics module (with tests), not to Plan.

## Three layers

1. **Signals** (deterministic, tested). The student's data becomes facts, each with a number, a confidence label and
   an id. Sources: calendar and load, grade engine, statistics (Busy weeks vs light weeks, Scores by how early you
   submit, Exams vs homework, How one class affects another, Recovery after a low score, Do your quizzes predict your
   exams?, Average score by week, You vs the class average, Points needed for the next letter, Possible grading
   errors), journal, syllabus rules, previous semester.
2. **Matching and ranking** (deterministic, tested). Recipes scan the calendar ahead and pair signals with dates to
   make candidates: stable key (type + course + target date), time frame (week / month / semester), target date,
   template sentence, evidence (signal ids and numbers), expected payoff, urgency, confidence. Score = payoff x
   urgency x confidence. Keep the top 5 for the week, 3 for the month, 3 for the semester. Drop duplicates and
   contradictions, and anything marked "Not useful" in the last 3 weeks.
3. **Writing** (Claude, server-side, same client and model setup as the syllabus extraction). Only the selected
   candidates go to Claude as structured data; it rewrites each into a short personal recommendation (second person,
   plain, supportive, at most about 25 words, only the facts given, no health advice) plus one "focus of the week"
   sentence. No free-text journal notes are sent. Output is validated against a strict JSON schema, and a number
   check confirms every number appears in that card's evidence. On any failure, API error or missing key, the template
   sentence is used. Plan fully works without Claude.

## Recipes

- **Week**: heavy day or week ahead, start earlier; target submit time a day early; do class B before class A's
  deadline week; upcoming check-in event x that tag's history; recent low score, what to do on the next one; dropped
  scores, a low-stakes item; possible grading error or ungraded work, follow up with the professor.
- **Month**: busy weeks in the next 4 weeks, front-load; exam prep start dates counted back from each exam; focus
  class of the month (top "Within reach" row); a recurring life event from the journal.
- **Semester**: where to push, protect or accept (realism labels and points before dropping a letter, including
  permission to ease off a safe class); one habit to change; Path to your GPA goal.

## Early-semester mode

When a course has fewer than 5 graded items, or it is before week 3, recommendations come from last semester's patterns
("Based on last semester"), this semester's syllabus details compared across courses, and the calendar. Shows
"Limited data" and says which source each came from. With no previous semester: syllabus and calendar only.

## Look-ahead check-in

On the week view: "Anything unusual coming up?" with a date range, a tag (the journal's tags), optional courses and an
optional note. It saves a journal entry with a future event date. `journal_entries` gains `event_start` (defaults to
the day written) and `event_end` (optional). Statistics chart markers and "How life events affect your scores" use the
event dates.

## Add to tasks

Each card can have "Add to my tasks": a preview dialog shows exactly what would be created (title, course, date,
estimated time), editable. Nothing is created until Confirm; Cancel creates nothing. Uses the existing `tasks` table.

## Storage (scoped to the student, in `isolation.test.ts`)

- `plan_snapshots`: student, time frame, generated_at, input hash, signals and candidates used, final text.
- `plan_feedback`: student, recommendation key, status (done / not useful), created task id, timestamps.

## Cost and refresh

The page reads the saved snapshot and never calls Claude on page load. Regenerate on the first visit of a new week,
when a sync changes a course grade by 1+ pt or adds a grade worth 5%+ of a final, when a check-in is added, or when a
syllabus is approved. A manual Refresh is limited to once an hour. While regenerating, the old plan shows with an
"Updating…" note.

## Page layout

Header "Plan", "Updated Sun 7:02 PM", Refresh. "Focus of the week" sentence. Tabs (`/plan?tab=week`, default) This
week | This month | This semester. Week: Mon to Sun day strip (load and due items), check-in box, 3 to 5 cards, last
week's recap (collapsed). Month: 4-week strip with busy weeks and exams, exam prep start dates, 2 to 3 cards.
Semester: per-class targets table (push / protect / accept), 2 to 3 cards, Path to your GPA goal, plan scorecard
(hidden until 10 followed recommendations). Card: bold action, date chip, why with the number, expected payoff, data
label (Strong / Some / Limited data), source label, "See the stat" link (e.g. `/statistics?tab=patterns#busy-weeks`),
Done / Not useful / Add to my tasks.

## Phases

0. Discovery. 1. Calendar cleanup and Plan shell. 2. Storage and check-in. 3. Signals and engine (templates only).
4. This week (cards, feedback, Add to tasks). 5. This month and This semester, plus a "See your plan" link on Grade
targets. 6. Claude writing layer. 7. Early-semester mode. 8. Weekly recap, scorecard, polish.

## Progress

Plan phases 0 to 8 are done (see `docs/progress.md` for commits, decisions and browser checks).
