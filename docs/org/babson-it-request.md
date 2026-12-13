# Babson IT: what we need to build this for Babson

Two parts. Part 1 is the full information sheet (the "ideal" list). Part 2 is the short email that carries it. Fill the
square brackets before sending. Nothing here asks for student data: it asks for the setup details and the rules we must
follow.

---

## Part 1: Information sheet

### 0. What the platform does (so IT can judge risk)

- Student Success Advisor helps a student understand their grades, plan courses and prepare for advising.
- **It only advises.** It never registers, drops, edits or files anything in Workday, Canvas or any Babson system.
  Students still act in Workday.
- **Read-only access.** Any connection to Babson systems only reads.
- Advisors see summaries and alerts for their own students only: course standing, missing work, goal alerts, and an
  office roll-up that hides any group under 3 students. They never see a student's chats, journal, notes or files.
- Students are told, in the app, what the advising office can see.
- Hosted on Fly.io (one app, one encrypted-at-rest database volume). Each person has a private account; every record is
  tied to the student, and school data is separated by school.

### 1. People and decisions

| Item | What we need |
| --- | --- |
| Executive sponsor | Name, title, who signs |
| Day-to-day contact (advising) | Name, email |
| IT / security contact | Name, email |
| Identity (Entra) administrator | Name, email |
| Workday integration owner | Name, email |
| Canvas administrator | Name, email |
| Privacy / FERPA officer | Name, email |
| Procurement / legal contact | Name, email |
| Pilot scope | Which students and advisors, how many, which term, start and end dates |
| Seat limit for the pilot | A number (we stop new sign-ups at the limit) |

### 2. Microsoft sign-in (Entra ID, OpenID Connect)

We build against your Microsoft tenant so students and advisors sign in with their Babson account.

We need IT to register an application (single tenant) and send us:

1. **Directory (tenant) ID** (a GUID).
2. **Application (client) ID** (a GUID).
3. **Client secret value** (we will ask for it through a private setup link, not email). Preferred: a secret that
   expires in 12 to 24 months; tell us the expiry date so we can renew it before it lapses.
4. Confirmation that these are set on the registration:
   - Redirect (Web) address: `https://studentsuccessadvisor.com/sso/callback` (we will send the final one).
   - Supported account types: this directory only.
   - Delegated Microsoft Graph permissions: `openid`, `profile`, `email` only. We request nothing else.
   - Admin consent granted if your tenant requires it.
5. **Email domain(s)** students use (we have `@babson.edu`; are there others, such as alumni or graduate domains?).
6. **Advisors:** an Entra security group whose members are advisors, plus its object ID, and a **groups claim** added
   to the ID token for that group (or tell us if you would rather list advisors by email).
7. Questions we must answer correctly:
   - Does the token carry the student's email in `email` or only in `preferred_username` (UPN)?
   - Do some students' UPN and email differ?
   - Are guest or external accounts possible in this tenant? (We refuse any account not from your tenant.)
   - Does Conditional Access / MFA apply to this app? (We rely on Entra to enforce MFA.)
   - Is there a named test student and test advisor account we can use before launch?

### 3. Workday (read-only records, optional second step)

We would use a read-only custom report published as a web service (Report-as-a-Service) and an integration system user
that can run only that report. If a different method suits Babson better (a scheduled file drop, an enterprise
interface, or an approved integration platform), tell us and we will adapt.

| Item | What we need |
| --- | --- |
| Workday tenant name and environment | Sandbox first, then production |
| Integration System User (ISU) | Name; password sent only through the private setup link; confirmation it is a **view-only** security group limited to this report |
| Report | Its web service address, prompt name for the student, and output format (JSON preferred, XML or CSV acceptable) |
| **How a student is identified in Workday** | Student ID, reference ID, or email. This is the key that links a Babson sign-in to a Workday record. |
| Fields in the report (minimum) | Student identifier, program(s), catalog year, class standing, credits earned and in progress, each requirement with status (met, in progress, not started) and the courses that count toward it, cumulative GPA |
| Optional fields | Concentration declared, expected graduation term, registration holds (yes/no only), advisor assignment |
| Refresh | How often it may be called (we suggest nightly), allowed IP ranges, rate limits, maintenance windows |
| Sandbox data | A few test students with varied progress we can read |
| Rules | Any report-running limits, approval steps or change-management lead time |

We will **not** ask for: SSN, date of birth, financial aid, billing, health, disciplinary or immigration data.

### 4. Canvas

- **Canvas address** (for example `https://babson.instructure.com`).
- **Today (no IT work):** each student creates their own access token and pastes it into the app. We prefill the Canvas
  address for Babson students.
- **Better:** a Canvas LTI 1.3 / developer key so students authorize with one click instead of pasting a token. If
  Babson will provide a developer key, we need: the key ID, the redirect URI list we should register, the scopes allowed
  (read-only courses, assignments, submissions, grades), and the install steps.
- Please say whether student-created access tokens are allowed at Babson or have been disabled.

### 5. Data, privacy and legal

| Item | What we need |
| --- | --- |
| FERPA basis | Will Babson designate us a "school official with a legitimate educational interest"? If so, send your standard language. |
| Data-processing agreement | Your template, or we provide ours. Who signs. |
| What advisors may see | Confirm the list in section 0, and any additions or removals |
| Student notice and consent | Your required wording; whether students must opt in or are covered by the notice |
| Data retention and deletion | How long we may keep data; deletion on request; deletion within [x] days of agreement end |
| Breach notification | Your required time (for example 72 hours) and contact |
| Data location | Any restriction on where data is stored (US region only?) |
| AI use | Babson's position on sending student content to an AI service. We use Google Gemini under a key Babson provides or we provide; confirm which you prefer and whether Babson's terms with Google apply. Advisors never see AI chats. |
| Accessibility | Whether you require a VPAT / WCAG 2.1 AA statement |
| Security questionnaire | Your vendor review form (HECVAT Lite or Full, or your own). We will complete it. |
| Insurance | Any minimum coverage you require |
| Pricing and term | Pilot terms, who pays for AI usage, renewal, exit |

### 6. Security details IT will ask for, and our honest status

Please tell us which are **required** before a pilot, so we plan the work:

- MFA for our own admin accounts (not yet; planned).
- Independent penetration test or SOC 2 (not yet).
- Written incident-response plan (being written).
- Off-site encrypted backups (being enabled).
- Single sign-on for all users (this request builds it).
- Audit log of admin actions (exists).
- Secrets encrypted at rest and never shown after saving (exists).

### 7. Launch plan

1. Sandbox: test sign-in with the test student and advisor; test Workday read against sandbox.
2. Pilot group invited by Babson (invite code or domain sign-in).
3. Advisor view switched on only after the data agreement is signed.
4. Review after one term: what worked, what to change, whether to expand.

Please also tell us: a go-live date target, a Babson support contact for the first two weeks, and anything else your
process requires that we have not listed.

---

## Part 2: Outreach email

**Subject:** Student advising pilot: setup details we need from IT (Microsoft sign-in, Workday read-only report, Canvas)

Hi [Name],

[Advising sponsor's name] suggested I contact you about a pilot of Student Success Advisor with Babson's advising
office. I'm writing so we can set it up correctly with IT from the start rather than retrofit it later.

**What it is.** A web app that helps students see where they stand in each course, plan next semester, and prepare for
advising. It only advises: it never registers, drops or changes anything in Workday, Canvas or any Babson system, and
any connection to Babson systems is read-only. Advisors see summaries and alerts for their own students only, and never
a student's chats, notes or files. Students are told what advisors can see.

**What I'd like from IT.** I've attached a checklist. The essentials are:

1. **Microsoft sign-in.** Register a single-tenant Entra application with openid, profile and email permissions, and
   send me the tenant ID and client ID (the secret goes through a private link, never email). I'll send the redirect
   address. If you can also point me to an advisors group, advisors will be recognized automatically.
2. **Workday (read-only, a later step).** A report published as a web service and an integration user limited to running
   it, starting in sandbox. The key question is how a student is identified in Workday so I can match a Babson sign-in
   to a record.
3. **Canvas.** Your Canvas address, and whether Babson would provide an LTI/developer key or student access tokens
   are allowed.
4. **Your process.** Your vendor security questionnaire (I'll complete a HECVAT), your data-processing agreement and FERPA
   language, breach-notice terms, and anything you require before a pilot.

**Where we are, honestly.** Sign-in, seat limits, advisor views and the read-only connectors are built and tested on my
side. I have not yet had a third-party security review, and a few items (MFA for my own admin accounts, an incident
plan, off-site backups) are in progress. I'd rather tell you now and plan around what you require.

Could we find 30 minutes in the next two weeks with the security contact and the Entra administrator? I can bring a
short security overview and a data map. I'm glad to start with sandbox only.

Thank you,
[Your name]
[Role / contact details]
[Website: https://studentsuccessadvisor.com]

Attachment: Information sheet (Part 1)
