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
| `ANTHROPIC_API_KEY` | Syllabus extraction (section 4). |
| `ANTHROPIC_MODEL` | Model for extraction. Default `claude-sonnet-5-5`. |
| `CANVAS_BASE_URL` | Your school's Canvas URL (section 5). |
| `CANVAS_TOKEN` | Canvas API token (section 5). |
| `CANVAS_ICS_URL` | Canvas calendar feed URL (section 5). |

How to get a Canvas token and calendar feed URL will be documented here with the Canvas integration.

## Demo data

The seed is built relative to today: the term always started 14 weeks ago, so you're in week 15 with finals about two weeks out. The four courses cover weighted and points-based grading, drop-lowest rules, missing/excused/submitted items, extra credit, and one grading rule the engine can't model. They show one course at risk, one to watch, and two on track.

## Project layout

```
src/lib/grades/   Grade engine: pure TypeScript, no DB or UI imports, unit-tested
src/lib/db/       Drizzle schema, connection, seed, DB → engine mapping
src/lib/data/     Server-only queries used by pages
src/app/          Pages (App Router)
src/components/   UI (shadcn/ui in components/ui)
drizzle/          SQL migrations
```
