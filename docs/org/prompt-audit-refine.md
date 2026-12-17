# Prompt: refine the advisor and owner workspaces (updated 2026-12-17)

Replaces the earlier "audit, refine, and implement" prompt. Paste everything below the line into a new session.

---

Student Success Advisor: refine the workspaces for students, advisors and the owner

## Step 0: preflight (required)

1. Read AGENTS.md, `docs/progress.md`, `docs/owner-todo.md` and `docs/org/roles-restructure-plan.md`. Check `git status`, the current branch and recent commits. Preserve all uncommitted and unrelated work. Do not reset, discard, commit, merge, push or deploy unless I ask.
2. Production is Fly v189 (roles restructure Phases 2 to 9). Branch `canvas-connect` (Connect Canvas) is built and deliberately on hold until Babson IT's test key is tried: do not merge or deploy it.
3. Read the relevant guides in `node_modules/next/dist/docs/` before writing Next code (this Next version has breaking changes).
4. Report in a few lines what you found. If something material conflicts with this prompt, ask me one question at a time and wait.

## What already exists (do not rebuild)

Institution join links and invites with individual sign-ups frozen; separate staff area (Advisor, Administrator) and Owner pages; announcements (institution, group, one student; email copy only for students who opted in); specialty groups and liaisons; advisor notes (private to staff); sharing with the advisor; Administrator console, Trends (groups under 3 hidden); support view with an activity record; license ending, leave, and personal email; reusable onboarding (request, Owner approval, IT setup link) that works with no SSO, Canvas or Workday; public demo kept separate.

## Goal

Make it clearer and more polished as an advising platform for small colleges (Babson first, repeatable for others), without per-school forks. Keep the current palette, serif headings and wordmark. Improve layout, typography, hierarchy and spacing, balanced density, mobile-friendly. Do not claim integrations, security, outcomes or affiliations that don't exist.

## Order of work

1. **Browser check first (roles restructure Phase 10).** On a scratch database with a scratch institution, click through all four roles (student, advisor, Administrator, Owner) on desktop and phone width. List what is broken or confusing. Fix breakages before any redesign.
2. **Student workspace.** Ask Advisor (chat) stays central with a compact academic context panel beside it on desktop and below it on mobile. Primary nav: Ask Advisor, Gradebook, Calendar. Files under More, Journal demoted, a bell for notifications, Settings in the account menu. No Owner tools in the student experience.
3. **Advisor workspace.** Land on an Attention queue (alerts plus due follow-ups) instead of the plain student list; the list stays one click away. Keep the individual student page.
4. **Owner home.** Order: institution operations, then growth, then platform health. Health must never show "all clear" next to visible errors or failures.
5. **Purpose copy.** Landing page, onboarding and README describe a small-college advising platform: students and advisors turn academic information into clear next steps, and the owner can run several institutions.

## Approved on 2026-12-17 (A to D), build with their wording

Wording is in `docs/org/privacy-terms-draft-advisor-workspace.md`. Do **not** edit `src/app/privacy` or `src/app/terms` until the feature that each paragraph describes is built and ready, then add that paragraph in the same branch (it still goes live only when I deploy):

- **A** Advisor asks the AI about students they advise. Only the fields advisors already see plus approved school sources; never chats, journal, notes, files, syllabi or Canvas content unless the student shared them.
- **B** Advisor activity record of AI questions, tasks and messages. Readable by the advisor and the primary Administrator; never on the student's page.
- **C** Email stays opt-in (option 1). Do not add email to students who have not turned it on; important notices show in the app.
- **D** Tasks from an advisor that the student sees and marks done; the advisor sees completion.

## Rules

- Use the site's words: the AI is "Advisor"; the person is "your academic advisor".
- Keep changes focused. Docs in the same branch: `README.md`, `docs/project-overview.md`, `docs/progress.md`, hosting guides if relevant, and the plan's phase rows.
- Verify: `tsc`, eslint, full vitest, `npm run build`, and the browser check. Run prettier with `--print-width 120` on touched files only, never whole directories.
- Do not deploy. Run `docs/release-checklist.md` only if I ask for a deploy.

## Report at the end

What changed and why; files and workflows affected; verification and results; decisions still waiting on me ; stale documentation.
