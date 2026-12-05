# Progress on branch `statistics-and-plan`

Nothing is pushed or deployed. Every phase is its own commit, so you can review or undo one at a time.
Every choice I made without asking is in `docs/decisions.md` (look for "Plan, Phase N: choices").

## What's done

**Statistics page** (spec: `docs/statistics-spec.md`): phases 1 to 10, then the tab bar.

- S1 `3133235`: inventory and mapping for the tabs. S2 `1487deb`: tab bar, plain names, stable links.

**Plan page** (spec: `docs/plan-spec.md`): all nine phases, 0 to 8.

| Phase | Commit | What it is |
|---|---|---|
| 0 | `1282cf5` | Spec and discovery notes |
| 1 | `6faf73d` | Plan page shell (three tabs); Calendar cleanup |
| 2 | `4b08d03` | Journal event dates, "Anything unusual coming up?" check-in, storage for saved plans and feedback (migration 0016) |
| 3 | `dd99ac3` | Signals and the recommendation engine (plain template sentences) |
| 4 | `f855d91` | This week: cards, Done / Not useful, "Add to my tasks" preview |
| 5 | `b5fd7ad` | This month and This semester, "See your plan" link on Statistics |
| 6 | `6ac9bdc` | Claude rewords the cards; saved plans; when it updates; Refresh |
| 7 | `e9f383d` | Early-semester mode ("Based on last semester", syllabus, "Limited data") |
| 8 | `4b6ecce` | Last week's recap and the plan scorecard |

Checks at the end: 763 tests pass, `tsc` and lint are clean.

Things to know:

- **Migration 0016** (Plan storage) is already applied to your real local database. No other schema change was made
  after it, and nothing touched Canvas.
- **Claude was really called** while I tested Phase 6 and 7 in the browser, on a throwaway copy of your database
  (your real data was never changed). It sent only each card's facts (numbers, class codes, dates), no names and no
  journal notes. A few requests, using the key in `.env.local`.
- **Plan works without Claude.** With no key or any failure it shows the plain template wording.
- `src/components/plan/empty-box.tsx` is no longer used. I left it because you didn't ask me to delete anything.
- Open question for you (not built): linking each followed recommendation to the score that came after it would let
  the scorecard say whether the plan worked. That needs a schema change, so I stopped at counts.
- The earlier offer of a "syllabus weights add up to 100" audit check is still open.

## Browser checks (run `npm run dev`, sign in)

Today in your data is early December and you have no earlier semester, so some checks below use what you have.

### Statistics tabs
1. Open Statistics. A tab bar sits under the header: Summary, Current standing, Trends, Patterns, Lost points and so on.
2. Click a tab: the address changes to `/statistics?tab=...` and only that tab's boxes load.
3. Open `/statistics?tab=patterns#busy-weeks`: it opens Patterns and scrolls to "Busy weeks vs light weeks".
4. Change the semester picker: it keeps the tab you were on.

### Plan: the shell and Calendar (phase 1)
1. The left menu has **Plan** between Dashboard and Calendar. Open it: header "Plan", a "Focus of the week" box, and
   tabs This week / This month / This semester (`/plan?tab=month` and `?tab=semester` open the others).
2. Calendar keeps the month and list views, the legend, the setup checklist and the Canvas "needs review" panel. The
   weekly load column, heavy-week tint and the one-line summary moved to Plan. The Plan week strip runs Monday to Sunday.

### Plan: check-in (phase 2)
1. On This week, find "Anything unusual coming up?". Pick dates, a tag, optionally courses and a note, and save.
2. The entry is saved as a Journal entry with the event dates. Statistics charts mark the event on its dates.

### Plan: cards (phases 3 and 4)
1. On This week, each card has a bold action, a date chip, the reason with a number, "Expected payoff", a data label
   (for example "Strong data · 41 grades"), a source ("Based on this semester") and "See the stat".
2. Click **Done**: the card fades and says Done; there is an Undo. **Not useful** hides it (it stays out of new
   plans for 3 weeks).
3. Click **Add to my tasks**: a preview opens with a title, date and minutes. Change them, confirm, and the task
   appears under Today's tasks (or on the day you chose). The card now says it is in your tasks until you finish it.
4. "See the stat" opens the matching Statistics box.

### Plan: month and semester (phase 5)
1. This month: a four-week strip with busy weeks and exams, "Exam prep start dates", and up to 3 cards.
2. This semester: "Targets by class" (Push, Protect or Accept with a number), up to 3 cards, and "Path to your GPA
   goal" (two boxes, nothing saved).
3. On Statistics, "Points needed for the next letter" has a "See your plan" link that opens This semester.

### Plan: the Claude layer (phase 6)
1. Under the header you see "Updated Dec 4, 3:15 PM" and a **Refresh** button.
2. The first visit after a new week, a changed grade (1 point or more), a new big grade (5% of the final or more), a
   new check-in or a newly approved syllabus shows "Updating…" while the old plan stays on screen, then the new one.
   Reloading does not call Claude again.
3. Click **Refresh**: it updates, then the button says "You can refresh again at <time>" for an hour.
4. Card sentences are short, second person and kind, and only use numbers that are on the card.

### Plan: early-semester mode (phase 7)
1. You only see this early in a semester (before week 3) or for a class with fewer than 5 graded items.
2. Then "Focus of the week" has a line under it: "It's early in the semester, so some advice comes from last
   semester (...), your syllabi and your calendar instead of this semester's grades."
3. Cards built that way say **Limited data** and "Based on last semester" or "From your syllabus".
4. With no earlier semester, you get syllabus and calendar cards only.

### Plan: recap and scorecard (phase 8)
1. At the bottom of This week there is a closed box "Last week's recap" with the dates. Open it: what was due, how
   many are graded and the average, anything missing or late, and how many recommendations you marked Done.
2. The **Plan scorecard** at the bottom of This semester is hidden until you have marked 10 recommendations Done.
   Then it shows Followed, Became tasks, Tasks finished, Marked not useful, and the share you followed.

### Polish (all of Plan)
1. Phone width (375 px): cards stack, nothing scrolls sideways, tabs scroll inside their row.
2. Dark mode (Settings): cards, chips, the recap and the scorecard stay readable.
3. The browser console shows no errors.

## Transcript history (phases 1 to 5)

**Restart `npm run dev` first** so migration 0018 is applied to your database. All of the steps below were tried in a
browser on a throwaway copy of the app (its own empty database seeded with the demo student, the fake transcript from
the tests, no Canvas or Claude key), never on `data/app.db`.

### Upload, review, apply (phases 1 and 2)
1. Settings → **Transcript**. Choose your Workday PDF and press **Upload and read** (needs your Claude key from
   Settings → Syllabi). No key? Press **Enter it by hand** and type the terms and courses in the same screen.
2. You land on "Review transcript". Every term is a table you can edit (course, title, grade, type, credits). Under the
   top you see "Cumulative GPA from these rows" (3.76 on the fake sample) and either "Every term matches the totals
   your transcript printed" or a list of terms that don't.
3. Press **Import transcript**. You are back in Settings with "Imported 5 terms and 16 courses."
4. Your student ID and birth date are never saved, and neither is the PDF.

### See your past semesters (phases 2 and 4)
1. Dashboard: under your semesters, "Earlier semesters (from your transcript)" lists each term with credits and GPA.
   The Cumulative GPA card now says "with your transcript · N credits earned" (3.76 and 50 on the sample).
2. Open **Transcript history**: each term lists its courses; use the pencil beside a code to give a past course your own
   name. At the top: "Matches the 3.76 printed on your transcript."

### Mismatch warning and override (phase 3)
1. If an app course has the same term and code as a transcript row but a different final grade or credits, the history
   shows an amber warning on that row ("Final grade doesn't match: your transcript says A, the app says A-").
2. Choose **Keep the transcript's A** or **Use the app's A-**. The row then says **Overridden** and what it is using,
   with **Undo**. The cumulative GPA moves to match the choice (3.74 in the test).

### Statistics: All semesters (phase 5)
1. Statistics → the **Show** dropdown at the top: "This semester" (default) or "All semesters".
2. With All semesters: Summary shows "Your college career so far"; Current standing shows "Term by term"; Trends shows
   "GPA by term" (a line for each term and one for the cumulative GPA). Grade targets and Error check explain that they
   only make sense for one semester. Other tabs show every course with a note.

### Checked
`npx tsc --noEmit`, `npx vitest run` (849 tests), `npm run lint` all pass. The throwaway server had no console errors
and none of the Statistics tabs failed in All semesters. I did not look at phone width or dark mode for the new screens,
and the styling couldn't be judged (the throwaway server ran without the project's CSS pipeline), so give the new
screens a quick look on your side.

### Reorder the menu
1. Drag any link in the left menu (Dashboard, Plan, Calendar, Statistics, Settings) up or down; the others make room
   as you go, and the new order is saved when you let go.
2. Keyboard: focus a link and press Alt with the up or down arrow.
3. The order is remembered in this browser only (not in your account or database), so another browser or device keeps
   the default order unless you move the links there too. Clearing the browser's site data resets it.

### Statistics clean-up and the journal button
1. **Journal button:** a round button sits in the bottom-right corner of every page. Click it, tap a tag (or write a
   note), press Save. "Saved to your journal" appears with **Undo**, **Add another** and **Done**. Open **More** for how
   it affected you, the courses it was about and dates. On a course page, that course starts selected. **Entries** shows
   every entry, with edit and delete.
2. **Plan:** "Anything unusual coming up?" now has an **Add to journal** button that opens the same panel with today's
   date filled in.
3. **Statistics tabs:** Overview, Trends, What's costing you, Targets, Checks (the number on Checks counts possible
   grading errors). Old addresses such as `?tab=patterns` still open the right tab. There is no Journal tab any more.
4. **One dropdown** at the top picks the semester, with **All semesters** as the last choice.
5. **Each box** leads with its one-sentence takeaway; the title is small above it and the (i) icon shows what the box
   measures. "Some data" or "Limited data" appears only when the numbers rest on few scores. A box without enough data
   becomes one dotted line at the bottom of its tab saying what it is waiting for.
6. **Canvas sync** is no longer on Statistics. Settings → Canvas lists "Grades (Canvas token)" and "Due dates (calendar
   feed)" with their own last-synced times. Statistics shows one amber line only when a Canvas token is saved and the
   grades are over a day old or the last sync failed.
7. **Journal payoff:** once you have enough entries with graded work after them, the journal panel shows one line such as
   "Work after “Busy week” entries scores 6 points below your normal. A pattern, not proof of cause." It appears after
   you save an entry and at the top of **Entries**. With too little data, nothing shows.

### Statistics: ranked insights, clickable charts, one line for what is still empty
1. **Overview:** three cards in the order to act on them: 1 Top priority, 2 Biggest risk, 3 Biggest win. Each ends with
   one button for the next step ("See the full ranking", "See your plan", "See the climb", "See your records", or the
   flagged-grade link), plus the course name, which opens the course.
2. **Trends:** the course names above "Grade by class over time" are links, and clicking a line opens that course's
   assignments. Clicking a bar in "Average score by week" opens that month in the Calendar. The hover note says so.
3. **Empty boxes:** a tab no longer shows a line for each box that lacks data. At the bottom it shows one line, for
   example "4 more insights will appear as you add data. See what each needs"; open it to read what each is waiting for
   (and any link to add it). On What's costing you with the demo data, 4 boxes collapse into that one line.
4. Tried on a throwaway copy of the app (demo student, no Claude key or Canvas): the Overview cards, the empty-boxes
   line and its list, the course links, the line click (opened the course's assignments) and the bar click (opened the
   Calendar for that month), and opening the journal panel (which now reads the journal line without an error). I did
   not look at how it is styled, phone width or dark mode.

### Statistics: mistakes left out, tables that fit, a clearer Trends tab
1. **Likely mistakes and placeholders are left out of insights.** A score far below the rest of the same course (40 or
   more points below your other scores there; 25 or more for participation and attendance) is treated as a probable
   placeholder, such as a 0% marked missing. Biggest risk, Patterns, Trends, Targets and the records ignore it. The
   Checks tab still lists it ("possible mistake, ask your instructor"). Your grade, the Dashboard and the course pages
   are unchanged, and "Assignments that cost you the most" still counts the real lost points. Needs at least 3 other
   scores in the course. Thresholds are constants in `src/lib/stats/shared.ts`.
2. **Grade status by class** shows five columns (Course, Grade now, Graded so far, Points to next letter, Recent
   direction). Click the arrow beside a course for Not posted yet, Waiting to be graded, Points before dropping a
   letter and Score consistency.
3. **Grade by class over time:** the chart never shows more than 100% (display only; the real grade is untouched).
   Click a line, or a class name above the chart, to pick it: that line gets thicker, the others fade, and a bar shows
   "Class name 87.2%" with **Open class** and **Clear**. Class codes sit at the line ends, and hovering names the class.
4. **GPA over time** headline now names the class that moved your semester GPA most since its first three scores, for
   example "Security Valuation fell from 100% to 87.2% (A to B+), which lowered your semester GPA by about 0.19."
5. **Did the work get harder, or did you change?** is a small grid: You, Class and Gap against First half, Second half
   and Change, with one sentence above it. The assignment counts moved into the (i) icon.
6. Tried on a throwaway copy (unstyled, so no phone-width or look check): the line click, the picked-class bar, the
   five-column table and its open row, and the new GPA headline. The "work got harder" grid was only rendered from
   sample numbers, because the demo data has no class averages.

### Statistics: "What's costing you" split in two, exam warning, class wording
1. **Tabs, in order:** Overview, Trends, **Where you lose points**, **What affects your scores**, Targets, Checks. Old
   links still work: `?tab=patterns` opens What affects your scores, `?tab=lost-points` opens Where you lose points, and
   every box keeps its anchor. Plan's "See the stat" links now point at the tab each box is on.
2. **Where you lose points:** Exam warning, GPA lost by class, Scores by assignment type, Assignments that cost you the
   most, Exams vs homework.
3. **What affects your scores:** How early you submit, Busy vs light weeks, How one class affects another, How life
   events affect your scores.
4. **Trends** now also holds You vs the class average and Did the work get harder (class comparisons), before
   Personal bests.
5. **Exam warning** (was "Do your quizzes predict your exams?"): per class, the next exam with days away, your quiz and
   homework average, how your graded exams compared with it ("3.1 pts lower"), and whether the last 3 quizzes are
   holding or slipping. The sentence on top says how far your exams usually land from that average and which exam is
   next. Long exam titles are cut ("Exam #1 - Requires LockDown Browser" shows as "Exam #1").
6. **Recovery after a low score is gone.** The Plan tip "review what went wrong on a low score" stays without the
   recovery figure and links to Assignments that cost you the most. That tip also ignores likely placeholders now.
7. **Targets:** order is Points needed for the next letter, Path to your GPA goal, GPA if a grade changes, Dropped
   scores. The first table has six columns (Needed and your recent average share a cell; the next letter and its gap
   share one).
8. **All semesters** uses the same tab names and box order.
9. Statistics wording says "class" instead of "course" (Plan, the Dashboard and the journal form are unchanged).
10. Tried on a throwaway copy (unstyled, so no look or phone-width check): all six tabs open with the boxes in the
    order above, Exam warning shows the new columns, Targets shows six columns, no console errors.

### Statistics: three boxes removed
Personal bests, Average score by week and GPA if a grade changes are gone, because each repeated another box or led
to no next step. Trends is now Grade by class over time, GPA over time, You vs the class average and Did the work get
harder. Targets is Points needed for the next letter, Path to your GPA goal and Dropped scores. The "3 strong scores in
a row" card on Overview no longer has a "See your records" button, and the Plan tip about a fading weekly average now
links to Grade by class over time. Not looked at in a browser; the change only takes boxes out.

### Statistics rework, and Plan moves into the Dashboard
1. **Class averages are gone from the app's pages.** "You vs the class average" and "Did the work get harder, or did
   you change?" are removed everywhere, along with the "beating the class" and "behind the class" cards on Overview
   and the matching advice in Plan. The class-average numbers Canvas sends are still stored (nothing reads them).
2. **Targets:** the first table's last column is now **Possible GPA Gain / Loss** (one letter up in green, one letter
   down in red). New columns: **Next letter up** (letter, points away, what the rest of the work must average, your
   recent average) and **To keep what you have** (the lowest average on the rest that holds your current letter, the
   letter you would drop to, and Safe / Keep an eye on it / At risk against your recent scores). "% of the grade is in"
   sits under Grade now. **Pass / Fail classes** are in the table (after the letter classes): the passing line, what
   the rest must average to stay passing, the same Safe / At risk label, and an Outlook; they show "Not in your GPA".
   **Path to your GPA goal** is no longer on Statistics; it lives in Dashboard → This semester. Dropped scores is now a
   full-width box.
3. **Overview:** the "Grade status by class" table is removed (Targets has the same information). Beside "When you do
   your best work" are two new boxes: **What's still worth the most** (the six biggest pieces of work left across your
   classes by share of that class's grade, with due dates; work past due and still ungraded says "Was due") and
   **Where you're headed** (each class's letter and percent now, an arrow, and the letter it finishes at if the rest of
   the work scores like your recent work on that kind of assignment, plus the semester GPA that gives).
4. **Trends** is two columns: Grade by class over time (full width), then GPA over time beside **Improving or slipping,
   by class** (the average of your older half of scores in a class against your newer half, with a bar for the change;
   a class needs 4 scores; under 2 points is Steady).
5. **What affects your scores** gains **Scores by day of the week** (your average on work due each weekday, best and
   worst day marked; a day needs 3 scores and two days are needed to say anything).
6. **Dashboard now has four tabs: Classes, This week, This month, This semester.** The old Plan page is gone from the
   menu. `/plan` still works: it opens This week, and `/plan?tab=month` opens This month (and so on). Plan's status
   line and "Focus of the week" show on the three plan tabs. The Dashboard's class cards no longer repeat the
   one-line path to the target (it is in This semester's class table), and the GPA goal path only exists in This
   semester. Statistics links that pointed at Plan now point at the Dashboard tab.
7. `npx tsc --noEmit`, `npx vitest run` (870 tests) and `npm run lint` pass. Tried on a throwaway copy with the real
   styling (demo student): all six Statistics tabs, the four Dashboard tabs and the `/plan` redirects. The demo data has
   no Pass / Fail class, no Canvas submission times and no journal entries, so those boxes were only checked in tests.
