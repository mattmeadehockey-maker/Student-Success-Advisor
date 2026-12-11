# Email notifications plan

Status: plan, not started (2026-12-11). Work through the phases in order. Each phase is one branch: merge it when Matt says yes, then deploy.

## 1. Goal and principles

The goal is to bring students back to Student Success Advisor with emails they are glad to get. An email is worth sending only if it tells the student something specific about their own classes that they did not already know.

These rules apply to every email that is not a service email. The policy engine (section 5) enforces them, so no single template can break them.

1. **No empty emails.** Every email carries at least one concrete fact, such as "CHEM 201 lab report due Thu" or "Your FIN 310 grade rose to a B+". If there is no fact, there is no send. A skipped send is logged with a reason.
2. **A small budget.** By default a student gets at most 2 non-service emails in any 7 days, with at least 48 hours between them. When several emails qualify, the most valuable one is sent and the others wait or merge into the weekly recap.
3. **Don't email active users.** Nudges and win-back emails are skipped if the student used the site in the last 24 hours, because they have already seen the information.
4. **Respect their time.** Emails go out between 8am and 8pm in the student's time zone, at their preferred hour when they have one.
5. **Back off when ignored.** If 3 emails in a row get no click and no return visit, that student's cadence drops one level automatically. After 60 days of no activity, only service emails are sent.
6. **Push first, email second.** If a push notification for the same event was delivered and clicked, the email version is not sent.
7. **Easy to dial down.** Every email links to email settings. The unsubscribe page offers "fewer emails" before "none".

## 2. What exists today

Build on these. Don't replace them.

| Area | Where | Notes |
|---|---|---|
| Sending | `src/shared/email/send.ts` `sendEmail` | Raw Resend `fetch`, transport can be swapped for tests |
| Logged send | `src/shared/auth/mailer.ts` `sendLogged` | Writes to `health_events` |
| Config | `src/shared/email/config.ts` | `EMAIL_FROM` = `no-reply@mail.studentsuccessadvisor.com`, `appLink()` |
| Templates | `src/shared/email/templates.ts` | Template strings in a 480px zinc card; `digestMessage` already exists |
| Digest | `src/shared/digest/*` | `buildDigest`, `sendDueDigests` (Sunday 6–8pm local), `digest_settings` (token, snapshot) |
| Scheduler | `src/instrumentation-node.ts` | Production-only `setInterval` jobs; one always-on Fly machine |
| In-app and push | `src/features/notifications/*` | Kinds: transcript, deadline, grade, canvas; `students.notifications_off` |
| Activity | `sessions.last_used_at`, `usage_events`, `page_visits` | No last-login column; admin uses `max(last_used_at)` |
| Admin | `src/app/(app)/admin/*`, `src/shared/auth/admin-actions.ts` | Server actions, `requireAdmin()` |
| Brand | `globals.css`, `public/brand/mark-*.svg`, `public/icons/icon-192.png` | Bronze `#7d6035`, accent `#f1eadb`, Inter |

Gaps this plan fills:

- There is no preference center beyond the digest on/off switch.
- There is no per-student send log or frequency cap.
- There are no lifecycle stages or admin tags.
- Templates use zinc colors, not the brand.
- There are no `List-Unsubscribe` headers, no bounce or complaint handling, and no click or return tracking.

## 3. Email catalog

There are three classes of email:

- **Service:** always sent. Doesn't count toward the budget and can't be turned off. Unsubscribe-all still blocks it, except account security emails.
- **Lifecycle:** onboarding and win-back emails.
- **Academic:** about the student's own classes.

| Key | Class | Trigger | Value hook | Caps | CTA deep link |
|---|---|---|---|---|---|
| `verify`, `reset` | Service | Exist today | — | — | — |
| `welcome` | Lifecycle | Email verified | What the Advisor can do once Canvas and the syllabus are in | Once ever | `/setup` (resume step) |
| `setup_nudge` | Lifecycle | Setup not done 2 days after sign-up; second nudge at 6 days | Name the exact next step ("Connect Canvas — 2 minutes") | 2 ever, then stop | Resume the setup step |
| `weekly_recap` | Academic | Replaces `digest`. Preferred day and time; default Sun 6pm | Due this week, new scores, course moves, one Advisor tip | 1 per week. Skipped if empty | `/` (Advisor) |
| `deadline_heads_up` | Academic | Exam or assignment worth ≥10% of the grade (or flagged by the syllabus) due within 48h, and no visit in 3+ days | "Exam Thu: you need an 84 to keep your B+" (`exam-need.ts`) | 1 per 4 days | The course page |
| `grade_moved` | Academic | Course letter grade crosses a boundary (`grade-change.ts`) | "FIN 310 moved B → B+" | 1 per course per week. Smaller moves go in the recap | The course page |
| `syllabus_review` | Service-lite | `syllabus_docs.status = ready` for 24h | "Your MATH 220 syllabus is read — confirm the weights" | 2 per doc | The upload review |
| `canvas_broken` | Service | `sync_state.last_error` set for 24h | "Your grades stopped updating on Dec 3" | 1 per 7 days while broken | `/settings/canvas` |
| `winback` | Lifecycle | No visit for 14 days (first), then 30 days (second) | What changed since they left: "3 new scores, 2 deadlines this week" | 2 per inactive stretch. Never sent without a fact | `/` |
| `semester_start` | Lifecycle | New term starts (date rule) and no semester is set up | "Set up spring in 5 minutes" | 1 per term | Semester setup |
| `semester_recap` | Academic | Final grades in, or term end + 7 days | Term GPA, best course, credits toward the degree | 1 per term | The GPA tab |
| `announcement` | Admin broadcast | Sent manually by an admin to a segment | Product news | Counts toward the budget. 1 per 14 days per student | Set by the admin |

When more than one email qualifies, they are ranked: service > `deadline_heads_up` > `grade_moved` > `weekly_recap` > `syllabus_review` > `setup_nudge` > `winback` > `semester_*` > `announcement`. An academic email that loses is folded into the next `weekly_recap` instead of being dropped.

## 4. Classifying students

### 4a. Automatic lifecycle stage

This is computed nightly and stored for fast admin filters. It is never typed in by hand.

| Stage | Rule |
|---|---|
| `new` | Signed up less than 7 days ago and setup not done |
| `stalled_setup` | Signed up 7 or more days ago and setup not done |
| `active` | Used the site in the last 7 days |
| `cooling` | Last used 7–21 days ago |
| `dormant` | Last used 21–60 days ago |
| `lapsed` | Last used more than 60 days ago. Only service emails |
| `between_terms` | No semester with a current date range. Pauses academic emails |

"Last used" means `max(sessions.last_used_at)`, combined with `usage_events` and `page_visits` days.

### 4b. Automatic academic signals

These are used for personalization and admin filters. Emails never say "you're at risk". They state facts, in a supportive tone.

- `below_target`: a course's current grade is below `courses.target_grade`.
- `heavy_week`: 4 or more items due in the next 7 days.
- `strong_term`: term GPA is on track or above the prior GPA.

### 4c. Engagement score (0–100)

The score is a weighted mix of:

- active days in the last 30 days
- email clicks and return visits in the last 30 days
- features used

It drives automatic cadence tiers when the student hasn't chosen one:

- 70+: normal
- 30–69: light
- under 30: minimal

### 4d. Admin tags (manual)

These are free-form tags with a few built-in ones:

- `test`: receives everything immediately and ignores the budget.
- `beta`: receives new email types before everyone else.
- `vip`
- `do_not_email`: blocks everything except security emails.
- `friends_family`

Tags can be added from the Users page one student at a time or to many students at once.

### 4e. Segments

A segment is a saved filter built from stage, signals, tags, school, class year, major, cadence and created date. Broadcasts and the admin overview use segments. Each segment shows a live count.

## 5. Architecture

### 5a. Data model (one drizzle migration per phase that needs it)

```
email_preferences   student_id PK, cadence ('normal'|'light'|'minimal'|'off'), cadence_source ('user'|'auto'|'admin'),
                    kinds_off JSON string[], recap_day 0-6, recap_hour 0-23, paused_until, unsubscribed_at,
                    unsubscribe_token (reuse digest_settings.token), updated_at
email_sends         id, student_id, kind, dedupe_key UNIQUE, status ('sent'|'skipped'|'failed'|'bounced'|'complained'|'dry_run'),
                    skip_reason, subject, facts JSON, campaign_id NULL, resend_id, created_at, sent_at,
                    clicked_at, returned_at
email_suppressions  email PK, reason ('bounce'|'complaint'|'manual'), created_at
student_tags        student_id, tag, created_by, created_at  (PK student_id+tag)
student_segments    student_id PK, stage, signals JSON, engagement INT, computed_at
admin_segments      id, name, filter JSON, created_by, created_at
email_campaigns     id, name, segment_id, subject, preheader, body_md, cta_label, cta_path, status
                    ('draft'|'scheduled'|'sending'|'sent'|'cancelled'), scheduled_for, sent_count, created_by
email_kind_settings kind PK, enabled, min_gap_hours, max_per_window, window_days, subject_override, intro_override
```

`site_settings` keys:

- `email_engine_mode`: `off` | `dry_run` | `admins_only` | `live`
- `email_weekly_budget`, default 2
- `email_min_gap_hours`, default 48

Migrate the existing `digest_settings` into the new tables:

- `enabled = false` becomes `kinds_off` containing `weekly_recap`.
- The token moves across.
- `last_sent_at` and the snapshot stay readable for `weekly_recap`.

Before running the migration on the live DB, back it up. The live DB has several students.

### 5b. Code layout

```
src/shared/email/
  send.ts              (exists) + headers support (List-Unsubscribe, List-Unsubscribe-Post)
  design/              blocks.ts (heading, factCard, factList, button, note, divider), layout.ts (brand shell), tokens.ts
  templates/           one file per kind: build(ctx) -> {subject, preheader, html, text, facts} | null (null = nothing to say)
src/features/email/
  engine/candidates.ts per-kind detectors → Candidate {kind, priority, dedupeKey, facts, ctaPath}
  engine/policy.ts     pure: (candidates, prefs, history, stage, now, tz) → {send?: Candidate, deferred, skipped[]}
  engine/run.ts        tick: lock → for each student → detect → policy → render → send → record
  segments.ts          stage/signals/engagement computation, segment filter → SQL
  tracking.ts          signed click tokens, return attribution
  preferences.ts       read/write + server actions
  admin/               server actions + components for the admin console
src/app/e/[token]/route.ts             click redirect: record click, set short cookie, 302 to the target
src/app/api/webhooks/resend/route.ts   bounce/complaint → suppression (verify the Svix signature)
src/app/(auth)/unsubscribe/page.tsx    (exists) becomes the "email settings without sign-in" page
```

### 5c. Engine tick

The tick replaces the digest job in `instrumentation-node.ts` and runs every 15 minutes.

1. Take a lock: a `site_settings` row `email_engine_lock` holding a time and an expiry. This is safe even if Fly ever runs a second machine.
2. Load the students whose local time is inside their sending window.
3. For each student, run the detectors and get candidates. Then call `policy.ts`, a pure function with thorough unit tests.
4. Render the chosen candidate. A template returns `null` when it has nothing to say, which records `skipped: empty`.
5. Insert `email_sends` with the `dedupe_key` first. The unique key stops double sends. Then send through `sendEmail`.
6. In `dry_run` mode, everything except the send itself still runs. Rows are stored as `dry_run` so the admin can review them.

`policy.ts` skip reasons:

- `unsubscribed`, `paused`, `kind_off`, `suppressed`, `tag_blocked`
- `budget`, `min_gap`, `quiet_hours`, `recently_active`
- `push_delivered`, `lapsed`, `between_terms`, `cadence`, `empty`, `duplicate`

These reasons appear in the admin log, so "why didn't they get it?" can always be answered.

Cadence levels:

| Level | What the student gets |
|---|---|
| normal | Everything allowed, budget 2 per 7 days |
| light | Weekly recap, service emails and `deadline_heads_up` only; budget 1 per 7 days |
| minimal | Service emails plus a recap every 2 weeks |
| off | Service emails only |

### 5d. Tracking (privacy-light)

- **No open pixel.** Open tracking is unreliable on Apple Mail and feels invasive.
- **Clicks:** every CTA goes through `/e/<signed token>`, which records `clicked_at` and redirects. Tokens are HMAC-signed with an existing secret, carry no personal data, and expire after 30 days.
- **Return visit:** if a student starts a session within 72 hours of a send, `returned_at` is set on the latest send. This is the main success metric, because it is what the emails are for.

### 5e. Deliverability

- Confirm SPF, DKIM and DMARC for `mail.studentsuccessadvisor.com` in Resend. DMARC can start at `p=none` with reporting, then move to `quarantine`.
- Set a real `reply_to` (a monitored inbox) on lifecycle and academic emails so replies reach Matt.
- Add `List-Unsubscribe: <https://…/unsubscribe?t=…>, <mailto:…>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all non-service emails. Gmail and Yahoo require these for bulk senders.
- Use the Resend webhook for `email.bounced` and `email.complained`. A complaint unsubscribes the student from everything right away.

## 6. Email design system

The goal is an email that looks like the site: calm, bronze, and specific.

- **Shell:** 560px card on `#f5f5f7`, white card, 12px radius.
  - Header: the bronze mark (PNG fallback of `mark-light.svg`, because SVG does not render in Gmail) and "Student Success Advisor" in `#1d1d1f`.
  - A 3px top rule in `#7d6035`.
- **Type:** `Inter, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif`. Headline 22px/600, body 15px/1.55, muted text `#6e6e73`.
- **Preheader:** hidden text, about 90 characters. It continues the subject and doesn't repeat it.
- **Fact cards:** an `#f1eadb` (accent) background, course code in bold, the fact, and a small right-aligned value (a due date, or "B → B+"). There are at most 3; anything more goes in "and 4 more on your Advisor".
- **One primary button:** `#7d6035` background, white text, 44px tall, the full card width on mobile. It is the only call to action, and its label is a verb plus the object ("See what's due", "Confirm MATH 220 weights").
- **Advisor tip** (recap only): one sentence written from the facts by a rule-based template (for example `heavy_week` → "4 things due — start with the lab report, it's worth the most"). Use no AI call in phase 4. A Gemini-written line can be an option later behind a site setting, with a cost cap.
- **Footer:**
  - why they got the email ("You get a weekly recap because you turned it on in Settings")
  - links to "Email settings · Fewer emails · Unsubscribe"
  - a postal line, if Matt decides to add one (CAN-SPAM wants a physical address for commercial email; see the open questions)
- **Dark mode:** `color-scheme: light dark` meta tags, colors chosen to survive automatic inversion, and the logo on a transparent background with padding.
- **Accessibility:** `role="presentation"` on layout tables, real `alt` text, 4.5:1 contrast, and a full plain-text version of every email.
- **Voice:** friendly, short and peer-like. No guilt ("You haven't logged in…"), no fake urgency, no exclamation marks in subject lines. Use their first name in the greeting, never in the subject.

Subject formulas (under 50 characters, specific):

- Recap: `Your week: 3 due, FIN 310 up to B+`
- Heads up: `CHEM 201 exam Thu — you need an 84`
- Grade moved: `FIN 310 moved up to a B+`
- Win-back: `2 new scores since you last checked`
- Setup nudge: `One step left: connect Canvas`
- Semester: `Spring starts Jan 20 — set it up in 5 min`

## 7. Student-facing controls

### Settings → Alerts → "Email"

This becomes its own card, above push.

- **How often:** Normal / Light / Minimal / Off, each with a one-line description and an example. It shows "Set automatically" when `cadence_source = auto`.
- **What to send:** toggles grouped as:
  - Weekly recap
  - Deadline heads-ups
  - Grade changes
  - Setup and syllabus reminders
  - Check-ins when you've been away
  - Product news

  "Account and security" is shown locked on.
- **Weekly recap timing:** a day and hour picker in their time zone.
- **Pause:** 1 week / until the semester ends / custom date. It shows the resume date.
- **Recent emails:** the last 10 sends (subject, date), so the student knows what they got.
- **Preview:** "See an example recap" renders their current recap in a dialog.

### Unsubscribe landing (no sign-in, token-based)

It offers, in this order:

1. "Just send the weekly recap"
2. "Pause for a month"
3. "Turn off [this kind]"
4. "Unsubscribe from everything"

Everything is undoable on the same page. One-click POST (RFC 8058) unsubscribes from everything right away.

## 8. Admin console: `/admin/email`

This adds an "Email" item to the admin nav. Everything is a server action behind `requireAdmin()`.

1. **Overview**
   - Sends, skips by reason, click rate, return-within-72h rate and bounces/complaints, for the last 7 and 30 days.
   - Per kind: a sparkline and return rate.
   - Engine mode switch (off / dry run / admins only / live), shown in large text with a confirmation for `live`.
2. **Email types**
   - One row per kind: enabled toggle, caps (gap, max per window), and subject and intro overrides with variable hints.
   - **Preview as student:** pick any student and see exactly what they would get now, or why they get nothing (the policy result).
   - **Send test to me.**
3. **Students and segments**
   - A table of stage, engagement, cadence, tags and last email.
   - Filters by stage, signal, tag and segment, with saved segments and live counts.
   - Bulk actions: add/remove tag, set cadence (admin source), pause.
4. **Log**
   - Every send and skip, searchable by student, kind, status and date, with the facts JSON and the skip reason.
   - "Resend" is available for failed rows only.
5. **Broadcasts**
   - Compose with a small Markdown body, the CTA, and a segment.
   - Live preview in desktop and mobile widths.
   - Shows "N students will get this; M skipped by preferences or budget".
   - Send a test first, then schedule or send now.
   - Sending requires typing the recipient count. Broadcasts always respect preferences and the `announcement` cap.

The existing Users page gets:

- a stage chip and tags column
- a per-user "Email" panel: preferences, the last 20 sends and skips, a "preview next email" button, pause, and set cadence

## 9. Phases for Claude Code

Each phase is one branch. Run `npm test` and the typecheck, and preview locally. Then ask Matt to merge, and deploy from a clean worktree.

**Phase 0: Foundations (no emails change)**

- Migration: `email_preferences`, `email_sends`, `email_suppressions`, `email_kind_settings`, `site_settings` keys. Backfill from `digest_settings`.
- `policy.ts` with unit tests for every skip reason, budget and gap edge cases, quiet hours across time zones and DST, and priority and folding.
- `run.ts` skeleton with the lock and `dry_run`. The digest job still runs unchanged.
- Done when tests pass and a dry-run tick on a copy of the live DB writes plausible `dry_run` rows.

**Phase 1: Design system and rebrand**

- `design/blocks.ts`, `layout.ts`, `tokens.ts`. Port verify, reset, test, digest and admin alerts onto the new shell.
- Dev-only preview route `/admin/email/preview/[kind]` with fixture data. Snapshot tests on the HTML and text output.
- `sendEmail` gains `headers` and `replyTo`.
- Done when every existing email renders in the brand look. Check by sending tests to Gmail, Outlook web and Apple Mail (light and dark).

**Phase 2: Preferences, unsubscribe and deliverability**

- The Email card in Settings → Alerts, server actions, and pause.
- The new unsubscribe page plus one-click POST. `List-Unsubscribe` headers.
- Resend webhook route, suppression list, and a check in policy.
- Done when a student can change cadence, kinds, recap time and pause, and one-click unsubscribe works from Gmail's built-in button.

**Phase 3: Classification**

- `student_segments` nightly job (stage, signals, engagement), `student_tags`, `admin_segments`.
- Stage chip and tags on the admin Users page, with bulk tagging.
- Done when stages match a hand check of 5 real students (read-only, scoped by `student_id`).

**Phase 4: Email types**

Ship in this order, each behind `email_kind_settings.enabled`:

1. `weekly_recap`. Replace the digest job, keeping its Sunday default, and add the tip.
2. `welcome` and `setup_nudge`.
3. `canvas_broken` and `syllabus_review`.
4. `deadline_heads_up` and `grade_moved`, with folding into the recap.
5. `winback`.
6. `semester_start` and `semester_recap`.

Each kind has its detector, its template (returns `null` when empty), and tests for the detector and the template.

Done when the engine runs in `admins_only` for a week on Matt's account, and the log shows the right sends and skips.

**Phase 5: Tracking**

- `/e/[token]` click redirect, return attribution on session start, and metrics queries.
- Done when clicks and returns appear on test sends.

**Phase 6: Admin console**

- Overview, Email types (with "preview as student"), Students and segments, and Log.
- Done when Matt can answer "what did student X get this month and why not more?" without touching the DB.

**Phase 7: Broadcasts**

- Composer, segment targeting, preview, test send, schedule, and typed confirmation.

**Phase 8: Rollout and tuning**

1. `dry_run` on live for 3 days, then review the skip and send mix.
2. `admins_only` plus the `beta` tag for 1 week.
3. `live`.
4. After 30 days, look at return rate by kind. Turn off or rework any kind under about 5% return, and add an automatic step down for ignored kinds.

## 10. Test checklist (every phase that sends)

- [ ] Time zones: UTC−10 to UTC+9. A DST changeover week doesn't double-send the recap.
- [ ] No student ever gets more than the budget across any rolling 7 days, even with several triggers firing at once.
- [ ] An empty template means no send and a `skipped: empty` row.
- [ ] Unsubscribed, suppressed and `do_not_email` students get nothing except security emails.
- [ ] Every link is absolute (`appLink`) and goes through the click redirect. The plain-text version is complete.
- [ ] The HTML is under 100KB (Gmail clips larger messages). Images have `alt`. It renders at a 320px width.
- [ ] Live DB jobs only read, except their own `email_*` and `student_*` tables.

## 11. Open questions for Matt

1. **Default cadence for existing students.** "Normal", or "Light" until they choose? Recommendation: Light for students who already exist, Normal for new sign-ups.
2. **Reply-to inbox.** Which address should replies go to?
3. **Postal address in the footer.** CAN-SPAM wants one for commercial or marketing email (`announcement`, `winback`). A PO box or registered agent address works.
4. **AI tip line.** Keep it rule-based, or allow a Gemini-written line later (cost and accuracy risk)?
5. **Premium.** Should Advisor 2.0 premium (Stripe) change email features, for example a daily brief for premium students? Recommendation: leave this out of v1.
