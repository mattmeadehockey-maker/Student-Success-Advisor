# Privacy and Terms: wording for the Workday read and graduation reminders (APPROVED 2026-12-18, NOT live yet)

**Matt approved E, F and G on 2026-12-18, as recommended below.** Each paragraph still goes live only in the deploy that ships its feature; the live pages are unchanged. Any later change to this wording needs Matt's approval again.

Drafted 2026-12-18. Nothing here is on the site. Per AGENTS.md rule 2, `src/app/privacy` and `src/app/terms` change only
after Matt approves the exact words. Each paragraph goes live in the same deploy as the feature it describes.

## What the live pages already say (no change needed)

The live Privacy page (the "If your institution provides your account" list) already covers: a leave of absence, leaving
(30 days to download, then deletion), the license ending, an optional personal email, and "deleted means deleted". The
live Terms page (line 61) already says "When you graduate or leave, or the license ends, you get 30 days to download
your data, then the account and its data are deleted."

**What is missing:** (1) that we read facts about you from the school's Workday, and (2) that graduation is driven by a
date from those records, with reminders before it. These drafts add only those.

## Decisions needed first

| # | Question | Recommended |
| --- | --- | --- |
| E | May we read a student's assigned advisor, expected graduation date, enrollment status and advising groups from the school's Workday? | Yes, read only, and only fields the school's own Administrator can already see (draft 1) |
| F | Do the graduation reminders go by email even if the student turned announcement email off? | Yes, as account notices, not announcements: they only say the account is closing and how to keep a copy of the data. Same basis as the license-ending notice that is already live (draft 2) |
| G | What happens when Workday shows no graduation date, or a date that looks wrong? | Nothing closes on its own. Automatic closing only from an official Workday date; otherwise the Administrator confirms (draft 3) |

## Privacy: additions to "If your institution provides your account"

**1. Information from your institution's records (needs E)**

> **Information from your institution's records.** If your institution connects its student records (Workday), we
> receive, read only: who your academic advisor is, your expected graduation date, whether you are enrolled, on leave or
> withdrawn, and your advising groups. We use them only for what this page describes, such as showing your advisor your
> summary and ending that access when you graduate. We never change anything in your institution's records, and we do
> not ask for your Social Security number, date of birth, financial aid, billing, health, disciplinary or immigration
> information.

**2. Reminders before you graduate (needs F)**

> **Graduation reminders.** In the 30 days before your expected graduation date, we remind you in the app, and by email
> to your school address and your personal email if you added one, that your school account will close and how to add a
> personal email and download your data. These reminders are about your account only, so you get them even if you turned
> announcement email off. We send nothing else to your personal email.

**3. Where the date comes from (needs G)**

> **When you graduate.** We use the expected graduation date from your institution's records. If your institution has
> not given us an official date, nothing closes on its own: your institution's administrator confirms the date. If the
> date changes, we follow the new date. On the date, your advisor stops seeing your information and you have 30 days to
> download your data before your account is deleted.

(Replaces the live item "When you leave" only if you want one combined paragraph. Otherwise keep both: "When you leave"
stays for withdrawals and transfers, and this one is for graduation.)

## Terms: addition

> **Dates from your institution.** Your graduation date and enrollment status come from your institution's records, not
> from us. If they are wrong, ask your institution to correct them; we follow the corrected record.

## Not changed by any of this

The AI provider (Google Gemini on the institution's key), sign-in, tracking, the 30-day download-then-delete promise, and
what advisors and administrators can see stay as they are today.

## Checklist when approved

- Put each paragraph in `src/app/privacy/page.tsx` (and the Terms line) in the deploy that ships its feature: draft 1
  with the Workday advisor read (Phase 5), drafts 2 and 3 with the graduation automation.
- Update `docs/owner-todo.md` line 227 and `docs/progress.md` in the same branch.
