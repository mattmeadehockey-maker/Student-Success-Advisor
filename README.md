# Student Success Advisor

A local web app that pulls your classes into one dashboard: a month calendar of what's due, a daily plan, and where each grade stands against your target.

Runs on your machine. Data lives in a local SQLite file (`data/app.db`). You sign in with a username and password (see [Accounts](#accounts)).

## Setup

Requires Node.js 22 or later (developed on Node 24).

```bash
npm install --ignore-scripts             # see note below
node node_modules/esbuild/install.js
npm run db:seed     # loads a demo student with 4 made-up courses, to look around
npm run dev         # http://localhost:3000
```

When you're ready for your own classes, run `npm run db:fresh`. It deletes the demo data and leaves an empty dashboard with your computer's time zone (and your daily cap, if you changed it). Then create your account at http://localhost:3000/signup and add classes by uploading a syllabus (Settings → Syllabi) or linking Canvas courses (Settings → Canvas). You can skip the demo entirely by running `db:fresh` instead of `db:seed`.

The database is created and migrated automatically the first time the app or a script opens it.

Why `--ignore-scripts`: the SQLite driver (`better-sqlite3`) ships ready-made builds for Windows, macOS and Linux, but a plain `npm install` still tries to compile it, which fails on Windows without Visual Studio's C++ tools. Skipping install scripts avoids that; esbuild's setup step is then run by hand. On a machine with build tools, plain `npm install` works too.

### Launching on Windows

Double-click **Launch Dashboard.cmd** in the project folder. It installs packages on the first run, creates an empty dashboard if there's no database yet, starts the app and opens http://localhost:3000 in your browser once it's ready. Keep its window open while you use the app; closing it stops the app. If the app is already running, double-clicking it again just opens the browser.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:seed` | Seed the demo student (only into an empty database) |
| `npm run db:reset` | Delete all data and reseed the demo |
| `npm run db:fresh` | Delete the demo and start an empty dashboard for your own classes. Refuses if you've added classes; `npm run db:fresh -- --yes` deletes those too |
| `npm run db:generate` | Generate a migration after editing `src/lib/db/schema.ts` |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Environment variables

Put these in `.env.local` (never committed). All are optional; each turns on the feature it is used for.

| Variable | Used for |
| --- | --- |
| `DATABASE_PATH` | SQLite file location. Default `data/app.db`. |
| `ANTHROPIC_API_KEY` | Reading syllabus PDFs, and suggesting study sub-tasks for big items (optional: templates are used without it). |
| `ANTHROPIC_MODEL` | Model for reading syllabi and suggesting sub-tasks. Default `claude-sonnet-5-5`. |
| `CANVAS_BASE_URL` | Your school's Canvas address, e.g. `https://school.instructure.com`. Needed with `CANVAS_TOKEN`. |
| `CANVAS_TOKEN` | Canvas API token (optional): grades, points, categories and weights. |
| `CANVAS_ICS_URL` | Canvas calendar feed URL (optional): due dates only. |

Restart `npm run dev` after changing `.env.local`. Keys are read only on the server; the Settings page shows whether each one is set, never its value.

Use the token, the calendar feed, or both. With both, the token is used and the feed covers any linked course the token can't reach.

### Getting a Canvas API token

1. `CANVAS_BASE_URL` is the address you see in the browser when you're signed in to Canvas, up to the first `/`, for example `https://school.instructure.com`.
2. In Canvas, click **Account** (your profile picture) → **Settings**.
3. Under **Approved Integrations**, click **+ New Access Token**. Enter a purpose ("student dashboard") and, if you like, an expiry date, then **Generate Token**.
4. Copy the token right away; Canvas shows it only once.
5. Add both to `.env.local`:

   ```bash
   CANVAS_BASE_URL=https://school.instructure.com
   CANVAS_TOKEN=1234~abcd...
   ```

The token can do anything you can do in Canvas, so treat it like a password. This app only reads (courses, assignment groups, assignments and your submissions). Delete it from the same Settings page to revoke it. Some schools turn off student tokens; if there's no **New Access Token** button, use the calendar feed.

### Getting the Canvas calendar feed URL

1. In Canvas, open **Calendar** (left menu).
2. In the right-hand sidebar, click **Calendar Feed**, then copy the link shown (it ends in `.ics`).
3. Add it to `.env.local`:

   ```bash
   CANVAS_ICS_URL=https://school.instructure.com/feeds/calendars/user_abc123.ics
   ```

The link contains a private key that lets anyone read your calendar, so keep it secret. The app never shows or logs it. The feed only has titles and due dates: no points, scores or categories.

### Getting an Anthropic API key

1. Sign in at [console.anthropic.com](https://console.anthropic.com) and add a payment method or credits under **Billing**.
2. Go to **API keys** → **Create key**, name it (for example "student dashboard") and copy it. It's shown only once.
3. Add it to `.env.local`:

   ```bash
   ANTHROPIC_API_KEY=sk-ant-...
   ```

Reading one syllabus is a single API request. Its cost depends on the PDF's length and is typically a few cents.

## Accounts

Sign up at `/signup` with a username, an email address and a password (8 characters or more). Signing in needs the username and password. The email is stored with the account but nothing is ever sent to it, so there is **no password reset or email verification**; if you forget the password, delete the row from the `accounts` table or start from `npm run db:fresh`.

- **First account keeps your data.** When no account exists yet, the first sign-up takes over the existing student (courses, grades, settings). Every later account starts empty.
- **Stays signed in.** After signing in, a cookie (`ssa_session`, httpOnly) keeps you signed in. Its lifetime is renewed on every visit, up to the 400-day maximum browsers allow, and the session itself never expires on the server. **Settings → Account → Sign out** ends it.
- **Passwords** are stored as salted scrypt hashes; session tokens are stored as SHA-256 hashes, so the database never holds a usable password or token. Five wrong passwords for a username lock sign-in for it for 15 minutes.
- **Plain HTTP:** the cookie is marked `secure` only in production builds. If you serve `next start` over plain http on another machine, browsers will drop it; use https or localhost.

## Settings

Settings is a list; each row opens its own screen: **Account**, **Syllabi** (upload), **Canvas** (connection, sync, linking), **Daily plan** (daily cap), and one row per course (target grade, term start).

## Syllabus upload

**Settings → Syllabi** (or **Update syllabus** on a course page, which opens the same screen with that course chosen).

1. Pick "New course" or an existing course, drag the PDF onto the box (or click it to browse; 10 MB max) and click **Upload and read**. The PDF is sent to Anthropic's API and saved locally in `data/uploads/`.
2. Claude returns the course details, grading categories and weights, drop-lowest counts, letter scale, assignments with due dates, key dates (breaks, deadlines) and any grading rules the calculator can't model. Each item carries a short quote from the syllabus so you can check it.
3. On the review screen, everything is editable and nothing is saved until you click **Create course** / **Import**:
   - Dates given as "Week 7, Thursday" are computed from the term start date (week 1 is the Monday–Sunday week containing it). Change the term start and they move; dates you edit by hand stay put. When only a week is given, Friday is assumed and flagged.
   - Assignments without a time are due at 11:59 PM in your time zone. In a weighted course, assignments without stated points are scored out of 100.
   - Problems that block importing are listed at the bottom (for example a missing course code, or a points-based course with assignments lacking points), along with softer warnings (weights not adding to 100, assignments with no date or category).
   - For an existing course, categories with the same name are updated, and assignments, key dates and rules the course already has are marked "Already in course" and skipped. Nothing is deleted.
4. Uploads that are read but not imported stay listed at the top of the Courses page and in Settings → Syllabi. If reading fails, the review page shows why, with **Read again** and **Discard upload**.

## Canvas sync

**Settings → Canvas** shows when each source last synced, any error, and a **Sync now** button. The app also syncs on its own when you open it and the last sync is more than 6 hours old.

1. The first sync lists your Canvas courses under **Canvas courses**. Nothing is imported yet.
2. For each one, choose a course of yours to link it to (a match by course code is preselected), **Create a new course from Canvas**, or **Ignore**. Saving a link syncs that course right away.
3. A linked course gets Canvas's assignment groups (as categories with their weights and drop-lowest counts), assignments with due dates and points, and your scores and missing/excused status. Unpublished, ungraded and "don't count toward final grade" assignments are skipped. Assignments with no due date on Canvas stay undated here (lock or "available until" dates aren't used as due dates). Rules the grade engine can't model, like "drop highest", are listed on the course page as "Not modeled".
4. Matching: assignments are matched by their Canvas id, then by title, so items imported from a syllabus get linked instead of duplicated. Categories match by Canvas group, then by name.

How changes are merged: the app remembers what Canvas said last time.

- If only Canvas changed (a new grade, a moved due date), the app takes it.
- If only you changed it, your value stays.
- If both changed and disagree, it goes to **Needs review** at the top of the Calendar page, where you pick **Use Canvas** or **Keep mine**. Either way the question isn't asked again unless Canvas changes the value once more.
- The first time a course links, empty fields are filled from Canvas. A due date that differs only by time takes Canvas's time; other disagreements go to review.
- An assignment that disappears from Canvas goes to review with **Delete it** or **Keep it** (keep unlinks it).

The course page compares the app's calculated grade with Canvas's own current score, so you can spot a category weight or rule that's off.

With only the calendar feed, sync adds assignments and keeps due dates current. Courses seen in the feed appear under Canvas courses by their bracketed label, for example `CHEM-201-01`.

## Daily plan

The Calendar page's one-line summary (what's on your list today, what's due this week) comes from a daily plan: study tasks scheduled for today, plus anything due in the next 48 hours that has no task. It's rebuilt every time the Calendar loads, so new assignments, changed due dates, grades and your daily cap are picked up on their own.

- **What gets planned:** upcoming assignments with a due date in the next 21 days. Graded, submitted, excused and undated items aren't planned.
- **Ranking:** one priority score per item from days until due, share of the final grade, how far the course is below your target, and hours of work per day left. The formula and its weights are documented at the top of `src/lib/plan/priority.ts`; edit `PRIORITY_WEIGHTS` / `PRIORITY_SCALES` to tune it. Each task shows the reasons behind its rank.
- **Big items** (estimated over 3 hours, or 10% or more of the final grade) are split into steps counted back from the due date, for example an exam: review notes 5 days before, practice problems 3 days before, practice exam the day before. Items without an hour estimate get one by kind (exam 5h, final 8h, essay or project 6h). Small items get a single task the day before.
- **Sub-task titles:** with `ANTHROPIC_API_KEY` set, Claude suggests steps specific to each big item (one request covering up to 8 items, asked once per item, then stored). Without a key, or until Claude answers, built-in templates are used. Claude only suggests titles, lead days and minutes; the dates are always worked out by the app.
- **Daily cap** (Settings → Daily plan, default 3 hours): each day is filled by priority up to the cap and the rest rolls to the next day. Work never rolls past its deadline (the due day for small items, the day before for big ones). If it can't fit by then, it stays on its last possible day and the day is marked **over cap**. Tasks you've checked off stay put and count toward their day.
- **Unfinished tasks** roll forward the next day. If an item is graded or submitted, its remaining tasks disappear.

## Demo data

The seed is built relative to today: the term always started 14 weeks ago, so you're in week 15 with finals about two weeks out. The four courses cover weighted and points-based grading, drop-lowest rules, missing/excused/submitted items, extra credit, and one grading rule the engine can't model. They show one course at risk, one to watch, and two on track.

## Project layout

```
src/lib/grades/   Grade engine: pure TypeScript, no DB or UI imports, unit-tested
src/lib/syllabus/ Syllabus extraction (Claude call + schema), review draft, import
src/lib/canvas/   Canvas API client, calendar feed parser, reconciliation (pure), sync + review
src/lib/plan/     Priority score, sub-task templates, scheduler (pure), replanning, Claude sub-tasks
src/lib/db/       Drizzle schema, connection, seed, DB → engine mapping
src/lib/auth/     Accounts, sessions, password hashing, sign-in throttle (src/proxy.ts redirects signed-out visitors)
src/lib/data/     Server-only queries used by pages
src/app/          Pages (App Router)
src/components/   UI (shadcn/ui in components/ui)
drizzle/          SQL migrations
```
