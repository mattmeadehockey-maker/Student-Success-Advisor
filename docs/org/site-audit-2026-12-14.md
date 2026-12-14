# Site audit and backlog (2026-12-14)

Written while Matt was away. "Checked" means I looked at it running or in the code today; "Not checked" means I am
listing it from memory or from the older docs.

## 1. Your question: sign-up, existing users, and moving everyone to school credentials

**Does the "sign up without a school" option let existing users keep their data?** Yes. The sign-up mode (Admin →
Organizations → "Who can sign up on their own") only controls **new** accounts. Closing or inviting-only never touches an
existing account: they keep signing in with their email and password and keep all their data.

**Live today (read-only counts, 2026-12-14):** 9 accounts, all email-confirmed, 6 with an `@babson.edu` address, **0
students inside a school yet**, sign-up mode still **Open**.

**Can existing users move to school sign-in without losing data?** Yes, for anyone whose account email is on the
school's domain. In `src/shared/school/sso/identity.ts`, when someone signs in with the school and a confirmed account
with the same email exists, the sign-in is **linked to that account** and the student is put under the school (if a seat
is free). Their courses, grades and chats stay. Two limits:
- A person whose account uses a personal address (for example a Gmail) is **not matched**, and there is **no way for a
  student to change their account email today** (checked: no such feature). Either build an "add or change email"
  feature, or move them by hand (People → Move to school) and have them sign in with the school address as a new
  sign-in (it would create a second account, so moving them by hand and keeping the password login is safer).
- It needs Babson's Microsoft sign-in to be set up. That has **never run against Babson's tenant**, so it is the
  blocking item.

**Plan (nothing executed):**
1. Get Babson's Entra app details (`docs/org/babson-it-request.md` part 2), save them in Admin → Organizations →
   Babson → Connections, and test one real sign-in with your own account.
2. Back up the live database. Move the 6 `@babson.edu` accounts into Babson with People → Move to school (they get an
   in-app notice). The other 3 stay individuals until they use a school address.
3. Switch sign-up to **Invite only** (school codes and school sign-in keep working). At that point a stranger cannot
   create an individual account, which matches "everyone through a school".
4. Add one line on the sign-in page for people with a personal address: use the school address or contact the office.
5. Later: a bulk "move everyone with this email domain" action in People (not built; at 6 accounts, doing it by hand is
   fine).

**Decision for you:** when to switch from Open to Invite only. I changed nothing.

## 2. Fixed today (committed on branch `landing-polish`, not deployed)

- One section-header style and a steadier type scale on the landing page (label, title, one muted line).
- The headline breaks evenly instead of leaving one word alone on a line.
- Sign-up invite hint and the site description now speak to schools.
- Sign-in and sign-up pages now have a main landmark (an accessibility finding); the other public pages scanned clean.

## 3. Message and visual issues still open

| # | Issue | Where | Size |
| --- | --- | --- | --- |
| 1 | `/babson` is still the old student-first page (the campus kit links to it for student channels). Decide: keep it as the student page, or make it "for Babson's advising office" with Babson-specific facts. | `src/app/(public)/babson/page.tsx` | small |
| 2 | ~~Page description~~ **Fixed** (`DESCRIPTION` in `src/app/layout.tsx`). The share card image (`src/app/share-image.tsx`) still says "know where every grade stands" and does not use the wordmark font. | metadata | small |
| 2a | **Privacy and Terms still say "a small study tool run by one student for friends and classmates. It is not affiliated with any school."** That contradicts the school pitch, and Babson's counsel will read it first. It needs a careful rewrite for a school-facing service (operator, school-official role, what advisors see, AI processors). I did not edit legal text without you. | `src/app/privacy/page.tsx`, `terms/page.tsx` | medium, **high priority** |
| 3 | Share page footer says "a free grade tracker made by a student", and Privacy/Terms may still describe a student-only product. Read both for consistency with the school version. | `share/[token]`, `privacy`, `terms` | small |
| 4 | ~~Sign-up invite hint was consumer wording~~ **Fixed** in `auth-forms.tsx` (now "The invite link from your school or advising office fills this in."). |  | done |
| 5 | The landing page has no logo/proof from Babson, no testimonial and no real numbers. Add a real student quote with permission. | landing | needs input |
| 6 | No video or animated walkthrough on the landing page. A 60 to 90 second clip of the student view and the advisor view would sell it faster than text. | landing | medium |
| 7 | Hero picture is drawn sample data. Replace with a real screenshot of the demo school once a public advisor demo exists. | landing | medium |
| 8 | After the pilot form is sent the page only says thanks. Add a calendar link or a "what happens next" line. | `/pilot` | small |
| 9 | Not checked on a real phone: the signed-in top bar with the new wordmark (it hides on narrow phones), and the landing page at several phone widths. | app shell | check |

## 4. Product and experience gaps

- **No public advisor demo.** `/demo` shows only a student. Build a one-click advisor demo (a seeded fake school with a
  read-only advisor account, rate limited, cleaned up daily like the student demo). This is the best sales asset.
- **Real Entra, Workday and Canvas connections never run** against Babson (blocking for the school-wide version).
- **Advisor briefs are not delivered** to the advisor (the student copies the brief and opens the booking link).
- **School id is missing on library documents, shared syllabi and booking settings** (matched by school name).
- **School admins** (a school's own staff running their page) are designed for (`requireSchoolAdmin`) but not built.
- **Bulk tools:** move many students into a school at once; send invite links by email from the school page.
- **Advisor view depth:** per-student drill-down beyond summaries, filters (by course, by alert type), export of the
  alert list, and a weekly digest email to advisors. Check with Babson what they actually want before building.
- **Onboarding for students who join through a school:** verify the shorter setup end to end with a real school
  student (only lint-checked so far).
- **Accessibility:** a keyboard and screen-reader pass over the signed-in app, and a written accessibility statement
  (Babson will ask for WCAG conformance).

## 5. Operations and risk (from earlier notes)

- Off-site backups built but **not switched on** (`docs/owner-todo.md`).
- CI exists but the repo has **no git remote**, so it has never run.
- Single machine, single region; no tested restore drill.
- No outside security review.
- Real Resend email for the pilot form untested on the live site: submit one request and check the admin inbox.

## 6. What I could do while you are away (ranked)

1. Public advisor demo (biggest sales effect; about a day).
2. Replace `/babson` and fix the metadata, share card and sign-up wording (items 1 to 4 above).
3. A one-page PDF and a deck draft from `docs/org/babson-pitch-kit.md`.
4. Advisor-view depth: filters and an alert export.
5. Accessibility pass and statement.

All of these are on branches and none deploy without your yes.
