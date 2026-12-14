# Babson pitch kit (draft)

Written 2026-12-14 while Matt was away. Everything here is a draft for Matt to edit. Nothing has been sent to anyone.
Every product claim is something the app does today (see `docs/org/README.md` and `docs/org/approval-packet.md`); items
marked **[not ready]** are not built or not tested, so do not say them out loud as facts.

## 1. The one-line and the short pitch

**Headline:** All your academic answers, in one place.

**One line:** Give every student a personal advisor, and your advising office a view of who needs a human.

**30 seconds (spoken):** "Advisors can't watch every student, and students shouldn't wait a week for an appointment to
learn what they still need to graduate, which classes to take, or whether they can still drop one. Student Success Advisor reads a student's degree progress, your handbook, syllabi and
grades, and answers in seconds, checked against the record, not guessed. Your advisors get a summary and alerts for
every student and a roll-up of what's going wrong across the school, so their time goes to the students who need a
human. It only advises: it never writes to Workday or Canvas."

**2 minutes (add these three beats):**
1. *Two wins.* For advisors: easy tracking, insightful advising. For students: a productivity boost and the insights
   that matter, instant, consistent and direct.
2. *Trust.* Three layers: exact math for what is known, projections for what is next (labelled as estimates), plain
   words on top. The numbers never come from the language model. For a hard-to-undo decision it sends the student to a
   human advisor with a short brief.
3. *Pilot.* Free for one semester, small and reversible, students can start without touching Babson's systems.

## 2. Why Babson, and why it is credible

- Built by a Babson student, used by Babson students first. The Babson scale, honors levels and 128-credit target are
  already set up. A real "View My Academic Progress" report was read correctly (30 requirements, all courses, transfer
  credit, totals).
- Advise-only is a design rule, not a feature flag: there is no code path that registers, drops or files anything.
- Advisors see summaries and alerts only. Never chats, journal, notes or files. Groups under 3 are hidden in the office
  view. Students are told, in the app, what their office can see.
- The IT approval packet already exists (security overview, FERPA data map, AI data handling, gaps listed honestly).

## 3. Who to talk to, and what each cares about

| Person | Cares about | Lead with |
| --- | --- | --- |
| Advising office lead | Reach, time saved, not replacing advisors | "Students ask the Advisor instead of booking a routine meeting; advisors get alerts" |
| Dean / provost office | Retention, student success outcomes | Early alerts, who went quiet, school-wide trends |
| Registrar | Accuracy of degree and policy answers | Answers cite the handbook; reads Workday, never writes |
| IT / security | Data flow, access, hosting | Approval packet, read-only, Entra sign-in, admin-only secrets |
| Privacy / FERPA officer | Student consent, what advisors see | In-app notice, no chats shared, school-official language |
| Student government / RA board | Is it useful, is it creepy | Demo of the student view, plain list of what advisors can see |

## 4. Demo script (10 minutes)

1. **Student view** (the "Walk through the student view" button on the landing page). Lead with what students ask an
   advising office, not grades: "What do I still need to graduate?", "Which classes should I take next semester?",
   "What is the add/drop deadline?", "Can I take a class pass/fail?". Show the degree plan card. Say: checked against
   the record and cited to the handbook; the demo's handbook and plan are made up.
2. **Everything in one place.** The semester-by-semester view: every class a student has taken or planned, tagged by
   the requirement it counts toward. Advisors see the same view per student. Then one line: for classes in progress,
   students also get grades and what-ifs (that is for teachers' questions, not the office's).
3. **Advisor view** on the demo school (`npm run db:school-demo` on a laptop, not the live site): list with alerts
   first, the office roll-up, the "never chats" line. **[a public advisor demo does not exist yet; this needs a
   laptop]**
4. **Hand-off.** A high-stakes question (dropping a course) shows the brief card and the booking link.
5. **What we need from you** (section 7) and a date for a follow-up.

## 5. Questions we should expect, and honest answers

| Question | Answer |
| --- | --- |
| Will it replace advisors? | No. It takes the routine questions and sends the hard ones to a person with a brief. |
| Can it change a student's registration? | No. It advises only; students act in Workday. |
| What does the AI see, and who else sees it? | Student's grades, syllabi, uploads and chats go to Google's Gemini under the app's key; see the approval packet section 4. **Open:** confirm Google's data-use terms for the paid tier before claiming no training use. |
| Is it accurate? | Grades, weights and requirements are calculated, not generated. Projections are labelled. Wrong inputs give wrong answers, so syllabi are shown for the student to confirm. |
| Where is the data? | Fly.io, US East, one app and volume. **Open:** confirm volume encryption in Fly's docs before stating it. |
| Do you have SOC 2? | No. **Gap.** Normal at this stage; offer the packet and a security call. |
| What if you disappear? | Data export and delete exist for students; ask Matt what the transition promise is before saying more. **[decide]** |
| Cost after the pilot? | See section 6; undecided. |
| Does it work with Workday and Canvas today? | Students can bring their own Canvas link and a Workday report PDF now. The school-wide read-only connections need IT and have **never run against Babson's real tenant [not ready]**. |

## 6. Pricing and packaging (brainstorm, nothing decided)

Matt's standing decision: free one-semester pilot, then a per-student license. Options to think about:

- **Per active student per year** (simple; tie to seats, which the app already limits). Seat limit doubles as the
  pilot scope.
- **Flat annual fee per office** for a first school, with a per-student price after a size threshold.
- **Free for students, paid by the office**, so no student ever pays; a consumer premium tier stays separate.
- Keep the pilot genuinely free and **time-boxed with a decision date** so it does not drift into free forever.
- Do not quote a number until the cost of AI per student per month is measured over the pilot (Admin shows costs).

## 7. What a pilot needs from Babson (the ask)

From `docs/org/babson-it-request.md`: a sponsor, an advising contact, an IT contact, scope (how many students and
advisors, which term), a seat limit, Microsoft sign-in registration (read-only profile), and later a read-only
Workday report and a Canvas admin. Start with the smallest version that needs no IT work: students sign up with a
school invite link and bring their own Canvas link and Workday PDF.

## 8. Pilot success measures (propose, then agree)

Usage and satisfaction first, advisor time saved second, on-track rate third (Matt's order). Suggested definitions:
weekly active students; share of students who asked the Advisor at least once; rating on answers; advisor-reported
meetings avoided or shortened; alerts acted on. Agree these **before** the pilot starts so results are not argued
afterward. Do not promise retention or GPA gains.

## 9. Outreach drafts (not sent)

**Email to an advising leader**

Subject: A way for every Babson student to get an advising answer tonight

Hi [name],

I'm [Matt], a Babson student who built Student Success Advisor. It reads a student's grades, syllabi, Babson's own
documents and degree progress, and answers their academic questions in seconds, from exact math rather than guesses.
Your advisors get a summary and alerts for every student, so their time goes to the students who need a person.

It only advises: it never writes to Workday or Canvas, and advisors never see a student's chats. I'd like to offer your
office a free one-semester pilot, and I can show you a 10-minute walk-through. Would [day] work?

Thanks,
[Matt]

**Follow-up after the first meeting (3 bullets)**
- What you saw (link to `/welcome`), the approval packet for IT, and the pilot ask (section 7).
- A one-paragraph pilot plan with scope, dates and success measures to edit together.
- Next step and date.

## 10. Leave-behinds to produce next

- [ ] One-page PDF (headline, the hero picture from the landing page, the two wins, what the pilot includes).
- [ ] Approval packet cleaned up for IT (remove "draft", fill the Open items).
- [ ] A 90-second screen recording of the student view and one of the advisor view on the demo school.
- [ ] A student testimonial or two from Babson students already using it (only with their permission).
- [ ] A slide deck (6 slides: problem, two wins, how it answers, trust, pilot, ask).

## 11. Risks to be honest about before any meeting

- One person builds and runs it. Offer a support promise you can keep (response times) rather than a big one.
- No outside security audit. Be ready for IT to ask; the packet's gaps are the answer.
- Real Workday/Canvas/Entra connections are untested against Babson's tenants.
- Real students already use the individual version. Moving them under the school is planned (see
  `docs/org/site-audit-2026-12-14.md`).
