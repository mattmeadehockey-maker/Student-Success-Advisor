# Organization version (schools) — where it stands

Written 2026-12-13, updated the same day after phases 3-6 and the first deploy (v173). The platform **advises only**: it never registers, drops or files anything. Students act in
Workday. The strategy doc is the Claude Doc "Student Success Advisor for Institutions: Strategy and Roadmap".

## One product, two kinds of customer

- Every student account has a student record. `students.institution_id` empty = an **individual**; set = covered by an **institution**. Staff accounts (advisors, administrators) have no student record.
- A school invite code (Owner → Institutions) puts the student who signs up with it under that school. Nothing else does.
- An **advisor** is a staff account (no student record) with a row in `institution_staff` for one institution. They reach `/advising` only while that
  school's advisor view is on and its license has not ended.
- Ending a license turns the school's students back into individuals; they keep their own data.

## What an advisor can see (and cannot)

Per student: course codes, current letter and percent, missing-assignment count, alerts (below own goal, 3+ missing,
a course that fell 5+ points, stopped using the app), how recently active. Office view: common alerts and courses
where grades fell, hiding any group under 3 students. **Never** Advisor chats, journal, notes, files or syllabi.
Students covered by a school with the view on are told this on Settings → Privacy.

## Built

| Piece | Where |
| --- | --- |
| Schools, school invites, school-scoped student lists | `src/shared/institution/schools.ts`, migration 0068 |
| Advisor access, summaries, alerts, office view | `src/shared/institution/advisor.ts`, migration 0069 (staff: 0076) |
| Staff accounts, roles and guards | `src/shared/institution/staff.ts`, `src/shared/auth/guards.ts`, `src/shared/db/accounts-roles.ts`, migration 0076 |
| Advisor page (staff area) | `src/app/(staff)/advising`, `src/app/(staff)/institution` |
| Owner → Institutions (make school, invite codes, advisors, view on/off, end license) | `src/app/(app)/owner/institutions`, `src/shared/institution/admin-actions.ts` |
| Read-only record sources: sample and Workday report | `src/shared/institution/connectors/` |
| Saving an official reading like a PDF reading | `src/features/data/degree/official.ts` |
| Seats, school AI key with a monthly cap, setup checklist | `src/shared/institution/capacity.ts`, `institution-ai.ts`, migration 0070 |
| Microsoft (Entra) school sign-in, domain lookup, account linking | `src/shared/institution/sso/`, `src/app/sso/`, migration 0071 |
| Connection settings for SSO, Canvas, Workday; private setup link for school IT | `src/shared/institution/connection-settings.ts`, `setup-link.ts`, `src/app/institution-setup/[token]`, migration 0072 |
| Demo school with 18 fake students (never run on the live DB) | `npm run db:school-demo` with `DATABASE_PATH=data/school-demo.db` |
| Approval packet (security, FERPA, DPA, HECVAT, gaps) | `docs/org/approval-packet.md` |

## Not built, and why

- **Real SSO, Workday and Canvas have never run against a real tenant.** Settings can now be saved (Owner → Institutions
  or the school IT link) but nothing has been tried with Babson's values.
- **Real Workday connection.** Needs Babson IT to create a read-only integration user and a report. The report's
  address and field names are unknown, so `workdayReportSource` takes a `map` function and has only been tested against a
  fake. Settings can be stored, but nothing schedules a refresh yet.
- **Canvas institution key / LTI app.** Needs a Canvas admin. Students' own tokens keep working until then.
- **School id on every school-owned record.** Library documents, shared syllabi and booking settings still match a
  school by the name on the student's profile. Move them over when a second school is added.
- **Advisor meeting briefs delivered to the advisor.** Students still copy their brief and open Babson's Advisor Link.
- **Render check done (2026-12-13)** on a scratch database: the advisor page, Owner → Institutions (made a school invite
  code), the student privacy notice, and the 404s for non-advisors and non-admins all worked. Later the same day: signed up with
  a school invite link on the real sign-up page, confirmed the email, and the new student landed under the school (the
  advising-office notice showed on Settings → Privacy).
- **Deployed as v173** (2026-12-13). Later small changes (advisor-only landing page and short menu, collapsible Admin
  school sections, setup page fix) are on master and not deployed. Nothing changes for anyone until an admin makes a
  school invite and turns an advisor view on.

## Before turning an advisor view on for real students

1. The data agreement with the school is signed (the Admin switch asks you to confirm this).
2. Students have been told what advisors see (Settings → Privacy shows it once the view is on).
3. Sign up once with a school invite code on the live site to confirm the student lands under the school (done on a
   scratch database; the live site has not been tried).
- [workday-assignments-spec.md](workday-assignments-spec.md): what to build once Babson IT confirms Workday holds advisor assignments (Phase 5). Spec only.
- [privacy-terms-draft-workday-graduation.md](privacy-terms-draft-workday-graduation.md): Privacy and Terms wording for the Workday read and graduation reminders. Approved 2026-12-18 (E, F, G); goes live with each feature.
- [security/](security/): the security packet for institutions' IT teams: [incident-response-plan.md](security/incident-response-plan.md) (draft, to adopt), [security-overview-and-data-map.md](security/security-overview-and-data-map.md) (controls with evidence and a gap list) and [vendor-questionnaire-answers.md](security/vendor-questionnaire-answers.md) (HECVAT-style first answers). Drafts for Matt to review before anything is sent.
- [babson-it-followup-note.md](babson-it-followup-note.md): DRAFT short note to Babson IT (advisor and graduation date in Workday, Canvas Developer Key). Not sent.
