# Progress on branch `statistics-and-plan`

## What's done

- Setup: redesign committed (e21e19e), database backed up to `backups/`, branch created.
- **Phase 10** (7a11fba): headline strip (Win / Heads up / Do this, What's working) and Section 8 personal records.
- The Statistics page spec (`docs/statistics-spec.md`) has no phases after 10, so that is where I stopped. The only
  other plan item (`docs/multi-user-plan.md` 2.7) is the deploy, which I was told not to do.
- Checks at the end: 649 tests pass, `tsc` and lint are clean.
- Every decision I made is in `docs/decisions.md`.

## Browser checks (run `npm run dev`, sign in, open Statistics)

### Phase 10: headline strip
1. At the top of the page, above "1. Where you stand", you should see three cards: Win (green top edge), Heads up
   (amber), Do this (blue), then a wide "What's working" box.
2. Each card has a confidence label. Win and Heads up link to a course; Heads up also has a "Check the assignment" link.
3. With your real data you should see a Win about a streak of strong scores, a Heads up about the OIM 2000
   assignment marked missing, an empty "Do this" (no course is close to its next letter), and "What's working" saying
   you score best when you hand work in 1 to 3 days early (99%).
4. Switch the semester picker to one with no scores: the cards show their "Nothing stands out yet" messages.

### Phase 10: personal records
1. Scroll to "8. Personal records" (or click it in the section menu).
2. Three figures: Best score (with its assignment, date and course), Longest streak at 90%+, Most improved course.
3. Real data: best 100% on Personal Branding Assignment (MKT 2000); a 17-score streak from Aug 31 to Sep 21; and
   "No course is ahead of its first half" for most improved.

### Polish pass (all of Phase 10)
1. Phone width (375 px): the three cards stack, nothing scrolls sideways, records stack one per row.
2. Dark mode: switch the theme in Settings and recheck the strip and records; text and labels stay readable.
3. Browser console shows no errors.

## Earlier phases
Phases 1 to 9 were already reviewed by you; their notes are in the Progress list of `docs/statistics-spec.md`.
