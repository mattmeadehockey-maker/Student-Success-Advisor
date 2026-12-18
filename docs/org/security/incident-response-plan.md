# Incident response plan (DRAFT for Matt to adopt)

Written 2026-12-18. Student Success Advisor is run by one person, the site owner (Matt). This plan is short on purpose: it
has to work for one person at 2 a.m. **Nothing in it is a promise to anyone until Matt adopts it.** Two numbers in it
(the 72-hour institution notice and the 7-day follow-up) are commitments to institutions; Babson IT may ask for their own
numbers (see `docs/org/babson-it-request.md`, section 5), and those win.

## 1. What counts as an incident

| Severity | What it looks like | Examples |
| --- | --- | --- |
| **1 – Critical** | Someone who should not have it may have student data, or the site is down for everyone | Database copy or backup exposed; a signed-in session used by someone else; staff saw another institution's students; a secret (encryption key, Resend key, Fly token) leaked; site down more than 1 hour |
| **2 – Serious** | A control failed but no data is known to be exposed | A bug showed one student another's page (caught, no one used it); a failed deletion; backups not running; Gemini key of an institution misused |
| **3 – Minor** | Nothing exposed, something broke | One page erroring; one email failing; a slow deploy |

When unsure, treat it as one level higher and lower it later.

## 2. The first hour (any severity 1 or 2)

1. **Write the time down** and keep a plain log (a note with time, what you saw, what you did). Do not delete evidence.
2. **Contain** (pick what fits; each is one command):
   - Site misbehaving after a deploy: roll back. `fly releases -a ssadvisor`, then `fly deploy --image <last good image> --ha=false -a ssadvisor` (`docs/deploy.md`, section 4).
   - One account compromised: Owner → People → switch the account off (ends its sessions at once) and send a password reset.
   - A person's sessions suspected: ask them to change their password; changing it signs every other device out.
   - A secret leaked: rotate it (section 4). Rotating `APP_ENCRYPTION_KEY` means saved Canvas and Gemini connections are pasted again; nothing else is lost.
   - Sign-ups being abused: set sign-ups to closed (Owner → Platform → Site) or `ALLOW_SIGNUPS = "closed"`.
   - Worst case, stop the machine: `fly scale count 0 -a ssadvisor` (the data volume is kept). Do this rather than leave a breach open.
3. **Back up the live database now** before changing anything (`fly ssh console -a ssadvisor -C "sh -c 'cd /app && npx tsx src/features/data/lib/backup-cli.ts'"`), so you can see what the data looked like.
4. **Find the scope.** Which institutions and which students? The live database has several institutions, so check each table by `student_id` and `institution_id`. Useful records: the Owner's audit log (`admin_events`), the institution record (`institution_events`), the advisor activity record (`advisor_activity`), and the platform health log (`health_events`). `fly logs -a ssadvisor` has recent server output; it holds no grades, chats or journal text.

## 3. Telling people

Who to tell and when (proposed):

| Who | When | How |
| --- | --- | --- |
| The affected institution(s)' **primary Administrator** and their IT/security contact | **Within 72 hours** of confirming that their students' data was, or may have been, exposed (sooner if the institution's agreement says so) | Email, plain words, from the owner; follow with a call for severity 1 |
| The affected students | When the institution agrees the wording, or at once if the institution has no process and the risk is real | In-app notice and email to the school address (and verified personal email) |
| Individual students with their own account (no institution) | Promptly, as the Privacy page promises | In-app and email |
| Fly.io, Resend or Google | If the cause is on their side | Their support channels |
| Regulators / law enforcement | Only if the law or the institution's agreement requires it; Matt decides with advice | |

The Privacy page already promises: "If your data is exposed in a security breach, we tell your institution and you
promptly." Do not say less than that.

**What to say** (fill in; keep it short and factual; never guess):

> On [date, time UTC] we found [what happened, one sentence]. It affected [which data] for [number] students at your
> institution. It did not affect [what is safe]. We have [what you did to stop it]. You do not need to do anything /
> please do [action]. We will send an update by [date]. Contact: [owner's email and phone].

Never include student names, grades or secrets in the message itself.

## 4. Rotating secrets (what each one is and how)

| Secret | Where it lives | Rotate by | What breaks |
| --- | --- | --- | --- |
| `APP_ENCRYPTION_KEY` (encrypts saved Canvas and Gemini keys) | Fly secret | `fly secrets set APP_ENCRYPTION_KEY=<new long random string> -a ssadvisor` | Saved Canvas links and AI keys can't be read; people and institutions paste them again |
| `RESEND_API_KEY` | Fly secret | Make a new key in Resend, `fly secrets set`, delete the old one | Nothing, if done in that order |
| `BACKUP_KEY` and the R2 access key (once off-site backups are on) | Fly secrets + password manager | New bucket key and new `BACKUP_KEY`; old copies need the old key, so keep it | Old copies need the old `BACKUP_KEY` |
| Fly API token / deploy access | Matt's machine | Revoke in Fly dashboard, log in again | Nothing |
| An institution's Gemini key, Microsoft secret or Workday password | Institution's setup page, stored encrypted | The institution makes a new one and pastes it; Owner can remove the saved one | That connection until replaced |
| A student's session | Database, hashed | Password change signs out other devices; switching the account off ends all | That person signs in again |

## 5. After it is over (within 7 days)

1. **Post-incident note** (one page, kept in `docs/org/security/incidents/YYYY-MM-DD.md`): timeline, cause, scope, what was
   done, what will change. Blameless: the aim is a fix, not a culprit.
2. **Fix the cause** with a test that would have caught it, the same way the 30-day deletion bug was fixed with a test that
   fails if any institution table keeps rows.
3. **Update this plan** if it was wrong or slow.
4. **Tell the institution the follow-up** (cause, fix) within 7 days of the first notice.

## 6. Practice it

Once a year, and before a pilot starts, do a 30-minute drill: pretend a Fly token leaked, then (a) roll back to a previous
release, (b) restore the newest backup onto a scratch machine, (c) write the institution notice from section 3. Record
how long each step took. A restore that was never tried is not a backup.

## 7. Honest limits

- One person on call, no 24-hour coverage. The `/healthz` monitor (to be set up; `docs/owner-todo.md`) is the only alarm.
- One machine and one SQLite file: a failed volume means restoring from the newest backup (up to 24 hours of changes can be
  lost, less if you take one before a risky change).
- No separate security team and no outside review yet.
