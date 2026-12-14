# Advisor AI audit, 2026-12-14

Scope: the chat pipeline (`src/app/(app)/api/chat/route.ts`, `src/features/chat/lib/*`). Checked by reading the code and
by running real questions against a copy of the demo database with a real Gemini key. Nothing is deployed.

## Fixed on branch `advisor-audit`

1. **Number check ("double-check" mark) had two bugs.** Written-out dates ("March 14", "21 March") were not removed
   before the check, because backspace characters had replaced the word-boundary markers in the regexes, so day numbers
   could be flagged as unbacked. Rounded derived figures to a given number of decimals were compared at the wrong
   precision (`/D/g` instead of `/\D/g`). Both fixed, with tests.
2. **`what_if` assumed every other open item scored 0.** "What if I get 90 on the final?" therefore returned a floor that
   looked like a prediction. It now assumes the student's own pace for that kind of work, says so in its result, and
   falls back to 0 only where there is no graded work to base a pace on (it says that too). `rest_percent` still overrides.
3. **The calculation (tool) pass ran before the search, one after the other.** It now runs alongside the search, so
   answers start sooner, and it is told which course page the student is on and today's rules for choosing tools.
4. **A failed calculation pass was invisible.** It now counts as `advisor-tools-fail` in the health log and shows on
   Admin > Feedback, so answers that silently lost their exact math show up.
5. **Server errors (500/503/504) from the chosen model** now fall back to the student's own model, like 400/403/404/429.

## Observed with a real key (demo data)

- Course what-if: correct, used the pace-based number, cited the course page, offered a study task. About 11 s.
- Distress message: kind, no grades or plan, 988/911 shared, offered to continue later. Good.
- GPA question with no credits set: honest ("can't be calculated until credits are set").
- Honors question: one garbled phrase in the answer ("operations carry the following cutoffs"). Model noise, not a code bug.
- Latency is long under load: 25-50 s when three questions ran at once. Not changed; see below.

## Not changed, worth deciding

- **Latency.** Search rewrite, rerank and the tool pass are separate model calls before the answer streams. A first
  token under 5 s would need a cheaper planner model or skipping rewrite/rerank for short questions.
- **Retrieval gaps on the demo data:** "late policy", "office hours", "honors", "Legal Studies concentration" found no
  passages because the demo student has no syllabus or school documents uploaded. This is a data gap, not a search bug,
  but it shows how much the answer quality depends on students adding syllabi and the school library.
- **Planner sees only the last 4 turns** and is limited to 4 tool calls. Fine for now.
- **No automated answer-quality eval.** `npm run chat:eval` only prints what search finds (and, with a key, answers from
  passages alone). A fixed question set with expected numbers checked against the grade engine would catch regressions.
