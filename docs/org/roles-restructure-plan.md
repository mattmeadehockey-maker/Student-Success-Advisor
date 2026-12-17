# Institutions, Administrators, Advisors and Students: restructure plan

Written 2026-12-14 from Matt's answers. Updated later the same day with the answers to questions 1 to 4 in section 16, a
plan for students who lose their school sign-in (7.11), facts from Babson's advising page (2.1), specialty groups (7.12),
the Canvas connection (7.13) and decisions D20 to D34. Status: **decisions and Privacy/Terms wording approved by Matt
on 2026-12-14; nothing is built yet.**
Items marked **(recommended, confirm)** are Claude's suggestions where Matt has not decided yet. Section 16 lists them.

---

## 1. What this changes, in one paragraph

Today every account is secretly a student. An "advisor" is just a student account that appears in a list, and sees
**every** student at its school. No one at a school can run it, so only Matt can. After this change there are four
clearly separate kinds of people, each with its own view:

- a **Student** belongs to exactly one **Institution** and exactly one **Advisor**;
- an **Advisor** belongs to exactly one Institution and has many Students;
- an **Administrator** runs one Institution: seats, advisors, assignments, and the relationship with Matt (an
  Administrator may also advise students);
- the **Owner** (Matt) runs Student Success Advisor: sells licenses, approves Institutions, and supports them.

An Institution buys a license. Its students and advisors use the platform under that license. The relationship is
enforced in the database, not only on the pages, so no screen can show a student to the wrong advisor.

---

## 2. Decisions so far

| # | Question | Decision | Source |
| --- | --- | --- | --- |
| D1 | Individual students (no Institution) | **Frozen.** Existing individual accounts keep working. No new individual sign-ups. Decide their future later. | Matt |
| D2 | How students join | Institution **invite link or code, which leads to school sign-in (SSO)**. Email and password only when the Institution has no SSO yet. | Matt |
| D3 | Student with no advisor yet | Every student really has an advisor already. The **Administrator uploads the assignment list** (Matt thinks it is usually alphabetical and changes every semester; Babson's page says one advisor for a student's whole time there, see 2.1). Until it is uploaded, the student sees "Your advisor will appear here soon". | Matt |
| D4 | One person, several roles | **One role per account, except that an Administrator can also advise.** Students and staff are always separate accounts. | Matt |
| D5 | How an Institution becomes a customer | **Request form, Owner approves, Administrator invited by email. Invoices are handled outside the app for now.** | Matt, 2026-12-14 (colleges buy with contracts and purchase orders, not cards, and the pilot is free) |
| D6 | Seats | **Students only.** Advisors and Administrators are free. At the limit, new students are **blocked** with a calm message, and the Administrator is emailed. | Matt |
| D7 | How advisors join | **School sign-in (SSO) plus Administrator approval.** | Matt |
| D8 | What an advisor sees | The current set (courses, letter and percent, missing work, alerts, last active), **plus degree progress, meeting briefs the student sends, and anything else the student chooses to share.** Never chats, journal, files or syllabi unless the student shares them. | Matt |
| D9 | Number of Administrators | **One primary** (Matt's contact, signs the agreement) **plus optional co-Administrators** with the same powers. | Matt |
| D10 | What an Administrator sees | **Roster and office trends only**: who is enrolled, their advisor, active or inactive, seat use, and anonymous trends (groups under 3 hidden). No individual grades unless they advise that student. | Matt |
| D11 | Advisor changes | **Everything shared moves with the student.** The new advisor sees past briefs, shared items and advisor notes. The old advisor loses all access straight away. | Matt |
| D12 | Owner console | License, seats and dates; usage and health; the agreement gate; **read-only support access**. | Matt |
| D13 | Words | **Institution, Administrator, Advisor, Student.** Matt's role is the **Owner** (so it never clashes with "Administrator"). | Matt (Owner wording recommended) |
| D14 | License ends | **Everyone is notified and gets an export link that works for 30 days.** After 30 days the Institution's accounts and data are deleted. Privacy and Terms must say so plainly. | Matt |
| D15 | What an advisor can do | **View, keep private notes, and send announcements** (to all their students, or privately to one). Nothing else. | Matt |
| D16 | Live data | Only test data is under Babson on the live site, so the restructure can be done freely. | Matt |
| D17 | AI vs. human naming | The AI stays **"Advisor"**. In the student view the person is always **"your academic advisor"**. | Matt, 2026-12-14 |
| D18 | The 30 days after a license ends | Students keep full use; advisors and Administrators are read only. School sign-in may already be gone for some students, so a **personal email** path is needed (7.11). | Matt, 2026-12-14 |
| D19 | Advisor notes in the end-of-license export | They go to the **primary Administrator only**, as the Institution's records. (Still confirm with Babson's counsel under FERPA.) | Matt, 2026-12-14 |
| D20 | Announcements | Recipients are **fixed at send time**. **No read receipts.** **Administrators can also announce to the whole Institution** (or to a specialty group, D25). Students who turned on email notifications **also get an email copy**; in-app always. | Matt, 2026-12-14 |
| D21 | Advisor changed | The student gets an **in-app note and an email**: "Your academic advisor is now Dana Lee." | Matt, 2026-12-14 |
| D22 | Graduation | The graduation date comes from the **expected graduation in the student's Workday academic plan**, not from someone clicking. **From 30 days before:** reminders to add a personal email and download data. **On the graduation date:** the seat is freed and the advisor is cut off. **30 days after:** the account is deleted. | Matt, 2026-12-14 |
| D23 | Individuals while frozen | **Only the Owner** can make an individual invite code (friends, demos, testers). No public sign-up, no classmate links. | Matt, 2026-12-14 |
| D24 | Where assignments come from | **Workday is the source.** The app reads each student's advisor from the Workday connection once it exists. The upload in section 8 is the fallback until then. | Matt, 2026-12-14 |
| D25 | Specialty liaisons | Liaisons **are advisors** (Babson's page lists them among the Student Success Advisors). Students can carry **specialty group labels** (e.g. Posse, Exchange and visiting, Student-athlete), so staff can filter lists and announce to a group (7.12). | Matt, 2026-12-14 |
| D26 | Where students add a personal email | **Settings → Account**, **a prompt in the 30 days before graduation**, and **the license-ending notice**. Not during setup. | Matt, 2026-12-14 |
| D27 | Liaison reach | For group members not assigned to them, a liaison sees **names only** (name, advisor, active or not) and can **announce to the group**. Academic data only for their own assigned students. | Matt, 2026-12-14 |
| D28 | Leave of absence | **Pause, keep the account.** The seat is freed and the advisor cut off, but the account and data stay. Everything resumes when Workday shows the student back. It closes only on withdrawal or transfer. | Matt, 2026-12-14 |
| D29 | Workday assignment changes | Changes that move **fewer than 10 students** apply on their own and are listed on the Overview. Bigger ones wait for the Administrator's Apply. | Matt, 2026-12-14 |
| D30 | Future of individuals | **Decide after the Babson pilot**, with real results. Until then they stay frozen, and graduates' accounts still close after 30 days. | Matt, 2026-12-14 |
| D31 | How Institution students connect Canvas | A **"Connect Canvas" button (OAuth)** using a read-only **Developer Key** that the Institution's Canvas admin creates once. Pasting a token and the calendar feed stay as fallbacks (section 7.13). | Matt, 2026-12-14 |
| D32 | Who enters the Canvas Developer Key | **The Institution's IT, on the private IT setup link**, stored encrypted. The Administrator sees "Canvas: connected". | Matt, 2026-12-14 |
| D33 | Is Canvas required | **Strongly encouraged:** a clear step in setup that can be skipped. Advisors see "Canvas not connected" instead of grades. | Matt, 2026-12-14 |
| D34 | What we read from Canvas | Courses and assignments; the student's own scores and submissions; announcements and modules; the syllabus page; **and syllabus files attached inside modules** (Matt: syllabi are often a module attachment). | Matt, 2026-12-14 |
| D35 | Combined numbers outside an institution | Anonymous, combined numbers may be used publicly (website, pitches) **without asking**: no names, no institution named, no group under 10. (Babson's counsel may ask to restrict this in the data agreement.) | Matt, 2026-12-14 |
| D36 | Reading chats | The Owner **never browses chats**. Only an answer the student sends (a thumbs rating) is seen, without the student's name. Testing uses the demo data. | Matt, 2026-12-14 |
| D37 | AI training | Institution students' questions go **only through the Institution's paid Gemini key** (no product-improvement use by Google). No training on student data, ever. | Matt, 2026-12-14 |
| D39 | Who provides and pays for AI | **The Institution adds its own key and pays for its AI usage.** The license price excludes AI. No site-key or student-key fallback for Institution students (7.14). | Matt, 2026-12-14 |
| D40 | Privacy and Terms wording | **Approved as drafted in section 11**, including the 90-day seat wait list, the owner section and institution-paid AI. Goes live feature by feature. | Matt, 2026-12-14 |
| D38 | Breach notice | **"Promptly"**, with no number in the Privacy notice. The exact deadline goes in each institution's data agreement. | Matt, 2026-12-14 |

### 2.1 What Babson's advising page says (read 2026-12-14)

From https://www.babson.edu/student-advising-and-success/. The office syllabus PDF could not be read here.

- **Every student has one Student Success Advisor**, who is their primary academic advisor **for their whole time at
  Babson**. This fits the "one advisor per student" rule. It suggests assignments change rarely (when an advisor leaves,
  or for rebalancing), **not every semester**. Matt to confirm with the office. The upload in section 8 works for
  either.
- **Students find their advisor in Workday** (the Academics icon). So the assignment already lives in Workday. When the
  read-only Workday connection exists, assignments could be **read from Workday** instead of uploaded. Until then, the
  upload is the way in. Ask Babson IT whether the advisor field can go in the Workday report (`docs/org/babson-it-request.md`).
- **The office:** a Director and an Assistant Director (the likely primary Administrator and co-Administrator) and
  about 9 Student Success Advisors. That is a small team for a few thousand undergraduates, so each advisor's "My
  students" list will run to a few hundred students. The list needs search, sorting by alerts, and paging from day one.
- **Specialty roles:** one advisor each is the liaison for Posse students, for exchange and visiting students, and for
  student-athlete success. These **do not change the one-advisor rule** in v1. A later version could add an optional
  "liaison" who sees the same summary, but that would break rule R3, so it needs Matt's decision first.
- **Booking:** "Schedule an Appointment" goes to https://advising.babson.edu/, which the booking link setting already uses.

---

## 3. Words (use these everywhere: pages, emails, docs, code)

| Word | Means | Replaces |
| --- | --- | --- |
| **Institution** | A college or university that holds a license. | "school" in pages, code, tables and routes |
| **Administrator** | A person who runs one Institution. Exactly one is the **primary Administrator**. | the Owner doing it all in Admin → Schools |
| **Advisor** (staff role) | A real academic advisor at one Institution. | `school_advisors` rows |
| **Student** | A person who uses the student app, covered by one Institution. | unchanged |
| **Individual** | A legacy student with no Institution (frozen, D1). | "individual" (unchanged) |
| **Owner** | Matt: runs the platform, sells licenses, approves Institutions, gives support. | "admin" / `isAdmin` in the UI |
| **License** | The agreement that lets an Institution use the platform: status, seats, dates. | unchanged |
| **Seat** | One joined Student. | unchanged |
| **Assignment** | The link between one Student and their one Advisor for a term. | new |
| **Announcement** | A message from an Advisor to all their Students, or privately to one. | new |
| **Shared item** | Something a Student chose to send to "my advisor": a meeting brief, or a note. | new |
| **Advisor note** | A private note an Advisor keeps about a Student. The Student never sees it. | new |

**Name clash, settled (D17):** the student app's home page and the AI are both called "Advisor". In the student view
the human is always **"your academic advisor"** and the AI stays **"Advisor"**. In the staff views, "Advisor" always
means the person.

---

## 4. The relationship model

```
Owner (Matt)
  └── Institution  (license: status, seats, dates, agreement)
        ├── Administrator ×1 primary, ×0..n co-Administrators   (each may also advise)
        ├── Advisor ×0..n                                       (each belongs to this Institution only)
        │     └── Student ×0..n   via Assignment (one per Student)
        └── Student ×0..seat limit                              (each belongs to this Institution only)
```

### Rules the database enforces (not just the pages)

| Rule | How it is enforced |
| --- | --- |
| R1. A staff account (Advisor or Administrator) has **no student record**. A student account always has one. | `CHECK ((role = 'student') = (student_id IS NOT NULL))` on `accounts` |
| R2. A Student belongs to at most one Institution. | `students.institution_id` (one column). Required by code for every account made after the freeze (individuals stay null). |
| R3. A Student has **at most one** Advisor. | `advisor_assignments.student_id` is the **primary key** |
| R4. A staff account belongs to **exactly one** Institution. | `institution_staff.account_id` is UNIQUE, `institution_id` NOT NULL |
| R5. A Student and their Advisor are always in the **same** Institution. | SQLite trigger on insert and update of `advisor_assignments` that aborts otherwise. Code checks too, so the error is friendly. |
| R6. Only an active Advisor, or an active Administrator who advises, can be assigned. | Same trigger |
| R7. Exactly one primary Administrator per Institution. | Partial unique index on `institution_staff(institution_id) WHERE is_primary = 1` |
| R8. When a Student leaves an Institution, their Assignment goes too. | Trigger on `students.institution_id` change deletes the row (and writes history) |
| R9. The Owner is a flag, not a role. | `accounts.is_owner` (today's `is_admin`, renamed). Matt's account stays a student account with the Owner flag. |

---

## 5. Database changes (exact)

All of this goes in new migrations after `0073_course_completed.sql`. Numbers are a guide.

### 5.1 `0074_institutions_rename`: the words (Phase 1)

- `ALTER TABLE schools RENAME TO institutions;`
- `ALTER TABLE students RENAME COLUMN school_id TO institution_id;` and the same for `invites`, `school_connections`,
  `sso_identities`, `school_setup_links`.
- Rename tables `school_connections` → `institution_connections`, `school_setup_links` → `institution_setup_links`.
  `school_settings` (booking, migration 0067) → `institution_settings`, **keyed by `institution_id`, not by the
  school name**. This also fixes the known gap that library documents, shared syllabi and booking match by the name on a
  student's profile (`src/shared/knowledge/library.ts`, `library-sync.ts`, `school-dates.ts`,
  `src/features/courses/syllabus/shared-setup.ts`, `src/shared/school/booking.ts`): add `institution_id` to those rows
  and look them up by id.
- Check first that the SQLite build on Fly has `legacy_alter_table` off, so foreign keys follow the rename. Test on a
  copy of the live database.

### 5.2 `0076_institution_staff` and the accounts rebuild: separate staff from students (Phase 2, built)

Built as migration `0076_institution_staff` (the staff table) plus `src/shared/db/accounts-roles.ts` (the rebuild, run on start outside the migration transaction). `password_hash` stays NOT NULL; SSO-only staff get a random unusable hash, as SSO students do.

SQLite cannot drop NOT NULL, so `accounts` is rebuilt:

```sql
CREATE TABLE accounts_new (
  id text PRIMARY KEY NOT NULL,
  role text NOT NULL DEFAULT 'student',          -- 'student' | 'staff'
  student_id text UNIQUE REFERENCES students(id) ON DELETE CASCADE,   -- now nullable
  username, email, password_hash, must_change_password, email_verified_at,
  is_owner integer NOT NULL DEFAULT 0,           -- was is_admin
  disabled_at, signup_ref, created_at,
  CHECK ((role = 'student') = (student_id IS NOT NULL))
);
-- copy rows, drop accounts, rename accounts_new to accounts, recreate the lower(username) and lower(email) unique indexes
```

- First check how `src/shared/db` runs migrations. If each one runs inside a transaction, `PRAGMA foreign_keys=OFF`
  is ignored there and the rebuild needs its own runner step. Test against a copy of the live database before the
  deploy, and back up first.
- Add `personal_email` (nullable, unique when set) and `personal_email_verified_at` in the same rebuild, for students
  who lose their school sign-in (7.11). It is used in Phase 8.
- `password_hash` becomes nullable **only** for accounts that use SSO alone (advisors). Decide in the build. The CHECK
  stays.

### 5.3 `institution_staff` (replaces `school_advisors`)

| Column | Type | Notes |
| --- | --- | --- |
| `account_id` | text PK → accounts | one Institution per staff account (R4) |
| `institution_id` | text NOT NULL → institutions | |
| `role` | `'advisor' \| 'administrator'` | |
| `is_primary` | bool, default 0 | Administrators only. Partial unique index (R7). |
| `advises` | bool | always 1 for advisors; Administrators choose |
| `status` | `'pending' \| 'active' \| 'removed'` | pending = signed in with SSO, waiting for approval |
| `title` | text null | e.g. "Associate Dean": shown to students on the advisor card |
| `approved_by_account_id`, `approved_at`, `created_at` | | |

### 5.4 `advisor_assignments` and history

`advisor_assignments`: `student_id` **PK** → students, `advisor_account_id` → accounts, `institution_id`, `term`
(e.g. "Spring 2027"), `source` (`'upload' | 'manual'`), `assigned_by_account_id`, `assigned_at`. Triggers R5, R6, R8.

`advisor_assignment_history`: the same columns plus `ended_at` and `ended_reason` (`'reassigned' | 'left' |
'license_ended'`). It is written by the code that changes an assignment. It answers "who advised this student in Fall
2026?", for the Institution's records.

`pending_assignments`: `institution_id`, `student_email` (lowercase), `advisor_account_id`, `term`, `uploaded_at`.
The uploaded list names students who have not joined yet. When a student joins with that email, the pending row
becomes a real assignment straight away, so the student sees their advisor on day one. Unique on
`(institution_id, student_email)`.

### 5.5 Sharing, notes, announcements

- `shared_items`: `id`, `student_id`, `kind` (`'brief' | 'note' | 'journal_entry'`), `title`, `body` (a copy at the
  time of sharing, so later edits to the journal don't leak), `source_id` null, `shared_at`, `withdrawn_at` null.
  **Visible to whoever is the student's current advisor** (D11). Withdrawn items vanish from the advisor's view.
- `advisor_notes`: `id`, `student_id`, `author_account_id`, `institution_id`, `body`, `created_at`, `updated_at`.
  Keyed by **student**, so they move with the student (D11). They show the author's name. Only the current advisor can
  read them (and the Owner in a logged support view, never the student).
- `announcements`: `id`, `institution_id`, `author_account_id`, `audience` (`'my_students' | 'my_students_in_group'
  | 'one_student' | 'institution' | 'institution_group'`), `group_id` null, `student_id` null, `title` null, `body`
  (at most 1,000 characters), `created_at`, `retracted_at` null. Advisors may use only the `my_students…` and
  `one_student` audiences. Administrators may also use `institution` and `institution_group` (D20).
- `announcement_recipients`: `announcement_id`, `student_id`, `read_at` null, `emailed_at` null. **The list of
  recipients is fixed at send time** (D20), so a student who moves later keeps what they were sent, and a new student
  doesn't see their new advisor's old "all students" messages. `read_at` only clears the student's own unread dot. It is
  **never shown to staff** (no read receipts, D20). An email copy goes to recipients who turned on email notifications
  (through the existing email engine and its kill switch).
- `student_groups`: `id`, `institution_id`, `name` (e.g. "Posse", "Exchange and visiting", "Student-athlete"),
  `liaison_account_id` null (the advisor who is that group's liaison), `source` (`'workday' | 'manual'`). Unique on
  `(institution_id, lower(name))`.
- `student_group_members`: `group_id`, `student_id`, `source`, `added_at`. Primary key `(group_id, student_id)`.
  Members must be students of the same Institution (trigger, like R5).

### 5.6 License, requests and the audit log

Add to `institutions`: `license_starts_at`, `renews_at`, `price_note` (free text; Owner only), `agreement_signed_at`,
`agreement_signed_by` (the Owner's tick), `closing_started_at`, `delete_after`. Change `status` to
`'requested' | 'pilot' | 'licensed' | 'closing' | 'closed'`. `advisor_view_enabled` is removed: the gate is now
`agreement_signed_at IS NOT NULL` (D12).

`institution_requests` replaces the email-only `/pilot` form (`src/shared/pilot/request.ts`), so nothing is lost if an
email fails: `id`, `contact_name`, `contact_email`, `contact_role`, `institution_name`, `email_domain`,
`approx_students`, `message`, `status` (`'new' | 'approved' | 'declined'`), `institution_id` null, `created_at`. The
email to the Owner still goes out as it does today.

`institution_events` (append only): `id`, `institution_id`, `actor_account_id`, `kind` (e.g. `advisor.approved`,
`assignment.uploaded`, `seats.changed`, `license.closing`, `support.viewed`, `admin.added`), `detail_json`,
`created_at`. The Owner sees all of them. Administrators see their own Institution's events, **including every time the
Owner used support access**.

### 5.7 Invites

Keep `invites` for student codes (`institution_id` set). Add `role` (`'student' | 'administrator'`) and `is_primary`.
The Owner's "invite the primary Administrator" link is an invite with `role = 'administrator'`. Advisors never get
invites: they come in through SSO and approval (D7). **Turn off classmate invites** (`invited_by_student_id`) because
they make individuals (D1). The Owner can still make an **individual** invite code (no `institution_id`) for friends,
demos and testers (D23). Owner → People is the only place that makes one.

### 5.8 Removed

`school_advisors` (moved into `institution_staff`), `schools.advisor_view_enabled`, the staff members' student rows
and everything hanging off them (check that each one is empty first: on the live site these are test accounts only,
D16).

---

## 6. Who can do what

| Can… | Student | Advisor | Administrator | Admin who advises | Owner | Owner, support view |
| --- | --- | --- | --- | --- | --- | --- |
| Use the student app (grades, AI Advisor, journal…) | ✓ own | – | – | – | ✓ own (Matt is a student too) | – |
| See own academic advisor's name, title, booking link | ✓ | – | – | – | – | – |
| Send a brief or share a note with "my advisor"; withdraw it | ✓ | – | – | – | – | – |
| See assigned students' summaries, alerts, degree progress | – | ✓ assigned only | – | ✓ assigned only | – | read only, logged |
| See shared items for assigned students | – | ✓ | – | ✓ | – | read only, logged |
| Private advisor notes | – | ✓ assigned | – | ✓ assigned | – | read only, logged |
| Announcements to own students / own students in a group / one student | read | ✓ send | – | ✓ send | – | – |
| Announcements to the whole Institution / a group across the Institution | read | – (liaison: own group, see 7.12) | ✓ send | ✓ send | – | – |
| See students' specialty group labels; filter by them | – | ✓ own students | ✓ roster | ✓ | ✓ | ✓ |
| Manage specialty groups (names, liaison, members) | – | – | ✓ | ✓ | ✓ | – |
| Roster: who's enrolled, their advisor, active, seats | – | – | ✓ | ✓ | ✓ | ✓ |
| Office trends (groups under 3 hidden) | – | – | ✓ | ✓ | ✓ | ✓ |
| Approve or remove advisors | – | – | ✓ | ✓ | ✓ | – |
| Upload assignments, reassign one student | – | – | ✓ | ✓ | ✓ | – |
| Add or remove co-Administrators | – | – | ✓ (primary only) | ✓ (primary only) | ✓ | – |
| Institution settings: SSO, invite codes, booking link, documents | – | – | ✓ | ✓ | ✓ | – |
| See license, seats, dates; ask for more seats | – | – | ✓ (read; "Request seats" button) | ✓ | ✓ edit | – |
| Change seats, price, status, agreement tick; end the license | – | – | – | – | ✓ | – |
| Approve Institution requests | – | – | – | – | ✓ | – |
| Read chats, journal, files, syllabi of any student | own only | **never** | **never** | **never** | **never** | **never** |

### Guards (one per role, used by every page **and** every server action)

Located in `src/shared/auth/`:

- `requireStudent()`: a signed-in student account. Today's `getCurrentStudent()` becomes this. Staff accounts get a 404.
- `requireStaff()`: an active `institution_staff` row whose license is not `closed`.
- `requireAdvisorOf(studentId)`: staff who advise **and** are that student's current assignee. **This is the only way
  to read one student's data from a staff page.** It replaces `advisorSchoolFor` in `src/shared/school/advisor.ts`.
- `requireAdministrator(institutionId)`: an active Administrator of that Institution, or the Owner. The hook already
  exists as `requireSchoolAdmin` in `src/shared/auth/school-admin.ts`. Today it only lets the Owner in.
- `requireOwner()`: today's `requireAdmin()`.
- `supportSession()`: the Owner's read-only "view as" mode. Every write action refuses while it is on, and every page
  view writes `support.viewed`.

Data functions take the account and scope by it: `studentsAdvisedBy(db, accountId)`, `rosterOf(db, institutionId)`,
`officeTrends(db, institutionId)` (keeps the "groups under 3 hidden" rule from `advisor.ts`). No staff page queries
`students` without going through one of these.

---

## 7. Journeys

Every screen follows the house style: one clear job per page, short plain sentences, calm empty states, no jargon, the
current Canvas-style theme, mobile-friendly, scrolling allowed with fixed heights for charts and grids.

### 7.1 An Institution signs up

1. **Public "For institutions" page** (`src/app/(public)/org-landing.tsx`, the Babson page `(public)/babson`). The
   button reads **"Request access"** and goes to `/institutions/request` (which replaces `/pilot`).
2. **Request form**, one screen: your name, your role, work email, institution name, about how many students, a
   message. Saved to `institution_requests`, emailed to the Owner, then a thank-you screen: "We'll reply within two
   business days."
3. **Owner → Requests**: the Owner sees the request, presses **Approve** (this makes the Institution with status
   `pilot`, fills in the email domain, sets seats and dates) or **Decline** (with an optional note).
4. Approving offers **"Invite the primary Administrator"**: it emails the contact a 14-day link. The Owner can change
   the address first.
5. **The Administrator opens the link** → signs in with SSO if the Institution has it, otherwise creates an email and
   password account and confirms the email → accepts the Institution terms (a short screen) → lands on the
   **Administrator Overview** with a setup checklist.
6. **Agreement gate:** advisors can be approved and students can join and be assigned before the agreement is signed,
   but **no staff view shows any student data** until the Owner ticks "Data agreement signed" (today's switch, D12). The
   checklist shows this step as "Waiting on Student Success Advisor".

### 7.2 Administrator first run: the setup checklist

Shown on the Overview until everything is done. It grows out of `setupSteps()` in `src/shared/school/capacity.ts`.

1. Connect school sign-in (SSO). Use the private IT link, which already exists (`/school-setup/[token]`).
2. Add co-Administrators (optional).
3. Share the advisor sign-up link `/join/[institution]/advisor` with your advisors. Approve them as they come in.
4. Upload this term's advisor assignments.
5. Share the student invite link or code.
6. **Add your AI key** (a paid Gemini key; required before the AI Advisor works for your students, 7.14).
7. Set the booking link (Advisor Link) and upload Institution documents (the Library).
8. Data agreement signed (the Owner's step).

### 7.3 An advisor joins

1. The advisor opens `/join/[institution]/advisor` (from the Administrator, or "I'm an advisor" on the Institution's
   join page).
2. **School sign-in (SSO).** If the Institution has no SSO yet: email and password with an address **on the
   Institution's email domain**, plus email confirmation.
3. **Pending screen:** "Thanks, Dana. An administrator at Babson College will approve your account. We'll email you."
   Nothing else is reachable.
4. The Administrator sees **People → Waiting for approval** and presses **Approve** or **Decline**. Approve emails the
   advisor.
5. The advisor lands on **My students**: empty until assignments are uploaded, with the message "Your students will
   appear once your administrator uploads this term's assignments."

### 7.4 A student joins

1. The student opens the Institution's invite link `/join/[institution]?code=…`, or types the code at `/join`.
2. **School sign-in (SSO)** (D2). If the Institution has no SSO yet: email and password, then email confirmation, as
   today.
3. **Seat check.** If the Institution is full, the student sees: "Babson College has used all its seats. We've let
   your advising office know. You'll get an email when you can join." They are **not** made an individual. The
   Administrator and the Owner get an email (one per day at most). The student's email is stored so they can be told.
4. The account is made under the Institution. If the email is in `pending_assignments`, the assignment is made at once.
5. The 5-step setup runs **unchanged** (memory: new-user-setup).
6. The **Advisor home** shows a quiet **"Your academic advisor"** card: name, title, "Book a meeting" (the
   Institution's booking link), or "Your advisor will appear here soon" (D3).

### 7.5 A student's everyday view: what's new

- **"Your academic advisor" card** on the Advisor home and in Settings → Privacy.
- **Announcements:** a calm stack at the top of the Advisor home (newest first, a dismiss ✕, a "See all" link to a
  plain list). They also arrive in Notifications. Email only if the student turns it on (an earlier decision: nudges
  are always in-app, and email or SMS only by opt-in).
- **"Send to my academic advisor"** on the meeting brief (today it can only be copied, in
  `src/features/chat/lib/brief.ts`), and **"Share with my advisor"** on a Journal entry. Both show a one-line preview of
  exactly what will be sent.
- **Settings → Privacy → "What your advisor can see"**: the fixed list (D8) plus **every item you shared, each with a
  Withdraw button.**

### 7.6 The advisor view (rebuilt from `src/app/(app)/advisor/page.tsx`)

The menu is **My students · Announcements · Settings** (plus Institution pages if they are also an Administrator).

- **My students:** one list, **assigned students only**. Students with alerts come first, then by last name. Each row
  shows the name, a small alert chip, courses with letter and percent, missing count and last active. There is a search
  box. This term's assignment shows at the top ("Spring 2027 · 42 students").
- **Student page** `/advising/students/[id]`, in four quiet sections:
  1. **Now**: courses, grades, missing work, alerts.
  2. **Degree progress**: requirements done and remaining, and the student's drafted plan (read only), from the Degree
     tab data (migrations 0065 and 0066).
  3. **Shared with you**: briefs and notes, newest first, each dated. "Shared by Sam on 3 Feb".
  4. **Your notes**: private notes in a simple editor, with author and date. "Only advisors assigned to Sam can see
     these. Sam can't." There is also a "Send Sam a private announcement" button.
- **Announcements:** a composer (To: **All my students (42)**, **My students in a group** (e.g. "Student-athletes (7)"),
  or **One student…**; an optional title; a message of up to 1,000 characters; a preview that says how many students
  it reaches and that those with email on also get a copy; then Send) and the list of what was sent (with Retract).
  No read receipts (D20).
- **Group filter:** on My students, small chips for the specialty groups (D25) filter the list.
- What advisors **lose**: today's whole-school list and office view. Office trends move to the Administrator (D10).

### 7.7 The Administrator console `/institution`

The menu is **Overview · People · Assignments · Announcements · Trends · Settings** (plus My students if they advise).
People has a fourth tab, **Groups** (7.12), and a **Graduating** filter (7.11). Announcements here can go to the whole
Institution or to one group across it (D20).

- **Overview:** seats used / limit (a bar), license status and renewal date, a "Request more seats" button (emails the
  Owner, logged), the setup checklist, and the last 10 events.
- **People**, with three tabs:
  - **Students:** name, email, advisor (or "Not assigned"), joined, last active, status. Filters: Not assigned,
    Inactive 14+ days. Actions: reassign one student, remove from the Institution (frees a seat; the student gets an
    export link, as in 7.10).
  - **Advisors:** waiting for approval (Approve, Decline), active (name, title, number of students), removed. Removing
    an advisor who has students asks where to move them first.
  - **Administrators:** primary and co-Administrators. The primary invites and removes co-Administrators. Only the
    Owner can transfer the primary role.
- **Assignments** (section 8).
- **Trends:** today's office view, for the whole Institution: common alerts, courses where grades fell, and active
  students per week. Groups under 3 are hidden. No student names.
- **Settings:** school sign-in (SSO), invite link and code (show, copy, make a new one), booking link, Institution
  documents (Library), AI key, monthly limit and AI usage (7.14), Canvas and Workday connections (moved from Admin → Schools → [id] →
  connections, documents, booking and license, which stays Owner-only).

### 7.8 The Owner console `/owner` (today's `/admin`)

- **Institutions:** every Institution with status, seats used / limit, renewal date and active students in the last 7
  days. Sorted by "needs attention" (full, renewing in under 30 days, closing, unsigned agreement).
- **Institution page:** license (status, seats, dates, price note, **agreement tick**, **End license**), usage and
  health (active students and advisors, chats per week, AI usage this month on the Institution's own key (health only, not Matt's cost; 7.14), errors from Admin →
  Feedback), events, and **"View as Administrator (read only)"**.
- **Requests:** the inbox from 7.1.
- Everything else under today's Admin stays as it is (People, Email, Feedback, Costs, Library, Site, Scoreboard).
- **Support view:** a coloured bar across the top ("Viewing Babson College as support · read only · Exit"). All
  writes are refused. Each page view is logged, and the Administrator can see it.

### 7.9 Changing assignments (each term, or whenever the office rebalances)

Babson's page says advisors are for a student's whole time there (2.1), so this may happen rarely. The same flow
works either way.

1. The Administrator opens Assignments → **"Update assignments"** (with an optional term label, e.g. "Spring 2027").
2. They upload the new list (section 8) and see a preview: **"38 stay with the same advisor · 6 move · 3 new ·
   2 students not in the list."**
3. **Apply.** Moves take effect at once (D11): the new advisor sees everything shared and all the notes, and the old one
   loses access. History is written.
4. Students who moved get an in-app note **and an email** (D21): "Your academic advisor is now Dana Lee." The email
   goes through the email engine and is a service notice, so it is sent even if marketing-style emails are off.

When assignments come from **Workday** (D24), the same preview runs after each Workday refresh that changes
assignments. Changes that move fewer than 10 students (D29) apply on their own and are listed on the Overview. Larger ones wait
for the Administrator to press Apply, so a bad Workday export can't move half the Institution at once.

### 7.10 A license ends (D14)

| Day | What happens |
| --- | --- |
| 0 | The Owner presses **End license** (with a typed confirmation). Status becomes `closing`. **Everyone** at the Institution (students, advisors, Administrators) gets an email and an in-app banner: "Babson College's license ends on 13 Jan. Download your data before then." Each person gets a **personal export link that works for 30 days**. |
| 0–30 | Students can still use the app normally, so they can export at their own pace (D18). Advisors and Administrators are **read only**: no new announcements, notes, assignments or approvals. The Institution's school sign-in keeps working for the 30 days. Anyone whose school account is already gone uses their personal email (7.11). |
| 7, 21, 28 | A reminder email and banner to anyone who hasn't downloaded yet. |
| 30 | The status becomes `closed`. **All the Institution's accounts and their data are deleted** (student data, advisor notes, shared items, announcements, assignments, connections, SSO identities, documents). The `institutions` row, license dates and the event log are kept as a business record, with no personal data. |

**What each export holds:**

- Student: today's export (`src/shared/data/export`) plus their announcements and shared items.
- Advisor: their own account details and the announcements they sent.
- Primary Administrator: the Institution's records: the roster, assignment history, **all advisor notes**, and
  announcements. Advisor notes are the Institution's records about its students, so they go to the Institution, not to
  each advisor (D19; still check this with Babson's counsel under FERPA).

The deletion is a scheduled job, and it is idempotent. It refuses to run if `delete_after` is in the future. It logs
counts, not content. **Back up first** (Fly volume backups), because a deletion cannot be undone.

### 7.11 Students who lose their school sign-in (graduate, leave, or the license ends)

**The problem (Matt, 2026-12-14):** students sign in with their school account (SSO). When they graduate or leave, the
school usually **deletes that account, and often the school mailbox too**. Then the student can't sign in, and an
export link sent to their school email never arrives. This applies to the 30-day window after a license ends, and
also to any student who leaves while the license carries on.

**The fix: every student account can hold a personal email, and a personal email can always get the student to their
own data.**

1. **Personal email field.** `accounts.personal_email` (nullable, lowercase, unique when set) plus
   `personal_email_verified_at`. It is used **only** for getting back into the account and for export and closing
   notices, never for marketing or nudges.
2. **Where students add it**, without adding a step to the 5-step setup:
   - Settings → Account: "Personal email: so you can still reach your data after you leave [Institution]." A
     confirmation link is sent to it.
   - **A gentle prompt in the 30 days before graduation** (D22, D26) on the Advisor home, dismissible, shown again
     once a week until it's done or the date passes.
   - In the license-ending banner and email (7.10): "Add a personal email so you can download your data after your
     school account closes."
   - On the "you've left" notice (below).
   - **Not** during the 5-step setup (D26).
3. **Signing in without school sign-in.** A new **"Can't use your school sign-in?"** link on the sign-in and join pages
   asks for the personal email and sends a **one-time sign-in link** (15 minutes, single use, the same token system as
   password reset: `email_tokens`, new purpose `personal_signin`). It only works for a **verified** personal email.
   Signing in this way gives full use while the account is active, and the export page while it is closing.
4. **Export links go to both addresses**: school email and personal email (if verified).
5. **Graduation (D22): driven by Workday, not by a click.**
   - **Source:** the expected graduation date in the student's **Workday academic plan**. It is stored as
     `students.graduation_date` with `graduation_date_source` (`'workday' | 'student_report' | 'profile'`).
   - **Day −30 to day 0:** a reminder banner and one email (to both addresses): "You graduate on 16 May. Add a
     personal email and download your data. Your account closes 30 days after graduation."
   - **Graduation day:** the seat is freed, the advisor assignment ends (history written, reason `graduated`), and
     staff stop seeing the student. The student keeps using the app for the 30 days and gets the "you've left"
     notice: "Congratulations. Download your data by 15 Jun."
   - **Day +30:** the account and its data are deleted, the same as 7.10.
   - **Safety rule:** an account is closed **automatically only when the date comes from the official Workday
     connection.** Until that connection exists, the date can come from the student's uploaded Academic Progress
     report (Degree tab) or their profile. Those dates still drive the reminders, but **closing waits for the
     Administrator to confirm** a monthly "Graduating" list (People → Students → Graduating → Confirm, with a count).
     A wrong or self-typed date must never delete anyone's account.
   - If Workday moves the date (an extra term, say), everything moves with it. A reminder already sent is followed by a
     short "Your graduation date changed" note.
6. **Leaving early** (withdrawal, transfer, leave of absence): Workday does not give us this yet, so the Administrator
   marks the student **"Left"** on People → Students. This has the same effect as graduation day (seat freed, advisor
   cut off, 30 days, deletion). The notice says: "You've left Babson College on Student Success Advisor. Download your
   data by 13 Jan."
7. **Leave of absence (D28): pause, don't close.** The status comes from Workday when the report carries it, or the
   Administrator marks **"On leave"** until then. The seat is freed, the assignment ends (history reason `leave`), and
   staff stop seeing the student. The account and all its data are kept. The student can still sign in, see and download
   their own data, but the AI Advisor and Canvas sync pause, because they run on the Institution's seat and AI key. When
   Workday shows them back (or the Administrator presses **"Returned"**), they take a seat again and their advisor
   comes back from Workday. If no seat is free, the Administrator is told and the student sees the calm "no seats" note.
   A leave that turns into a withdrawal follows item 6.
8. **Staff who leave:** the Administrator removes them (7.7). Advisors have no personal data of their own to export
   beyond their account and sent announcements, so they get no personal-email path. Their notes stay with the students
   (D11).
9. **No personal email and no school account:** the student emails support. The Owner can resend the export link to a
   new address **only after checking identity** (for example, a message from the address on file at the Institution, or
   the Administrator confirming). This is a manual, logged step (`institution_events: export.resent`).

**Open (see 16):** once the future of individual students is decided (D1), a graduate with a personal email
could keep their account as an individual instead of losing it. For now they export, then the account is deleted.

### 7.12 Specialty groups and liaisons (D25)

Babson's liaisons (Posse, exchange and visiting students, student-athlete success) are Student Success Advisors
themselves (2.1). So they stay ordinary advisors, with their own assigned students, and the specialty becomes a
**label on students**.

- **Groups:** the Administrator manages them on People → Groups: a name, an optional liaison (one of the
  Institution's advisors), and members. Members come from **Workday** when the report carries the field (cohort, athlete
  status, visiting status), or are **uploaded or added by hand** until then.
- **Assigned advisor:** sees the group chips on their own students, filters My students by group, and announces to
  "My students in a group".
- **Administrator:** filters the roster by group, sees group counts in Trends (the "groups under 3 hidden" rule
  applies), and announces to a whole group across the Institution.
- **Liaison:** gets a **Group page** listing the group's **names only** (name, advisor, active or not), and can
  **announce to the whole group**. They see grades, degree progress, notes and shared items **only for students
  assigned to them**. This keeps "one advisor per student" (R3) and the advisor-only data rule intact (D27).
- **Students:** see their own group labels in Settings → Privacy ("Your advising office has you in: Student-athlete"),
  so a label is never hidden from the person it describes. They can't edit them.

### 7.13 Connecting Canvas (D31 to D34)

**Today:** each student pastes a personal Canvas access token, a calendar feed link, or both (Settings → School site,
stored encrypted in `student_integrations`). An Institution can only pre-fill its Canvas address
(`saveCanvasSettings` in `src/shared/school/connection-settings.ts`). The sync reads `/api/v1/courses` with total
scores and `/api/v1/courses/:id/assignment_groups` with each assignment's submission (`src/features/data/canvas/client.ts`).
Many schools stop students from making tokens, and copying one is the hardest step of setup.

**After: a "Connect Canvas" button.** The student signs in to Canvas, approves read-only access, and is sent back. This
is Canvas's standard OAuth2 flow with a Developer Key that belongs to the Institution.

#### What the Institution's Canvas admin does, once

On the private IT setup link (`/school-setup/[token]`, which becomes `/institution-setup/[token]`), the Canvas card
shows exactly what to do, with copy buttons:

1. In Canvas: **Admin → Developer Keys → + Developer Key → API Key**.
2. **Redirect URI:** `https://studentsuccessadvisor.com/canvas/oauth/callback` (copy button).
3. **Enforce scopes: on.** Tick only the read-only scopes in the list below (copy button for the list).
4. Save, then switch the key **On**.
5. Paste the **Canvas address**, **Client ID** and **Client secret** here and press **Test**.

The values are stored in `institution_connections` (kind `canvas`): the address and client ID in `config_json`, and
the client secret encrypted in `secret_enc` (the same secret key as student tokens, `src/shared/secrets`). **Test**
checks that the address answers and that the client ID is a real key. The Administrator's checklist then shows
"Canvas: connected". An Administrator or the Owner can see the status but never the secret.

**Read-only scopes to ask for (D34).** Check the exact names in Canvas's scope picker when testing. This list is what
the features need:

| Need | Canvas API (GET only) |
| --- | --- |
| Who the student is | `/api/v1/users/self`, `/api/v1/users/self/profile` |
| Courses, terms, total scores | `/api/v1/courses`, `/api/v1/courses/:course_id` (with `include[]=syllabus_body`) |
| Assignments and their own submissions | `/api/v1/courses/:course_id/assignment_groups`, `/api/v1/courses/:course_id/assignments`, `/api/v1/courses/:course_id/students/submissions` (own only) |
| Course announcements | `/api/v1/announcements` |
| Modules and their items | `/api/v1/courses/:course_id/modules`, `/api/v1/courses/:course_id/modules/:module_id/items` |
| Pages (syllabus and front pages, module pages) | `/api/v1/courses/:course_id/pages`, `/api/v1/courses/:course_id/pages/:url_or_id`, `/api/v1/courses/:course_id/front_page` |
| Syllabus files (also inside modules) | `/api/v1/courses/:course_id/files`, `/api/v1/files/:id` |
| Calendar (due dates outside assignments) | `/api/v1/calendar_events` |

No write scopes, ever (the platform advises only). Canvas only returns what the student can already see, so the key
can never read another student's grades.

#### What the student does

1. **In setup** (the step that asks about their course site today, D33): for students of an Institution with a
   connected key, the step shows one button: **"Connect Canvas"**, with the line "Read-only. We see your courses,
   assignments, your own scores, announcements and course files. You can disconnect anytime." Below it, in small text:
   **"Skip for now"**. It does not show the token instructions.
2. The button goes to `/canvas/connect`. That makes a one-time `state` (tied to the session, valid 10 minutes,
   stored hashed) and sends the student to `{canvas}/login/oauth2/auth?client_id=…&response_type=code&redirect_uri=…&state=…&scope=…`.
3. **Callback** `/canvas/oauth/callback`: check `state`, swap the code at `{canvas}/login/oauth2/token` for an access
   token (it lasts about an hour) and a **refresh token**, and read `/api/v1/users/self`. Store everything encrypted
   in `student_integrations` (new columns: `canvas_auth` (`'oauth' | 'token' | 'feed'`), `canvas_refresh_token_enc`,
   `canvas_access_token_enc`, `canvas_access_expires_at`, `canvas_user_id`, `canvas_connected_at`). Then run the
   first sync straight away and come back to setup with "Connected. Found 5 courses."
4. **Refresh:** before each sync, an access token with under 5 minutes left is refreshed. If refreshing fails (the key
   was switched off, or the student revoked access in Canvas), the status becomes **"Canvas needs reconnecting"**: one
   calm line on the Advisor home and in Settings, with the button again. The advisor sees "Canvas not connected"
   (D33).
5. **Disconnect** (Settings → School site): revoke the token in Canvas (`DELETE /login/oauth2/token`), then delete the
   stored tokens. Synced courses and grades stay unless the student deletes them, the same as today.
6. **Skipped:** a quiet "Connect Canvas" chip stays in "Finish setup" until they connect or dismiss it. Students
   without Canvas still add courses with a syllabus and enter grades by hand.

**Fallbacks:** the pasted token and the calendar feed stay. They are behind "Other ways to connect" for Institution
students, and they are the main path for individuals and for Institutions without a key.

#### What gets read, and where it goes

- **Courses, assignments, scores, submissions** (missing and late flags): the existing sync (`sync.ts`, `reconcile.ts`)
  with an OAuth token instead of a pasted one. This feeds the Gradebook, the calendar, alerts, and the advisor summary.
  It is the only Canvas data advisors ever see, and only as the summary in 7.6.
- **Announcements, modules and pages:** saved per student and per course in the AI Advisor's search store (the
  Library/RAG pipeline), and refreshed with each sync, so the AI can answer "What did the professor say about the
  midterm?". **Never shown to advisors or Administrators.**
- **Finding the syllabus (D34),** in this order, stopping at the first hit:
  1. The course **Syllabus page** (`syllabus_body`), if it has real content (not empty and not only a link).
  2. A **file inside a module** whose name or module item title contains "syllabus" (for example, "Module 0: Start
     here → CHEM201_Syllabus_Spring27.pdf"). **This is the common case Matt flagged.**
  3. A **module page** or **course page** titled "Syllabus".
  4. A file in the course **Files** area named like "syllabus".
  5. A link to a PDF or DOCX on the Syllabus page, followed only if it points at the same Canvas site.

  Whatever is found goes through the **existing syllabus reader** (the syllabus is the source of truth for categories,
  weights and drops; Canvas supplies scores and dates). **The student confirms first:** "We found
  'CHEM201_Syllabus_Spring27.pdf' in Module 0. Use it for CHEM 201?" with Use, Choose another, and Skip. If nothing is
  found: "No syllabus found in Canvas for CHEM 201. Upload it here." Files are read for the student only, and stored
  like an uploaded syllabus. A locked or unpublished module simply isn't visible to the key.

#### Checks

- Unit tests with a fake Canvas server: the authorize URL and state, the callback's state mismatch and expiry, the
  token swap, refresh before expiry, refresh failure leading to "needs reconnecting", revoke on disconnect, and the
  syllabus finder order (one fake course for each of the 5 places, plus "none found").
- **Real test:** Babson's Canvas **test or beta instance** (Canvas sites have `*.test.instructure.com` and
  `*.beta.instructure.com` copies) with a key from Babson IT. Never test with a real student's account.
- Add the Developer Key request (redirect URI and scope list) to `docs/org/babson-it-request.md`.

### 7.14 AI access: the Institution brings its own key and pays for it (D39)

Matt, 2026-12-14: the Institution adds its own AI key and pays for AI usage. AI cost is not the value this platform
sells, so the license price never includes it, and the site's own key is never used for an Institution's people.

**Today** (`src/shared/school/school-ai.ts`): a student's AI requests use their own key first, then the school's key
(within a monthly allowance, default 300 requests), then the site's own key. When the allowance runs out, students are
told to add their own free Google key.

**After, for anyone covered by an Institution:**

- **One key: the Institution's.** Every AI call for its students goes through it: Advisor answers, the search
  rewrite and rerank steps, syllabus and Academic Progress PDF reading, degree-plan drafts, and meeting briefs.
  There is **no fallback to the site's key and no student-owned key.** The "add your own key" option is hidden for
  Institution students, which also removes the free-tier training risk (D37).
- **Who adds it:** the Institution's IT on the private setup link (an "AI" card next to SSO, Canvas and Workday), or an
  Administrator in Settings → AI. It is stored encrypted in `institution_connections` (kind `gemini`) and shown only as
  "Gemini key: connected · last checked 2 min ago". Nobody can read it back.
- **Paid plan:** saving needs the tick "This key is on a paid Google plan (billing turned on)". The data agreement
  makes the Institution responsible for that. **Test** sends one tiny request to check that the key works.
- **Setup checklist:** "Add your AI key" is a required step. Students can join and use grades, Canvas and the calendar
  before it's done. The AI Advisor shows one calm line instead: "Your advising office is still setting up the Advisor.
  It'll be ready soon."
- **Monthly allowance per student:** the Administrator sets it in Settings → AI (the default stays 300 requests) because
  the Institution pays. A student who reaches it sees: "You've reached this month's Advisor limit from Babson College.
  It resets on 1 Feb." There's no "add your own key" line. The Administrator gets one email a month listing how many
  students hit the limit.
- **Usage for the Administrator** (Overview and Settings → AI): requests this month, the number of students using
  the AI, an estimated cost (requests × an approximate price per request, labelled as an estimate; the real bill is in
  their Google account), and a 6-month trend.
- **Key fails** (revoked, billing off, quota reached at Google): calls stop at once, students see "The Advisor is
  paused for Babson College right now. Your advising office has been told." The Administrator gets an email, and the
  checklist turns red. The Owner sees it in the Institution's health. Nothing falls back to the site's key.
- **Owner console:** AI usage per Institution is shown for health only (Admin → Costs no longer counts it as Matt's
  cost).
- **Individuals (frozen, D1)** keep today's behaviour: their own key, then the site's key.
- **Staff** (advisors, Administrators) use no AI in v1, so they need no key.

---

## 8. Assignments: from Workday, with an upload as the fallback

**Workday first (D24).** The read-only Workday report (`src/shared/school/connectors/workday.ts`, not yet connected
to a real tenant) gains these fields per student: **advisor** (name and email, or Workday worker ID), **expected
graduation date** (D22), and **specialty group fields** (cohort such as Posse, athlete status, visiting or exchange
status; D25). Add them to the Babson IT request (`docs/org/babson-it-request.md`). Advisors are matched to approved
advisor accounts by email. An advisor named in Workday who hasn't joined yet shows as "Waiting for Dana Lee to join",
and their students show "Your advisor will appear here soon".

> **Reminder for Matt:** before Phase 5, please send (1) a sample of the advisor list or rule (names can be fake), for
> the fallback, and (2) Babson IT's answer on whether the Workday report can include advisor, expected graduation and
> the specialty fields.

**The fallback until Workday is connected:** two ways in, on one page:

1. **A CSV list**: columns `student_email, advisor_email` (with an optional `term`). It matches on lowercase email.
   Advisor emails must be approved advisors of this Institution, or the row is flagged.
2. **An alphabetical rule**: a small table, "Last name from **A** to **F** → Dana Lee", and so on. The preview shows
   gaps and overlaps in red ("No advisor for last names starting with Q").

**Preview before anything changes:** counts (same, moved, new, not in the list, unknown advisor, student not joined
yet), with a row list under each count. Students who haven't joined yet become `pending_assignments`. **Apply** is one
transaction. **Undo last upload** is available for 24 hours, using the history rows.

Single changes: People → Students → **Reassign** (choose an advisor; the reason is optional).

---

## 9. Navigation and routes, per role

| Role | Menu | Route group |
| --- | --- | --- |
| Student | Advisor (AI), Gradebook, Calendar, Journal, Settings: **unchanged** | `src/app/(app)` (today's) |
| Advisor | My students, Announcements, Settings | new `src/app/(staff)/advising/…` |
| Administrator | Overview, People, Assignments, Trends, Settings (+ My students, Announcements if they advise) | new `src/app/(staff)/institution/…` |
| Owner | The student menu + Owner | `src/app/(app)/admin` → `/owner` (`/admin` redirects) |

- Staff get **their own layout**. Today every page under `(app)` calls `getCurrentStudent()`, which is why advisors
  needed student rows. The `(staff)` layout never touches student data. `isOfficeOnlySession()` and the "advisor-only
  short menu" in `src/app/(app)/layout.tsx` go away.
- Signing in sends people by role: student → `/`, staff pending → `/advising/pending`, Advisor → `/advising`,
  Administrator → `/institution`.
- Join routes: `/join/[institution]` (students), `/join/[institution]/advisor` (advisors),
  `/join/administrator?token=…` (the primary or a co-Administrator).
- `/signup` with no code: it shows "Student Success Advisor is offered through your institution. Ask your advising
  office for your invite link." (D1). Set `ALLOW_SIGNUPS` to invite-only on Fly. Owner-made individual codes still
  work (D23).

---

## 10. Drastic changes (what goes away or changes shape)

1. **Advisors stop being students.** Their student rows are deleted. They have no Gradebook, Journal or AI chat.
2. **The whole-school advisor list goes away.** Advisors see only their assigned students.
3. **Admin → Schools moves** to the Administrator console. The Owner keeps license and Institution-level controls only.
4. **"Advisor view on/off" becomes the agreement tick** (one gate, signed or not).
5. **Open sign-up and classmate invites close** (D1). Individuals stay, frozen.
6. **"School" becomes "Institution"** in every page, email, route, table and file name (`src/shared/school/` →
   `src/shared/institution/`).
7. **Library, shared syllabi and booking** are keyed by Institution id instead of the school name typed on a profile.
8. **`/pilot` becomes `/institutions/request`**, stored, not only emailed.
9. **Ending a license deletes after 30 days** instead of turning students into individuals. Today's Privacy page
   promises the opposite, so it **must** change (section 11).

---

## 11. Privacy and Terms: draft wording for Matt to approve

**Approved by Matt on 2026-12-14** (D40), as written below. AGENTS.md rule 2 is met for this wording. **The live pages
are not changed yet:** each paragraph goes live in the same deploy as the feature it describes, never earlier, so the
pages never promise something the site doesn't do yet (Phase 9 at the latest). Any later change to this wording needs
Matt's approval again.

Revised 2026-12-14 after comparing them
with the live pages: the Microsoft sign-in details and the exact alert list are kept, and backups, leave of absence,
the seat wait list, staff accounts, and the Terms line that promised "you keep your account" are covered.

### Privacy: replaces the section "If your school covers your account" in `src/app/privacy/page.tsx`

**If your institution provides your account**

> You're covered by an institution only if you joined with its invite link or its school sign-in.
>
> **Your academic advisor.** Your institution assigns you one academic advisor, usually from its own records. Once
> your institution's data agreement with us is in place, your advisor can see: your name; your courses with current
> letter grade and percent; how many assignments are missing; a few alerts; how recently you used the app; and your
> degree progress and draft degree plan. The alerts are a course below your own goal, 3 or more missing assignments, a
> course that fell 5 or more points, and having stopped using the app. Your advisor also sees anything you choose to
> send them, such as a meeting brief or a journal entry, until you withdraw it.
>
> **What staff can never see:** your chats with the AI Advisor, your journal, your notes, your files, your syllabi, or
> your Canvas announcements, pages and files, unless you send one of them to your advisor yourself.
>
> **Advisor notes.** Your advisor may keep private notes about your advising. You can't see them. If your institution
> assigns you a new advisor, the new advisor sees what you shared and these notes, and your previous advisor loses
> access.
>
> **Your institution's administrators** see your name, email, advisor, advising groups, expected graduation date, when
> you joined, and whether you're active or on leave. They see grade trends only as totals for groups of three or more
> students, never yours alone, unless they are also your advisor.
>
> **Announcements.** Your advisor can send messages to you, or to all the students they advise. Your institution's
> administrators can send messages to every student, or to a group you're in. They appear in the app, and by email only
> if you turn that on. Nobody can see whether you've read them.
>
> **Groups.** Your institution may place you in advising groups (for example, student-athletes or exchange students),
> usually from its own records. You can see your groups in Settings → Privacy. Your advisor and administrators use them
> to sort lists and send messages. A group's liaison sees only your name, your advisor and whether you're active,
> unless they are your own advisor.
>
> **Canvas.** If you press "Connect Canvas", you approve read-only access in Canvas itself. We read your courses,
> assignments, your own scores and submissions, course announcements, modules, pages, and course files you can
> already see (to find your syllabus). We never change anything in Canvas. Your advisor sees only the summary above.
> You can disconnect in Settings, and you can also remove our access in Canvas. Your institution's Canvas key lets you
> connect. It does not let your institution, or us, read other students' Canvas data through you.
>
> **Information from your institution's records.** When your institution connects its student records (Workday), we
> receive, read only: who your advisor is, your expected graduation date, whether you're enrolled, on leave or
> withdrawn, and your advising groups. We use them only for what this page describes.
>
> **Microsoft school sign-in.** If your institution uses it, we receive your name, your email and an ID for you in the
> institution's directory (we ask for sign-in, profile and email only). We store them to make or link your account. We
> never store a Microsoft password.
>
> **Support.** To help your institution, Student Success Advisor's owner can view your institution's pages, read only.
> Every view is recorded, and your institution can see the record.
>
> **If your institution has no seats left** when you try to join, we keep your email only to tell you when you can
> join. We delete it when you join, or after 90 days.
>
> **On a leave of absence,** your account and data are kept. Your advisor stops seeing your information, and the AI
> Advisor and Canvas updates pause until your institution's records show you're back.
>
> **When you graduate or leave.** We use the expected graduation date from your institution's records, and remind you
> in the 30 days before it. On that date your advisor stops seeing your information. You then have 30 days to download
> your data before your account is deleted. If you withdraw or transfer, your institution tells us and the same 30 days
> apply. If your graduation date changes, we follow the new date.
>
> **When your institution's license ends,** everyone at the institution (students, advisors and administrators) is
> told by email and in the app, and gets a personal link to download their data. The link works for 30 days. After
> that, your account and all its data are deleted. Your institution receives its own advising records (who advised
> whom, and advisor notes).
>
> **Personal email (optional).** Your school account may close when you leave. You can add a personal email so you can
> still sign in and download your data. We use it only for that and for notices about your account closing.
>
> **Deleted means deleted.** Deleted data is gone from the live site at once. Copies in backups age out within 30 days.
> You can also delete your account yourself at any time in Settings.

**If you're an advisor or administrator** (a new short section after it)

> We keep your name, work email, title and school sign-in ID; the notes and announcements you write; and a record of
> what you do in the app (approvals, assignments, uploads, announcements). Your institution's administrators and
> Student Success Advisor's owner can see that record. Your account is for advising your own institution's students
> only. When you leave the institution, or its license ends, your account is deleted after 30 days. The notes you wrote
> stay with the students as your institution's advising records.

### Privacy: replaces the section "Who can see it" (owner access, D35 to D38)

**What the site owner can and can't do with your data**

> Student Success Advisor is run by one person, the site owner.
>
> **What the owner's console shows.** For each account: name, email, institution, the optional "about you" answers,
> when you signed up, when you last used the site, and your email settings. The owner can resend a confirmation email,
> send a password reset, switch an account off, or delete it. For a student covered by an institution, the owner tells
> the institution when they switch off or delete an account, unless it's to stop abuse or a security problem.
>
> **Server access.** The owner has access to the server and holds the encryption key, so they can technically read what
> is stored there, including saved keys, but never your password. They use that access only to run, secure and fix the
> site, or when you or your institution ask for help. They never browse students' data. When they look at one
> institution's data, the look is recorded in that institution's activity record, the same as a support view.
>
> **Your chats.** The owner never reads your chats with the AI Advisor. The only exception is an answer you choose to
> send: rating an answer with a thumbs up or down shares that one question and answer, without your name.
>
> **Combined numbers.** The owner may use combined, anonymous numbers about how the site is used (for example, "most
> students used the Advisor every week"), including on the website and in presentations. They never include names,
> never name your institution, and never describe a group of fewer than 10 students.
>
> **AI.** The AI is Google Gemini. For students covered by an institution, it runs only on your institution's own paid
> Gemini key, under your institution's agreement with Google, which does not let Google use the content to improve its
> products. Your institution sets a monthly limit per student. We never use your data to train AI models. Individual
> students who add their own free Gemini key are told that Google's free-tier terms apply to what they send with it.
>
> **Never.** Your data is never sold, never used for ads, and never used to sell you or your institution anything
> else.
>
> **Legal requests.** We hand over data only when the law requires it. We tell you and your institution first, unless
> the law forbids it.
>
> **If something goes wrong.** If your data is exposed in a security breach, we tell your institution and you promptly.
>
> **If the site is sold or closes.** Institutions are told in advance. Your data moves only with the service, under
> these same promises, or it is deleted after everyone has had 30 days to download it.
>
> **Hosting.** The site is hosted on Fly.io in the United States. The database is backed up daily. Backups are kept
> about a week on the server, and up to 30 days in Fly's disk snapshots.

### Terms: changes in `src/app/terms/page.tsx`

1. "Not official school advice": change "Some schools license it for their students" to **"Some institutions license
   it for their students"** (the rest stays).
2. **Replace** the bullet that begins "If your school covers your account…" and ends "…you keep your account as an
   individual" with:

> If your institution provides your account (you joined with its invite link or school sign-in), your institution
> decides who joins and which academic advisor you have. Your advisor and your institution's administrators see only
> what the privacy notice describes, and never your chats, journal, notes, files or syllabi unless you send them. Your
> account lasts while you're at the institution and its license is active. When you graduate or leave, or the license
> ends, you get 30 days to download your data, then the account and its data are deleted.

3. **Add** a short section, **"Institution licenses"**:

> An institution's license lets its students, advisors and administrators use the service. Seats count students only.
> When they run out, new students can't join until the institution adds seats. Advisor and administrator accounts are
> for advising students of their own institution only, and must not be shared. The institution provides and pays for
> the AI its people use, through its own key, and sets a monthly limit per student. Each institution also signs a
> separate data agreement with us.

### Also needed (for Babson's counsel, not student-facing)

The data agreement (DPA) template in `docs/org/approval-packet.md` gets the same 30-day deletion, backups ageing out
within 30 days, support-access logging, advisor notes as the institution's records, the Workday and Canvas fields read,
the breach-notice deadline the institution asks for (D38), the combined-numbers rule (D35), the Institution's own paid
AI key and its responsibility for that plan (D37, D39), no
training, and the legal-request and sale-or-closure promises.

### Build work these promises need

- **Activity record for server look-ups:** a small command (`npm run support:log -- --institution babson-college
  --reason "…"`) that writes `support.server_access` to `institution_events`. It is used every time the Owner opens one
  institution's data outside the app. Phase 9.
- **Institution-paid AI (7.14):** the key moves from Owner-only to the IT setup link and Administrator Settings, with
  the paid-plan tick and a Test button. `schoolAiKeyFor` becomes the only source for Institution students (no site-key
  or own-key fallback, own-key setting hidden for them). The allowance becomes Administrator-set, with the new limit
  and "paused" messages, Administrator emails, and usage and estimated cost on Overview. Every AI call path (chat,
  rewrite, rerank, PDF reading, degree plan, briefs) is routed through it, each with a test. Phase 4. Individuals keep
  their own key with the free-tier line: "Free Gemini keys: Google may use what you send to improve its products." 
- **Owner acting on an institution student's account** (switch off, delete) emails the primary Administrator, unless
  the Owner marks it as abuse or security. Phase 9.
- **Combined numbers:** the scoreboard and any export used for pitches hide groups under 10 and never show an
  institution's name. Phase 9.

---


## 12. Build phases

Workflow as on the earlier site improvements: **one branch per phase, merge on Matt's yes, back up the live DB, deploy
from a clean worktree**, run `docs/release-checklist.md` before each deploy, and update `README.md`,
`docs/project-overview.md`, `docs/running-the-site.md`, `docs/deploy.md` and `docs/progress.md` in the same branch
(AGENTS.md rule 1). Each phase is shippable on its own, and nothing changes for real students until Phase 9.

| Phase | Branch | What | Done when |
| --- | --- | --- | --- |
| 0 | – | Matt confirms section 16; ~~approves the Privacy and Terms drafts (section 11)~~ approved 2026-12-14; sends an assignment sample (section 8). | Answers recorded in `docs/decisions.md` |
| 1 | `institution-words` | Freeze individuals (sign-up invite-only, classmate invites off). Rename school → Institution everywhere (5.1, 10.6, 10.7). `/admin` → `/owner`. | Every test passes; no "school" left in UI strings (`grep -ri school src/app` is clean apart from SSO wording); library and booking look up by id |
| 2 | `staff-accounts` ✅ built 2026-12-15 (migration 0076; not deployed) | Rebuild `accounts` (5.2), `institution_staff` (5.3), role guards (6), the `(staff)` layout, sign-in routing, deleting test advisors' student rows. | A staff account can't open any student page (test); a student can't open any staff page (test); the CHECK holds on a copy of the live DB |
| 3 | `institution-signup` ✅ built 2026-12-15 (migration 0077; not deployed) | Request form and inbox, Owner approval, license fields, primary Administrator invite, agreement gate (7.1, 5.6, 5.7). | A request goes from form to signed-in Administrator on a scratch DB |
| 4 | `administrator-console` ✅ core built 2026-12-17, not deployed (see progress.md for what moved later) | Overview, People (students, advisors with approval, Administrators), Settings moved from Owner pages, seat blocking and emails, advisor SSO join and pending screen (7.2, 7.3, 7.7, D6). Institution-paid AI key, allowance and usage (7.14). | An advisor joins and is approved; a student is blocked when full; the Administrator gets the email |
| 5 | `assignments` | Tables 5.4, triggers R5 to R8, the Workday advisor field read into assignments (when the connection exists) with the same preview, CSV and alphabetical upload as the fallback, apply, undo, reassign, the in-app and email "new advisor" notice (8, 7.9, D21, D24). **Needs Matt's sample and Babson IT's answer.** | Cross-Institution assignment is impossible (trigger test); a pending assignment applies when the student joins |
| 6 | `advisor-view` ✅ core built 2026-12-17, not deployed | My students and the student page with degree progress and notes; Trends for the Administrator; the old whole-school view removed (7.6). | An advisor sees only assigned students (test with two advisors, two Institutions); a reassigned student moves with notes |
| 7 | `sharing-announcements` ✅ core built 2026-12-17, not deployed | Shared items, "Send to my academic advisor", Journal share, Withdraw, announcements (advisor and Administrator audiences, email copy when opted in), specialty groups, the liaison Group page, the advisor card, Settings → Privacy list (7.5, 7.12, 5.5). | Withdrawn items vanish; a new advisor sees history; announcements are fixed to their recipients; no staff page shows read state; a liaison sees names only for students not assigned to them |
| 8 | `license-end` ✅ core built 2026-12-17, not deployed (graduation automation left) | Closing flow, banners, emails (through the email engine, Admin → Email), exports per role, the 30-day deletion job, events (7.10). Personal email, "Can't use your school sign-in?" sign-in link, pre-graduation prompt, Workday-driven graduation (automatic only from official Workday dates, Administrator-confirmed otherwise), "Left" marking, per-student 30-day window (7.11, D22). | Full run on a scratch DB with a fake clock: notice → reminders → deletion; the business record kept. A student with SSO turned off signs in by personal email and downloads their data; one with no verified personal email can't. |
| 9 | `owner-support` ✅ core built 2026-12-17, not deployed | Owner Institutions list, usage and health, support view with logging (7.8). Approved Privacy and Terms go live **in this same deploy, or earlier**. | A support view is logged and visible to the Administrator; writes are refused |
| C | `canvas-connect` | "Connect Canvas" OAuth with the Institution's Developer Key: IT setup card, connect and callback routes, token refresh and revoke, setup step and "needs reconnecting" state, announcements, modules and pages into the AI search store, syllabus finder with student confirmation (7.13). | Fake-Canvas tests pass; connected end to end on Babson's Canvas test instance; a module-attached syllabus is found and read |
| 10 | – | End-to-end check on a scratch Institution in the browser (all four roles, phone and desktop); release checklist; deploy; then set up Babson for real. | The section 13 checklist is all green |

Phases 3 and 4 can run in parallel with 5 once Phase 2 is merged. Phases 6 and 7 depend on 5. Phase C (Canvas) only
needs Phase 1, so it can run alongside any of 2 to 9. It does need a Developer Key from Babson IT for the real test.

---

## 13. Checks before calling it done

**Automated (Vitest, in-memory DB, as the existing `src/shared/school/*.test.ts` do):**

- R1–R8 each have a test that tries to break the rule.
- Scoping: two Institutions × two advisors × students. Every staff data function returns only what it should.
- Guards: every route in `(staff)` and `(app)` is hit by the wrong role and returns 404. (Make this one table-driven
  test that walks the route files, so a new page can't skip it.)
- Seats: the limit is hit, the next join is blocked, no individual is made, the email is throttled to one a day.
- Reassignment: shared items and notes follow; the old advisor gets 404.
- License end: day-by-day with a fake clock; the deletion leaves no rows with the Institution's student ids.
- Export contents per role.

**In the browser (built-in preview, scratch DB `npm run db:school-demo`, renamed):**

- Each role's sign-up, first screen, menu and empty states, on desktop and phone widths.
- Support view banner; writes disabled.
- No "school" wording anywhere; "your academic advisor" vs the AI "Advisor" reads clearly.

---

## 14. User experience rules for this work

Unchanged from the rest of the project: simple, effective, high end, elegant.

- Each role sees **only its own menu**. No disabled items, and no "you don't have access" pages: the wrong role gets a
  plain 404, as today.
- Empty states say what happens next and who does it ("Your students will appear once your administrator uploads this
  term's assignments.").
- Destructive actions (End license, remove advisor, undo upload) say exactly what will happen, with counts, and need a
  second step.
- Privacy is shown where it matters: on the share preview, the advisor card and Settings → Privacy. It isn't buried.
- The same type, spacing, cards and colours as the current theme (memory: gradebook-style, premium-redesign). The
  support view's coloured bar is the only new visual element.
- Copy: short sentences, no jargon, no exclamation marks, first names where we have them.

---

## 15. Risks

| Risk | Mitigation |
| --- | --- |
| The `accounts` rebuild breaks foreign keys on the live DB | Rehearse on a copy of the live DB, a backup first, a separate runner step if migrations are transactional |
| SSO has never run against a real tenant | Keep the email and password fallback for every role. Test with Babson IT before relying on it. |
| The deletion job deletes the wrong data | Idempotent, `delete_after` checked, scoped by `institution_id`, dry-run mode with counts first, backup |
| Advisor notes and FERPA | Notes belong to the Institution's records. Confirm with Babson counsel before Phase 6 goes live. |
| The name clash between the AI "Advisor" and the human advisor | Fixed wording (3), checked in the browser pass |
| An empty advisor view until assignments are uploaded | A clear empty state; pending assignments by email; the setup checklist pushes the upload |
| A wrong graduation date deletes an account | Automatic closing only from official Workday dates; otherwise the Administrator confirms; date changes move everything; 30-day window plus reminders |
| A bad Workday refresh moves many students at once | Large assignment changes wait for the Administrator's Apply; undo for 24 hours |
| Workday may not carry advisor, graduation or group fields | Upload and manual fallbacks for each; ask Babson IT early |
| The Institution's AI key fails or runs out of quota | Calls stop with a calm "paused" line; the Administrator is emailed; never a silent fallback to the site's key |
| Babson won't issue a Canvas Developer Key, or delays it | The pasted token and calendar feed keep working; the button only appears once a key is saved |
| The syllabus finder picks the wrong file | The student always confirms before it's used; Choose another and Upload stay one tap away |

---

## 16. Still to decide (Matt)

Settled on 2026-12-14: D5 and D17 to D26 (naming, buying, the closing window, notes export, announcements, the
new-advisor notice, graduation from Workday, Owner-only individual codes, Workday as the assignment source, specialty
groups, and where to ask for a personal email).

Also settled on 2026-12-14: D27 to D34 (liaison reach, leave of absence, the Workday threshold, deciding about
individuals after the pilot, and the Canvas connection).

Still open:

1. **Advisor notes when a student graduates or leaves:** they are deleted with the student's account (the plan today),
   or the Administrator can download advising records at any time (People → Export) so the Institution keeps its
   own copy? If the second, the Privacy wording needs one more approved line.
2. **Send** (needed before Phase 5 and Phase C): a sample of the advisor list or rule, Babson IT's answers on the
   Workday fields (advisor, expected graduation, cohort, athlete, visiting and leave status) and on a Canvas Developer
   Key (redirect URI and scopes in 7.13), and the date you want Babson set up for real.
3. **Ask Babson:** do they have (or will they set up) a **paid Google Gemini key** under their own Google Cloud billing
   (7.14)? Babson signs in with Microsoft, so it may not use Google Cloud yet. If they can't, the choice is another AI
   provider they already pay for (for example, Azure OpenAI under their Microsoft agreement). That would be its own
   project and its own Privacy change, so decide it before the pilot.
