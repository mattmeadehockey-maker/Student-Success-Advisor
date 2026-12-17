# Privacy and Terms: wording for the advisor workspace (APPROVED 2026-12-17, NOT live yet)

**Matt approved A, B, C and D on 2026-12-17, as recommended below.** C means option 1 (email stays opt-in). Each paragraph still goes live only in the deploy that ships its feature; the live pages are unchanged. Any later change to this wording needs Matt's approval again.

Drafted 2026-12-17. Nothing here is on the site. Per AGENTS.md rule 2, `src/app/privacy` and `src/app/terms` change only
after Matt approves the exact words. Each paragraph goes live in the same deploy as the feature it describes.

Today's live wording promises: staff see a fixed list of fields; staff never see chats, journal, notes, files or syllabi
unless the student sends them; announcements reach email only if the student turns that on. The drafts below change or
add to those promises, so each one needs a yes or a no.

## Decisions needed first

| # | Question | Recommended |
| --- | --- | --- |
| A | May an advisor ask the AI questions about a student they advise? | Yes, limited to the fields advisors already see (draft 1) |
| B | Who can read the record of advisors' questions and messages? | The advisor and the primary Administrator, never the student's page (draft 4) |
| C | May an institution email every student, even ones who did not opt in? | No. Keep opt-in; offer a notice that appears in the app and on next sign-in (draft 3, option 1) |
| D | Should students see tasks their advisor assigned? | Yes (draft 2) |

## Privacy: additions to "If your institution provides your account"

**1. Asking about you (needs A)**

> **Your advisor's AI questions.** Your academic advisor can ask the AI Advisor questions about you, such as "Which of my
> students are below their goal?". The AI sees only what your advisor already sees: your name; your courses with
> current letter grade and percent; how many assignments are missing; the alerts; how recently you used the app; your
> degree progress and draft degree plan; anything you chose to send your advisor; and your institution's approved
> sources, such as its handbook. It never sees your chats with the AI Advisor, your journal, your notes, your files,
> your syllabi, or your Canvas announcements, pages and files. It runs only on your institution's own paid Gemini key,
> and is never used to train AI models.

**2. Tasks (needs D)**

> **Tasks from your advisor.** Your advisor can give you a short to-do, such as "Book a meeting with the registrar". You
> see it in the app and can mark it done. Your advisor sees whether it is done and when. A task is not graded and is
> not part of your academic record.

**3. Messages by email (needs C)**

> Option 1 (recommended, no change to today's promise): **Announcements.** Your advisor and your institution's
> administrators can send you messages. They appear in the app, and by email only if you turn that on. Nobody can see
> whether you've read them.
>
> Option 2 (changes the promise): **Announcements.** Your institution can send you important notices by email even if
> you have turned announcement email off. You can unsubscribe from everything else.

**4. A record of advisor activity (needs B)**

> **Advisor activity record.** We keep a record of what your advisor and your institution's administrators do in the
> app: questions they ask the AI Advisor about students, tasks they assign, messages they send, and approvals. The
> record names the advisor and the student it concerns, and the question text. Your advisor and your institution's
> primary administrator can read it. You can't see it, and the site owner reads it only to fix a problem you or your
> institution ask about, and that look is recorded. It is deleted when your institution's license ends, after 30 days.

## Privacy: change to "What staff can never see"

Add after the existing sentence:

> This includes the questions you ask the AI Advisor and its answers, even when your advisor asks the AI about you.

## Terms: additions

> **Advisor tools.** The AI Advisor, and the AI tools your advisor uses, can be wrong. They help people plan; they are
> not official academic advice and do not replace your academic advisor, registrar or faculty. Tasks and messages in
> the app do not change your enrollment, grades or any record held by your institution.

## Not changed by any of this

The AI provider (Google Gemini on the institution's key), sign-in, tracking, and the 30-day deletion promises stay as
they are today.
