# Plan: letting friends use their own copy of Student Success Advisor

> **Note (Dec 2026):** PDFs (syllabi, transcripts) are now read by Google Gemini with each student's own free key, and the plan features also run on Gemini; mentions of Claude/Anthropic below describe earlier decisions. Paths such as `src/lib/...` predate the move to `src/features` and `src/shared`.

Goal: a friend can sign up, connect **their own Canvas**, upload **their own syllabi** and use **their own Claude API key**, without touching `.env.local` or the command line, and without seeing or affecting anyone else's data.

Written 2026-12-03 from the state of the code at that point. File names below are real; "now" means what exists today.

---

## 0. Where things stand

Already done and in the code:

| Piece                                                    | State                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts (username, email, password), long-lived sign-in | Done. Each account owns one `students` row.                                                                                                                                                                                                                                                                                                                                        |
| Per-student data                                         | Courses, grades, tasks, syllabi, Canvas courses and review items are all keyed to `student_id`. Pages read through `getCurrentStudent()`.                                                                                                                                                                                                                                          |
| Semesters                                                | Done (per student).                                                                                                                                                                                                                                                                                                                                                                |
| **Canvas connection per account**                        | **Done in this change.** Settings → Canvas: paste feed link / Canvas address / token. Stored in `student_integrations`, link and token encrypted (AES-256-GCM, key in `APP_ENCRYPTION_KEY` or `data/secret.key`). Sync locks and retry clocks are now per student. Links are validated (https only, no IPs/localhost/private names, no redirects) because the server fetches them. |
| Claude API key                                           | **Done.** Settings → Syllabi: paste your own key (checked with Anthropic, stored encrypted). Syllabus reading and plan suggestions use the signed-in student's key; only the first account falls back to `.env.local`.                                                                                                                                                             |
| Sign-up                                                  | **Updated 2026-12-06:** open to anyone with the link, with email confirmation (Resend); an admin can switch it to invite only or closed on Admin → Site.                                                                                                                                                                                                                           |
| Password reset                                           | **Updated 2026-12-06:** emailed reset link (Forgot password?), plus admin one-time passwords.                                                                                                                                                                                                                                                                                      |
| Admin                                                    | **Updated 2026-12-06:** Admin page (users, sign-up switch, invites, counts, audit log); `npm run admin`. Day-to-day guide: `docs/running-the-site.md`.                                                                                                                                                                                                                             |
| Time zone                                                | Done: picker in Settings → Account (2.5).                                                                                                                                                                                                                                                                                                                                          |
| Empty-account experience                                 | Done: Getting started card (2.5).                                                                                                                                                                                                                                                                                                                                                  |

---

## 1. Decision to make first: where does it run?

Everything else depends on this. Three options:

|                                 | A. Each friend runs their own copy                              | B. You host one copy for everyone                                                                        | C. Container they run themselves |
| ------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------- |
| How                             | They install Node and run the app (the Windows launcher exists) | One small server with a public https address                                                             | Docker image + one command       |
| Their data                      | Stays on their computer                                         | **On your server**                                                                                       | Stays on their machine           |
| Their Canvas token / Claude key | Never leaves their machine                                      | **You hold the encrypted copies, and you (the operator) hold the key, so you can technically read them** | Never leaves their machine       |
| Setup for them                  | Hard (Node, npm, terminal)                                      | Easy (sign up in a browser)                                                                              | Medium                           |
| Cost / upkeep for you           | None                                                            | Hosting (~$5/mo), backups, updates, being on call                                                        | Packaging work                   |
| Risk to you                     | Low                                                             | You become custodian of friends' grades and tokens                                                       | Low                              |

**Recommendation:** B if your friends are not technical (it is the only option where "just send them a link" works), but go in knowing the trust implication: you will be able to see their data and decrypt their tokens. Say so plainly to them, and keep the surface small (see section 4: feed link first, token optional). If you would rather not hold anyone's secrets, pick C (or A with a one-click installer) and skip sections 3-5.

The rest of the plan assumes **B**, invite-only, a handful of friends (under ~20). Sections marked _(B only)_ can be skipped for A/C.

---

## 2. Workstreams

Sizes: S = under half a day, M = about a day, L = several days.

### 2.1 Per-account Claude API key (M) - DONE

Today `src/lib/syllabus/service.ts` and the sub-task suggester read `ANTHROPIC_API_KEY` globally.

- Add `anthropic_key_enc` (and optional `anthropic_model`) to `student_integrations`; reuse `canvas-store.ts` patterns and `getSecretKey()`.
- `anthropicConfigured()` and `runExtraction()` take the student's key; nothing is read from the environment per request. Same "first account falls back to `.env.local`" rule as Canvas so your own setup keeps working.
- Settings → Syllabi gets a **Claude API key** box (paste, saved encrypted, never shown again, Remove). Validate on save with one tiny request so a bad key fails immediately, not on the first 10 MB upload.
- In-app help: how to get a key, that **they** pay Anthropic directly, and the rough cost (a few cents per syllabus).
- Show the real error when the key is rejected, out of credit or rate limited (today's messages mention `.env.local`).
- Plan suggestions (`src/lib/plan/`) use the same key; without a key they already fall back to templates.

### 2.2 Isolation audit and tests (M) - DONE

Every read and write must be scoped to the signed-in student. The pattern is already followed (`ownsCourse`, `ownedDoc`, the PDF route checks `studentId`), but "followed" needs proof.

- Write one test file that creates **two students** and, for **every server action and route** (`src/lib/actions.ts`, `syllabus/actions.ts`, `canvas/actions.ts`, `semesters/actions.ts`, `/syllabus/[id]/pdf`, course/semester/doc pages), calls it as student A with student B's ids and asserts nothing is read or changed.
- Audit `src/lib/plan/replan.ts`, `AutoSync`, seed/reset scripts (`db:seed --reset` deletes everything: must never be reachable from the web).
- Per-student upload directory (`data/uploads/<studentId>/...`) so a path bug can't cross accounts.
- Delete anything that assumes "one student" (`seed.ts` reads the first student; the "owner = oldest student" fallback in `canvas/config.ts` is intentional and documented).

**Result:** `src/lib/isolation.test.ts` (two students, same course code and same Canvas course id) calls every server action, the PDF route and every id-based reader as A with B's ids, and checks a whole-database snapshot is unchanged. Controls prove the owner can do the same things, and breaking an ownership check on purpose makes the suite fail. No cross-account read or write was found. Hardening done anyway: the Today and Timeline queries for tasks and key dates are now scoped in SQL (they were filtered after reading every student's rows), uploads moved to `data/uploads/<studentId>/` with reads and deletes refused outside the caller's folder (older flat files still open), and a test fails if anything under `src/` imports the seed/reset script or deletes the students table. The `db:*` scripts are local command-line tools for one machine; do not run them on a hosted copy.

### 2.3 Sign-up control (S-M) _(B only)_ - DONE

Shipped: invite-only by default once an account exists. `ALLOW_SIGNUPS` (`true` open, `false` closed, unset invite). Single-use hashed codes in an `invites` table (7-day default expiry) from `npm run invite -- create|list|revoke`. Per-address limits (20 wrong sign-ins / 15 min, 10 sign-ups / hour) with `TRUST_PROXY=true` to read the proxy's X-Forwarded-For. I skipped the shared `SIGNUP_CODE` env var: one mechanism is easier to reason about, and a shared code can't be revoked per person. The policy is enforced inside the account-creation transaction (`createAccount(..., access)`), and the code is spent only when nothing else can fail. Tests: `src/lib/auth/signup.test.ts`. Limits are in memory, so a restart clears them; move them into the database if that matters.

Open sign-up on a public address means strangers can create accounts and upload PDFs to your disk.

- Invite codes: a `SIGNUP_CODE` env var is the quick version (one shared code you give friends); an `invites` table with single-use codes is the better one.
- Per-IP rate limit on sign-up and sign-in (today's throttle is per username only, in memory).
- `ALLOW_SIGNUPS=false` switch to close the door after your friends are in.
- Keep the rule "first account claims existing data" only when the deployment has data and zero accounts; on a fresh deployment it is irrelevant.

### 2.4 Account recovery and deletion (M) - DONE

Shipped: `npm run account:reset`, change password, sign out everywhere, delete account and data (PDFs included), and the privacy note on Settings → Account. The forced change after a reset is a redirect plus a banner, not hard-enforced: the person can still browse until they change it. Tests: `src/lib/auth/recovery.test.ts` and the "account recovery and deletion" cases in the isolation suite.

- **Recovery:** there is no email sending, so start with an admin command: `npm run account:reset -- <username>` prints a one-time password you pass to the friend (and forces a change). Add real email reset (Resend/SMTP + verification) only if friends actually need it.
- **Change password** in Settings → Account (needs current password); **sign out everywhere** (delete all of an account's sessions).
- **Delete my account and data**: cascade already removes rows; also delete the account's PDFs under `data/uploads/` and its saved secrets. Friends will ask for this, and it is the right thing to offer.
- Short privacy note in the app: what is stored, that the operator can read it, how to delete it.

### 2.5 First-run experience (M) - DONE

A brand-new account lands on empty screens that mention the command line.

- Replace `NoData` / `NoCourses` copy; add a 4-step checklist on the Calendar page until done: **time zone → Canvas feed link → Claude key → first syllabus**.
- Time zone picker in Settings → Account (new accounts currently inherit New York, which silently shifts every due date and "today" for anyone else).
- Name the student from the username (or ask for a display name).
- Remove demo-seed dependence from the docs for hosted use.

**Result:** Settings → Account has a time zone picker (validated against the runtime's zone list, with a one-click "use this device's time zone"; saving rebuilds the plan). New accounts see a four-step Getting started card on the Calendar (time zone, Canvas, Claude key, first syllabus) until done or hidden. `students.timezone_set` and `setup_hidden` (migration `0009`) mark progress; every existing student is backfilled as set up. The empty-state copy no longer mentions `db:fresh`/`db:seed`. The student name is already taken from the username at sign-up and is not shown anywhere, so no display-name field was added.

### 2.6 Hardening for a public address (M) _(B only)_ - DONE

Shipped (tests in `src/lib/security.test.ts`, plus an upload-limit case in the isolation suite):

- **Headers** (`src/lib/security-headers.ts`, used by `next.config.ts`): `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and in production builds a Content-Security-Policy and HSTS (180 days, this host only). `X-Powered-By` is off. The CSP allows inline scripts (`script-src 'self' 'unsafe-inline'`) because a nonce would force every page to render per request and lose the static shell; everything else is locked to this site (no framing, no plugins, forms and fetches to self only). The syllabus PDF route is excluded from the site-wide set because built-in PDF viewers dislike a strict policy, and sets its own nosniff / frame / resource-policy headers. Checked on a real `next build` + `next start`: sign-in, Dashboard, Calendar and Settings work with no policy violations.
- **Outbound addresses** (`src/lib/canvas/outbound.ts`): in production, plain http and localhost are refused for Canvas and the calendar feed, and the host is looked up and refused if it resolves to a loopback, private, link-local (cloud metadata), shared or multicast address, so a pasted link can't point the server at itself or its network. Not covered: a hostile DNS server answering differently the second time (needs pinning the connection to the checked address). The paste-time check for IP literals and `.local`-style names was already there.
- **Upload limits** (`src/lib/syllabus/limits.ts`): 20 uploads per account per rolling day and 60 stored per account, on top of the 10 MB and `%PDF` checks. Extraction failure text was already sanitised (tests exist).
- **Secrets**: tests that run every Canvas and calendar-feed failure mode with the token and feed code planted in the error and check none reaches the message, plus source scans: no `console.*` in app code, no `NEXT_PUBLIC_` variables, no browser component that reads the environment or imports secret-holding modules.
- **Dependencies**: `npm audit` now reports 0 (the two moderate findings came through the Anthropic SDK's webhook helper, which this app doesn't use; SDK 1.16 -> 1.17 cleared them). Run `npm audit` and `npm outdated` monthly.
- Still on the host (2.7): request logging must not record request bodies (the app sends passwords and tokens in form posts), and https in front.

- Security headers in `next.config.ts` (`headers()`): CSP, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- Remove the plain-http/localhost allowance in `canvas/client.ts` and `ics.ts` for production builds (it exists only for local test servers).
- Upload limits: keep the 10 MB cap and `%PDF` check, add a per-account daily upload count, and make sure extraction failures can't leak file paths.
- Confirm nothing logs secrets: tokens and feed links are already kept out of error text; add a test that scans thrown messages. Make sure the host's request logging doesn't record form bodies.
- `npm audit` and dependency updates on a schedule.
- Cookies: already `httpOnly`, `sameSite=lax`, `secure` in production. Needs https in front (below).

### 2.7 Deploy and operate (L) _(B only)_ - PREPARED, NOT YET DEPLOYED

Host chosen: Fly.io. Written and checked here: `Dockerfile`, `.dockerignore`, `fly.toml`, `deploy/docker-entrypoint.sh` (fixes volume ownership, applies a requested restore, starts the daily backup loop and `next start` as the unprivileged `node` user), `deploy/restore-pending.sh`, a `/healthz` route (public, database check only), `src/lib/backup.ts` + `npm run backup` (`VACUUM INTO`, atomic, newest 7 kept), `TRUST_PROXY=fly` (reads Fly's `Fly-Client-IP`), `tsx` moved to runtime dependencies so the invite/reset/backup commands run on the server, and the runbook `docs/deploy.md` (setup, data move, invites, backups on three layers, restore, uptime monitor, troubleshooting). Tests: `src/lib/backup.test.ts`, `src/lib/deploy.test.ts`. Verified without Docker or Fly by building a clean copy with `npm ci --ignore-scripts`, `next build`, `npm prune --omit=dev`, then `next start` on an empty data folder (health check, migrations, backup and invite commands all work). **Not verified:** the Docker image itself and a real Fly deploy (no `flyctl` or Docker on this machine), and Fly's `Fly-Client-IP` behaviour. Still the owner's: create the Fly account and card, set `APP_ENCRYPTION_KEY`, run `fly deploy`, set an uptime monitor, test one restore, and do one pull of an off-site copy.

Original notes:

- Host: one small VM or a platform with a **persistent volume** (Fly.io, Railway, a $5 VPS). The app uses SQLite and local files, so it must run as **a single instance** (the sign-in throttle and sync locks are in memory). Don't scale horizontally.
- `next build && next start` behind https (Caddy or the platform's proxy). Set `APP_ENCRYPTION_KEY` in the host's secret store, **not** on the data volume, so a stolen disk/backup doesn't contain both the ciphertext and the key.
- Volume layout: `data/app.db` (+ WAL), `data/uploads/`.
- **Backups:** nightly `VACUUM INTO` copy of the database plus the uploads folder, kept off the server; test a restore once. Back up the encryption key separately, because without it every saved token is unreadable (people just paste them again, but know it).
- Long requests: syllabus reading runs inside the upload request (up to about a minute). Check the platform's request timeout; if it bites, move extraction to a background job with a status page (L).
- Uptime check and an alert if the process dies; a one-page runbook (restart, restore, rotate key).

### 2.8 Pilot and iterate (ongoing)

- Pilot with 2-3 friends first, in person or on a call: watch them go through sign-up, feed link, key, syllabus. Every place they get stuck is a bug in the first-run flow.
- Then widen. Revisit email reset, background extraction, and a small admin page (list accounts, disable one).

---

## 2.9 Dashboard, GPA and grade scale (added on request) - DONE

Courses became the **Dashboard** and sits before Calendar in the menu. It leads with the newest semester's GPA and the cumulative GPA. Per-student grade scale and GPA points live in `students.grade_scale` (null = Babson defaults), graded credits in `courses.graded_credits` (migration `0010`); logic is in `src/lib/gpa.ts`.

---

## 3. Suggested order

1. **Decide A/B/C** (you).
2. **2.2 Isolation tests** and **2.1 Per-account Claude key** (can go in parallel; neither needs hosting).
3. **2.5 First-run** + **2.4 Recovery/deletion**.
4. **2.3 Invites** + **2.6 Hardening**.
5. **2.7 Deploy**, then **2.8 Pilot**.

Nothing before step 5 exposes the app to anyone but you, so it is safe to build in this order on your own machine.

## 4. Things worth knowing before you invite anyone

- **Feed link first, token optional.** The Canvas calendar feed link gives every due date and is available to every student. API tokens give scores and grading groups but many schools disable student tokens, and a token can do anything the student can in Canvas. Tell friends to start with the feed, and that you (as host) would hold anything they paste.
- **Their grades come from where?** Without a token the app has due dates only; scores are entered by hand or come from Canvas if a token works. Set that expectation up front.
- **Terms.** Check your school's rules on third-party tools and Canvas tokens before inviting classmates from the same school.
- **Money.** Each friend's Claude usage is billed to their own Anthropic account; hosting is yours.
- **Liability is small but real.** You will hold other people's grades. Keep the circle small, be upfront about it, and offer delete-my-data.

## 5. What would change my recommendation

- Friends are comfortable with a terminal -> option A/C is less work and puts no secrets with you.
- More than ~20 people or any strangers -> move off SQLite-on-one-box, add real email, an admin page and a proper privacy policy before opening.
