# Student Success Dashboard

A local web app that pulls your classes into one dashboard: what to work on today, what's due soon, and where each grade stands against your target.

Single user, runs on your machine. Data lives in a local SQLite file (`data/app.db`).

## Setup

Requires Node.js 22 or later (developed on Node 24).

```bash
npm install
npm run db:seed     # loads a demo student with 4 courses
npm run dev         # http://localhost:3000
```

The database is created and migrated automatically the first time the app or a script opens it.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run db:seed` | Seed the demo student (only into an empty database) |
| `npm run db:reset` | Delete all data and reseed the demo |
| `npm run db:generate` | Generate a migration after editing `src/lib/db/schema.ts` |
| `npm run db:studio` | Browse the database in Drizzle Studio |

## Environment variables

Put these in `.env.local` (never committed). All are optional until the feature that needs them is built.

| Variable | Used for |
| --- | --- |
| `DATABASE_PATH` | SQLite file location. Default `data/app.db`. |
| `ANTHROPIC_API_KEY` | Reading syllabus PDFs. |
| `ANTHROPIC_MODEL` | Model for reading syllabi. Default `claude-sonnet-5-5`. |
| `CANVAS_BASE_URL` | Your school's Canvas URL (section 5). |
| `CANVAS_TOKEN` | Canvas API token (section 5). |
| `CANVAS_ICS_URL` | Canvas calendar feed URL (section 5). |

Restart `npm run dev` after changing `.env.local`. Keys are read only on the server; the Settings page shows whether each one is set, never its value.

How to get a Canvas token and calendar feed URL will be documented here with the Canvas integration.

### Getting an Anthropic API key

1. Sign in at [console.anthropic.com](https://console.anthropic.com) and add a payment method or credits under **Billing**.
2. Go to **API keys** → **Create key**, name it (for example "student dashboard") and copy it. It's shown only once.
3. Add it to `.env.local`:

   ```bash
   ANTHROPIC_API_KEY=sk-ant-...
   ```

Reading one syllabus is a single API request. Its cost depends on the PDF's length and is typically a few cents.

## Syllabus upload

**Courses → Upload syllabus** (or **Upload syllabus** on a course page to update that course).

1. Pick "New course" or an existing course, choose the PDF (10 MB max) and click **Upload and read**. The PDF is sent to Anthropic's API and saved locally in `data/uploads/`.
2. Claude returns the course details, grading categories and weights, drop-lowest counts, letter scale, assignments with due dates, key dates (breaks, deadlines) and any grading rules the calculator can't model. Each item carries a short quote from the syllabus so you can check it.
3. On the review screen, everything is editable and nothing is saved until you click **Create course** / **Import**:
   - Dates given as "Week 7, Thursday" are computed from the term start date (week 1 is the Monday–Sunday week containing it). Change the term start and they move; dates you edit by hand stay put. When only a week is given, Friday is assumed and flagged.
   - Assignments without a time are due at 11:59 PM in your time zone. In a weighted course, assignments without stated points are scored out of 100.
   - Problems that block importing are listed at the bottom (for example a missing course code, or a points-based course with assignments lacking points), along with softer warnings (weights not adding to 100, assignments with no date or category).
   - For an existing course, categories with the same name are updated, and assignments, key dates and rules the course already has are marked "Already in course" and skipped. Nothing is deleted.
4. Uploads that are read but not imported stay listed at the top of the Courses page. If reading fails, the review page shows why, with **Read again** and **Discard upload**.

## Demo data

The seed is built relative to today: the term always started 14 weeks ago, so you're in week 15 with finals about two weeks out. The four courses cover weighted and points-based grading, drop-lowest rules, missing/excused/submitted items, extra credit, and one grading rule the engine can't model. They show one course at risk, one to watch, and two on track.

## Project layout

```
src/lib/grades/   Grade engine: pure TypeScript, no DB or UI imports, unit-tested
src/lib/syllabus/ Syllabus extraction (Claude call + schema), review draft, import
src/lib/db/       Drizzle schema, connection, seed, DB → engine mapping
src/lib/data/     Server-only queries used by pages
src/app/          Pages (App Router)
src/components/   UI (shadcn/ui in components/ui)
drizzle/          SQL migrations
```
