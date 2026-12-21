# Progress

## Docs refresh (branch docs-refresh, 2026-12-14)

Wording and docs only, apart from two small labels. Facts were read from the code, not from the old docs. Merged into master and deployed with Phase 1 (2026-12-15).

**What changed**

- **Privacy page** (approved draft): school advisor view (what advisors can and never see), what happens when a license ends, Microsoft school sign-in, school Canvas and Workday, the email kinds with how to change levels or unsubscribe, honest click tracking (no open pixel), Gemini and a school's own key, and that transcript and degree-report PDFs are not kept but what was read from them is. "Not affiliated with any school" now reads "not run by or affiliated with any school", plus a line that some schools license it.
- **Terms page:** same school and license wording; "runs on your own Gemini key" replaced by the real key order. Minimum age left at 18.
- **Overview, hosting guides, to-do list:** live site is studentsuccessadvisor.com, AI is Gemini, new code locations, a "For schools" section in the overview and a short one in `running-the-site.md`. Stale items removed (GitHub remote, calendar feed "not deployed", custom domain steps) and old "Settings, Account" paths fixed to the real pages (for example Settings → Alerts and sharing).
- **Fact sheet:** `docs/growth/how-it-works.md` updated with the school features, the grade screenshots and the Degree tab.
- **Labels:** the Journal page's note about "the Habits tab" now says Journal → Habits. Usernames are still used to sign in (email or username), and the Account page already says so, so that field was left as it is.

**Checks:** tsc, eslint (0 errors; one old unused-import warning in `school-forms.tsx`) and vitest (1779 tests) pass after each phase. `/privacy` and `/terms` were read in the browser at 900px wide in light and dark mode (dark by the app's `dark` class); both read correctly. Phone width not checked.

**Decisions for you**

1. **Minimum age.** Terms say 18 (`MINIMUM_AGE` in `src/app/terms/page.tsx`). Say if you want 13+ for dual-enrolment students; that needs more care in Terms and Privacy.
2. **Delete the `claude/advisor-premium-phase2` branch (the Stripe premium work, 1 commit) and the `custom-domain` branch (1 commit)?** Neither is merged. The domain went live without the second one. I did not delete either.
3. **Resend's own open/click tracking setting.** The code has no tracking pixel, but I could not see Resend's dashboard. Please check that it is off for the sending domain, or the Privacy email wording needs a line about it.
4. **Workday.** Privacy says nothing reads students' Workday records today (no caller outside tests). Revisit the wording the day something does.

---

# Earlier: demo first minute (branch demo-first-minute) — superseded

The four-step demo intro described below was removed on master in commit 250bf61 ("tour removed"); the demo is now a sample student or a new account with one Back to sign in bar. Kept as a record of how it was checked.

## Commits

1. Pure hook-sentence function and tests (reachable, safe, out of reach, fallback to the worst course).
2. and 3. The four-step intro in `src/features/demo/components/demo-guide.tsx`, data in
   `src/features/demo/data/intro.ts`, wired into `DemoGuideSlot` in `src/app/(app)/layout.tsx`. Old seven stops
   removed. (Phases 2 and 3 landed in one commit: the intro was not worth showing without the slider and the answer.)
3. `DEMO_STARTS` 6 to 60 an hour, a cleanup test, the demo bar's sign-up link, docs.

Checks: tsc, eslint and vitest pass (160+ files).

## Browser steps (dev server on port 3300, copy of data/demo.db)

1. 375px, /demo: intro starts on step 1 by itself; the sentence is about CHEM 201 and matches the course page
   ("A B+ is out of reach in CHEM 201. A B needs 95% on Final Exam.").
2. Step 2: Home and End keys on the slider: 0% gives 59.3% F, GPA 2.50; 100% gives 84.3% B, GPA 3.36. The course
   page's What-if gives 84.3% (B) for 100%. Same numbers announced in an `aria-live` region, rule note shown.
3. Step 3: tap the question: the sample answer shows at once with the "sample answer" line, fits the screen.
4. Step 4: Create an account links to `/signup?ref=demo`. Look around closes it and stays on `/`. Reload: it does not
   return. The Guide button brings it back.
5. 1280px: same steps; the card is 560px wide and centred.
6. "Brand-new account": no intro and no Guide button.
7. Signed in, /demo?peek=1: step 4 says "This is a sample." with "Back to my account" (`/demo/exit`).
8. /demo opened 8 times in a row without cookies: all 303, no "Too many demos".
9. Admin counts: a second test account that came through `/signup?ref=demo` stored `signup_ref = demo`.
   (The first account on an empty database stores none: it is the set-up account.) Dev mode prints emails, nothing
   was sent.

## Not checked

- Dark mode and the 44px thumb were looked at only in the phone-sized screenshots, not measured in code (the CSS asks
  for 44px). Safari and real touch were not tried.
- Reduced motion: the intro has no animation at all, so there is nothing to switch off.

## Docs rule (branch docs-rule, 2026-12-14)

Docs only. `AGENTS.md` now opens with a short standing rule ("Docs stay in step with the code"): update README, overview,
hosting guides and this file in the same branch as a feature change; never edit Privacy or Terms without Matt's approved
draft; run `docs/release-checklist.md` before every deploy. There is no `CLAUDE.md` in the repo, so only `AGENTS.md` changed.

## README refresh (branch readme-refresh, 2026-12-14)

README.md only; no code changed. Each section was checked against the code, not the old docs.
- Menu, Gradebook tabs (Courses, GPA, Degree; Habits now in Journal), Settings page names (`menu.ts`, `gradebook/routes.ts`).
- Accounts: sign-up is email and password; the sign-in box still takes a username for older accounts (`auth/actions.ts`).
- Setup is 5 steps (`home/lib/setup-steps.ts`). Pasting grades is gone; screenshots only.
- Added sections: Course finished and graded, Degree (and plan), Files, The Advisor (sources, human-advisor brief),
  Email (11 kinds, levels, off by default), For schools, Admin (Home, Organizations, People, Platform), Demo.
- Env table: added `HOSTED_GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBED_MODEL`, `BACKUP_KEY`,
  `RESEND_WEBHOOK_SECRET`, `VAPID_*`; moved Admin → Site to Admin → Platform → Site.
- Not checked in a running app: only read from code. Microsoft sign-in, Workday and school Canvas are stated as untested.

## Institution words and freeze (branch institution-words, 2026-12-15)

Phase 1 of `docs/org/roles-restructure-plan.md`. No new screens; names, ids and one switch-off.
- **Names.** Tables `schools`, `school_connections`, `school_setup_links` are now `institutions`, `institution_connections`,
  `institution_setup_links`, and `school_id` columns are `institution_id` (migration 0074). Code moved from `shared/school`
  to `shared/institution`. `/admin` is `/owner` (menu label **Owner**), Admin → Organizations is **Owner → Institutions**,
  `/school-setup/<token>` is `/institution-setup/<token>`, and `/join/<school>` takes an institution id. Old addresses
  redirect (`next.config.ts`). A student's own school, school sign-in and school email keep the word school.
- **Documents by id.** The library, school dates, shared syllabi and booking settings carry `institution_id` (migration
  0075, filled by matching the old school name). A covered student gets their institution's documents by id; an
  individual whose profile school names a customer (for example Babson) still gets that institution's documents by name,
  as before. Free-text `school` stays for schools that are not customers.
- **Individuals frozen.** Classmate invite links are off (the Settings card is gone, `makeInviteLink` refuses, and open
  classmate links expire in migration 0075). `/signup` without a code says the app is offered through your institution.
  Owner-made codes still work. Privacy and Terms are unchanged: the live pages change in the deploy that ships each feature.
- **Checked:** `tsc`, `eslint`, `vitest`, `npm run build`, migrations on a copy of the demo database. Deployed 2026-12-15.

## Staff accounts (branch staff-accounts, 2026-12-15)

Phase 2 of `docs/org/roles-restructure-plan.md`. Advisors and Administrators are now separate from students. Deployed 2026-12-17 (with Phases 2-9).
- **Database (migration 0076 plus a start-up step).** `institution_staff` replaces `school_advisors` (one institution per
  account, one primary Administrator per institution, a trigger so only staff accounts can be added). `accounts` is
  rebuilt once on start by `src/shared/db/accounts-roles.ts` (outside the migration, because a migration runs in a
  transaction where foreign keys can't be switched off): new `role` (`student` or `staff`), `student_id` optional with a
  CHECK that a student account has a student record and a staff account none, `is_admin` renamed `is_owner`, and
  `personal_email` columns for Phase 8. Old advisors become staff and lose their student record **only if it has no
  courses**; otherwise they stay students without staff access (never deletes real data).
- **Guards** in `src/shared/auth/guards.ts`: `requireStudent`, `requireStaff`, `requireAdvisorRole`,
  `requireAdministrator`, `currentStaff`, `requireOwner` (was `requireAdmin`). Staff reaching a student page are sent to
  `/staff`; students reaching a staff page get a 404. `requireAdvisorOf(studentId)` waits for assignments (Phase 5).
- **Staff area** `src/app/(staff)`: own layout and menu, `/staff` (sends each role home), `/advising` (the old
  whole-institution list, unchanged until Phase 6), `/advising/pending`, `/institution` (an overview: seats and people),
  `/staff/account` (password, sign out). The student menu lost "Advisor view" and the office-only menu.
- **Owner adds staff** under Owner → Institutions → Advisors → "Add staff member" (email and role): makes the account and
  shows a one-time password. SSO advisors now become staff accounts too.
- **Checked:** `tsc`, `eslint`, full `vitest`; the rebuild tested on a database migrated to 0075 with students, an owner,
  sessions and advisors (`accounts-roles.test.ts`); guards table-tested, and every `(staff)` page must call a staff guard
  (`guards.test.ts`); in the browser on a scratch database: advisor and Administrator sign-in, forced password change,
  staff blocked from student and Owner pages, Owner adds an Administrator. Not tried on a copy of the live database
  (only the old local one): **rehearse on a download of the live database before deploying.**
- Also fixed: `npm run db:institution-demo` did nothing since the Phase 1 rename (its file-name check still said school).

## Institution requests and the first Administrator (branch institution-signup, 2026-12-15)

Phase 3 of `docs/org/roles-restructure-plan.md`, stacked on `staff-accounts`. Deployed 2026-12-17 (with Phases 2-9).
- **Migration 0077:** `institution_requests`; license fields on `institutions` (`license_starts_at`, `renews_at`,
  `price_note`, `agreement_signed_at`, `agreement_signed_by`); `role`, `is_primary`, `email` on `invites`.
- **Public form** (`/pilot`, button now "Request access", two new optional fields) saves the request, then emails the Owner as before.
- **Owner → Requests:** approve (makes a pilot institution, domain and seats filled in), decline (private note), then
  "Email invite" for the primary Administrator (14 days, one use; the link is shown too in case the email fails).
- **`/join/administrator?code=`:** password and a terms tick; makes the staff account (email taken from the invite, so
  confirmed), the primary Administrator row, signs in, lands on `/institution`.
- **Agreement gate:** the existing advisor-view switch now records `agreement_signed_at` and who ticked it.
- **Left for later:** route rename `/pilot` → `/institutions/request`, status values `requested/closing/closed` (needed in
  Phase 8), co-Administrator invites from the Administrator console (Phase 4), the Institution terms text on the join page
  links to the live Terms (wording unchanged, per AGENTS rule 2).
- **Checked:** `tsc`, targeted tests (`requests.test.ts`: form checks, approve once, duplicate name, decline, invite
  success, expiry, second primary refused, email already used, agreement record). Not clicked through in a browser.

## Administrator console (branch administrator-console, 2026-12-17)

Phase 4 of `docs/org/roles-restructure-plan.md`, stacked on `institution-signup`. Deployed 2026-12-17 (with Phases 2-9). No new migration.
- **Console** at `/institution` with Overview, People, Settings (all `requireAdministrator`; actions in `console-actions.ts`).
- **Advisor join:** `/join/<id>/advisor` (email on the institution's domain, confirmed, then pending). School sign-in advisors
  are now pending too (D7). Approve emails the advisor; a waiting advisor emails the Administrators. Decline deletes the account.
- **Seats:** a student turned away (code or school sign-in) emails the Administrators, at most once a day per institution.
- **AI (D39):** `institutionAiFor` is the one rule: ready, setting up, paused or ended, never a fallback. Students keep no
  own key (the Settings page says so). A 401/403 from Google stops the key and emails the Administrators. Allowance
  message names the institution and the reset day. Usage by month (`ai-usage.ts`), cost is an estimate.
- **Not done yet:** Trends, Assignments, Announcements, Groups tabs (later phases); SSO, Canvas, Workday, booking and Library
  cards still live in the Owner pages (not moved); the monthly "students hit the limit" email; Owner health view of AI use;
  advisor `title`; reassign a student (needs Phase 5). Removing a student does not yet send the export link.
- **Checked:** `tsc`, eslint (only the old warning), full vitest (187 files, 1832 tests), `npm run build`. Not clicked through in a browser.

## Advisor view (branch advisor-view, 2026-12-17)

Phase 6 of `docs/org/roles-restructure-plan.md`, stacked on `administrator-console`. Deployed 2026-12-17 (with Phases 2-9).
- **Migration 0078:** `advisor_assignments` (one advisor per student; triggers refuse another institution or a non-active
  advisor, and clear the row, into history, when a student leaves), `advisor_assignment_history`, `advisor_notes`.
- **Pulled forward from Phase 5:** a manual way to assign (People → Students menu) so the view can be used. Still to build in
  Phase 5: the Workday/upload import, `pending_assignments`, terms, and the assignment page.
- **My students** lists assigned students only; **student page** has Now, Degree progress, Your notes; guard `requireAdvisorOf`.
  Reassigning keeps notes with the student and writes history. **Trends** moved to the Administrator.
- **Not done:** "Shared with you" (Phase 7), announcements and the "send a private announcement" button (Phase 7), group chips
  (Phase 7 groups), the drafted degree plan view, search box, last-name sort, "Sam can't see" student-side notice.
- **Checked:** `tsc`, eslint, full vitest (188 files, 1840 tests), `npm run build`. Not clicked through in a browser.

## Sharing, announcements and groups (branch sharing-announcements, 2026-12-17)

Phase 7 of `docs/org/roles-restructure-plan.md`, stacked on `advisor-view`. Deployed 2026-12-17 (with Phases 2-9).
- **Migration 0079:** `shared_items`, `student_groups`, `student_group_members` (trigger: same institution; cleared when a
  student leaves), `announcements`, `announcement_recipients`.
- Rules tested: recipients fixed at send time; advisors reach only their own students; liaison reaches the whole group;
  retract hides it; no read state in any staff list; withdrawn items vanish; shared items are copies; a new advisor sees what is
  still shared; another student's journal entry can't be shared. Advisor notes are kept out of the student's data download.
- **Not done:** the email copy to students who opted in (in-app only for now, so no new email goes out), the entry in the
  Notifications page, "Send to my academic advisor" on the meeting brief (no brief button exists yet; Journal and a free note do),
  Workday-fed group membership, group counts in Trends, a group filter for Administrators, the student-side "private
  announcement" button. The announcement stack sits above the chat on the Advisor home: check its look on a phone.
- **Checked:** `tsc`, eslint, full vitest (189 files, 1855 tests), `npm run build`. Not clicked through in a browser.

## License end, leaving and personal email (branch license-end, 2026-12-17)

Phase 8 of `docs/org/roles-restructure-plan.md`, stacked on `sharing-announcements`. Deployed 2026-12-17 (with Phases 2-9).
- **Migration 0080:** `institutions.closing_started_at/delete_after/closing_notice_day`, `students.left_at/delete_after/on_leave`; statuses `closing` and `closed`; email token purposes `personal_verify`, `personal_signin`, `export`.
- **Deletion is permanent and runs by itself (hourly job, production only).** It refuses before `delete_after`, is safe to run twice, takes a `VACUUM INTO` backup first, and logs counts only. It only ever acts on an institution the Owner put into "closing" or a student an Administrator marked Left. Test with a fake clock: notice, reminders at 7/21/28, nothing deleted at day 29, everything at day 30, another institution untouched, business record kept.
- The old "End license" (students become individuals) is replaced by this flow; `endInstitutionLicense` remains in code, unused by any page.
- **Not done:** Workday-driven graduation, the pre-graduation prompt and the Administrator's monthly "Graduating" confirm list
  (the Workday report is not connected; "Left" covers leaving by hand); a Cancel button for a license that is closing
  (`cancelClosing` exists and is tested); sending these notices through Admin → Email (they use the direct mailer, so the engine's
  kill switch doesn't stop them); the "export.resent" support step; a banner for an Administrator to see who has not downloaded.
- **Before the first real ending:** rehearse once on a copy of the live database, and check the backup folder is on the Fly volume and has room.
- **Checked:** `tsc`, eslint, full vitest (190 files, 1864 tests), `npm run build`. Not clicked through in a browser.

## Support view, activity record, Privacy and Terms (branch owner-support, 2026-12-17)

Phase 9 of `docs/org/roles-restructure-plan.md`, stacked on `license-end`. Deployed 2026-12-17 (with Phases 2-9).
- **Migration 0081:** `institution_events` (support.started / viewed / server_access, owner.account_action).
- **Support view:** POST `/support` sets a cookie for an Owner session only; `currentStaff()` then returns a synthetic read-only Administrator (`support: true`). Every staff action checks `staffReadOnly(me)` and refuses. Each page view writes `support.viewed`. A violet bar with Exit shows on every staff page.
- **Owner acting on a student's account** (switch off, delete) is recorded and emailed to the Administrators unless the "abuse or security" box is ticked. `npm run support:log` records a server look-up.
- **Combined numbers:** the scoreboard has no per-institution cut, so nothing to hide; keep it that way.
- **Privacy and Terms are live with the approved D40 wording (2026-12-14).** Left out until built, to avoid promising what the site doesn't do: the Canvas connect paragraph, Workday records, the graduation-date reminder and automatic graduation, and the seat wait list. "Leave of absence" says the AI pauses until the institution marks the student returned. Add each paragraph with its feature.
- **Not done:** an Owner Institutions list with usage and health columns beyond what exists (seats, status, setup, needs-attention order).
- **Checked:** `tsc`, eslint, full vitest, `npm run build`. Not clicked through in a browser.

## Workspace refine, first pass (branch workspace-refine, 2026-12-17)

From `docs/org/prompt-audit-refine.md`. Merged to master and deployed 2026-12-17.
- **Browser check (Phase 10)** done on a scratch Demo College for all four roles at desktop width (phone width only on Administrator > People). Fixed on master (8da2f9a): sign-in and sign-up forms now have a fallback `action` (a submit before the script loads put the password in the address bar); People rows stack on a phone; the Owner "Needs attention" card says it covers institutions and feedback, with site health in the line above.
- **Student menu:** "Ask Advisor", Gradebook, Calendar, then Files and Journal set apart, then Settings, Notifications, Demo.
- **Advisor home (`/advising`):** two cards, "Needs attention" (students with an alert) and "Doing fine". Due follow-ups come with feature D (tasks), not built.
- **Owner home:** already institutions, then growth; health is the strip above. No change beyond the wording fix.
- **Purpose copy:** README intro. The public landing page is unchanged.
- **Context panel:** "Where you stand" beside the Ask Advisor chat on desktop and below it on a phone: each course's letter, percent and goal, cumulative GPA, and what is due in two weeks (`context-panel.tsx`). Only figures the student already sees; nothing new is sent to the AI. Checked in the browser with the sample student.
- **Top bar:** a bell with the unread count and an account menu (You, Settings, Privacy, Sign out) on the right (`account-menu.tsx`). A demo shows the bell only. The sidebar still lists Settings and Notifications too.
- **Feature D, tasks from an advisor (approved wording):** migration `0082_advisor_tasks` (NOTE: the unmerged `canvas-connect` branch also has a 0082, so one must be renumbered to 0083 when both merge), `src/shared/institution/tasks.ts`. An advisor gives a student they advise a task (title, optional due date) on the student page and can withdraw it; the student ticks it done on the Ask Advisor home or the Announcements page; the advisor sees done or overdue there and in an "Open tasks" card on `/advising`. Privacy has the approved "Tasks from your advisor" paragraph (live only when deployed). Terms "Advisor tools" waits for feature A. Tested in vitest (8 tests); NOT checked in a browser or with `npm run build` because another dev server (port 3000) was running.
- **Not done:** features A to C (and their Privacy/Terms paragraphs), landing page copy.

## Feature A: advisors ask the AI about their students (branch advisor-ai, 2026-12-18)

Merged to master and deployed 2026-12-18 (with feature B).
- **Migration 0083 `advisor_activity`** (also the base for feature B): who asked, which student, the question text. The student column is `about_student_id` so the student's data export leaves it out (listed in `NOT_EXPORTED`).
- **`src/shared/institution/advisor-ai.ts`:** the AI gets one block per student the advisor advises: name, courses with letter and percent, missing count, alerts, activity. Also degree progress and the draft plan (full lines for one student, a one-line count for many), what the student chose to share with their advisor (not withdrawn), and the institution's own library passages that match the question by keyword. Nothing else: no chats, journal, notes, files, syllabi or Canvas content. 500-character questions, 100 per advisor per month, every question recorded before the AI is called. Runs on the institution's Gemini key (the `advisor` cost line).
- **Screens:** "Ask about my students" on `/advising`, and "Ask about <name>" on a student page.
- **Tests:** 10 (shared items, withdrawn items, the institution's documents only, no degree report; own students only, no journal text, empty/long/foreign refused, recorded even when the AI fails, monthly cap).
- **Privacy and Terms (approved wording):** paragraph 1 (the advisor's AI questions), the "questions you ask the AI Advisor" sentence under What staff can never see, and the Terms "Advisor tools" paragraph are in the branch. **Paragraph 4 (the activity record) is NOT in yet, and nobody can read the record yet (feature B): deploy A together with B, never alone, or questions are recorded without the disclosure.**
- **Not checked** in a browser (another dev server on port 3000 blocks the scratch preview) or with the real Gemini key.

## Feature B: advisor activity record (branch advisor-ai, with feature A, 2026-12-18)

- **Records:** AI questions, tasks given, messages sent (text and how many students) and staff approvals, in `advisor_activity` via `recordActivity` (`src/shared/institution/activity.ts`). A refused action records nothing.
- **Readers:** "My activity" for an advisor (`/advising/activity`, their own entries) and an "Activity" tab for the primary Administrator (`/institution/activity`, everyone's). Other Administrators see a note that only the primary can read it. The owner's support view can read it and that look is logged like any support page view. Students never see it and their export leaves it out.
- **Deleted** with the institution's data when a license ends (30 days), by the existing cascade.
- **Privacy paragraph 4 (approved wording) is now in.** A and B deploy together; the paragraphs go live only on deploy.
- **Not done:** the site owner reading it "only to fix a problem" is by support view only; there is no separate owner screen.

## Landing copy and what is left (branch landing-copy, 2026-12-18)

- `/welcome` already described a small-college advising platform; added one advisor point (ask the AI, tasks, the record, and what the AI never sees). Merged and deployed 2026-12-18 (v192).
- **Workspace refine is now complete** apart from: browser checks of tasks, the advisor AI, the activity screens and the chat panel on a real Gemini key (blocked while another dev server held port 3000); feature C needs no code (email stays opt-in).
- **Still open:** renumber the held `canvas-connect` migration 0082 to 0086 or later when it merges (0084 graduation and 0085 two-step sign-in are taken); Phase 5 (assignments rule) and the 30-day deletion rehearsal from the roles plan.
- **Browser check done 2026-12-18** (scratch Demo College, webpack preview from a separate worktree): advisor menu, Ask card (clear "AI isn't set up" message with no key), give a task, My activity; student sees and ticks the task (saved), account menu; primary Administrator's Activity tab. Activity times now labelled UTC. Not checked: a real AI answer (needs the institution's Gemini key) and a non-primary Administrator's note (unit logic only).
- **Deletion rehearsal 2026-12-18:** ran the 30-day deletion on a local copy of the live database (the live data was not touched; the copy is deleted) with a fake institution holding staff, students, a task, an announcement and an activity row. Accounts, students and staff were removed, other data stayed, integrity ok. **Found and fixed:** advisor activity rows were left behind (`advisor_activity` added to the deletion list). A new test now fails if any table holding an institution id keeps rows after the deletion, so later tables are caught. Deployed as v193 (2026-12-18).

## Phase 5 (advisor assignments) on hold, 2026-12-18

- Matt's decision: wait. Workday may already store each student's assigned advisor, so we would read that instead of building our own rule or advisor list.
- **Ask Babson IT:** "Does Workday store each student's assigned advisor, and can we read it?" Their answer decides Phase 5: if yes, import assignments from Workday; if no, Matt gives an advisor list or rule.
- Until then assignments stay manual (Administrator assigns students to advisors).
- **Phone-width check 2026-12-18 (deployed v194)** (375px, Turbopack preview from a worktree with `turbopack.root` set to the parent folder; webpack previews are unstyled so their widths mean nothing): Administrator, advisor and student pages fit. Two fixes: the Institution tab bar (7 tabs) now scrolls sideways instead of widening the page, and the staff header menu wraps onto its own line on phones so Settings and Sign out are reachable (they were hidden off-screen for advisors).
- Spec for reading advisor assignments from Workday written (`docs/org/workday-assignments-spec.md`), docs only, nothing built; waits on Babson IT's answer and three open choices listed there.
- **Sidebar tidy 2026-12-18 (Matt's OK):** Settings and Notifications are no longer listed in the student sidebar; the top bar bell and account menu have them, and the Settings overview links to each settings page. The menu data keeps both (`topBar: true`) so the breadcrumb still names them; `sidebarItems()` filters the sidebar. Demo is now last, with a separator. Deployed as v195.
- **Browser checks 2026-12-18:** the new sidebar and top bar (bell, account menu, Settings, Notifications) work as a student on a scratch DB; the chat panel fits a 375px phone with a student who has courses (no Gemini key, so the "not switched on" note showed). Drafts written, not live and not sent: `docs/org/privacy-terms-draft-workday-graduation.md` (needs Matt's approval, decisions E to G) and `docs/org/babson-it-followup-note.md`.
- **Approved 2026-12-18:** Matt approved decisions E, F and G in `docs/org/privacy-terms-draft-workday-graduation.md` (Workday read, graduation reminders as account notices, no automatic closing without an official Workday date). Still not live: each paragraph ships with its feature.

## Graduation automation (2026-12-18, merged to master; see the end of this section for the deploy)

- **What exists:** `students.graduation_date`, `graduation_date_source` (`workday` | `student_report` | `profile`) and `graduation_notice_for` (migration `0084_graduation`; the held `canvas-connect` branch has its own 0082, which still needs renumbering). Engine in `src/shared/institution/graduation.ts`, tests in `graduation.test.ts` (fake clock).
- **Rules (plan D22, wording approved 2026-12-18 as decisions E, F, G):** one reminder inside the 30 days before the date (to the school address and a verified personal email, each with a download link); one "date changed" note if the date moves; on the date, **only an official Workday date** closes the account by itself (seat freed, advisor cut off, 30 days to download, then deleted, through the existing `markLeft` and "you've left" email). A date from the student's own report or profile never closes anything: it shows in the waiting list (`awaitingConfirmation`) and closes only when an Administrator confirms (`confirmGraduating`). A lower source can't replace a Workday date. Students on leave or already left are skipped.
- **Wired in:** the hourly `runLicenseSweep` now runs `runGraduationSweep` first. Reminder email is `graduationNoticeMessage` (service notice, not an announcement).
- **Administrator side (built, browser-checked on a scratch institution):** People → Students has a **Graduation date** box and **Save date** per student (source `administrator`, ranks above the student's own dates and below Workday), and a **Graduating: waiting for you** card listing students whose non-Workday date has passed, with **Confirm** (one) and **Confirm all**. Confirming frees the seat, ends the advisor assignment, emails the download link and starts the 30 days; it is logged and refuses anyone not past their date or not in the institution.
- **Not built yet:** nothing sets a date from the student side or Workday (the Workday feed waits on Babson IT; the student profile still holds free text), a distinct "graduated" reason in the assignment history, and the Privacy/Terms paragraphs (approved wording, goes in with the feature).
- **Banner and wording:** the amber banner (`ClosingBanner`) now also shows in the 30 days before a student's graduation date (download link, add a personal email), so "we remind you in the app" is true. Privacy gained "Graduation reminders" and "When you graduate", and Terms gained "Dates from your institution", all word for word as approved (E, F, G). The Workday-read paragraph (draft 1) still waits for Phase 5.
- **Deployed as v196 (2026-12-18)** with migration `0084_graduation`. Backup `app-2026-12-18.db` taken first; live checks passed (health, login, welcome, privacy and terms 200, both new paragraphs present, integrity ok, foreign_key_check 0). Nothing sets a graduation date from Workday yet, so until an Administrator types one, no reminder or closing happens.
- **Grade numbers to the hundredth (2026-12-18, branch `grade-decimals`):** Matt's rule: grade percents, GPA and grade gaps show two decimals everywhere (98.45% was showing 98.5%). Central `formatPercent` (default 2) and new `ceilHundredth`; about 25 files and their tests updated (course pages, charts, share page, emails, notifications, the Advisor and its tools, advisor view, insights). Needed scores round up to the hundredth. Left alone: category weights, credits, raw points, what-if input boxes.
- **Degree report fills the graduation date (2026-12-18, branch `grade-decimals`, not merged):** the degree-report reader now also copies an expected graduation date or term when the report prints one (`expectedGraduation`, null otherwise; never worked out). On a successful read, `setReportedGraduationDate` parses it (`parseGraduationDate`: ISO, "May 16, 2027", "May 2027" = month end, "Spring 2027" = May 31, Summer Aug 31, Fall Dec 31; anything else is not stored) and saves it as source `student_report` for a student at an institution. It starts the reminders, never closes an account, and never replaces an Administrator's or Workday's date. We have not seen a real Babson report print this, so it may stay empty; nothing breaks if it does.
- **Privacy gap to approve (found 2026-12-18):** the live Privacy line on what an institution's administrators see ("name, email, advisor, advising groups, when you joined, and whether you're active or on leave") does not list the **expected graduation date**, which administrators now see on People → Students since v196. Matt approved adding "expected graduation date" on 2026-12-18; added on branch `grade-decimals`, goes live when it is deployed.
- **Deployed as v197 (2026-12-18):** grade numbers to the hundredth, the degree report filling the graduation date, and the Privacy line now listing the expected graduation date for administrators. No migration. Backup `app-2026-12-18.db` taken first; live checks passed (health, login, welcome, privacy and terms 200, the new Privacy wording present, integrity ok, foreign_key_check 0).

## Two-step sign-in for the Owner (branch `owner-mfa`, 2026-12-18)

- **What it is:** an authenticator-app code (RFC 6238, 6 digits, 30 s, no new package) after the password, plus 8 one-time recovery codes (stored only as hashes). The secret is stored encrypted with the same key as other saved secrets. Offered in Settings → You to the site owner only; the engine works for any account.
- **How sign-in changes:** for an account with it on, the password step sets a signed five-minute cookie and sends the person to `/login/verify`; no session exists until the code (or a recovery code) is accepted. Each app code works once; a wrong code counts toward the same sign-in lock (5 tries, 15 minutes) and the per-address limit. The emailed "Can't use your school sign-in?" link and the school (Microsoft) sign-in also stop at the second step for such an account. Turning it off needs the password and a code; on and off are written to the Owner audit log. `npm run admin -- mfa-off <username>` is the lost-phone way back in.
- **Migration:** `0085_mfa` adds four columns to `accounts`; the fresh-database rebuild in `accounts-roles.ts` lists them too (it would otherwise drop them).
- **Checked:** 9 new tests (RFC 6238 vector, drift, replay, recovery codes, key mismatch, signed cookie); full suite 197 files / 1,918 tests; tsc and eslint clean. Browser check on a scratch copy as an owner: set up, wrong code refused, sign-out, password alone gives no session, wrong then right code signs in. The browser check found two bugs, both fixed: `/login/verify` was missing from the signed-out page list (sent back to sign-in), and the page read the clock during prerender (needs `connection()`). No QR picture is drawn: the key is typed or opened as a link.
- **Deployed as v198 (2026-12-21)** with migration `0085_mfa`. Backup `app-2026-12-21.db` taken first; 1,918 tests passed on a clean checkout (one date-dependent Canvas roll-up test was fixed first), webpack build and tsc clean; live checks passed (health, login, welcome, privacy, terms, login/verify 200; four new columns present; integrity ok; foreign_key_check 0). Privacy and Terms not changed: nothing a student sees or is told changes, and only the owner's own account is affected. Say if you want a line about it anyway. **The Owner still has to turn it on** in Settings → You.

## Security packet (2026-12-18, docs only, merged into master)

- Written from the code and settings as live at v197: `docs/org/security/incident-response-plan.md` (draft; severities, first hour, who to tell and when, secret rotation, drill), `security-overview-and-data-map.md` (data flow, who sees what, data inventory, controls with evidence, 14 known gaps) and `vendor-questionnaire-answers.md` (HECVAT-style first answers, honest "Not yet" where true).
- Findings worth acting on, from writing it: no MFA for the Owner or non-SSO accounts (the Owner's is built, see above); sessions last 400 days with no idle timeout; scrypt cost is below the current OWASP guidance; usage and health records are never pruned; off-site backup and uptime monitor still off; no pen test or accessibility statement. `npm audit --omit=dev` shows 0 vulnerabilities today.
- Nothing in the app changed. Privacy and Terms untouched.

## User-journey map (2026-12-21, docs only)

- `docs/user-journeys.html`: one standalone page that draws every page by kind of user (anyone, student, advisor, Administrator, Owner) with arrows for how people move between them. Hover a page to see its arrows; buttons focus on one user. Drawn from `src/app` as of this date; update it when a page or menu item is added, removed or renamed. Nothing in the app changed.
