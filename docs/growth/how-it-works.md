# Student Success Advisor: how this version works

_Fact sheet for marketing materials. It describes the live site at studentsuccessadvisor.com as of 14 Dec 2026 (master at commit e7b2955). Facts were checked against the code._

## In one line

A free grade tracker that knows how every course is actually graded. It shows each student where every grade stands, what it takes to reach their goal, and answers grade questions in plain words.

## Who it's for

College students at any school, using any course site: Canvas, Moodle, Blackboard, Brightspace (D2L), or a Google, Outlook or Apple calendar. Babson students get Babson's honors levels and its 128-credit graduation target set up for them automatically.

## The promise, in the product's own words

- "Know where every grade stands."
- Slide a score to see what it does to your course, your semester and your GPA, before the exam.
- Ask the Advisor in plain words, and get answers worked out from your own numbers.

## Getting started (about 3 minutes)

1. **Sign up with an email and password.** Nothing else is asked. A confirmation email arrives, sometimes after a minute or two.
2. **A 5-step quick setup.** Every step after the first can be skipped and picked up later from a "Finish setup" bar on Home.
   1. **About you.** First name, plus a school guessed from the email address.
   2. **Connect your school site.** Pick your platform, follow 3 short steps, and paste one calendar link. No passwords are shared.
   3. **Your courses.** The site lists this term's courses as a ticked checklist and leaves out old terms and things like orientation pages. One button adds them all, with their due dates. You can also add courses by hand. If a classmate at the same school already set up a course for this term, the student is offered that setup ("use it?") and can skip that syllabus.
   4. **Your current grades (optional).** Open Canvas, go to Grades and take a screenshot, one course at a time (about a minute each). The AI reads the screenshot, and the student ticks the rows to keep before anything counts. No Canvas key is needed. Canvas users can also connect a Canvas key so scores come in by themselves.
   5. **Teach your Advisor (optional).** Drop syllabi, an unofficial transcript, the degree report and school handbooks or policies in one go. Each file is told apart and read, and anything that sets grades or weights is checked by the student before it counts. A syllabus shows as a one-line summary, for example "Exams 60% · Labs 40% · drops lowest Labs", with **Looks right** or **Fix**. Transcript and degree-report PDFs are read and not kept.
3. Setup ends on the Advisor, which asks for a goal grade in each course.

## What students use every day

**Advisor (home page, Beta).**

- A chat that answers questions like "What do I need on the rest of HIST 115 to get a B+?" or "What should I work on first this week?"
- Answers are worked out from the student's own grades, weights and deadlines.
- A suggested question is ready each visit, and recent chats are kept (pin up to 3).
- A "Where you stand" panel sits beside the chat (below it on a phone): each course's letter and goal, the GPA, and what is due in the next two weeks.
- Students at a school see tasks from their academic advisor above the chat and tick them done. The advisor sees whether and when.
- A small chat button on every other page opens the same Advisor. On a course page it already knows the course.

**Gradebook.**

- **Courses tab.** One card per course: current letter and percent, the trend over 2 weeks, goal status (On track / Watch / At risk), what's needed on the remaining work, and the next thing due. Courses are grouped by named semesters, which can be dragged to reorder.
- **Course page.**
  - **Outlook.** Projected grade, how far it is from the goal, and a "Path to goal" chart: your grade so far, your pace, and the plan to reach the goal.
  - **What you can still change.** Sliders for each remaining item, biggest effect first. Drag one to see your new projected grade live on the chart.
  - **What if, Breakdown and Assignments** tabs.
  - The page flags grading rules from the syllabus it can't model, so students check those by hand.
- **Degree tab.**
  - Every degree requirement from the student's uploaded Workday academic-progress report: done, in progress or still needed, with transfer credit and totals.
  - A plan to graduation underneath: the student picks a graduation term and credits per term, the AI drafts courses for each term, and the student moves, removes or adds courses. Checks flag requirements nothing covers and terms that are too light or heavy. The Advisor knows about it.
  - Advise only: the site never registers or drops anything. Students do that in their school's own system.
- **A finished course.** A student can mark a course completed and graded, enter the teacher's final mark and compare it with the calculated grade.
- **GPA tab.**
  - Expected cumulative GPA, today's GPA, and a likely range.
  - "If you hit your goals" GPA.
  - Honors lines (cum laude, magna, summa, dean's list) marked on a scale.
  - Credits toward graduation.
  - Calculated with credit weights. Pass/fail courses don't count.

**Calendar.** Every due date in one list or month view, colour-coded by course, with "this week / next week" grouping and progress ("1 of 4 assignments done"). Students can add their own events.

**Journal.**

- Quick notes about the semester: busy week, travel, sick, team or sports, work shift, exam cluster. They help explain how grades move.
- Journal has a **Habits** tab (Journal → Habits) that suggests study habits, some based on the student's own scores. Students can keep the ones they like. A quiet "Weeks on track" line sits on the Journal page.

**Notifications.**

- A Files page holds syllabi, the transcript, the degree report and school documents.
- In-app alerts for big deadlines, new grades, a course slipping under its goal, transcript reminders, and school-site problems.
- Optional phone alerts, and study emails the student controls (Settings → Alerts and sharing → Email): a Sunday recap, deadline heads-ups, grade changes and more. Levels run Normal, Light, Minimal and Off; every email has an Unsubscribe link.

## Sharing and staying connected

- **Due dates in Google or Apple Calendar** through a subscribe link.
- **Show my grades to a parent or advisor** with a private, read-only link that can be turned off.
- **Invite a classmate.** Classmates who set up the same course help each other skip syllabus work.

## Trust and privacy (safe to say)

- Free to use. AI is included; Google's Gemini reads PDFs and answers chat.
- The included AI allows 20 Advisor questions a day and 5 PDF reads a week. Students can add their own free Google key for no limits (in Advanced settings).
- Anything connected (calendar link, Canvas key) is stored encrypted. Nothing is sold or shared.
- A transcript is read and the file isn't kept.
- Students can download their data or delete their account at any time (Settings → Privacy).
- Grades shown are estimates. The syllabus is the source of truth for weights and dropped scores; the school site supplies scores and dates.
- Made by a student. Not run by any school; some schools license it for their students.

## For schools (advising offices)

Built, with a pilot at Babson in mind. It has not yet run against a real school's systems.

- **Advise only.** The site never registers, drops or files anything.
- **A school covers its students** through an invite code or Microsoft school sign-in. A student not in a school is an individual.
- **My students (advisor view).** Advisors see, per student: name, course letters and percents, missing-assignment count, a few alerts (below goal, 3+ missing, a course down 5+ points, stopped using the app) and how recently active. Office totals hide groups under 3 students. Advisors never see Advisor chats, journal, notes, files or syllabi, and students can read exactly this on Settings → Privacy.
- **Advisors can ask the AI about their own students** ("Which of my students are below their goal?"). It sees only what the advisor already sees, plus degree progress, what the student chose to share and the school's own documents; never chats, journal, notes or files. Advisors can also give a student a task. Every question, task and message is recorded, and the advisor and the primary Administrator can read that record; students can't.
- **Seats, a school AI key with a monthly cap per student, and booking links** to the school's advisor page. The Advisor can draft a short brief for a human advisor meeting; the student copies it, the site sends nothing.
- **Connections** for Microsoft sign-in, the school's Canvas address and a Workday report can be saved, but none has been tried against a real tenant. Nothing reads students' Workday records today.
- **Ending a license** turns students back into individuals who keep their accounts and data.

## Try-before-signup demo

studentsuccessadvisor.com/demo has two views. Nothing done in the demo touches a real account.

- **Sample student:** 4 made-up Fall courses (CHEM 201, CS 230, HIST 115, STAT 210), 14 credits and a 3.24 semester GPA. The CHEM 201 grade is "At risk", which makes a ready-made story for demos.
- **Brand-new account:** walks through the quick setup.

## Works on

Any modern browser, on laptop and phone, with light and dark themes. On phones, the chart stays pinned while you move the sliders.

## Good taglines and hooks drawn from the product

- "Know where every grade stands."
- "Slide a score. See your GPA before the exam."
- "One link brings in every course and due date."
- "Drop your syllabi. We'll do the math."
- "Your classmates already set up CHEM 201. Use theirs."
