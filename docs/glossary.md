# Glossary

One name per idea, used the same way in labels, headings, tooltips, empty states, messages, code identifiers and test
names. Where the app used more than one name, the one already used most often in the app's own wording was kept
(counts below are from every user-visible string in `src/`, excluding tests, the database schema and the prompts sent
to Claude). Stored data (database columns, saved journal tags, URL parameters that old links use) keeps its old names
so nothing saved or bookmarked breaks.

## Terms

| Use this                              | Means                                                                                                                                             | Instead of (count in the app's wording when audited)                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **course**                            | One class you take in a semester, with its own grade, credits and syllabus.                                                                       | class (93; mostly on Statistics) — course was used 123 times                                                    |
| **semester**                          | The period a set of courses belongs to (Fall 2026). Transcript rows that the registrar calls terms are semesters too.                             | term (56; transcript and career boxes: "Term GPA", "Best term") — semester was used 74 times                    |
| **semester GPA** / **cumulative GPA** | GPA over one semester's graded courses / over every semester, including transcript history and earlier GPA.                                       | term GPA, career GPA (3)                                                                                        |
| **grade**                             | Where you stand in a course: a percent and its letter. "Grade now" is today's.                                                                    | standing (2), current grade, running grade (only in the chart: "grade over time" is still a grade)              |
| **score**                             | What you got on one assignment, as points or a percent. Never "grade" for a single assignment.                                                    | "a grade" for one assignment ("waiting on a grade")                                                             |
| **graded**                            | An assignment that has a score. "Graded so far" is the share of a course's grade that already has scores.                                         | "% of the grade is in" (1), graded progress                                                                     |
| **waiting for a score**               | An assignment that is due or handed in and still has no score.                                                                                    | ungraded (2), "still has no grade" / "no grade yet" (7), "not graded yet" (1), waiting on a grade (1), unposted |
| **not started**                       | A category with no graded work yet, so it counts for nothing in the grade so far.                                                                 | unposted (code), "not posted yet"                                                                               |
| **category**                          | A syllabus grading category with a weight and drop rule (Exams 40%). Canvas calls them assignment groups.                                         | group (10; only where Canvas is named it stays "Canvas assignment group"), grading category                     |
| **kind of work**                      | Exam, quiz, homework, project, participation or other, read from a category's name, so different courses can be compared.                         | assignment type (1), work type, type of work — kind of work was used 7 times                                    |
| **weight**                            | A category's share of the course grade, in percent.                                                                                               | share of the grade (for categories)                                                                             |
| **worth**                             | One assignment's share of its course grade ("worth 10% of the grade").                                                                            | share of the grade (for assignments, 6)                                                                         |
| **assignment**                        | One piece of graded work (an exam is an assignment too). "Work" is fine as a mass noun ("graded work").                                           | item (in the UI), task (tasks are plan steps, not assignments)                                                  |
| **due date**                          | When an assignment is due.                                                                                                                        | deadline (7) — due was used 59 times                                                                            |
| **target**                            | The letter (or Pass) you aim for in a course, or the GPA you aim for.                                                                             | goal (2): "Path to your GPA goal"                                                                               |
| **letter**                            | A letter grade (A, B+). "Next letter" is the one above your grade now.                                                                            | letter grade (5), letter up (2)                                                                                 |
| **cutoff**                            | The lowest percent that earns a letter, from your grade scale.                                                                                    | threshold (in prose)                                                                                            |
| **dropped score**                     | A score left out by a category's drop-lowest rule.                                                                                                | drops, dropped work                                                                                             |
| **extra credit**                      | Points that can raise a grade but are never required.                                                                                             | bonus                                                                                                           |
| **busy week**                         | A week with more due work than your usual week.                                                                                                   | heavy week (6) — busy was used 26 times                                                                         |
| **journal entry**                     | One thing you wrote in the journal: a date, optional tags, a note, an impact and the courses it is about.                                         | note (the note is one part of an entry), life event, event (7)                                                  |
| **tag**                               | A label on a journal entry (sick, travel, exam week).                                                                                             | category (for journal tags)                                                                                     |
| **points lost**                       | Points you didn't earn on graded work, weighted by how much they cost your course grade.                                                          | leaks, "what's costing you", "lose points"                                                                      |
| **gradebook audit**                   | The list of likely mistakes in the gradebook (late penalties on work handed in on time, scores out of range, work waiting for a score for weeks). | Checks (tab name), errors                                                                                       |
| **Canvas sync**                       | Bringing scores, due dates and submission times in from Canvas.                                                                                   | refresh, import (import is for syllabi and transcripts)                                                         |

## Page and section names

The brief's section names were from memory; the code's real names on 2026-12-05 are in the first column.

| In the app before the reorganisation                                                                         | New name                                                                              | Where it lives                                    |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Calendar (`/`), Dashboard (`/courses`), Statistics, Settings                                                 | Home, Courses, Insights, Journal, Planner, Data (Settings stays as a link below them) | top-level menu                                    |
| Statistics → Overview cards: Top priority, Biggest risk, Biggest win, When you do your best work             | **Do this**, **Heads up**, **Win**, **What's working** (the headline strip)           | Home                                              |
| Dashboard → Classes tab (course cards and GPA cards)                                                         | **Course standing**                                                                   | Home                                              |
| Statistics → Trends ("How you got here" in the code)                                                         | **Trends**                                                                            | Insights → Trends                                 |
| Statistics → What affects your scores (the habits boxes)                                                     | **Drivers**                                                                           | Insights → Drivers                                |
| Statistics → Where you lose points (the leaks boxes)                                                         | **Lost points**                                                                       | Insights → Lost points                            |
| Personal records (best score, streak, most improved; only the streak was still shown, as a Biggest win card) | **Records**                                                                           | Insights → Records                                |
| Statistics → Targets ("What to do next" in the code), Dashboard → This week / This month / This semester     | **Planner**                                                                           | Planner                                           |
| Statistics → Checks (box "Possible grading errors")                                                          | **Gradebook audit**                                                                   | Data                                              |
| Settings → Canvas (sync status), backups                                                                     | **Canvas sync**, **Backups**                                                          | Data                                              |
| Journal button and panel                                                                                     | **Journal**                                                                           | Journal (the floating button stays for quick add) |

## How to apply

- New wording follows this file. If an idea isn't here, add it here first.
- Code identifiers that name a user-facing idea follow the same words (`courseRows`, not `classRows`;
  `waitingForScore`, not `ungraded`). Database columns, stored values and URL parameters keep their names; where a
  code name has to match one of those, the comment says so.
- Test names describe behaviour in these words.
