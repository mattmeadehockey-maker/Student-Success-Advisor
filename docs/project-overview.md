# Student Success Advisor: project overview

> **Note (Dec 2026):** PDFs (syllabi, transcripts) are now read by Google Gemini with each student's own free key, and the plan features also run on Gemini; mentions of Claude/Anthropic below describe earlier decisions. Paths such as `src/lib/...` predate the move to `src/features` and `src/shared`.

Snapshot written 2026-12-06. For day-to-day operating steps see `running-the-site.md` and `deploy.md`; this page is the map.

## 1. What it is

A web app where a student uploads syllabi, links Canvas, and gets grade math, a calendar, GPA, statistics and a plan
of what to do next. Built so friends can use it too: each account has its own classes, Canvas link and Claude key.

## 2. Where things stand

| Item          | State                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live site     | https://ssadvisor.fly.dev (Fly app `ssadvisor`, region ewr, one always-on machine, 1 GB)                                                                                        |
| Sign-up       | Open. Everyone after the first account confirms their email. First (oldest) account is admin                                                                                    |
| Email         | Live via Resend from `no-reply@mail.studentsuccessadvisor.com` (domain verified)                                                                                                |
| Custom domain | studentsuccessadvisor.com: DNS and Fly certs done, and it now loads on campus. Switch-over is rebased onto master on branch `g10-custom-domain`, **not yet merged or deployed** |
| Branch rule   | `master` = what is live (`main` is only git's default branch). `statistics-and-plan` and `site-reorg` are already merged into master                                            |
| Backups       | `backups/` locally; `npm run backup` on the server                                                                                                                              |

### Open items

- Merge and deploy `custom-domain` once the domain loads on campus Wi-Fi (steps in section 6).
- Statistics/Plan questions never answered: scorecard-to-outcome link (needs a schema change); a "syllabus weights add up to 100" audit check.
- Semesters can't be deleted yet. Old semesters show computed grades, not transcript grades.
- AQM 2000 scale cutoffs other than A=94 are copied from OIM/FIN and unverified.

## 3. How it works

**Stack:** Next.js 16 (App Router, read `node_modules/next/dist/docs/` before changing framework-level code; it
differs from older versions), React 19, SQLite via better-sqlite3 + Drizzle, Tailwind 4, Recharts, Zod, Claude SDK.
One SQLite file means exactly one machine; never scale out.

**Code layout** (`src/`):

- `app/`: routes. `(app)` is the signed-in shell, `(auth)` sign-in/sign-up, `healthz`, `privacy`.
- `features/`: `chat` (Advisor), `home` (getting started, profile, standing), `courses` (Courses tab, course pages), `gradebook` (its tabs), `progress` (GPA tab), `habits` (the Advisor's daily habit), `insights` (statistics maths), `planner` (Calendar),
  `journal`, `data`, `admin`.
- `shared/`: `auth`, `db` (schema, migrations in `drizzle/`, seed), `grades` (grade engine), `gpa`, `stats`,
  `integrations` (Canvas), `claude` (syllabus reading), `email`, `secrets`, `semesters`, `settings`, `app-shell`.
- `proxy.ts` renews the session cookie. `docs/` holds specs, decisions, glossary and progress notes.

**Navigation** (since 2026-12-08, branch `gradebook`): a left sidebar with Advisor (the grade chat at `/`), Gradebook
(`/gradebook?tab=courses|gpa`; the old `?tab=habits` redirects to GPA; it expands to each course of the selected semester, whose pages stay at
`/courses/<id>`), Calendar (`/calendar`), Journal, Settings (Overview / Account / Connections / Grade scale & GPA) and
Admin for admins. Course tabs: Outlook, Breakdown, Assignments. The Plan pages (study plan, semester view) and the
Insights list were removed; the Advisor chat answers those questions. Old addresses redirect (`next.config.ts`).
Syllabus upload lives in Settings. Older notes call these pages Home, Today, Courses, Plan, Progress, Insights, Planner,
Dashboard and Statistics.

**Core rules**

- The confirmed syllabus is the source of truth for categories, weights, drops and scale. Canvas supplies scores,
  due dates and points only. Filing goes through `suggestCategory`.
- Targets are a letter from the course's scale, or "Pass".
- GPA uses the Babson scale by default (per-student override in Settings), credit-weighted, pass/fail excluded.
- "Heavy week" = 18+ hours or 2+ exams (`weekLoad().heavy`), one rule used wherever a heavy week is shown.
- No class averages exist for this student, so there are no "vs the class" comparisons.

**Accounts and security**

- Username + email + password. Cookie `ssa_session` (400 days, DB sessions). Unconfirmed users go to /verify-email.
- Canvas link/token and Claude key are stored per student, encrypted (`APP_ENCRYPTION_KEY` or `data/secret.key`).
- Uploads in `data/uploads/<studentId>/`. Isolation tests, security headers, upload limits, outbound-address guard
  and per-IP sign-in/sign-up limits are in place.
- Never create accounts on the real DB from tests; tests use in-memory DBs.

**Look:** Canvas-LMS-style layout (dark left rail, slim top bar, blue links, flat boxes) using layout conventions
only, never Instructure branding. Pages may scroll.

## 4. Configuration (Fly `[env]` in fly.toml, secrets via `fly secrets set`)

- `ALLOW_SIGNUPS` (open / invite / closed; Admin → Site overrides it), `APP_URL`, `EMAIL_FROM`, `TRUST_PROXY=fly`.
- Secret: `RESEND_API_KEY`. Optional `APP_ENCRYPTION_KEY`.
- Data volume `data` mounted at `/app/data` (database, uploads, backups).
- Health check: `/healthz`.

## 5. Commands (npm scripts)

- Dev: `npm run dev`, `test`, `typecheck`, `lint`, `build`.
- Database: `db:generate`, `db:seed`, `db:reset`, `db:fresh`, `db:studio`.
- Ops: `backup`, `admin -- grant|revoke|list`, `invite`, `account:reset`.
- Formatting: `npx prettier --write --print-width 120 <only the files you touched>`.
- Edit files with the editor tools, not PowerShell 5.1 (it corrupts UTF-8).

## 6. Routine tasks

Deploy an update (from master, tests passing):

```
fly ssh console -u node -C "npm run backup"
fly deploy --ha=false
```

Then check `/healthz` and sign in.

Switch to the custom domain (it loads on campus Wi-Fi now):

1. Confirm https://studentsuccessadvisor.com loads.
2. `git merge g10-custom-domain` into master (fast-forward).
3. Back up, then `fly deploy --ha=false`.
4. Verify fly.dev answers 307 to the new domain and `/healthz` is OK. The commit sets `APP_URL` and
   `REDIRECT_FROM_HOSTS` (`src/shared/lib/canonical-host.ts`).

Make someone an admin: `npm run admin -- grant <username>`. If sign-ups are abused: Admin → Site, set to
invite or closed (see `running-the-site.md` section 6).

## 7. Where to read more

- `running-the-site.md`: shipping, secrets, email, domain, Admin, abuse, cost.
- `deploy.md`: Fly setup, backups and restore, outages.
- `multi-user-plan.md`, `statistics-spec.md`, `plan-spec.md`, `decisions.md`, `glossary.md`.
