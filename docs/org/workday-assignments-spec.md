# Workday advisor assignments: what to build once Babson IT answers

Status: **spec only, nothing built.** Written 2026-12-18 while Phase 5 is on hold (decision D24: Workday is the source;
the upload in plan section 8 is the fallback). Not a promise to Babson and not student-facing.

## The one question that decides it

Ask Babson IT: **"Does Workday store each student's assigned advisor, and can the read-only report include it?"**
Students find their advisor in Workday's Academics page, so the answer is probably yes. It is already listed as an
optional field in `docs/org/babson-it-request.md` (section: Workday fields).

| Answer | What we do |
| --- | --- |
| Yes, in the same report | Add the advisor field to the existing report read (below). |
| Yes, but a separate report | A second read-only report and the same import path. |
| No | Fall back to the upload (plan section 8) and Matt gives the advisor list or rule. |

## What we need from the report (per student)

- The student's Workday reference id (the same `institutionStudentId` the degree reader already uses).
- The advisor's identity in a form we can match to an approved advisor account: **work email** (preferred) or the
  Microsoft Entra object id. A name alone is not enough, names collide.
- Optional: the assignment's effective date, and an advisor type (primary or other). **We only act on the primary
  advisor.** If a student has several, ask which field is the primary one.

## How it fits the code that exists

- **Reading:** a new method on the connector in `src/shared/institution/connectors/` next to `readProgress`, for example
  `readAdvisors()`. It only reads, like the rest of that folder. It returns `{ institutionStudentId, advisorEmail }[]`.
- **Matching:** students match on the Workday id already stored for the degree reader; advisors match on email against
  approved advisor accounts of the same institution. Rows that match no student or no approved advisor are **skipped
  and listed**, never created.
- **Applying:** reuse `assignStudent` and `unassignStudent` in `src/shared/institution/assignments.ts`, which already
  refuse an advisor from another institution and write the history (source `workday`).
- **Preview first (D29):** compute "stay / move / new / not in the list" the same way as the upload preview. A change that
  moves fewer than 10 students applies on its own and is listed on the Overview; a bigger one waits for the
  Administrator's Apply.
- **When it runs:** after each Workday refresh (the schedule already planned for degree data), not on every page view.

## Rules to keep

- Read-only. Nothing is ever written back to Workday.
- Capacity: a student the seat limit cannot take stays unassigned and the Administrator is told (same as the upload).
- A manual assignment by an Administrator is marked `manual`. Decide before building: does the next Workday refresh
  overwrite a manual one? Recommended: **no**, a manual assignment wins until the Administrator clears it, and the
  Overview lists the difference.
- A student whose advisor is not an approved advisor in the app stays unassigned, with a line telling the Administrator
  which advisor to approve.
- The audit trail (assignment history) records the source for every change.

## Privacy and Terms

An assignment import reads a field about the student's advising relationship that the Administrator can already see.
Per AGENTS.md, **show Matt a draft of any Privacy or Terms wording before it ships.** Likely one sentence under the
Workday connection: "If your school connects Workday, we read who your academic advisor is from it."

## Tests to write first

- Import with 3 advisors and 10 students: stay, move, new, unmatched student, unmatched advisor, other-institution advisor.
- Under 10 moves applies on its own; 10 or more waits for Apply.
- A manual assignment survives a refresh that disagrees.
- Running the same import twice changes nothing.

## Not decided (needs Matt or Babson IT)

1. Report field name and format, and whether it carries the primary-advisor flag.
2. Match key for advisors: email or Entra object id.
3. Manual-versus-Workday precedence (recommended above).
