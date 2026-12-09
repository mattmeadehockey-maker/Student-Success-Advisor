# Wording and numbers audit (2026-12-08)

Ranked by how likely each item is to confuse a grade-focused student. "Fixed" items are done in this change; "Decide" items need a call from you.

Coverage: Advisor home, Gradebook (Courses, GPA, Habits tabs), a course page, Calendar, Settings → Grade scale & GPA, and every
place the word "goal" or "target" appears in the code. Not read page by page: Journal, Admin, the public pages and the rest of
Settings. Those are the next pass.

## 1. Numbers that could disagree

| # | Finding | Status |
|---|---------|--------|
| 1 | The Courses tab counted a course with no grade yet in its semester GPA while the GPA tab left it out, so the two could differ. | Fixed. Both now leave no-grade courses out. |
| 2 | The Courses tab header said "GPA 3.27" while the GPA tab's first figure is the cumulative GPA. They match only when there are no earlier semesters. | Fixed. The header now says "Semester GPA". |
| 3 | "GPA at your goals" silently dropped or defaulted courses with no goal, so the figure and the course count were unclear. | Fixed. The goal figure names how many courses it counts ("2 of 4") and lists each one left out and why. |
| 4 | A goal below a course's likely finish makes "If I hit my goals" lower than "Likely finish". | Fixed. A one-line explanation appears when it happens. |
| 5 | The Advisor and the home screens read the same GPA engine as the GPA tab, so Now agrees everywhere. The Advisor does not quote "Likely finish" or "If I hit my goals". | No action. If the Advisor starts quoting them, reuse `projectSemester`. |

## 2. Unclear or inconsistent wording

| # | Finding | Status |
|---|---------|--------|
| 6 | "Goal" meant three things: a course's goal letter, a GPA target typed into the calculator, and the cumulative honors line. | Fixed. "Goal" is only a course's goal letter. The calculator is "GPA target calculator" with a "Cumulative GPA target" field. |
| 7 | Settings said "Target B+" for a course and "letter target" in the course settings help. | Fixed. Both say "goal". |
| 8 | Courses that never had a goal chosen showed an "A" as if the student had picked it. | Fixed. They show "goal not set" or "A (default)", and the course page says so. |
| 9 | The low and high cases led the GPA tab, with "likely" buried. | Fixed. Three headline figures lead: Now, Likely finish, If I hit my goals. Low and high sit under "See the range". |

## 3. Judgment calls (need your decision)

| # | Finding | Recommendation |
|---|---------|----------------|
| A | Habits tab shows "(67)" and "(2)" beside each bar with no explanation. They are counts of graded items. | Add "n = graded items" to the "About these bars" note. Low risk, helpful. |
| B | Habits says groups of three or more items are needed before comparing, yet a group with 2 items (92%) still shows. | Show "not enough data" for groups under three, to match the sentence. |
| C | The course page's Goal picker only tries a goal (it does not save). A student may think it saves. | Label it "Try a goal" and keep saving in Course settings. |
| D | The demo data puts nearly every graded item in "crunch weeks", so the busy-week comparison looks one-sided. | Re-seed the demo with a spread of weeks before the next pitch. |

## 4. Repeated explanations

The "Credit-weighted; finished courses use their transcript grade, and pass/fail courses never count" line now appears once, under
the GPA figures. The same idea is also in Settings → Grade scale & GPA, which is the right home for the long version.
