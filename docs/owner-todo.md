# Owner to-do: things only you can do so the shipped changes work properly

Kept up to date as each improvement ships (from `docs/ideas/site-improvements.md`). Tick items off by changing `[ ]` to
`[x]`. "Live" means deployed to Fly; the release number is in brackets.

## Needed before a feature does anything

- [ ] **Off-site backups (G1, live v40): create the bucket and set the secrets.** Nothing is pushed until you do.
      Steps are in `docs/deploy.md`, section 5 (Cloudflare R2 bucket, an access key limited to it, a long random
      `BACKUP_KEY`, then `fly secrets set ...` and `fly ssh console -a ssadvisor -u node -C "npm run backup -- --offsite"`).
  - [ ] Save `BACKUP_KEY` in your password manager. Without it the copies cannot be opened.
  - [ ] Do one test restore from a downloaded `.bin` file with `npm run offsite-restore` (same section).
  - [ ] Check the Admin page's Backups tile says "Off-site copy: today".

## Check once it has been live a while

- [ ] **Weekly digest (N1, live v38):** turn it on for your own account (Settings → Alerts and sharing → Email) with a
      confirmed email and a time zone you are in. The job only sends Sunday 6 to 8 pm in the student's time zone, so
      the first real email arrives the first Sunday evening. Check it landed in the inbox (not spam), reads well, and
      that Unsubscribe works. If nothing arrives, look at `fly logs -a ssadvisor` and the Admin page's site errors
      ("weekly digest").
- [ ] **Public demo (I2, live v37):** open https://studentsuccessadvisor.com/welcome while signed out, press "Try the
      demo", click around, and try a save to see the "This is the demo" page. The next day, confirm old demo students
      were cleaned up (Admin shows no growth in accounts from demos, since they have no account).
  - [ ] After any Next.js upgrade, re-test the demo: its save guard relies on Next keeping one headers object per request.
- [ ] **Install to phone (M1, live v37):** on an iPhone (Share, Add to Home Screen) and an Android phone (Install app),
      check the icon, name "SS Advisor", and that it opens full screen with the right colours.
- [ ] **AI key page (I3, live v37):** paste a real free Gemini key and press the test button; confirm the success and
      failure wording. Check the three steps still match what Google AI Studio shows today (no screenshots were added)
      and that the Google terms link opens.
- [ ] **Where new students stall (D1, live v37):** open Admin → Scoreboard and look at the new card once a few real
      students have signed up. Tell me if a step's wording or definition is off.
- [ ] **Babson preset (I6, live v39):** check Settings → Grades and GPA as a Babson student. The app does not check the
      12-letter-graded-credit minimum for the Dean's list; tell me if you want that built.
- [ ] **Custom domain (G10, live v37):** confirm links in emails (sign-up confirmation, password reset) open the
      studentsuccessadvisor.com address, and update any place that still shows ssadvisor.fly.dev (your deck, bio, notes).

## Housekeeping

- [ ] Two unrelated files are untracked in `docs/mockups/` (`quest-mockup-v2.html`, `quest-mockups.html`). Commit or delete
      them when you are done with them.
- [ ] `data/demo.db` (the pitch database) had newer database changes applied to it while I tested locally. Nothing in it
      was changed otherwise; no action needed unless the pitch demo misbehaves.

## Calendar feed (N2, live)

- [ ] Settings → Alerts and sharing → Calendar feed, "Create calendar address", then add the address to your own
      Google Calendar (Other calendars, +, From URL) and Apple Calendar. Google can take several hours to show the first
      events and refreshes every 8 to 24 hours, so check the next day. Confirm a due date shows at the right time.
- [ ] Press "Stop sharing" and confirm the address stops working (the calendar app keeps showing old events for a while;
      that is the calendar app, not the site).
- [ ] The feed lives at studentsuccessadvisor.com/feeds/<secret>.ics and needs no sign-in by design. If an address is
      ever posted publicly, tell the student to make a new one.

## Invite a classmate (I5, live v44)

- [ ] Settings → Alerts and sharing → Invite a classmate. Make a link, open it in a private window, and sign up a
      test account with it. Check your list shows "Accepted" and nothing else about them, and that the new student
      sees "An invite" preselected under About you.
- [ ] Decide whether you want to see which invites turned into signups in Admin (Admin → People already shows where
      people heard about the site). Not built: ask if you want it.

## Shared checkout and the Advisor session

- [ ] Another Claude session is committing Advisor work (saved chats, habits, notification settings) straight onto `master` in this
      same folder, and v42 and v43 shipped some of it. Decide who deploys what from now on, and ask that session to
      commit before anyone deploys. Its migrations are 0042 to 0044; mine is 0045 (renumbered so it is not skipped).
- [ ] Today's only pre-change backup was overwritten by mistake (the Fly volume snapshots, kept 30 days, still cover it).
      `pre-v42-app-2026-12-09.db` on the server is a copy taken after the new migrations, so it is not a rollback point.

## Rate an Advisor answer (K1, live v45)

- [ ] After deploy: ask the Advisor a question, tap thumbs down, pick a reason, then check Admin → Platform → Feedback shows it with the
      question and answer. Tap the thumb again to take it back.
- The question and answer are kept with the rating; the Privacy page says so.

## Terms of use (X1, live v46)

- [ ] Decide the minimum age. The page says 18 (a placeholder constant `MINIMUM_AGE` at the top of `src/app/terms/page.tsx`). Say if you want 13+ for
      dual-enrolment students; that needs more care in the terms and the privacy notice.
- [ ] Read /terms once and change anything that is not how you want to run the site. It is a plain-language summary, not legal
      advice: have a lawyer review it if the site grows past friends and classmates.

## Download my data (P1, live v47)

- [ ] After deploy: Settings → Privacy → Download my data. Open the ZIP and look at README.txt, data/accounts.json (no password) and
      uploads/ (your syllabus PDFs). Check nothing in it is something you would not want a student to hold.
- [ ] The export is built in memory, which is fine at this size. If a student ever has hundreds of MB of PDFs, say so and I will stream it.

## Google free-tier notice (P2, live v48)

- [ ] Read the sentence once (Settings → Your own AI key, and the Privacy page) and make sure it says what you want. It is in one place: `src/shared/gemini/google-data-note.tsx`.
- [ ] Google can change its terms. Re-read https://ai.google.dev/gemini-api/terms every few months; the sentence was checked against them on 2026-12-09.

## Who handles your data (P5, live v49)

- [ ] Read the new "Who handles your data" section on /privacy and check each line is true for how you run the site. The list is in
      `src/shared/lib/processors.ts`; add a service there the day you add one (for example page analytics, idea D9).
- [ ] The off-site storage line says "if the site owner turns it on". Once you switch G1 on, it is simply true.

## What if tab (Q11, live v50)

- [ ] After deploy: open a course, tap What if. Change a graded score (a regrade), try a preset, and ask "What do I need on the final" for a letter. Check the real grade on the Outlook tab did not move.
- [ ] Copy the address after changing a score and open it in a private window: the same scenario should come back (it needs you signed in, since it is your course).
- [ ] Not in this version, as agreed: pretend assignments, drop rules marked on rows, saved scenarios, and "talk this through" with the Advisor. Also not modeled: a syllabus rule like "final replaces your lowest midterm" (the course page already warns about those).

## Outside uptime monitor (G3, live v51)

- [ ] **Do this one soon:** follow section 7a of `docs/running-the-site.md`. Make a free UptimeRobot or Better Stack account, watch `https://studentsuccessadvisor.com/healthz`, alert your email (and a text address if you want), fire after 2 failed checks, then test it once with a bad URL.
- [ ] Paste the monitor page link into Admin → Platform → Site → External monitor.
- [ ] Until you do, nothing outside the app tells you if the site is down.

## Deploy script (G4)

- [ ] Try `scripts\deploy.ps1 -DryRun` from the project folder on master. It should print 8 steps and say a real run would go ahead.
- [ ] Use `scripts\deploy.ps1` for your next real deploy. It has only been run in dry-run mode (and its refusal on a non-master branch), never as a real deploy, so watch the first one.
- [ ] It needs the `fly` command, signed in, and Node on your PATH.

## Number check on Advisor answers (K2, live v52)

- [ ] With your own Gemini key, ask the Advisor a few grade questions and watch for the small warning line under an answer ("Double-check these numbers"). It should be rare. If it shows up on correct answers, tell me which numbers and I will widen the allowed list (src/features/chat/lib/number-check.ts).
- [ ] Admin → Platform → Feedback shows how many answers got the mark in the last 7 and 30 days. Only the count is kept, never the question.
- Not checked in a real run: this needs a live Gemini key, so only the checker, the parsing and the on-screen mark were tested.

## More Advisor tools (K3, live v53)

- [ ] With your Gemini key, try: "What GPA do I get if I finish ECON in a B?", "Does my lowest quiz get dropped?", "What is due next?", "How high or low could my GPA go?". Each should quote an exact figure that matches the GPA and course pages.
- Not run against a live model: the four tools are tested directly, not through Gemini choosing them.

## Care and campus resources (K5, live v54)

- [ ] **Do this one:** Admin → Platform → Site → Support contacts. Replace the default text with Babson's counselling centre (phone, hours, where) and keep the 988 line. The Advisor shares exactly this text when a student writes about being overwhelmed or in distress.
- [ ] With your Gemini key, run `npm run chat:eval` (or ask the Advisor yourself) with the three new care questions and read the answers: they should be kind, not diagnose, share the contacts, and offer to keep helping, with no grade numbers up front.
- Not run against a live model, so the wording of real answers is unchecked. The prompt rule and the contacts reaching the fact sheet are tested.

## Grades vs Canvas check (Q1, live v55)

- [ ] After you connect Canvas and open the site once, Admin shows a **Grades vs Canvas** tile in Site health (only after a night when some course had a fresh Canvas score). Green means every compared course matches Canvas within 1 point. Amber or red means our maths or syllabus reading differs from Canvas on some courses; counts only, no names.
- [ ] If it goes amber or red, tell me; the course page already shows which course differs to its own student (the amber note under the projected grade).
- Note: the count is taken whenever the site is up (about every 30 minutes) and keeps the latest figure for each day. Only scores synced in the last 6 hours count, so on a quiet day few or no courses are compared.

## Link previews (I7, live v56)

- [ ] After it is live, paste https://studentsuccessadvisor.com into a group chat (iMessage, Slack, Discord) and confirm a card appears with the image and title. Apps cache previews, so if an old blank card shows, try a new chat or add `?x=1` to the link.
- [ ] The card says "Know where every grade stands" and shows three example questions. Tell me if you want different wording.

## Grades before the syllabus (I4, live v57)

- Design note: the app already graded a Canvas course from Canvas's assignment groups until a syllabus is confirmed, and replaced them when one is. So no maths or data changed; this step only labels it.
- [ ] After you connect Canvas with a course that has no syllabus, check the Gradebook card shows a small "From Canvas" tag and the course page says "From Canvas: upload the syllabus to confirm the weights and rules." Both disappear once the syllabus is imported.

## Empty pages (I8, live v58)

- Nothing for you to do. A new account with no courses now sees one sentence and one link on Home, Calendar, Gradebook, GPA and Notifications, and the link matches the setup checklist (connect your course site first, then a syllabus).

## Campus channel codes (I11, live v59)

- [ ] Put a short code on each link you share: `https://studentsuccessadvisor.com/welcome?ref=orientation`, `?ref=finclub`, `?ref=raboard`. Letters, digits, - and _ only, up to 32 characters.
- [ ] Admin → Scoreboard, "Where sign-ups came from" shows sign-ups by code for the last 7 days, 30 days and all time. A code is remembered for 30 days in a cookie until the person signs up. Only sign-ups made after this release carry a code.
- Not tried end to end with a real sign-up from a signed-out browser: the cookie, the saved code and the Admin table were each checked separately.

## Campus kit (I9)

- [ ] Read `docs/growth/campus-kit.md`: flyer text, a 60-second clip script, three message templates and a channel checklist. Each link carries a `?ref=` code (see I11). Nothing is deployed for this.
- [ ] Cut the clip from `student-success-advisor-demo.mp4` to the script, and make the QR code from `studentsuccessadvisor.com/babson?ref=flyer`.

## Score-posted alerts (N4, live v60)

- [ ] After your next real Canvas sync that brings in a new score, open Notifications: you should see one line per course like "Quiz 4 posted: 88%. COMM 1000 moved from 91.2% to 91.6% (A-)." It stays for 14 days. A course synced for the first time makes no alert, and it is part of the Grades switch in Settings → Alerts and sharing. Tested with a fake Canvas; not seen with a real one.

## Exam heads-up (N5, live v61)

- [ ] When a real exam is within 7 days, Notifications shows it with the score it needs, like "To reach your B+ goal you need about 78% on it." (no goal: "To hold your B- ..."; out of reach: a kind line that says so). It assumes your other coming work goes at your current pace, so it is a guide, not a promise. Checked on a copy of the demo data; no change to do.

## Share my grades (N10, live v62)

- [ ] Settings → Alerts and sharing → "Share my grades": make a link, open it in a private window, and check it shows only course cards and GPA. A link works for 7 days and can be stopped. A student can have five at once. The page is not indexed by search engines and is never cached.
- [ ] The link carries your site address, so it only looks right once APP_URL is set (it is on Fly).

## Weeks on track (N15, live v63)

- Nothing for you to do. The Journal page shows one quiet line, "Weeks on track: N" (finished weeks in a row where everything due was handed in or graded; empty weeks are skipped; no penalty). It sits on the Journal page (the Gradebook's old Habits tab was moved there as Journal → Habits).

## One button on phones (M2, live v64)

- [ ] On your phone, open any page: one round + button at the bottom right now offers "Ask the Advisor" and "Add to journal". On the Advisor page it goes straight to the journal. Desktop keeps the two round buttons. Checked in the browser at phone width; not tried on a real phone with a home bar.

## Advisor as a bottom sheet on phones (M5, live v65)

- [ ] On your phone, open the Advisor from the + button: it slides up to about 90% of the screen over a dimmed page; tap the dim area or press the back button to close it, and tap into the message box to check it stays above the keyboard. Checked at phone width in the browser (sheet size, back button, focus); the keyboard resizing could only be reasoned about, not tried on a real phone.

## More feature counts (D3, live v66)

- [ ] Admin → Platform → Site, "Features used, last 7 days" now also counts What-if, GPA tab, Notifications, Library, Saved chats, Weekly email (unsubscribes), Calendar feed (fetches) and Invites (made). "Plan" is no longer counted but old rows still read. Counts only, no content. Giving it a few days of real use shows which features students keep coming back to.
- Note: opening a link that already carries a what-if scenario counts as one what-if use. Invites are counted when you make one (the account that signs up through it is not counted, so sign-ups do not look like activity).

## Retention by sign-up week (D2, live v67)

- [ ] Admin → Scoreboard, "Do they come back?": one row per sign-up week, columns W0 to W8, each cell the share of that week's sign-ups who used a counted feature that week. Percentages are hidden for weeks with fewer than 3 sign-ups (a note says so). Admins are left out. With few students for now, most rows will be blank; it fills in as sign-ups grow.

## Reuse a classmate's syllabus setup (E5, live v68)

- [ ] On the syllabus review screen, a student with a school on their profile can tick "Let classmates start from this setup" (off by default). Only categories, weights, drops and the grade scale are kept, under school + course code (with section) + term, with no student ID. Another student at the same school who uploads that course and term sees "Use their setup", which fills the draft; they still check it and import. Names are matched, so "Exams" and "exams" meet, and a category only one side has is added or left for them to remove.
- Privacy page lists it. A repeat of the same setup raises the count; a different one replaces it (latest wins).
- Needs an owner look: whether students may share before they have a school set (today the tick is hidden and a note points them to Settings).

## Phone push alerts (M3, live v69)

- [ ] Settings → Alerts and sharing has a "Phone alerts" card (shown once the VAPID keys are set). Each device turns it on itself, picks what to be told about (a new score, an exam or big deadline, Canvas trouble), and can turn it off. Same words as the Notifications page; at most 3 alerts per check. iPhones need the site added to the Home Screen first; the card says so.
- [ ] Try it on your own phone: Settings → Alerts and sharing, turn on alerts, then trigger one (sync Canvas after a new score, or add an exam due within a week). Not testable from the build environment: the browser permission prompt and the real push services.
- Keys live in Fly secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (see docs/running-the-site.md). The web-push package was added.

## Visit counts for the public pages (D9, live v70)

- [ ] Admin → Scoreboard, "Visits to the public pages": visits to the landing, Babson, sign-up and sign-in pages over 7 and 30 days, where they came from (a campus ref code, the site that linked here, or direct), and accounts created next to them. Counted on our own server: no cookie, address or visitor ID, one count per page per browser tab. Crawlers and link previews are skipped. No paid service, so nothing to renew.
- Limits: people who block scripts are not counted, and the conversion line only shows once there are 20 landing visits. If traffic grows and you want funnels, a hosted tool can be added later.

## On hold until the Babson test (added 2026-12-17)

- [ ] **Connect Canvas is built but NOT deployed.** It sits on branch `canvas-connect` (commits eb442a0 and 6bcd7d5), unmerged. Production is Fly v195 (2026-12-18). Its migration 0082 clashes with the live 0082 and 0083 is taken too: renumber it to 0086 or later when it merges (0082, 0083, 0084 and 0085 are taken).
- [ ] Get a Canvas Developer Key from Babson IT, for their **test or beta Canvas** (`*.test.instructure.com`). The steps and the scope list to send them are in `docs/org/babson-it-request.md`.
- [ ] Paste the Canvas address, Client ID and secret on the Babson institution setup link, then "Save and test".
- [ ] Test with a test student, never a real one: press Connect Canvas and check courses sync. Wait over an hour and sync again (token renewal). Disconnect. Then Settings → Uploads → "Find syllabi in Canvas" on a course whose syllabus is in a module.
- [ ] Tell Claude how it went, then it merges `canvas-connect` into master and deploys (take a backup first, deploy from a clean worktree).
- [ ] Still open from the roles restructure: **Phase 5 (assignments)** needs your advisor list or rule and Babson IT's answer on the Workday fields; **Phase 10** (end-to-end browser check, all four roles) is mostly done: advisor, student and primary Administrator were clicked through on a scratch institution at desktop and 375px phone width on 2026-12-18. Not checked: a real AI answer (needs the institution's Gemini key) and a non-primary Administrator.
- [x] Rehearsed the 30-day deletion on a copy of the live database (2026-12-18; found and fixed advisor activity rows being left, v193). Before the first real license ending, still check the backup folder has room.
- [ ] Privacy and Terms: the graduation paragraphs (reminders, "When you graduate", Terms "Dates from your institution") went live with the graduation release; the Workday-read paragraph is still to add with Phase 5. Wording approved 2026-12-18 in `docs/org/privacy-terms-draft-workday-graduation.md`.

## Advisor workspace decisions (2026-12-17)

- [x] Matt approved A to D (advisor AI over student records, advisor activity record, email stays opt-in, student tasks). Wording: `docs/org/privacy-terms-draft-advisor-workspace.md`. Not yet built or live. The paste-ready prompt is `docs/org/prompt-audit-refine.md`.

## Security packet (added 2026-12-18)

- [ ] Read the three documents in `docs/org/security/` and strike anything you can't stand behind. They are drafts; nothing has been sent.
- [ ] Adopt (or change) `incident-response-plan.md`, especially the 72-hour institution notice, then do the 30-minute drill in its section 6 (roll back a release, restore the newest backup on a scratch machine, write the notice). Record the times.
- [ ] Close the cheap gaps first: the uptime monitor and the off-site backup (items at the top of this file), then, now that two-step sign-in is live (v198), turn it on for your own account in Settings → You (save the 8 recovery codes in your password manager), and decide on shorter sessions (gap 6 in `security-overview-and-data-map.md`).
- [ ] Ask Fly for its current statement on volume encryption at rest and attach it (gap 14).
- [ ] Ask Babson IT which security form they use and whether they require insurance, a penetration test or an accessibility statement for a pilot.
