# Student Success Advisor

An advising platform for small colleges. Students and their academic advisors turn academic information (grades, due dates, degree progress, school rules) into clear next steps, and the site owner can run several institutions side by side. For a student it pulls courses into one place: where each grade stands against the target, what to do next, a calendar of what's due, progress toward the degree, and an AI Advisor that answers from the student's own grades and school documents. Schools can also use it for their advising office (see [For schools](#for-schools)).

The live site is at **studentsuccessadvisor.com**; the logo reads "Student Success ADVISOR". You can also run it on your own machine: data lives in a local SQLite file (`data/app.db`). You sign in with your email and a password (see [Accounts](#accounts)).

## Site map

The menu has Ask Advisor, Gradebook and Calendar, then Files and Journal (set apart as secondary pages), then Demo. Settings and Notifications are not in the sidebar: the top bar has a bell (unread count, opens Notifications) and an account menu (You, Settings, Privacy, Sign out), and the Settings overview links to every settings page. The owner also gets Owner. Advisors and Administrators at an institution are staff accounts with their own area (`/advising`, `/institution`) and no student menu. Pages that show a semester carry it in the address (`?semester=<id>`), and the semester picker at the top changes it.

**Past semesters can be filled in by hand** (Gradebook → Courses → Earlier semesters). Each past course has **Edit grade, credits, note** (what you type counts for GPA in place of the transcript's value), **Track assignments and scores** (makes it a normal course you can add assignments to under its Assignments tab; the final grade still comes from the transcript), and **Remove** if you added it yourself. **Add a past course** at the bottom adds a course the transcript lacks, in an existing or new semester. Uploading a newer transcript keeps everything entered by hand.

Warnings and finding boxes have a **Dismiss** button; dismissed ones stay hidden in that browser until you bring them back under **Dismissed warnings** on **Settings → Checks and backups**.

| Page              | Address                                                                                                                                       | What is on it                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ask Advisor**   | `/`                                                                                                                                           | The Advisor chat about your grades, degree and school rules, with a "Where you stand" panel beside it (courses, GPA, what is due soon); setup and next steps for new accounts. A floating button opens the same chat on every page. Tasks from your academic advisor show above the chat, with a tick box                   |
| **Gradebook**     | `/gradebook`                                                                                                                                  | Tabs: **Courses** (GPA cards, semesters with their courses, earlier semesters), **GPA** (`?tab=gpa`), **Degree** (`?tab=degree`: requirements and the plan to graduation) |
| ↳ a course        | `/courses/<id>`                                                                                                                               | Tabs: **Outlook** (what-if sliders), **Breakdown**, **Assignments** (`?tab=breakdown`, `?tab=assignments`)                                                                |
| **Calendar**      | `/calendar`                                                                                                                                   | Month and list views (`?view=list`), events you add, and **Needs review** for course-site changes                                                                         |
| **Journal**       | `/journal`                                                                                                                                    | Journal entries (the floating button adds one from any page) and your habits                                                                                              |
| **Files**         | `/files`                                                                                                                                      | Syllabi, transcripts, the degree report and school documents (see [Files](#files))                                                                                        |
| **Settings**      | `/settings`                                                                                                                                   | Overview, You, School site, Syllabi and transcript, Grades and GPA, Alerts and sharing, Privacy, Your own AI key, Checks and backups, and one screen per course           |
| **Notifications** | `/notifications`                                                                                                                              | What the site told you, with a badge for unread ones                                                                                                                      |
| **Demo**          | `/preview`                                                                                                                                    | A sample student or a brand-new account, with made-up data (see [Demo](#demo))                                                                                            |
| **Owner**         | `/owner`                                                                                                                                        | The site owner only (see [Owner](#owner))                                                                                                                                         |
| **My students** (staff) | `/advising` | Advisors (and Administrators who advise) at an institution whose data agreement is signed (see [For schools](#for-schools)) |
| (no menu item)    | `/syllabus/<id>`, `/transcript`, `/transcript/<id>`, `/library/<id>`, `/login`, `/signup`, `/join/<institution>`, `/welcome`, `/pilot`, `/healthz` | Syllabus review, transcript history and review, a library document, sign-in, sign-up, a school's join page, the public welcome and pilot pages, health check              |

Old addresses (`/courses`, `/progress`, `/planner/*`, `/plan`, `/insights/*`, `/data`, the Habits tab) redirect to their new pages; the list is in `next.config.ts`.

**Names.** Every label, heading, message and code identifier uses the words in [docs/glossary.md](docs/glossary.md) (course, semester, score, grade, category, kind of work…). Its second table maps the old page and section names to the new ones.

## Setup

Requires Node.js 22 or later (developed on Node 24).

```bash
npm install --ignore-scripts             # see note below
node node_modules/esbuild/install.js
npm run db:seed     # loads a demo student with 4 made-up courses, to look around
npm run dev         # http://localhost:3000
```

When you're ready for your own courses, run `npm run db:fresh`. It deletes the demo data and leaves an empty dashboard with your computer's time zone (and your daily cap, if you changed it). Then create your account at http://localhost:3000/signup. The quick setup (see [Getting started](#getting-started-a-new-account)) walks you through adding courses. You can skip the demo entirely by running `db:fresh` instead of `db:seed`.

The database is created and migrated automatically the first time the app or a script opens it.

Why `--ignore-scripts`: the SQLite driver (`better-sqlite3`) ships ready-made builds for Windows, macOS and Linux, but a plain `npm install` still tries to compile it, which fails on Windows without Visual Studio's C++ tools. Skipping install scripts avoids that; esbuild's setup step is then run by hand. On a machine with build tools, plain `npm install` works too.

### Launching on Windows

Double-click **Launch Dashboard.cmd** in the project folder. It installs packages on the first run, creates an empty dashboard if there's no database yet, starts the app and opens http://localhost:3000 in your browser once it's ready. Keep its window open while you use the app; closing it stops the app. If the app is already running, double-clicking it again just opens the browser.

## Scripts

| Command                               | What it does                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                         | Dev server                                                                                                                                        |
| `npm run build` / `npm start`         | Production build / serve it                                                                                                                       |
| `npm test`                            | Unit tests (Vitest); `npm run test:watch` re-runs on save                                                                                         |
| `npm run lint`                        | ESLint                                                                                                                                            |
| `npm run typecheck`                   | TypeScript check                                                                                                                                  |
| `npm run backup`                      | Write a consistent copy of the database to `data/backups` (the server does this daily)                                                            |
| `npm run invite -- create "Sam"`      | Make a one-time sign-up code (also `list`, `revoke <id>`)                                                                                         |
| `npm run account:reset -- <username>` | Print a one-time password for an account that forgot theirs                                                                                       |
| `npm run db:seed`                     | Seed the demo student (only into an empty database)                                                                                               |
| `npm run db:reset`                    | Delete all data and reseed the demo                                                                                                               |
| `npm run db:fresh`                    | Delete the demo and start an empty dashboard for your own courses. Refuses if you've added courses; `npm run db:fresh -- --yes` deletes those too |
| `npm run db:generate`                 | Generate a migration after editing `src/shared/db/schema.ts`                                                                                      |
| `npm run db:studio`                   | Browse the database in Drizzle Studio                                                                                                             |

## Running the checks

Run all four before committing; each must finish with no errors:

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm test            # every *.test.ts under src/
npm run build       # production build: catches server/client boundary and prerender errors the others miss
```

**CI:** GitHub Actions (`.github/workflows/ci.yml`) runs the same four commands on every push and pull request, on Node 24 with `npm ci --ignore-scripts`. It has no secrets and does not deploy. Dependabot (`.github/dependabot.yml`) opens a weekly pull request for npm and Actions updates, with minor and patch updates grouped.

Format only the files you touched: `npx prettier --write --print-width 120 <files>`.

Tests sit next to the code they cover (`grade-chart.tsx` → its tests in the same folder). A folder of closely related modules has one test file named after the folder (`canvas/canvas.test.ts`). Tests never touch `data/app.db`: database tests open a throwaway SQLite file, and statistics tests use the made-up semesters in `src/shared/stats/test-fixtures.ts`. `src/shared/config.test.ts` pins every default in the config, so changing one is always deliberate.

## Environment variables

Put these in `.env.local` (never committed). All are optional; each turns on the feature it is used for.

| Variable                                                 | Used for                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_PATH`                                          | SQLite file location. Default `data/app.db`.                                                                                                                                                                                                                                                                                                                        |
| `GEMINI_API_KEY`                                         | Optional. A Gemini key for the first account only, until it saves one in **Settings → Your own AI key**; other accounts never use it.                                                                                                                                                                                                                               |
| `GEMINI_DOC_MODEL`                                       | Model for reading syllabi and transcripts. Default `gemini-3.6-flash`; `GEMINI_DOC_FALLBACK_MODEL` (default `gemini-2.5-flash`) is tried when it keeps failing.                                                                                                                                                                                                     |
| `GEMINI_MODEL`                                           | Model for study steps and other short wording. Default `gemini-3.5-flash-lite`. `GEMINI_CHAT_MODEL` sets the Advisor chat model (default `gemini-3.6-flash`); `GEMINI_EMBED_MODEL` (default `gemini-embedding-001`) is used to search documents by meaning.                                                                                                         |
| `HOSTED_GEMINI_API_KEY`                                  | Secret. The site's own Gemini key, used for accounts that have no key of their own. Each account gets 20 hosted chats a day and 5 document readings a week, and the whole site is capped each month (`HOSTED_GEMINI_MONTHLY_CAP`, default 3000). An admin can also choose the site key on **Owner → Platform → Site**.                                              |
| `ALLOW_SIGNUPS`                                          | Who may create an account once the first one exists, until an admin picks on **Owner → Platform → Site** (which then wins). Unset = invite code needed (see [Accounts](#accounts)); `open`/`true` = anyone; `closed`/`false` = nobody.                                                                                                                              |
| `RESEND_API_KEY`                                         | Secret. Sends every email (confirm your email, reset your password, and the [Email](#email) system) through [Resend](https://resend.com). Without it, development prints the emails (with their links) to the server console and production sends nothing. `RESEND_WEBHOOK_SECRET` signs Resend's delivery reports (bounces, complaints) to `/api/webhooks/resend`. |
| `EMAIL_FROM`                                             | Who emails come from, e.g. `Student Success Advisor <no-reply@yourdomain.com>`. The domain must be verified in Resend. Default: Resend's test sender, which only delivers to your own Resend account's address.                                                                                                                                                     |
| `APP_URL`                                                | The site's public address, used for the links in emails (never the request's Host header). Default `http://localhost:3000`.                                                                                                                                                                                                                                         |
| `REDIRECT_FROM_HOSTS`                                    | Comma-separated hosts (e.g. `ssadvisor.fly.dev,www.studentsuccessadvisor.com`) whose visitors are sent to `APP_URL`, same path. Unset = no redirect. Never applies to `/healthz`.                                                                                                                                                                                   |
| `TRUST_PROXY`                                            | Lets the per-address sign-in and sign-up limits tell visitors apart behind a proxy: `fly` on Fly.io (uses Fly's `Fly-Client-IP`), or `true` for exactly one proxy that appends to `X-Forwarded-For`. Never set it when the app is reachable directly: anyone could fake the headers.                                                                                |
| `APP_ENCRYPTION_KEY`                                     | Optional. Any string of 16+ characters used to encrypt the saved course-site links, tokens and AI keys in the database. Without it, a random key is created once in `data/secret.key`.                                                                                                                                                                              |
| `BACKUP_KEY`                                             | Secret. Encrypts the nightly off-site backup (database copy and syllabus PDFs) pushed to S3-compatible storage. Keep it somewhere that survives the server, or the copies can't be opened. See [docs/running-the-site.md](docs/running-the-site.md).                                                                                                                |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Turn on phone (web push) alerts. Without them the Phone alerts card stays off.                                                                                                                                                                                                                                                                                      |
| `CANVAS_BASE_URL`, `CANVAS_TOKEN`, `CANVAS_ICS_URL`      | Old way to connect Canvas. Still honoured for the first account until it saves a connection in **Settings → School site**; after that they are ignored and can be deleted.                                                                                                                                                                                          |

Restart `npm run dev` after changing `.env.local`. Keys are read only on the server; the Settings page shows whether each one is set, never its value.

## Config reference

Every number the analysis uses lives in [src/shared/config.ts](src/shared/config.ts), grouped by section, each with a comment saying what it means and its unit. Change one there and every page, statistic and empty-state message that uses it follows.

| Section                         | Main settings                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Letter cutoffs and GPA points   | `DEFAULT_GRADE_SCALE` (A ≥ 93 … F), `BABSON_POINTS`, `FALLBACK_PASSING_PERCENT` (60)                                  |
| How many scores a finding needs | `CONFIDENCE_THRESHOLDS` (5 / 15 / 30 scores for low / medium / high), `DRIVER_MIN_GROUP`                              |
| What a score means              | `SUSPECT_DROP` (40 points)                                                                                            |
| Momentum and consistency        | `MOMENTUM_WINDOW`, `MOMENTUM_MARGIN`, `CONSISTENCY_CUTOFF`                                                            |
| When a difference is real       | `SPILLOVER_CLEAR_GAP`, `WATCH_MARGIN`, the gradebook-audit and outlier limits                                         |
| Timing and busy weeks           | `TIMING_*_HOURS`, `JOURNAL_WINDOW_DAYS`, `BUSY_WEEK_HOURS` (18), `BUSY_WEEK_EXAMS` (2)                                |
| Study hours                     | `BIG_ITEM_SHARE` (10%): an assignment without an hour estimate counts as bigger work at this share of the final grade |
| Freshness                       | `GRADES_STALE_MS` (24 h), `CANVAS_AUTO_SYNC_AFTER_MS` (6 h)                                                           |

Input limits, security settings (sign-in throttling, password cost, sessions) and chart padding are kept next to the code they protect, not in the config. The colour and size tokens (`--chart-sm/md/lg`, the light and dark palettes) are in `src/app/globals.css`. The light/dark switch is in the page header; the choice is saved in the browser (`localStorage.theme`); with none saved the app follows the device.

**The course site is connected in the app, not in `.env.local`:** open **Settings → School site**, pick your site (Canvas, Moodle, Blackboard, Brightspace, or a Google, Outlook or Apple calendar), paste the link and press **Save**. Each account keeps its own connection. The calendar feed link and the token are stored encrypted (AES-256-GCM, key outside the database) and are never shown again or logged; the page shows only the Canvas host and whether each piece is saved. Use the token, the calendar feed, or both. With both, the token is used and the feed covers any linked course the token can't reach. A student covered by a school may find the site already chosen (see [For schools](#for-schools)).

### Getting a Canvas API token

1. The Canvas address is what you see in the browser when you're signed in to Canvas, up to the first `/`, for example `https://school.instructure.com` (pasting any page from Canvas works; only the site part is kept).
2. In Canvas, click **Account** (your profile picture) → **Settings**.
3. Under **Approved Integrations**, click **+ New Access Token**. Enter a purpose ("student dashboard") and, if you like, an expiry date, then **Generate Token**.
4. Copy the token right away; Canvas shows it only once.
5. In the app, go to **Settings → School site**, paste the token into **Canvas key** and the address into **Your Canvas web address**, and press **Save**.

The token can do anything you can do in Canvas, so treat it like a password. This app only reads (courses, assignment groups, assignments and your submissions). Delete it from the same Settings page to revoke it. Some schools turn off student tokens; if there's no **New Access Token** button, use the calendar feed.

### Getting the Canvas calendar feed URL

1. In Canvas, open **Calendar** (left menu).
2. In the right-hand sidebar, click **Calendar Feed**, then copy the link shown (it ends in `.ics`).
3. In the app, go to **Settings → School site**, paste it into **Paste the link here** (it looks like `https://school.instructure.com/feeds/calendars/user_abc123.ics`) and press **Save**. That alone is enough; the Canvas address is worked out from it.

The link contains a private key that lets anyone read your calendar, so keep it secret. The app never shows or logs it. Only `https://` links to a public Canvas site are accepted (not localhost or private network addresses). The feed only has titles and due dates: no points, scores or categories.

### Getting a Gemini API key (free)

1. Sign in at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) with a Google account and choose **Create API key**. No card is needed.
2. In the app, go to **Settings → Your own AI key**, paste it into **Gemini API key** and press **Save key**. It is checked with Google first (a wrong key is refused), then stored encrypted and never shown again. Each account uses its own key, so each person uses their own free-tier quota.

A key is optional. Without one, an account uses the site's included AI (see `HOSTED_GEMINI_API_KEY` above) within a daily and weekly allowance. A student covered by a school may be using the school's AI key instead, within a monthly allowance; a key of the student's own removes the allowance. The Your own AI key page says which one is in use.

Reading one syllabus is a single request, well inside the free tier.

## Accounts

Sign up at `/signup` with an email address and a password (8 characters or more). Sign in with the same email and password. A username is made from the email and shown in **Settings → You**; older accounts may still sign in with their username, so the sign-in box takes either. A person at a school can also sign in with Microsoft (see [For schools](#for-schools)).

- **Confirm your email.** Every account after the first gets an email with a link (it works once, for 24 hours). Until it is clicked, the account sees only a "check your email" page, which can send the link again (once a minute) or fix a mistyped address. The link opens a page with a **Confirm my email** button, so email scanners that open links can't use it up. Sign-ups never confirmed are removed after 7 days, freeing the username and address. Accounts that existed before this was added count as confirmed.
- **First account keeps your data and runs the site.** When no account exists yet, the first sign-up takes over the existing student (courses, grades, settings), needs no code or email confirmation, and is an **admin**. Every later account starts empty.
- **Owner page.** Admins get an **Owner** item in the menu (see [Owner](#owner)); it was called Admin until 2026-12-15, and the old `/admin` addresses redirect. `npm run admin -- grant <username>` (or `revoke`, `list`) is the way in if no admin can sign in. The Owner can turn on **two-step sign-in** (an authenticator-app code after the password, plus 8 one-time recovery codes) in Settings → You; `npm run admin -- mfa-off <username>` turns it off for an account that lost its phone and codes.
- **Who can sign up.** Chosen on **Owner → Platform → Site**: open (anyone with the link), invite only, or closed. Until an admin picks, `ALLOW_SIGNUPS` decides (`open`/`true` = anyone, `closed`/`false` = nobody, unset = invite code). Make a code with `npm run invite -- create "Sam"` (it works once, for 7 days, or `--days 30`); the code is shown only then, so copy it and send it privately. Friends type it on the Create account page. `npm run invite -- list` shows who has been invited and what became of each, and `npm run invite -- revoke <id>` deletes one that is unused. Only a hash of each code is stored. Students can no longer invite classmates (switched off 2026-12-15 while new individual accounts are frozen; links already made were expired). A school's students join through the school's own page (see [For schools](#for-schools)).
- **Per-address limits.** One address gets 20 wrong sign-in passwords per 15 minutes and 10 sign-up attempts per hour, on top of the per-account lock. Counted in memory, so they reset when the server restarts. They need `TRUST_PROXY=true` behind a proxy; without it, every visitor shares one address, which is fine on your own machine but not for a shared host.
- **Stays signed in.** After signing in, a cookie (`ssa_session`, httpOnly) keeps you signed in. Its lifetime is renewed on every visit, up to the 400-day maximum browsers allow, and the session itself never expires on the server. **Settings → You → Sign out** ends it.
- **Change password / sign out everywhere / delete account.** Password and sign-out are in **Settings → You**; deleting the account is in **Settings → Privacy**. Changing the password needs the current one and signs out every other browser. **Sign out everywhere** ends all of the account's sessions. **Delete my account and data** needs the password and a tick-box, then removes the account, its courses, grades, syllabi (including the PDFs) and saved keys. It cannot be undone. **Settings → Privacy** also shows what the Advisor can read and has a data download.
- **Forgot password.** **Forgot your password?** on the sign-in page emails a reset link (it works once, for 1 hour). The page answers the same whether or not the address has an account. Setting the new password signs out every browser. As a fallback, an admin can make a one-time password on the Admin page, or run `npm run account:reset -- <username>` on the server.
- **Passwords** are stored as salted scrypt hashes; session tokens are stored as SHA-256 hashes, so the database never holds a usable password or token. Five wrong passwords for an account lock sign-in for it for 15 minutes.
- **Hosting:** [docs/deploy.md](docs/deploy.md) is the step-by-step guide for setting up one copy on Fly.io (setup, backups, restore), and [docs/running-the-site.md](docs/running-the-site.md) is the day-to-day guide (shipping updates, email, your own domain, the Admin page, handling abuse).
- **Security headers:** production builds send a Content-Security-Policy, HSTS and the usual frame, referrer and content-type headers. Run the app behind https; configure your host or proxy not to log request bodies.
- **Plain HTTP:** the cookie is marked `secure` only in production builds. If you serve `next start` over plain http on another machine, browsers will drop it; use https or localhost.

## Getting started (a new account)

A new account opens a quick setup of 5 steps. Every step after the first can be skipped, it remembers where you stopped, and a **Finish setup** bar on the Advisor page takes you back to it.

1. **About you:** your name, school and time zone. New accounts start on New York time; it decides what "today" is and which day each due time lands on.
2. **School site:** pick your course site and paste its calendar link (Canvas, Moodle, Blackboard, Brightspace, or a Google, Outlook or Apple calendar). If your school has already told us it uses Canvas, you are not asked which site.
3. **Courses:** the courses found from the link are listed to confirm, or you add them by hand.
4. **Your grades** (the screen is called "Your current grades"): upload screenshots of your course site's Grades page, one course at a time (several screenshots per course are fine). Gemini reads the rows and you check every score before it counts. No course-site key is needed. Pasting grades as text is gone; screenshots are the one way in.
5. **Teach your Advisor:** drop syllabi, your transcript and handbooks or policies. The Advisor answers from them.

Reading PDFs and screenshots needs AI: the site's included AI, a key from your school, or your own key (see [Getting a Gemini API key](#getting-a-gemini-api-key-free)). If a classmate at your school has already set up the same course and term, the setup can start from their course list. The demo commands in [Setup](#setup) are for trying the app on your own computer; a hosted copy never needs them.

## GPA and grade scale

The top of the Gradebook's Courses tab shows two GPAs, both **as of today** from the grades entered so far: the newest semester (the first one in your order that has courses) and the cumulative GPA over every course.

- GPA is credit-weighted: the sum of (graded credits x GPA points) divided by the total credits, rounded to hundredths, which is how Babson College describes it.
- **Graded credits** are a whole number from 1 to 12 set per course in Settings (the course's row). The box is greyed out when the course's target is **Pass / Fail**, and pass/fail courses are not counted. Courses with no credits set or no grade yet are listed as "Not counted" under the figure.
- **Settings → Grades and GPA** holds one table: each letter, the lowest percent that earns it and its GPA points. It starts as Babson's undergraduate scale (A 4.00, A- 3.67, B+ 3.33, B 3.00, B- 2.67, C+ 2.33, C 2.00, C- 1.67, D+ 1.33, D 1.00, D- 0.67, F 0.00; the percent cutoffs are the 93/90/87/83/80/77/73/70/67/63/60 this app has always used, because Babson's catalog gives points but no percentages). "Use Babson defaults" refills the table; Save keeps your changes.
- A course whose syllabus gave its own cutoffs keeps them; your table supplies the cutoffs for every other course and the points for all of them. A letter that isn't in your table counts as nothing (an "A+" counts as "A" if you have no A+ row).
- Old semesters use the grade the entered assignments work out to today, not a transcript grade, so enter or correct final grades there if you want the cumulative figure to match your transcript.

## Semesters

The **Courses** page shows your GPA and then lists courses under semesters ("Fall 2026"). Click a semester to open it: it shows the course previews and a syllabus upload that puts a new course into that semester.

- **Add** one with the box at the top (a new semester goes to the top of the list).
- **Rename** by clicking its name; Enter saves, Escape cancels. Names are unique per account, ignoring case.
- **Reorder** by dragging the handle at the left of a row, or focusing the handle and pressing the up/down arrow keys. The order is saved as soon as you drop.
- Courses made some other way (Canvas, a syllabus uploaded from Settings without choosing one) are filed under a semester named after the course's term, or "Fall 2026"-style from its start date, creating it if needed.
- Semesters can't be deleted yet; an empty one is harmless.

## Course finished and graded

On a course's **Assignments** tab, **Is this course finished and graded?** lets you mark it completed and type the teacher's final mark. The app compares that mark with the grade your entered scores work out to, and the course card then shows the teacher's mark instead of the calculated one.

## Degree

**Gradebook → Degree** shows every degree requirement as done, in progress or still needed, with the courses, transfer credit and credit totals.

- **Where it comes from:** upload Workday's "View My Academic Progress" PDF on **Files**. Gemini reads it into requirements (up to 5 readings a day per student). The Advisor's facts about you include a "Degree progress" section.
- **Plan to graduation:** under the requirements. Pick a graduation term (it starts at the one in your profile, or enough terms for the credits left) and credits per term (16 to start). The AI drafts the courses for each term from your open requirements, the courses already on the report and the school documents it can find; you move, remove or add courses, or ask for another draft (5 drafts a day). Only fall and spring are planned, and the term under way is never planned.
- **Checks need no AI:** requirements nothing covers, terms below 12 or above 20 credits, credits by graduation, and a course taken or planned twice. A course can fill more than one requirement when the report shows Workday counting it twice.

## Files

**Files** (`/files`) is one place to drop any PDF: a syllabus, your transcript, the degree report, a school policy, a handbook or a list of requirements. The app guesses the type from the PDF's own text (no AI, no cost) and asks you to check it when it is unsure. Syllabi and transcripts go to their usual review; the rest are kept private and become things your Advisor can read. The same page has the grade-screenshot reader (also in setup) and a list of what you have added, with actions on each file. **Settings → Privacy** shows what the Advisor can read and how to remove it.

## The Advisor

The Advisor (the home page, and the button on every page) answers in chat from your own grades, courses, journal, calendar, degree progress and files. It also answers school-rule questions (add/drop, pass/fail, withdrawing, requirements) from the documents it can search: the PDFs you added on Files, and the school library an admin keeps (documents for your school plus the ones that apply to every school). Answers from documents show a **Sources** line with citations. Admins can see the questions it found nothing for (**Owner → Platform → Library**).

- **Talk to a human advisor.** On high-stakes moves (dropping below full-time, withdrawing, changing a major or concentration, probation, graduation risk, aid, visa or eligibility), the Advisor suggests seeing a person and shows a card. The card drafts a short brief from that chat and your facts, in your voice and with no name or contact details. You edit it, copy it and open your school's booking page. The app sends nothing to the advisor. Booking pages are set per school (**Owner → Institutions →** a school **→ Booking and dates**, or the booking pages for other schools on **Owner → Institutions**); Babson's Advisor Link is built in.
- In the demo, the Advisor shows sample answers worked out from the made-up grades.
- Each chat uses AI, so the limits in [Getting a Gemini API key](#getting-a-gemini-api-key-free) apply.

## Email

The site can send 11 kinds of email besides the sign-up and password ones: Deadline heads-up, Grade changed, Weekly recap, Syllabus ready to review, Welcome, Finish setting up, What changed while you were away, New semester, Semester recap, Product news (broadcasts), and Canvas connection problem. The code is in `src/features/email`; `kinds.ts` lists them with their rules.

- **Off until an admin turns it on.** The engine starts **off**. On **Owner → Platform → Email** an admin moves it to **dry run** (decides and logs, sends nothing), **admins only**, or **live**. Resend (`RESEND_API_KEY`) must be set before anything is sent.
- **Student levels:** each student picks **Normal** (up to two emails a week, only when there is something to say), **Light** (the weekly recap and big deadlines, at most one a week), **Minimal** (a recap every two weeks) or **Off** (account emails only) under **Settings → Alerts and sharing → Email**. They can also switch groups of emails on or off, and every email links to the settings to change this.
- Emails about classes pause between terms. Admins can change each kind's limits, preview them, send a broadcast, and see a log on the same page.

## For schools

**Words.** A school that licenses the app is an **Institution** (the old name was school, organization). Its overseer is an **Administrator**, its staff are **Advisors**, and the person running the site is the **Owner**. A person's own school, school sign-in and school email keep the word school. A student belongs to one Institution and, later, one Advisor (see [docs/org/roles-restructure-plan.md](docs/org/roles-restructure-plan.md)).

**Staff accounts (Phase 2 of that plan).** Advisors and Administrators are accounts with `role = staff`: they have **no student record** (a database rule), no Gradebook, Journal or AI chat, and a student cannot open a staff page or the other way round (`src/shared/auth/guards.ts`: `requireStudent`, `requireStaff`, `requireAdvisorRole`, `requireAdministrator`, `requireOwner`). Each belongs to exactly one Institution through `institution_staff`; an Institution has at most one primary Administrator. Staff sign in at `/login` like everyone and land on `/staff`, which sends them to `/advising` (advisor), `/institution` (Administrator) or `/advising/pending`. Until the invite and approval flows arrive (later phases), the Owner adds staff under **Owner → Institutions → [institution] → Advisors → Add staff member**: it makes the account and shows a one-time password that must be changed at first sign-in. The Owner flag (`is_owner`, was `is_admin`) is not a role: Matt's account stays a student account with it.

An Institution (an advising office) can run the app for its students and advisors. The school version is built, and schools can ask for a pilot at `/pilot`. These parts have **not been tested with a real school yet: Microsoft sign-in, Workday, and a school's own Canvas connection.** They are written to the providers' documents and covered by unit tests only.

- **Requests and the first Administrator:** the public form (`/pilot`, button "Request access") now saves each request in the database (and still emails the Owner). **Owner → Requests** lists them: **Approve** makes the institution as a free pilot (email domain and seats from the form, editable), **Decline** keeps a private note. Then **Email invite** sends the contact a 14-day, one-use link to `/join/administrator`, where they set a password and become the institution's **primary Administrator** (a staff account) and land on `/institution`. Ticking "data agreement signed" now also records who and when (`agreement_signed_at`); no staff view shows student data before it.
- **Administrator console (`/institution`):** **Overview** (seats bar, "Request more seats", setup checklist, AI use this month, recent activity), **People** (advisors waiting for approval with Approve/Decline, advisors, Administrators with co-Administrator invites, students), **Settings** (the institution's AI key with a paid-plan tick and a Test button, monthly limit per student, 6-month AI use, student invite codes). Advisors join at `/join/<institution>/advisor` with an email on the institution's domain (or school sign-in), then wait for approval; the Administrators are emailed, and the advisor is emailed on approval. A student turned away because every seat is taken triggers one email a day to the Administrators.
- **Advisor activity record:** every AI question, task, message and staff approval is recorded with who and which student. An advisor reads their own under **My activity**; the institution's primary Administrator reads everyone's under **Institution → Activity**. Students can't see it.
- **Ask about my students (advisor AI):** on **My students** and each student page, an advisor can ask the AI a question about the students they advise. It sees only the summaries the advisor already sees (never chats, journal, notes, files or syllabi), runs on the institution's Gemini key, is limited to 100 questions a month, and every question is recorded.
- **Advisor view:** an advisor sees **My students**, only the students assigned to them. Each student page (`/advising/students/<id>`) shows Now (courses, alerts, missing work), Degree progress (read only) and the advisor's private notes (the student can't see them; they stay with the student if the advisor changes). Anyone who isn't the student's current advisor gets a 404. An Administrator assigns students under **People → Students** (a menu per student); the database refuses an advisor from another institution. **Trends** (Administrator) shows the office-wide alerts and courses where grades fell, with no names. The old whole-school list is gone.
- **Sharing and announcements:** a student with an advisor can share a Journal entry (the send icon on the entry, with a preview) or type a note ("Send to my academic advisor") in Settings → Privacy, which also lists everything shared with a Withdraw button, the advisor's name and the student's own group labels. The advisor sees shared items on the student page; a new advisor sees everything still shared. Advisors and Administrators write announcements (advisors: all my students, my students in a group, one student; Administrators: also everyone, or a whole group; a group's liaison may write to the whole group). Recipients are fixed at send time, a message can be retracted, and staff never see who read it. Students see unread ones above the Advisor chat and all of them at `/announcements`. Administrators manage specialty groups and liaisons under **Groups**; a liaison's Group page lists names and advisors only.
- **Support view:** Owner → Institutions → [institution] → "View as Administrator (read only)" opens that institution's Administrator pages under a coloured bar. Nothing can be changed. Opening it and every page viewed is written to the institution's activity record, which its Administrators read (Institution → Settings → Support activity). Opening the data on the server instead? Run `npm run support:log -- --institution <id or name> --reason "why"` first. Switching off or deleting a student's account emails the institution's Administrators and records it, unless "stops abuse or a security problem" is ticked.
- **Privacy and Terms:** now describe institution accounts (advisor, administrators, announcements, groups, support, leave, license end, personal email) and what the site owner can and can't do. Not yet described because not built: Canvas connect, Workday records, graduation-date reminders and the seat wait list.
- **Ending a license:** Owner → Institutions → [school] → License → End license (type the name). The institution becomes "closing": everyone (students, advisors, Administrators) is emailed a personal download link that works for 30 days without signing in (also sent to a confirmed personal email); students keep using the app with a banner; staff are read only; school sign-in keeps working but no one new can join. Reminders go out on days 7, 21 and 28. After 30 days an hourly job takes a backup copy of the database (`data/backups/before-delete-*.db`), then deletes every account and record of that institution; the institution row stays as a business record. Exports: students get their usual download plus their announcements and shared items; advisors get their account and sent announcements; the primary Administrator also gets the roster, assignments, history, all advisor notes and announcements.
- **Graduation:** each student can have a graduation date. In the 30 days before it they get one reminder (a banner in the app, and an email to their school address and a verified personal email), and one note if the date moves. On the date an account closes on its own **only if the date is official (Workday, not yet connected)**; a date an Administrator types on People → Students (**Graduation date**, **Save date**) or one read from the student's own uploaded degree report (when the report prints an expected graduation date or term; it never replaces an Administrator's or Workday's date) waits in **Graduating: waiting for you**, where the Administrator presses **Confirm** (or **Confirm all**). Closing works like Left: seat freed, advisor cut off, download link emailed, account deleted after 30 days. Code: `src/shared/institution/graduation.ts`.
- **Leaving and leave of absence:** under People → Students an Administrator can mark a student **Left** (seat freed and advisor cut off now, download link emailed, account deleted after 30 days) or **On leave** / **Returned** (seat freed, off the staff view, AI paused, data kept; returning needs a free seat).
- **Personal email:** Settings → You has a personal email (confirmed by link) for students at an institution. "Can't use your school sign-in?" on the sign-in page sends a one-time 15 minute link to a confirmed personal email.
- **AI for institution students:** only the institution's own key is used (never the student's own key or the site's). With no key they see "Your advising office is still setting up the Advisor". If Google refuses the key (401/403), the Advisor pauses at once and the Administrators are emailed. Individuals are unchanged.
- **Adding a school by hand:** an admin adds it under **Owner → Institutions**. Each school has tabs: Overview, Students, Advisors (add staff members), Connections, Booking and dates, Documents and License. The Overview has a checklist (seats and email domains, sign-in tested, advisors added, data agreement signed, live).
- **Join page and invites:** each school has a join page, `/join/<institution>`, with the school's name, Microsoft sign-in when it is set up, and a field for an invite code. The Students tab makes student invite codes. Students who join are counted as seats and get the school's answers in setup (for example, they are not asked which course site it uses).
- **Per-school settings:** a **seat limit** and **email domains** (a Microsoft sign-in is accepted only for those domains); **Microsoft sign-in** (Microsoft Entra ID); a **Canvas** connection; a **Workday** progress report (read only); and a **school AI key**, used for the school's students within a monthly allowance after their own key and before the site's. Each saved connection is encrypted and has a test; the school's IT contact can enter them through a private setup link (`/school-setup/<token>`, good for 14 days, no account needed) that can change connection settings and nothing else.
- **My students** (`/advising`, for advisors; for now it still lists the whole institution until assignments arrive): a short summary and alerts per student (a course below the student's own goal, 3 or more missing assignments, a course that fell 5 or more points, someone who stopped using the app) and an office roll-up. It shows students of the advisor's own school only, and only while the school's advisor view is on (it stays off until the data agreement is signed) and the license has not ended. Roll-up groups smaller than 3 are not shown. **Advisors can never see** chat conversations, journal entries, notes or file contents. Students can see what their school's office can see, on their Settings page.
- **When a license ends:** its students become individual students again and keep their own data, the advisor view turns off, and the join page stops working.

## Owner

Admins see **Owner** in the menu (the site owner runs it). Its tabs:

- **Home:** the numbers that matter, such as where sign-ups came from.
- **Institutions:** the schools that license the app, and who can sign up on their own (see [For schools](#for-schools)).
- **People:** every account, with what they used and how they found the site, and actions to resend the confirmation email, mark it confirmed, email a reset link, make a one-time password, turn the account off or on, make or remove an admin, and delete the account with its data.
- **Platform:** **Library** (school documents the Advisor reads, and questions it found nothing for), **Email** (the engine, email types, broadcasts, log), **Feedback**, **Costs** and **Site** (the sign-up switch, invites, server and monitoring, and student safety and demo settings).

## Demo

**Demo** (`/preview` in the menu) and the demo link on the welcome page (`/demo`) open made-up data, kept apart from any real account: a **sample student** with four courses (weighted and points-based grading, drop-lowest rules, missing and excused items, extra credit and one rule the engine can't model) or a **brand-new account** with the first-time setup. A bar at the top says it is a demo and has one button back (**Back to sign in** for a visitor, **Leave the demo** for a signed-in student). Visitor demos are read-only and last a day. The Advisor gives sample answers, and Settings pages that need a real account show a short explanation. The old tour and 4-step intro are gone.

The seed is built relative to today: the term always started 14 weeks ago, so you're in week 15 with finals about two weeks out. They show one course at risk, one to watch, and two on track.

## Settings

Settings is a list; each row opens its own screen: **Overview**, **You** (name, school, email, time zone, password, sign out), **School site** (your course site's link, sync and linking courses), **Syllabi and transcript** (upload, with a choice of semester for a new course), **Grades and GPA**, **Alerts and sharing** (what to be told about, phone alerts, email, a calendar feed, sharing grades, inviting a classmate), **Privacy** (what the Advisor can read, a data download and deleting your account), **Your own AI key**, **Checks and backups** (sync health, the gradebook audit, dismissed warnings, backups), and one screen per course (target grade, credits, term start).

## Syllabus upload

**Courses → open a semester → Upload a syllabus** (new courses go into that semester), or **Settings → Syllabi and transcript** (pick the semester there), or drop it on **Files**, or **Update syllabus** on a course page (opens that page with the course chosen).

1. Pick "New course" or an existing course, drag the PDF onto the box (or click it to browse; 10 MB max) and click **Upload and read**. The PDF is sent to Google's Gemini API and saved locally in `data/uploads/<your student id>/`, where only your account can read it.
2. Gemini returns the course details, grading categories and weights, drop-lowest counts, letter scale, assignments with due dates, key dates (breaks, deadlines) and any grading rules the calculator can't model. Each item carries a short quote from the syllabus so you can check it.
3. On the review screen, everything is editable and nothing is saved until you click **Create course** / **Import**:
   - Dates given as "Week 7, Thursday" are computed from the term start date (week 1 is the Monday–Sunday week containing it). Change the term start and they move; dates you edit by hand stay put. When only a week is given, Friday is assumed and flagged.
   - Assignments without a time are due at 11:59 PM in your time zone. In a weighted course, assignments without stated points are scored out of 100.
   - Problems that block importing are listed at the bottom (for example a missing course code, or a points-based course with assignments lacking points), along with softer warnings (weights not adding to 100, assignments with no date or category).
   - For an existing course, categories with the same name are updated, and assignments, key dates and rules the course already has are marked "Already in course" and skipped. Nothing is deleted.
4. Uploads that are read but not imported stay listed in the Gradebook and in Settings → Syllabi and transcript. If reading fails, the review page shows why, with **Read again** and **Discard upload**.

## Canvas sync

**Settings → School site** shows when each source last synced, any error, and a **Check for updates** button; **Settings → Checks and backups** shows the same health at a glance. The app also syncs on its own when you open it and the last sync is more than 6 hours old.

1. The first sync lists your Canvas courses under **Canvas courses**. Nothing is imported yet.
2. For each one, choose a course of yours to link it to (a match by course code is preselected), **Create a new course from Canvas**, or **Ignore**. Saving a link syncs that course right away.
3. A linked course gets Canvas's assignment groups (as categories with their weights and drop-lowest counts), assignments with due dates and points, and your scores and missing/excused status. Unpublished, ungraded and "don't count toward final grade" assignments are skipped. Assignments with no due date on Canvas stay undated here (lock or "available until" dates aren't used as due dates). Rules the grade engine can't model, like "drop highest", are listed on the course page as "Not modeled".
4. Matching: assignments are matched by their Canvas id, then by title, so items imported from a syllabus get linked instead of duplicated. Categories match by Canvas group, then by name.

How changes are merged: the app remembers what Canvas said last time.

- If only Canvas changed (a new grade, a moved due date), the app takes it.
- If only you changed it, your value stays.
- If both changed and disagree, it goes to **Needs review** at the top of the **Calendar**, where you pick **Use Canvas** or **Keep mine**. Either way the question isn't asked again unless Canvas changes the value once more.
- The first time a course links, empty fields are filled from Canvas. A due date that differs only by time takes Canvas's time; other disagreements go to review.
- An assignment that disappears from Canvas goes to review with **Delete it** or **Keep it** (keep unlinks it).

The course page compares the app's calculated grade with Canvas's own current score, so you can spot a category weight or rule that's off.

With only the calendar feed, sync adds assignments and keeps due dates current. Courses seen in the feed appear under Canvas courses by their bracketed label, for example `CHEM-201-01`.

## Project layout

Code is grouped by feature. A page in `src/app` is a thin shell that puts a feature's sections in `<Suspense>`; the feature folder owns the components, data reads and pure logic behind it. `src/shared` is what more than one feature uses.

```
src/app/                  Pages and routes (App Router). (app)/ needs a signed-in account, (auth)/ is sign-in and sign-up
src/features/
  chat/                   Advisor: the grade chat, its fact sheet, document search and the pop-up
  advising/               The brief for a human advisor
  home/                   Setup, profile, course standing maths
  courses/                The Courses tab and a course's page: GPA cards, semesters, grade chart, syllabus reading and import
  gradebook/              The Gradebook's tabs (Courses, GPA, Degree)
  insights/               Statistics maths the Advisor uses: drivers, lost points, trajectory; transcript history maths
  habits/, journal/       Journal page, quick add, journal analysis and habits
  planner/                The Calendar: timeline, events you add, busy-week load and hour estimates
  progress/               The GPA tab and the GPA path maths
  files/                  The Files page: kinds of document, reading and listing
  email/                  The email engine: kinds, levels, rules, broadcasts, tracking
  notifications/          Notifications page and phone alerts
  admin/, institution-setup/   Owner screens and the institution IT setup page
  demo/, feedback/        Demo helpers and the feedback form
  data/                   Data checks (on Checks and backups): gradebook audit, backups; canvas/ is the Canvas client, sync and review,
                          transcript/ the transcript reader, degree/ the degree report reader and the plan to graduation
  <feature>/components/   UI       <feature>/data/   server-only reads       <feature>/lib/   pure logic, unit-tested
src/shared/
  config.ts               Every analysis threshold (see Config reference)
  grades/                 Grade engine: pure TypeScript, no DB or UI imports
  gpa/                    GPA and grade scale
  stats/                  What the statistics share: scored assignments, confidence, kind of work, the stats cache (memo.ts)
  data/                   Server-only reads used by several features, including the statistics context and cached-stats.ts
  db/                     Drizzle schema, connection, seed, DB → engine mapping
  auth/                   Accounts, sessions, password hashing, sign-in throttle (src/proxy.ts redirects signed-out visitors)
  semester/, semesters/   The semester picker and the semester list
  app-shell/              Menu, page header, loading and empty states
  components/, ui/        Shared components (stat box, chart frame, section header) and shadcn/ui
  school/                 Schools: seats, join, advisor view, connections, Microsoft sign-in, Workday
  knowledge/              The Advisor's document search: school library, passages, sources
  email/, gemini/, integrations/, secrets/, settings/, theme/, lib/
drizzle/                  SQL migrations
docs/                     glossary.md, deploy.md and the specs
```
