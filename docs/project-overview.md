# Student Success Advisor: project overview

> **Updated 2026-12-14.** The AI is Google Gemini everywhere (chat, PDF reading, degree plan). Each student can add their own free key; otherwise the site's key, or a school's key, is used.

Snapshot first written 2026-12-06, refreshed 2026-12-14. For day-to-day operating steps see `running-the-site.md` and `deploy.md`; this page is the map. For who goes where (every page, by kind of user: visitor, student, advisor, Administrator, Owner), open [user-journeys.html](user-journeys.html) in a browser.

## 1. What it is

A web app where a student uploads syllabi, links Canvas, and gets grade math, a calendar, GPA and an Advisor chat that answers from the numbers
of what to do next. Built so friends can use it too: each account has its own classes and Canvas link, and can add its own Gemini key. Schools can also use it for their advising office (section 7).

## 2. Where things stand

| Item          | State                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live site     | https://studentsuccessadvisor.com (Fly app `ssadvisor`, region ewr, one always-on machine, 1 GB). `ssadvisor.fly.dev` and `www.` redirect to it                             |
| Sign-up       | Open. Everyone after the first account confirms their email. First (oldest) account is admin                                                                                |
| Email         | Live via Resend from `no-reply@mail.studentsuccessadvisor.com` (domain verified)                                                                                            |
| Custom domain | Done: studentsuccessadvisor.com is live (since 2026-12-09), with `APP_URL` and `REDIRECT_FROM_HOSTS` set in `fly.toml`                                                      |
| Branch rule   | `master` = what is live (`main` is only git's default branch). Deploy with `scripts/deploy.ps1`, or by hand from a clean worktree of master (backup first, then `fly deploy --ha=false`). `statistics-and-plan` and `site-reorg` are already merged into master |
| Backups       | `backups/` locally; `npm run backup` on the server                                                                                                                          |

### Open items

- Statistics/Plan questions never answered: scorecard-to-outcome link (needs a schema change); a "syllabus weights add up to 100" audit check.
- Semesters can't be deleted yet. Old semesters show computed grades, not transcript grades.
- AQM 2000 scale cutoffs other than A=94 are copied from OIM/FIN and unverified.

## 3. How it works

**Stack:** Next.js 16 (App Router, read `node_modules/next/dist/docs/` before changing framework-level code; it
differs from older versions), React 19, SQLite via better-sqlite3 + Drizzle, Tailwind 4, Recharts, Zod, Google Gemini (called over its web API).
One SQLite file means exactly one machine; never scale out.

**Code layout** (`src/`):

- `app/`: routes. `(app)` is the signed-in shell, `(auth)` sign-in/sign-up, `(public)` the welcome, Babson and pilot pages, `healthz`, `privacy`, `terms`, `sso`, `institution-setup`, `share`, `feeds`.
- `features/`: `chat` (Advisor), `home` (setup and standing), `courses` (Courses tab, course pages), `gradebook` (its tabs), `progress` (GPA tab), `data` (Canvas, transcript, degree report and plan), `files`, `habits`, `insights`, `planner` (Calendar), `journal`, `notifications`, `email`, `advising` (human-advisor brief), `institution-setup`, `feedback`, `demo`, `admin`.
- `shared/`: `auth`, `db` (schema; migrations in `drizzle/`), `grades` (grade engine), `gpa`, `stats`, `integrations` (Canvas), `gemini` (the AI client, keys and limits), `knowledge` (what the Advisor searches), `school` (schools, advisor view, sign-in, connections), `email`, `secrets`, `semesters`, `settings`, `usage`, `app-shell`.
- `proxy.ts` renews the session cookie. `docs/` holds specs, decisions, glossary and progress notes.

**Navigation** (from `src/shared/app-shell/menu.ts`): Ask Advisor (the grade chat at `/`), Gradebook (`/gradebook?tab=courses|gpa|degree`; it expands to each course of the selected semester, whose pages stay at `/courses/<id>`), Calendar, then Files and Journal (entries, and a Habits tab) set apart below them, then Demo. Settings (Overview, You, School site, Syllabi and transcript, Grades and GPA, Alerts and sharing, Privacy, Your own AI key, Checks and backups) and Notifications are reached from the top bar (account menu and bell), not the sidebar. The owner also gets Owner (Home, Institutions, Requests, People, Platform). Advisors and Administrators at an institution are staff accounts with their own area (`/advising`, `/institution`) and no student menu. Course tabs: Outlook, Breakdown, Assignments. Old addresses redirect (`next.config.ts`). Older notes call these pages Home, Today, Courses, Plan, Progress, Insights, Planner, Dashboard and Statistics.

**Core rules**

- The confirmed syllabus is the source of truth for categories, weights, drops and scale. Canvas supplies scores,
  due dates and points only. Filing goes through `suggestCategory`.
- Targets are a letter from the course's scale, or "Pass".
- GPA uses the Babson scale by default (per-student override in Settings), credit-weighted, pass/fail excluded.
- "Heavy week" = 18+ hours or 2+ exams (`weekLoad().heavy`), one rule used wherever a heavy week is shown.
- No class averages exist for this student, so there are no "vs the class" comparisons.

**Accounts and security**

- Sign-up is email + password. The sign-in box still accepts an email or a username, for older accounts. Cookie `ssa_session` (400 days, DB sessions). Unconfirmed users go to /verify-email. Students of a school can also sign in with Microsoft.
- Canvas link/token and Gemini key are stored per student, encrypted (`APP_ENCRYPTION_KEY` or `data/secret.key`).
- Uploads in `data/uploads/<studentId>/`. Isolation tests, security headers, upload limits, outbound-address guard
  and per-IP sign-in/sign-up limits are in place.
- Never create accounts on the real DB from tests; tests use in-memory DBs.

**Grade numbers:** every grade percent, GPA and gap or needed score in points is shown to the hundredth (98.45% stays 98.45%, 90 shows as 90.00%), everywhere: pages, charts, emails, notifications, the Advisor and the advisor view. Use `formatPercent` and `ceilHundredth` from `src/shared/lib/format.ts` for any new grade figure; a needed score rounds up, never short. Not covered: category weights, credits, raw points and what-if input boxes.

**Look:** Canvas-LMS-style layout (dark left rail, slim top bar, blue links, flat boxes) using layout conventions
only, never Instructure branding. Pages may scroll.

## 4. Configuration (Fly `[env]` in fly.toml, secrets via `fly secrets set`)

- `ALLOW_SIGNUPS` (open / invite / closed; Owner → Platform → Site overrides it), `APP_URL`, `EMAIL_FROM`, `TRUST_PROXY=fly`.
- Secrets: `RESEND_API_KEY`, `HOSTED_GEMINI_API_KEY` (the site's own AI key, used until a student or school adds one), optional `APP_ENCRYPTION_KEY`. The full list is in the README's environment table.
- Data volume `data` mounted at `/app/data` (database, uploads, backups).
- Health check: `/healthz`.

## 5. Commands (npm scripts)

- Dev: `npm run dev`, `test`, `typecheck`, `lint`, `build`.
- Database: `db:generate`, `db:seed`, `db:reset`, `db:fresh`, `db:studio`.
- Ops: `backup`, `admin -- grant|revoke|list|mfa-off`, `invite`, `account:reset`.
- Formatting: `npx prettier --write --print-width 120 <only the files you touched>`.
- Edit files with the editor tools, not PowerShell 5.1 (it corrupts UTF-8).

## 6. Routine tasks

Deploy an update (from master, tests passing):

```
fly ssh console -u node -C "npm run backup"
fly deploy --ha=false
```

Then check `/healthz` and sign in.

The custom domain is done: `APP_URL` and `REDIRECT_FROM_HOSTS` are in `fly.toml` (`src/shared/lib/canonical-host.ts` does the redirect).

Make someone an admin: `npm run admin -- grant <username>`. The site owner can add two-step sign-in (authenticator app and recovery codes) in Settings → You; `npm run admin -- mfa-off <username>` is the way back in if the phone and codes are lost (it also signs that account out everywhere). If sign-ups are abused: Owner → Platform → Site, set to
invite or closed (see `running-the-site.md` section 6).

## 7. For schools

One product, two kinds of customer. A student with no Institution is an individual (new individual accounts are frozen since 2026-12-15: sign-up is by invite only and classmate invites are off); a student under an Institution is covered by it. "Institution" replaced "school" for the licensing customer; the owner area is `/owner` (was `/admin`). The platform only advises: it never registers, drops or files anything. Details: `docs/org/README.md`.

- **Institutions and invites:** Owner → Institutions makes an institution and one-use invite codes that put a student under it.
- **My students** (`/advising`): for advisors, who are staff accounts with no student record (Phase 2 of the roles plan), once the admin turns the view on (after the data agreement is signed). Administrators have `/institution` (an overview for now). Today the list still covers the whole institution; assignments (Phase 5 to 6) narrow it to the advisor's own students. Per student: name, course codes with letter and percent, missing-assignment count, alerts, how recently active. Never chats, journal, notes, files or syllabi. Office totals hide groups under 3 students.
- **Ending a license** turns the school's students back into individuals; they keep their accounts and data.
- **School connections:** Microsoft sign-in, the school's Canvas address, a Workday report, and a school Gemini key with a monthly allowance per student. None of these has run against a real school yet, and nothing reads students' Workday records today.
- Student-facing wording is on `/privacy` and `/terms`; change them only with the owner's approved draft.

## 8. Where to read more

- `running-the-site.md`: shipping, secrets, email, domain, Admin, abuse, cost. `release-checklist.md`: run before every deploy.
- `deploy.md`: Fly setup, backups and restore, outages.
- `multi-user-plan.md`, `statistics-spec.md`, `plan-spec.md`, `decisions.md`, `glossary.md`.
