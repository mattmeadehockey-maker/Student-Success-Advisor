# Approval packet for a school pilot (draft)

Written 2026-12-13 from what the app does today, to hand to Babson's general counsel, registrar and IT security. Every
line says what is true now. Where something is not done yet it says **Gap** so nobody signs a claim we cannot back.
This is a working draft, not legal advice: Babson's counsel and security teams decide what is acceptable.

**What the platform is:** an advising aid. It reads data, advises the student and drafts briefs. It never writes to
Workday: registering, dropping and filing forms stay with the student, in Workday. We will ask for read access only.

## 1. Security overview (plain English)

| Topic | Today |
| --- | --- |
| Hosting | Fly.io, one machine, US East (Newark). Database, uploaded PDFs and backups on one Fly volume. **Open:** confirm with Fly's documentation that volumes are encrypted at rest before stating it. |
| Transport | HTTPS only (forced at the edge). |
| Sign-in | Email + password, hashed. Email confirmation before first use. Sessions in a cookie; "sign out everywhere" exists. Sign-in and sign-up rate limits per address. |
| Secrets | Canvas tokens, calendar links and API keys are encrypted in the database (AES-256-GCM). The key is in Fly's secret store, not on the disk, so a stolen backup alone reveals nothing. |
| Data separation | One database for all students, every query scoped by student id. A test suite checks that one student cannot read another's data. **Gap:** no per-school separation yet (section 5). |
| Backups | Daily database copy, newest 7 kept on the volume. Optional encrypted off-site copy (built, **not yet switched on**). |
| Deletion | A student can delete their account; their rows, uploaded files and statistics are removed. Backups age out within 7 days on the volume. |
| AI | Google Gemini reads PDFs and writes Advisor answers (section 4). |
| Email | Resend sends confirmation, password reset and optional digests. |
| Logging | Site errors and usage counts are kept without grades or message text. |
| Admin access | Account holders flagged admin can see operational data. **Gap:** no separate advisor role or audit log of admin reads yet. |
| Independent audit | None. No SOC 2, no penetration test. **Gap**, normally asked for only at paid scale. |

## 2. FERPA data map

What the pilot would hold, whether the student or the school supplies it, and why.

| Data | Source | Why we need it | Pilot start (no IT approval) | Official (needs approval) |
| --- | --- | --- | --- | --- |
| Name, email, school, year | Student | Account, sending email | Student types it | Same |
| Degree requirements, courses taken, credits | Workday Academic Progress report | Graduation plan, requirement answers | Student uploads the PDF | Workday read API |
| Transcript, GPA | Workday / student | GPA, planning | Student uploads | Workday read API |
| Current registration | Workday | Check a plan against what is registered | Student pastes/uploads | Workday read API |
| Assignments, grades, due dates | Canvas | Performance insights, warnings | Student's own Canvas token | Institution Canvas key or LTI app |
| Syllabi | Student | Grading weights | Student uploads | Same |
| Advisor chat text | Student | The Advisor's answers | Kept per student | Same; **advisors never see raw chats** |
| Journal, tasks, calendar | Student | Planning | Kept per student | Same |

Principles for the agreement: the school's records are used only to advise that student and to produce advisor
summaries; no sale, no ad use, no model training on the data; the school can have its data deleted on request;
advisors see summaries and alerts only.

## 3. Data processing agreement: terms we can offer

- Data we hold, purpose and retention, as in section 2; deleted on request and when a student leaves the pilot.
- Never sold, shared for advertising, or used to train models (see section 4 for the model vendor).
- Sub-processors listed and notified before a change: Fly.io (hosting), Resend (email), Google (Gemini), optionally
  Cloudflare R2 (encrypted backups).
- Breach notice: we will notify the school promptly after we confirm one. **Open:** Babson's required time limit.
- FERPA "school official" language so Babson may share records with us under its own annual notice.
- Student can export and delete their data (delete exists; **Gap:** self-serve export of everything).

## 4. AI vendor terms (open until counsel reviews)

Student questions, grade details and uploaded PDFs go to Google's Gemini API. What the agreement needs to say:
the data is not used to train models, retention at Google is limited, and the school's records are covered by the
same terms. **Open:** whether the current API key sits under Google's paid-tier data terms (not used for training)
or the free tier (may be used). The pilot must run on paid-tier terms; check the key's billing tier before any
Babson data is processed.

## 5. Per-school isolation (answer to "how is our data kept apart?")

Today: one database, rows scoped by student, school stored on the profile. Planned answer for the pilot: a school id on
every school-owned record, queries scoped by school as well as student, and a test that fails if a query forgets
it. A separate database file per school is the fallback if Babson requires it.

## 6. HECVAT (draft answers, honest)

The full questionnaire has a few hundred questions; these are the areas we can answer yes to, and the ones we cannot.

| Area | Answer |
| --- | --- |
| Encryption in transit | Yes, HTTPS forced. |
| Encryption at rest | Secrets are encrypted in the database. **Open:** host disk encryption, to confirm with Fly. |
| Password storage | Salted hash, never readable. |
| Multi-factor sign-in | **No.** |
| Single sign-on (SAML/OIDC) | **No.** Needed if Babson requires it. |
| Role-based access | Student and admin only; advisor role planned. |
| Audit logging | Partial (admin events). Not a full access log. |
| Backups and recovery | Daily, 7 kept; off-site optional and not yet on. **Open:** a documented restore test. |
| Vulnerability testing | Automated tests and linting in CI; no external pen test. |
| Incident response plan | **No written plan.** |
| Data deletion | Yes for accounts. |
| Business continuity | Single machine, single region. **Gap.** |
| Staff background checks, security training | One-person team. State this plainly. |

## 7. Accessibility (VPAT)

Not yet evaluated against WCAG 2.1 AA. Plan: run an automated check (axe) on each page, then a keyboard-only and
screen-reader pass, then fill in the VPAT. Do not hand over a VPAT before that pass; claiming conformance
we have not tested would be wrong.

## 8. Liability for wrong advice

The Advisor cites its source and its date for every requirement answer, treats Workday's own report as the record,
warns on high-stakes moves and suggests a human advisor. Terms of use for the pilot should say the Advisor is
guidance and the registrar's record and a human advisor decide. **Open:** counsel's wording.

## 9. What Matt must decide or do before sending this

- [ ] Confirm the Gemini key's billing tier (section 4).
- [ ] Turn on off-site backups (docs/owner-todo.md).
- [ ] Write a one-page incident response plan.
- [ ] Decide whether to add multi-factor sign-in before the pilot.
- [ ] Ask Babson: required breach-notice time, whether SSO is required, and who signs for general counsel.
