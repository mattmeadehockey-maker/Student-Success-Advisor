# Security overview and data map

Written 2026-12-18 from the code and settings as they are on the live site (Fly release v197). Every row says where to
look to check it. Anything not yet true is marked **Not yet**. This is a draft for Matt to review before it goes to
anyone outside; it is not a promise until he approves it.

## 1. What the system is

A web app (Next.js) run by one person on Fly.io, one machine in the US (region `ewr`, New Jersey), one encrypted-in-transit
site at `https://studentsuccessadvisor.com`, one SQLite database on a Fly volume, uploaded PDFs on the same volume.
It **only advises**: it never registers, drops or changes anything in Workday, Canvas or any school system, and every
connection to school systems is read-only.

```
Student / advisor / administrator browser
        │  HTTPS only (HSTS, force_https)
        ▼
Fly.io edge ──► one app machine (Node, Next.js)
                  ├── SQLite database  (volume /app/data, encrypted at rest by Fly's volume)
                  ├── uploaded PDFs    (same volume, per student folder)
                  ├── daily database copies (same volume, newest 7)
                  └── outbound, read-only or send-only:
                        Google Gemini   (AI answers, PDF reading)      ← institution's own paid key when a school pays
                        Resend          (sending email)
                        Canvas          (read-only, student's or institution's key)    Not yet used with a real school
                        Microsoft Entra (sign-in: name, email, id only)                Not yet used with a real tenant
                        Workday         (read-only report)                             Not yet used with a real tenant
                        Cloudflare R2   (encrypted off-site backup)                    Not yet turned on
```

## 2. Who can see what (access control)

| Role | Sees | Never sees | Enforced in |
| --- | --- | --- | --- |
| **Student** | Own data only | Anyone else's | Every query is scoped by `student_id`; guards in `src/shared/auth/guards.ts` |
| **Advisor** | For students assigned to them, only after the school's data agreement is switched on: name, course letter grades and percents, missing-assignment count, a few alerts, last activity, degree progress and draft plan, what the student chose to send | A student's AI chats, journal, notes, files, syllabi, Canvas announcements/pages/files | `requireAdvisorOf(studentId)`; the advisor AI is given only that field list (`src/shared/institution/advisor-ai.ts`) |
| **Administrator** (primary and others) | Their institution's people, groups, seats, announcements, activity record, totals for groups of 3 or more; name, email, advisor, groups, expected graduation date, join date, active or on leave | Grades of a single student (unless also that student's advisor), chats, journal, notes, files | `requireAdministrator`; tests in `src/shared/auth/guards.test.ts` |
| **Owner** (site owner) | Account list (name, email, institution, sign-up and last-use dates, email settings); can switch an account off, reset a password, delete an account; read-only support view of one institution, which is recorded in that institution's record | Passwords (hashed); AI chats (only a thumbs-rated answer a student chose to send, without a name) | `requireOwner`; Privacy page, "What the site owner can and can't do" |
| **Server access** | The owner has Fly access and holds the encryption key, so can technically read stored data | | Disclosed on the Privacy page; used only to run, secure and fix the site |

Institutions are separated by `institution_id` on every institution table. After a license ends, every account and record
of that institution is deleted 30 days later and a test fails if any new institution table keeps rows
(`src/shared/institution/license-end.test.ts`).

## 3. Data inventory

| Data | Where | Protection | Kept for | Who can read it |
| --- | --- | --- | --- | --- |
| Name, email, password | `accounts`, `students` | Password: scrypt hash (N=16384, r=8, p=1, random salt, constant-time compare). Never stored in plain text | Until the account is deleted | Student; owner sees name and email only |
| Sign-in sessions | `sessions` | Cookie token is random, only its SHA-256 is stored; cookie is httpOnly, SameSite=Lax, Secure in production; 400-day life | Until sign-out, password change, or account switched off | The device holding the cookie |
| Courses, assignments, scores, GPA inputs | `courses`, `assignments`, … | Database on the encrypted volume; scoped by student | Until deleted by the student, or 30 days after leaving or license end | Student; advisor sees summaries |
| Journal, saved AI chats, notes | database | As above | As above | The student only |
| Uploaded PDFs (syllabi, transcript, degree report) | `/app/data/uploads/<student>/` | On the encrypted volume; PDF check by file header, 10 MB limit, per-day upload limits | Until deleted by the student; transcript and degree-report PDFs are read and not kept | The student |
| Canvas tokens, institution Gemini key, Microsoft and Workday secrets | database | AES-256-GCM with a key held outside the database (`APP_ENCRYPTION_KEY` or `secret.key`); never shown again after saving | Until removed or the account or institution is deleted | Only the server, to make the connection |
| Calendar feed address | database | Encrypted; the link itself works without sign-in by design and can be stopped | Until stopped | Anyone with the link |
| Personal email (optional) | `accounts` | Confirmation link; used only to get back in and for closing notices | Until deleted | Student |
| Advisor notes, tasks, announcements, activity record | institution tables | Scoped by institution; notes visible to the advisor and, after reassignment, the new advisor | Deleted 30 days after the license ends | See section 2 |
| Email delivery | Resend | HTTPS; emails carry links, not grades, except score and goal alerts a student turned on | Resend's retention | Resend, the recipient |
| AI requests | Google Gemini | HTTPS; the institution's own paid key for students at an institution; not used to train models (see Privacy page) | Per the key owner's agreement with Google | Google (processor) |
| Usage and health records | `usage_events`, `health_events`, `admin_events` | Counts and error notes; no grades, chats or journal text | Not set; **no automatic pruning yet** | Owner |
| Backups | `/app/data/backups` (newest 7); Fly volume snapshots (30 days); optional encrypted R2 copy | Local and snapshot copies are **not** separately encrypted beyond the volume; the R2 copy is encrypted with `BACKUP_KEY`. **R2 copy is Not yet turned on** | See left | Owner |

## 4. Controls, with evidence

| Area | Control | Evidence |
| --- | --- | --- |
| Transport | HTTPS only, HSTS (180 days) | `fly.toml` `force_https`; `src/shared/lib/security-headers.ts` |
| Browser protections | Content-Security-Policy (default and connect only to this site, no framing, no plugins), `X-Frame-Options: DENY`, `nosniff`, referrer policy, permissions policy (camera, microphone, location off) | `security-headers.ts` and its test |
| No third-party trackers | The policy blocks loading from other sites; analytics are the site's own counters, no outside service | CSP above; `docs/growth/how-it-works.md` |
| Passwords | scrypt; 8 to 128 characters; NFKC normalised; unknown usernames cost the same time (decoy hash) | `src/shared/auth/password.ts`, `validate.ts` |
| Brute force | 5 wrong passwords per username locks 15 minutes; 20 failures per address per 15 minutes; 10 sign-ups per address per hour; daily limits on AI, uploads and files. Kept in memory on the single machine | `throttle.ts`, `rate-limit.ts` |
| Sessions | Hashed in database; cleared on password change; disabled accounts end at once; sign out deletes the row | `src/shared/auth/accounts.ts`, `account-actions.ts` |
| Request forgery | Server actions use Next.js's built-in same-origin check; cookie is SameSite=Lax | Next.js; `constants.ts` |
| Two-step sign-in (live v198; Owner turns it on) | Authenticator-app code (RFC 6238) and 8 one-time recovery codes after the password; secret encrypted at rest; each code works once; the emailed sign-in link and school sign-in stop at the same second step; on and off are in the Owner audit log. Offered to the Owner now | `src/shared/auth/mfa.ts`, `mfa-actions.ts`, `mfa.test.ts` |
| Single sign-on | Microsoft Entra (OpenID Connect), single tenant, `openid profile email` only; MFA is Entra's | `src/shared/institution/sso` ; **not yet tried with a real tenant** |
| Secrets at rest | AES-256-GCM, key outside the database | `src/shared/secrets/crypto.ts`, `key.ts` |
| Separation of schools | `institution_id` on every institution table; staff pages need an approved, active staff row for that institution; advisors see only assigned students | `guards.ts`, `assignments.ts`, tests |
| Audit trail | Owner actions (`admin_events`), support views and institution events (`institution_events`), advisor and Administrator activity incl. AI questions (`advisor_activity`), assignment history | `drizzle/0021`, `0081`, `0083`; the Administrator's Activity tab |
| Deletion | Student can delete their account at any time (data gone at once, backups age out within 30 days); license end deletes everything after 30 days with a data download link; deletion rehearsed on a copy of the live database 2026-12-18 | `license-end.ts`, `license-end.test.ts`, `docs/progress.md` |
| Updates and dependencies | 0 known vulnerabilities in production dependencies on 2026-12-18 (`npm audit --omit=dev`); Next.js 16.5 | run `npm audit` |
| Testing | 196 test files, 1,909 tests, run before every deploy; deploy from a clean checkout after a backup | `docs/release-checklist.md`, `docs/progress.md` |
| Backups | Daily database copy (newest 7), Fly volume snapshots daily for 30 days, an on-demand copy before every deploy | `docs/deploy.md` section 5 |
| Privacy by design | Advisors and Administrators cannot see chats, journal, notes, files or syllabi; groups under 3 are hidden in totals; the AI an advisor uses gets only advisor-visible fields | Privacy page; `advisor-ai.ts` |

## 5. Known gaps (the honest list)

| # | Gap | Why it matters | Plan |
| --- | --- | --- | --- |
| 1 | **Multi-factor sign-in is live for the Owner (authenticator app and recovery codes; deployed v198) once the Owner turns it on, and Administrators, advisors and students without school sign-in do not have it** | The Owner account can read everything | Turn it on for the Owner account; then offer it to Administrators without SSO. Schools with Entra get their own MFA |
| 2 | **No incident-response plan adopted yet** | Institutions ask for one | Draft written: `incident-response-plan.md`; needs Matt's adoption and one drill |
| 3 | **Off-site encrypted backups are not on** | Losing the volume and Fly together would lose everything | `docs/owner-todo.md` item 1 |
| 4 | **No external monitor** | Nobody is told if the site is down | `docs/owner-todo.md` item 1 |
| 5 | **No independent penetration test, no SOC 2** | Larger buyers require it | Budget for a small third-party test before the second institution |
| 6 | **Sessions last 400 days with no idle timeout** | A lost device stays signed in | Shorten (for example 30 days, 8 hours idle for staff) |
| 7 | **scrypt cost N=16384 is below the current OWASP recommendation (N=131072)** | Faster offline guessing if the database leaked | Raise the cost; old hashes still verify (the hash records its own cost) and can be upgraded on next sign-in |
| 8 | **Content-Security-Policy allows inline scripts** (`'unsafe-inline'`) | Weaker protection if a script were injected | Moving to per-request nonces would end the static pages; documented trade-off in `security-headers.ts` |
| 9 | **Sign-in limits live in memory, one machine** | A restart resets them; cannot scale out | Move to the database if the site ever runs on more than one machine |
| 10 | **Single machine, single database file** | One failure is an outage; recovery is a manual restore (up to 24 hours of changes lost) | Acceptable for a pilot; written into the plan; test a restore |
| 11 | **Usage and health records are never pruned** | Collects more than needed over time | Add a retention job (for example 13 months) |
| 12 | **Local backups and snapshots are protected only by the volume's encryption** | A copy taken off the volume (the owner's own computer) is plain | Encrypt the on-demand copies like the R2 ones, or keep them only on an encrypted disk |
| 13 | **Workday, Canvas and Microsoft connections are built and tested but never run against a real tenant** | Unknown real-world differences | Sandbox first, as `docs/org/babson-it-request.md` proposes |
| 14 | **Volume encryption at rest is Fly's claim, not verified by us** | | Ask Fly for their current statement and attach it |
