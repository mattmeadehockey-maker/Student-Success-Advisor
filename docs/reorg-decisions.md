# Site reorganisation: decisions log

Work on branch `site-reorg`, one commit per stage. Nothing pushed, nothing deployed. The real database
(`data/app.db`) was only ever read: every check ran on a throwaway copy or on the test semester
(`src/lib/stats/test-fixtures.ts`).

How "displayed numbers are identical" is checked: a throwaway `next dev` (port 3100, its own worktree, a copy of the
real database, a dummy encryption key so no Canvas or Claude call can go out) serves every page; a script fetches the
page text of 37 addresses (Dashboard tabs, Calendar, every Statistics tab in both scopes, every course tab, Settings,
transcript, old redirects) and the text is diffed between the commit before a stage and the commit after it, run
back to back so date-relative numbers can't drift. Two snapshots of the same commit differ by 0 lines.

## Stage 0: snapshot

- `git status` on `statistics-and-plan` was clean: nothing uncommitted, so no Phase 10 / WIP commit was needed. The
  newest commit is 6a7f135 ("Statistics rework…"). `site-reorg` starts from it.
- Type-check and lint passed. The full test suite had 2 failures out of 870, both timeouts, not wrong results:
  "the sign-in action > locks an address…" and "> doesn't count successful sign-ins" in
  `src/lib/auth/signup.test.ts`. Each loop hashes a password a dozen times on purpose slowly; alone the file passes
  in about 5 s per test, but in the full parallel run they pass the default 5 s limit. **Decision:** give those two
  tests a 30 s timeout (first commit on `site-reorg`). No assertion changed. After it: 870 / 870 pass.
- Database copy: `backups/app-2026-12-05-before-site-reorg.db`, written with SQLite `VACUUM INTO` from a read-only
  connection (a plain file copy would miss the unflushed `-wal` file). Integrity check: ok. The source was not
  modified.
