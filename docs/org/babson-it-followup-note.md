# Short note to Babson IT: two questions (DRAFT for Matt to send, not sent)

Drafted 2026-12-18. Follows the longer setup email in `docs/org/babson-it-request.md`. Fill the square brackets before
sending. This note asks for no student data.

**Subject:** Student Success Advisor pilot: two questions about Workday and Canvas

Hi [Name],

Two short questions so we build the right thing before the pilot.

**1. Workday: advisor and graduation date (read only).**
Does Workday store each student's assigned academic advisor and their expected graduation date, and can the read-only
report we discussed include them?

If yes, for each student we would need:
- the student's Workday reference ID (the same one the degree report uses);
- the advisor's work email (or their Microsoft Entra object ID), and which advisor is the primary one if a student has
  several;
- the expected graduation term or date, and whether the student is enrolled, on leave or withdrawn.

We only read. Nothing is ever written back to Workday. An advisor in Workday who is not an approved advisor in our app is
left unassigned and listed for your advising office to review, never created automatically. If Workday does not store
these, we will use a list your advising office gives us instead.

**2. Canvas: Developer Key test.**
You mentioned a Canvas Developer Key for a test. When it is ready, we need: the key ID and secret (sent through a private
setup link, not email), the redirect address you registered, and the read-only scopes allowed (courses, assignments,
submissions, your own grades). With it, a student approves access with one click instead of pasting a token. We will test
with one test student account before any real student uses it.

Could you tell us who owns each answer, and roughly when? A reply to [your email] is enough, and I'm glad to join a short
call.

Thank you,
[Your name]
[Role / contact details]
[Website: https://studentsuccessadvisor.com]

---

Notes for Matt (not part of the email):
- Question 1 is the one that unblocks Phase 5 (see `docs/org/workday-assignments-spec.md`).
- Question 2 unblocks the held `canvas-connect` branch. Its migration `0082` must be renumbered to 0084 or later when it
  merges.
- The graduation date, enrollment status and groups are listed as optional fields in `docs/org/babson-it-request.md`
  section 3, so this is a reminder, not a new request.
