## Docs stay in step with the code

1. Any change that adds, removes or renames a feature, page, setting or menu item also updates `README.md`, `docs/project-overview.md`, the hosting guides (`docs/running-the-site.md`, `docs/deploy.md`) if relevant, and `docs/progress.md`, in the same branch, before the last commit.
2. Privacy and Terms are promises to students. Never edit them on your own. If a change affects what data is collected, who can see it, tracking, the AI provider, sign-in or school access, stop and show Matt a draft of the Privacy and Terms wording to approve.
3. Before any deploy, run `docs/release-checklist.md` and report what is stale.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
