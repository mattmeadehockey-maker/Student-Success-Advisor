# Release checklist

Run this before every deploy (rule in `AGENTS.md`). Report what is stale; fix doc-only items in the same branch. For
Privacy and Terms, do not edit them: show Matt a draft.

- [ ] **README matches the app.** Compare its features with the menus and pages in the code (`menu.ts`, the Gradebook
      routes, the Settings pages, Admin tabs). Anything added, removed or renamed since the last release is updated.
- [ ] **Overview and hosting guides.** `docs/project-overview.md`, `docs/running-the-site.md` and `docs/deploy.md` name the
      live domain `studentsuccessadvisor.com` and the AI provider (Google Gemini), and their code locations still exist.
- [ ] **No stale "not deployed" items.** `docs/progress.md` and `docs/owner-todo.md` list nothing as "not deployed",
      "on branch" or "to do" that is already live, and no finished item is left open.
- [ ] **Privacy and Terms: review needed? Answer yes or no, and why.** Yes if the release changes what data is
      collected, who can see it, tracking (including email), the AI provider, sign-in, or school access. If yes, stop
      and show Matt a draft of the wording; never edit `src/app/privacy` or `src/app/terms` alone.
- [ ] **Marketing fact sheet.** `docs/growth/how-it-works.md` still matches the features (including school features
      and the Degree tab).

Report format: one line per item, "ok" or what is stale and where.
