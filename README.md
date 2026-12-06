# Student Success Advisor

A web app that pulls your courses into one place: where each grade stands against your target, what to do next, a calendar of what's due, and what your scores say about how you work.

Runs on your machine. Data lives in a local SQLite file (`data/app.db`). You sign in with a username and password (see [Accounts](#accounts)).

## Site map

The menu has six pages, then Settings. Pages that show a semester carry it in the address (`?semester=<id>`, or `?scope=all` on Insights), and the semester picker at the top changes it.

**Past semesters can be filled in by hand** (Courses → Earlier semesters). Each past course has **Edit grade, credits, note** (what you type counts for GPA in place of the transcript's value), **Track assignments and scores** (makes it a normal course you can add assignments to under its Assignments tab; the final grade still comes from the transcript), and **Remove** if you added it yourself. **Add a past course** at the bottom adds a course the transcript lacks, in an existing or new semester. Uploading a newer transcript keeps everything entered by hand.

The **Tour** button in the top bar opens a short walkthrough (it also opens once on a first visit). Warnings and finding boxes have a **Dismiss** button; dismissed ones stay hidden in that browser until **Settings → Warnings → Show hidden warnings**.

| Page           | Address                                                                              | What is on it                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**       | `/`                                                                                  | Getting started (new accounts), the headline strip (**Do this**, **Heads up**, **Win**, **What's working**) and **Course standing**                                                                  |
| **Courses**    | `/courses`                                                                           | GPA cards, semesters with their courses, uploaded syllabi                                                                                                                                            |
| ↳ a course     | `/courses/<id>`                                                                      | Tabs: **Summary & plan**, **Grade breakdown**, **Assignments** (`?tab=breakdown`, `?tab=assignments`)                                                                                                |
| **Insights**   | `/insights` → `/insights/trends`                                                     | Tabs: **Trends**, **Drivers** (`/insights/drivers`), **Lost points** (`/insights/lost-points`), **Records** (`/insights/records`)                                                                    |
| **Journal**    | `/journal`                                                                           | Journal entries; the floating button adds one from any page                                                                                                                                          |
| **Planner**    | `/planner`                                                                           | Tabs: **Focus** (`/planner`), **This week** (`/planner/week`), **This month** (`/planner/month`), **This semester** (`/planner/semester`), **Calendar** (`/planner/calendar`, with **Needs review**) |
| **Data**       | `/data`                                                                              | **Gradebook audit**, **Canvas sync**, **Backups**                                                                                                                                                    |
| **Settings**   | `/settings`                                                                          | Account, Syllabi, Transcript, Canvas, Grade scale & GPA, Daily plan, and one screen per course (`/settings/courses/<id>`)                                                                            |
| (no menu item) | `/syllabus/<id>`, `/transcript`, `/transcript/<id>`, `/login`, `/signup`, `/healthz` | Syllabus review, transcript history and review, sign-in, sign-up, health check                                                                                                                       |

Old addresses (`/calendar`, `/plan`, `/courses?tab=week`, the old Statistics links) redirect to their new pages; the list is in `next.config.ts`.

**Names.** Every label, heading, message and code identifier uses the words in [docs/glossary.md](docs/glossary.md) (course, semester, score, grade, category, kind of work…). Its second table maps the old page and section names to the new ones. Why each page and name was chosen is in [docs/reorg-decisions.md](docs/reorg-decisions.md).

## Setup

Requires Node.js 22 or later (developed on Node 24).

```bash
npm install --ignore-scripts             # see note below
node node_modules/esbuild/install.js
npm run db:seed     # loads a demo student with 4 made-up courses, to look around
npm run dev         # http://localhost:3000
```

When you're ready for your own courses, run `npm run db:fresh`. It deletes the demo data and leaves an empty dashboard with your computer's time zone (and your daily cap, if you changed it). Then create your account at http://localhost:3000/signup and add courses by uploading a syllabus (Settings → Syllabi) or linking Canvas courses (Settings → Canvas). You can skip the demo entirely by running `db:fresh` instead of `db:seed`.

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

Format only the files you touched: `npx prettier --write --print-width 120 <files>`.

Tests sit next to the code they cover (`grade-chart.tsx` → its tests in the same folder). A folder of closely related modules has one test file named after the folder (`canvas/canvas.test.ts`). Tests never touch `data/app.db`: database tests open a throwaway SQLite file, and statistics tests use the made-up semesters in `src/shared/stats/test-fixtures.ts`. `src/shared/config.test.ts` pins every default in the config, so changing one is always deliberate.

## Environment variables

Put these in `.env.local` (never committed). All are optional; each turns on the feature it is used for.

| Variable                                            | Used for                                                                                                                                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_PATH`                                     | SQLite file location. Default `data/app.db`.                                                                                                                                                                                                                                         |
| `ANTHROPIC_API_KEY`                                 | Old way to set the Claude key. Still honoured for the first account until it saves a key in **Settings → Syllabi**; other accounts never use it.                                                                                                                                     |
| `ANTHROPIC_MODEL`                                   | Model used for everyone's syllabus reading and sub-task suggestions. Default `claude-sonnet-5-5`.                                                                                                                                                                                    |
| `ALLOW_SIGNUPS`                                     | Who may create an account once the first one exists, until an admin picks on **Admin → Site** (which then wins). Unset = invite code needed (see [Accounts](#accounts)); `open`/`true` = anyone; `closed`/`false` = nobody.                                                          |
| `RESEND_API_KEY`                                    | Secret. Sends the confirm-your-email and reset-your-password emails through [Resend](https://resend.com). Without it, development prints the emails (with their links) to the server console and production sends nothing.                                                           |
| `EMAIL_FROM`                                        | Who emails come from, e.g. `Student Success Advisor <no-reply@yourdomain.com>`. The domain must be verified in Resend. Default: Resend's test sender, which only delivers to your own Resend account's address.                                                                      |
| `APP_URL`                                           | The site's public address, used for the links in emails (never the request's Host header). Default `http://localhost:3000`.                                                                                                                                                          |
| `TRUST_PROXY`                                       | Lets the per-address sign-in and sign-up limits tell visitors apart behind a proxy: `fly` on Fly.io (uses Fly's `Fly-Client-IP`), or `true` for exactly one proxy that appends to `X-Forwarded-For`. Never set it when the app is reachable directly: anyone could fake the headers. |
| `APP_ENCRYPTION_KEY`                                | Optional. Any string of 16+ characters used to encrypt the Canvas links and tokens saved in the database. Without it, a random key is created once in `data/secret.key`.                                                                                                             |
| `CANVAS_BASE_URL`, `CANVAS_TOKEN`, `CANVAS_ICS_URL` | Old way to connect Canvas. Still honoured for the first account until it saves a connection in **Settings → Canvas**; after that they are ignored and can be deleted.                                                                                                                |

Restart `npm run dev` after changing `.env.local`. Keys are read only on the server; the Settings page shows whether each one is set, never its value.

## Config reference

Every number the analysis uses lives in [src/shared/config.ts](src/shared/config.ts), grouped by section, each with a comment saying what it means and its unit. Change one there and every page, statistic, plan step and empty-state message that uses it follows.

| Section                             | Main settings                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Letter cutoffs and GPA points       | `DEFAULT_GRADE_SCALE` (A ≥ 93 … F), `BABSON_POINTS`, `FALLBACK_PASSING_PERCENT` (60)                                                                   |
| How many scores a finding needs     | `CONFIDENCE_THRESHOLDS` (5 / 15 / 30 scores for low / medium / high), `DRIVER_MIN_GROUP`, `DIRECTION_MIN_SCORES`, `RECORDS_MIN_PER_HALF`, `STREAK_MIN` |
| What a score means                  | `STRONG_SCORE_PERCENT` (90), `SUSPECT_DROP` (40 points)                                                                                                |
| Momentum, consistency and direction | `MOMENTUM_WINDOW`, `MOMENTUM_MARGIN`, `CONSISTENCY_CUTOFF`, `DIRECTION_STEADY_WITHIN`                                                                  |
| When a difference is real           | `SPILLOVER_CLEAR_GAP`, `WEEKDAY_MIN_GAP`, `WATCH_MARGIN`, `WITHIN_REACH_MARGIN`, the gradebook-audit and outlier limits                                |
| Timing and busy weeks               | `TIMING_*_HOURS`, `JOURNAL_WINDOW_DAYS`, `BUSY_WEEK_HOURS` (18), `BUSY_WEEK_EXAMS` (2)                                                                 |
| Planner                             | `PRIORITY_WEIGHTS` / `PRIORITY_SCALES` (the daily plan's ranking), `PLAN_CAPS`, `PLAN_HORIZON_DAYS` (21), `BIG_ITEM_HOURS` (3), `BIG_ITEM_SHARE` (10%) |
| Freshness                           | `GRADES_STALE_MS` (24 h), `CANVAS_AUTO_SYNC_AFTER_MS` (6 h), `DUE_SOON_WINDOW_MS` (48 h)                                                               |

Input limits, security settings (sign-in throttling, password cost, sessions) and chart padding are kept next to the code they protect, not in the config. The colour and size tokens (`--chart-sm/md/lg`, the light and dark palettes) are in `src/app/globals.css`. The light/dark switch is in the page header; the choice is saved in the browser (`localStorage.theme`); with none saved the app follows the device.

**Canvas is connected in the app, not in `.env.local`:** open **Settings → Canvas**, paste the links below and press **Save and sync**. Each account keeps its own connection. The calendar feed link and the token are stored encrypted (AES-256-GCM, key outside the database) and are never shown again or logged; the page shows only the Canvas host and whether each piece is saved. Use the token, the calendar feed, or both. With both, the token is used and the feed covers any linked course the token can't reach.

### Getting a Canvas API token

1. The Canvas address is what you see in the browser when you're signed in to Canvas, up to the first `/`, for example `https://school.instructure.com` (pasting any page from Canvas works; only the site part is kept).
2. In Canvas, click **Account** (your profile picture) → **Settings**.
3. Under **Approved Integrations**, click **+ New Access Token**. Enter a purpose ("student dashboard") and, if you like, an expiry date, then **Generate Token**.
4. Copy the token right away; Canvas shows it only once.
5. In the app, go to **Settings → Canvas**, paste the address and the token, and press **Save and sync**.

The token can do anything you can do in Canvas, so treat it like a password. This app only reads (courses, assignment groups, assignments and your submissions). Delete it from the same Settings page to revoke it. Some schools turn off student tokens; if there's no **New Access Token** button, use the calendar feed.

### Getting the Canvas calendar feed URL

1. In Canvas, open **Calendar** (left menu).
2. In the right-hand sidebar, click **Calendar Feed**, then copy the link shown (it ends in `.ics`).
3. In the app, go to **Settings → Canvas**, paste it into **Calendar feed link** (it looks like `https://school.instructure.com/feeds/calendars/user_abc123.ics`) and press **Save and sync**. That alone is enough; the Canvas address is worked out from it.

The link contains a private key that lets anyone read your calendar, so keep it secret. The app never shows or logs it. Only `https://` links to a public Canvas site are accepted (not localhost or private network addresses). The feed only has titles and due dates: no points, scores or categories.

### Getting an Anthropic API key

1. Sign in at [console.anthropic.com](https://console.anthropic.com) and add a payment method or credits under **Billing**.
2. Go to **API keys** → **Create key**, name it (for example "student dashboard") and copy it. It's shown only once.
3. In the app, go to **Settings → Syllabi**, paste it into **Claude API key** and press **Save key**. It is checked with Anthropic first (a wrong key is refused), then stored encrypted and never shown again. Each account uses its own key, so each person pays for their own syllabus reading. Without a key, syllabus reading is off and study steps come from built-in templates.

Reading one syllabus is a single API request. Its cost depends on the PDF's length and is typically a few cents.

## Accounts

Sign up at `/signup` with a username, an email address and a password (8 characters or more). Signing in needs the username and password.

- **Confirm your email.** Every account after the first gets an email with a link (it works once, for 24 hours). Until it is clicked, the account sees only a "check your email" page, which can send the link again (once a minute) or fix a mistyped address. The link opens a page with a **Confirm my email** button, so email scanners that open links can't use it up. Sign-ups never confirmed are removed after 7 days, freeing the username and address. Accounts that existed before this was added count as confirmed.
- **First account keeps your data and runs the site.** When no account exists yet, the first sign-up takes over the existing student (courses, grades, settings), needs no code or email confirmation, and is an **admin**. Every later account starts empty.
- **Admin page.** Admins get an **Admin** item in the menu: **Users** lists every account (confirmed or not, sign-up date, last active, courses) with actions to resend the confirmation email, mark it confirmed, email a reset link, make a one-time password, turn the account off or on, make or remove an admin, and delete the account with its data. **Site** has the sign-up switch, invites, counts, whether email is set up, the latest backup and a log of what admins did. `npm run admin -- grant <username>` (or `revoke`, `list`) is the way in if no admin can sign in.
- **Who can sign up.** Chosen on **Admin → Site**: open (anyone with the link), invite only, or closed. Until an admin picks, `ALLOW_SIGNUPS` decides (`open`/`true` = anyone, `closed`/`false` = nobody, unset = invite code). Make a code with `npm run invite -- create "Sam"` (it works once, for 7 days, or `--days 30`); the code is shown only then, so copy it and send it privately. Friends type it on the Create account page. `npm run invite -- list` shows who has been invited and what became of each, and `npm run invite -- revoke <id>` deletes one that is unused. Only a hash of each code is stored.
- **Per-address limits.** One address gets 20 wrong sign-in passwords per 15 minutes and 10 sign-up attempts per hour, on top of the per-username lock. Counted in memory, so they reset when the server restarts. They need `TRUST_PROXY=true` behind a proxy; without it, every visitor shares one address, which is fine on your own machine but not for a shared host.
- **Stays signed in.** After signing in, a cookie (`ssa_session`, httpOnly) keeps you signed in. Its lifetime is renewed on every visit, up to the 400-day maximum browsers allow, and the session itself never expires on the server. **Settings → Account → Sign out** ends it.
- **Change password / sign out everywhere / delete account.** All in **Settings → Account**. Changing the password needs the current one and signs out every other browser. **Sign out everywhere** ends all of the account's sessions. **Delete my account and data** needs the password and a tick-box, then removes the account, its courses, grades, syllabi (including the PDFs) and saved keys. It cannot be undone.
- **Forgot password.** **Forgot password or username?** on the sign-in page emails a reset link (it works once, for 1 hour; the email also names the username). The page answers the same whether or not the address has an account. Setting the new password signs out every browser. As a fallback, an admin can make a one-time password on the Admin page, or run `npm run account:reset -- <username>` on the server.
- **Passwords** are stored as salted scrypt hashes; session tokens are stored as SHA-256 hashes, so the database never holds a usable password or token. Five wrong passwords for a username lock sign-in for it for 15 minutes.
- **Hosting:** [docs/deploy.md](docs/deploy.md) is the step-by-step guide for setting up one copy on Fly.io (setup, backups, restore), and [docs/running-the-site.md](docs/running-the-site.md) is the day-to-day guide (shipping updates, email, your own domain, the Admin page, handling abuse).
- **Security headers:** production builds send a Content-Security-Policy, HSTS and the usual frame, referrer and content-type headers. Run the app behind https; configure your host or proxy not to log request bodies.
- **Plain HTTP:** the cookie is marked `secure` only in production builds. If you serve `next start` over plain http on another machine, browsers will drop it; use https or localhost.

## Getting started (a new account)

A new account opens on Home with a **Getting started** card of four steps, each a link to where it is done:

1. **Confirm your time zone** (Settings → Account). New accounts start on New York time; the picker can use your device's zone in one click. It decides what "today" is and which day each due time lands on, and changing it rebuilds your daily plan.
2. **Connect Canvas** (Settings → Canvas): paste your calendar feed link.
3. **Add your Claude API key** (Settings → Syllabi).
4. **Upload your first syllabus.**

The card goes away once all four are done, or sooner with **Hide this**. Accounts that existed before this feature start with it hidden. The demo-data commands below are for trying the app on your own computer; a hosted copy never needs them.

## GPA and grade scale

The top of the Courses page shows two GPAs, both **as of today** from the grades entered so far: the newest semester (the first one in your order that has courses) and the cumulative GPA over every course.

- GPA is credit-weighted: the sum of (graded credits x GPA points) divided by the total credits, rounded to hundredths, which is how Babson College describes it.
- **Graded credits** are a whole number from 1 to 12 set per course in Settings (the course's row). The box is greyed out when the course's target is **Pass / Fail**, and pass/fail courses are not counted. Courses with no credits set or no grade yet are listed as "Not counted" under the figure.
- **Settings → Grade scale & GPA** holds one table: each letter, the lowest percent that earns it and its GPA points. It starts as Babson's undergraduate scale (A 4.00, A- 3.67, B+ 3.33, B 3.00, B- 2.67, C+ 2.33, C 2.00, C- 1.67, D+ 1.33, D 1.00, D- 0.67, F 0.00; the percent cutoffs are the 93/90/87/83/80/77/73/70/67/63/60 this app has always used, because Babson's catalog gives points but no percentages). "Use Babson defaults" refills the table; Save keeps your changes.
- A course whose syllabus gave its own cutoffs keeps them; your table supplies the cutoffs for every other course and the points for all of them. A letter that isn't in your table counts as nothing (an "A+" counts as "A" if you have no A+ row).
- Old semesters use the grade the entered assignments work out to today, not a transcript grade, so enter or correct final grades there if you want the cumulative figure to match your transcript.

## Semesters

The **Courses** page shows your GPA and then lists courses under semesters ("Fall 2026"). Click a semester to open it: it shows the course previews and a syllabus upload that puts a new course into that semester.

- **Add** one with the box at the top (a new semester goes to the top of the list).
- **Rename** by clicking its name; Enter saves, Escape cancels. Names are unique per account, ignoring case.
- **Reorder** by dragging the handle at the left of a row, or focusing the handle and pressing the up/down arrow keys. The order is saved as soon as you drop.
- Courses made some other way (Canvas, a syllabus uploaded from Settings without choosing one) are filed under a semester named after the course's term, or "Fall 2026"-style from its start date, creating it if needed.
- Semesters can't be deleted yet; an empty one is harmless.

## Settings

Settings is a list; each row opens its own screen: **Account** (username, email, time zone, sign out), **Syllabi** (upload, with a choice of semester for a new course), **Transcript** (your Workday transcript, for the full college history), **Canvas** (connection, sync, linking), **Grade scale & GPA**, **Daily plan** (daily cap), and one row per course (target grade, term start). How healthy the Canvas sync is, the gradebook audit and backups are on the **Data** page.

## Syllabus upload

**Courses → open a semester → Upload a syllabus** (new courses go into that semester), or **Settings → Syllabi** (pick the semester there), or **Update syllabus** on a course page (opens Settings → Syllabi with that course chosen).

1. Pick "New course" or an existing course, drag the PDF onto the box (or click it to browse; 10 MB max) and click **Upload and read**. The PDF is sent to Anthropic's API and saved locally in `data/uploads/<your student id>/`, where only your account can read it.
2. Claude returns the course details, grading categories and weights, drop-lowest counts, letter scale, assignments with due dates, key dates (breaks, deadlines) and any grading rules the calculator can't model. Each item carries a short quote from the syllabus so you can check it.
3. On the review screen, everything is editable and nothing is saved until you click **Create course** / **Import**:
   - Dates given as "Week 7, Thursday" are computed from the term start date (week 1 is the Monday–Sunday week containing it). Change the term start and they move; dates you edit by hand stay put. When only a week is given, Friday is assumed and flagged.
   - Assignments without a time are due at 11:59 PM in your time zone. In a weighted course, assignments without stated points are scored out of 100.
   - Problems that block importing are listed at the bottom (for example a missing course code, or a points-based course with assignments lacking points), along with softer warnings (weights not adding to 100, assignments with no date or category).
   - For an existing course, categories with the same name are updated, and assignments, key dates and rules the course already has are marked "Already in course" and skipped. Nothing is deleted.
4. Uploads that are read but not imported stay listed on the Courses page and in Settings → Syllabi. If reading fails, the review page shows why, with **Read again** and **Discard upload**.

## Canvas sync

**Settings → Canvas** shows when each source last synced, any error, and a **Sync now** button; **Data → Canvas sync** shows the same health at a glance. The app also syncs on its own when you open it and the last sync is more than 6 hours old.

1. The first sync lists your Canvas courses under **Canvas courses**. Nothing is imported yet.
2. For each one, choose a course of yours to link it to (a match by course code is preselected), **Create a new course from Canvas**, or **Ignore**. Saving a link syncs that course right away.
3. A linked course gets Canvas's assignment groups (as categories with their weights and drop-lowest counts), assignments with due dates and points, and your scores and missing/excused status. Unpublished, ungraded and "don't count toward final grade" assignments are skipped. Assignments with no due date on Canvas stay undated here (lock or "available until" dates aren't used as due dates). Rules the grade engine can't model, like "drop highest", are listed on the course page as "Not modeled".
4. Matching: assignments are matched by their Canvas id, then by title, so items imported from a syllabus get linked instead of duplicated. Categories match by Canvas group, then by name.

How changes are merged: the app remembers what Canvas said last time.

- If only Canvas changed (a new grade, a moved due date), the app takes it.
- If only you changed it, your value stays.
- If both changed and disagree, it goes to **Needs review** at the top of **Planner → Calendar**, where you pick **Use Canvas** or **Keep mine**. Either way the question isn't asked again unless Canvas changes the value once more.
- The first time a course links, empty fields are filled from Canvas. A due date that differs only by time takes Canvas's time; other disagreements go to review.
- An assignment that disappears from Canvas goes to review with **Delete it** or **Keep it** (keep unlinks it).

The course page compares the app's calculated grade with Canvas's own current score, so you can spot a category weight or rule that's off.

With only the calendar feed, sync adds assignments and keeps due dates current. Courses seen in the feed appear under Canvas courses by their bracketed label, for example `CHEM-201-01`.

## Daily plan

The Planner's tabs show a daily plan: study tasks scheduled for each day, plus anything due in the next 48 hours that has no task. It's rebuilt whenever the Planner loads, so new assignments, changed due dates, grades and your daily cap are picked up on their own.

- **What gets planned:** upcoming assignments with a due date in the next 21 days. Graded, submitted, excused and undated items aren't planned.
- **Ranking:** one priority score per item from days until due, share of the final grade, how far the course is below your target, and hours of work per day left. The formula is documented at the top of `src/features/planner/plan/priority.ts`; edit `PRIORITY_WEIGHTS` / `PRIORITY_SCALES` in `src/shared/config.ts` to tune it. Each task shows the reasons behind its rank.
- **Big items** (estimated over 3 hours, or 10% or more of the final grade) are split into steps counted back from the due date, for example an exam: review notes 5 days before, practice problems 3 days before, practice exam the day before. Items without an hour estimate get one by kind (exam 5h, final 8h, essay or project 6h). Small items get a single task the day before.
- **Sub-task titles:** with `ANTHROPIC_API_KEY` set, Claude suggests steps specific to each big item (one request covering up to 8 items, asked once per item, then stored). Without a key, or until Claude answers, built-in templates are used. Claude only suggests titles, lead days and minutes; the dates are always worked out by the app.
- **Daily cap** (Settings → Daily plan, default 3 hours): each day is filled by priority up to the cap and the rest rolls to the next day. Work never rolls past its deadline (the due day for small items, the day before for big ones). If it can't fit by then, it stays on its last possible day and the day is marked **over cap**. Tasks you've checked off stay put and count toward their day.
- **Unfinished tasks** roll forward the next day. If an item is graded or submitted, its remaining tasks disappear.

## Demo data

The seed is built relative to today: the term always started 14 weeks ago, so you're in week 15 with finals about two weeks out. The four courses cover weighted and points-based grading, drop-lowest rules, missing/excused/submitted items, extra credit, and one grading rule the engine can't model. They show one course at risk, one to watch, and two on track.

## Project layout

Code is grouped by feature. A page in `src/app` is a thin shell that puts a feature's sections in `<Suspense>`; the feature folder owns the components, data reads and pure logic behind it. `src/shared` is what more than one feature uses.

```
src/app/                  Pages and routes (App Router). (app)/ needs a signed-in account, (auth)/ is sign-in and sign-up
src/features/
  home/                   Home: headline strip, course standing, getting started
  courses/                Courses and a course's page: GPA cards, semesters, grade chart, syllabus reading and import
  insights/               Insights tabs: trends, drivers, lost points, records, transcript history; routes.ts lists the tabs
  journal/                Journal page, quick add, journal analysis
  planner/                Planner tabs and calendar; plan/ is the daily plan (priority, scheduler, sub-tasks),
                          plan-advice/ the week, month and semester plans
  data/                   Data page: gradebook audit, backups; canvas/ is the Canvas client, sync and review,
                          transcript/ the Workday transcript reader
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
  claude/, integrations/, secrets/, settings/, theme/, lib/
drizzle/                  SQL migrations
docs/                     glossary.md, reorg-decisions.md, deploy.md and the specs
```
