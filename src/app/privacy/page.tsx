import type { Metadata } from "next";
import Link from "next/link";
import { PROCESSORS, RATING_NOTICE } from "@/shared/lib/processors";
import { GoogleDataNote } from "@/shared/gemini/google-data-note";

export const metadata: Metadata = { title: "Privacy" };

/** Plain-language privacy notice, linked from the sign-up page. Open to everyone. */
export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-muted px-4 py-10">
      <article className="mx-auto max-w-2xl space-y-5 rounded-md border bg-card p-6 text-sm leading-relaxed shadow-sm">
        <h1 className="font-heading text-2xl font-semibold">Privacy</h1>
        <p>
          Student Success Advisor is a small study tool run by one student for friends and classmates. It is not run by
          or affiliated with any school. Some institutions license it for their students, and those students&apos;
          accounts are covered by &ldquo;If your institution provides your account&rdquo; below. Here is what it keeps
          and why.
        </p>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">What is stored</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Your first and last name, username, email address and a scrambled (hashed) copy of your password. Nobody
              can read the password.
            </li>
            <li>
              What you add or sync: courses, assignments, grades, syllabi you upload (the PDF files too), journal
              entries, plans and settings.
            </li>
            <li>
              Your course-site calendar link (Canvas, Moodle, Blackboard, Brightspace or another calendar), Canvas
              address and token, and your Gemini API key, if you add them. These are stored encrypted and are never
              shown again or written to logs.
            </li>
            <li>
              Optional answers about you (school, year, major, expected graduation, how you heard about the site), only
              if you fill in the card on Home. You can skip it, and only the person running the site can see the
              answers.
            </li>
            <li>
              If you make a share link in Settings, a hash of it and its expiry, so the link can work for seven days and
              be stopped. The page behind it shows your courses, grades and GPA, read only, to anyone who has the link.
            </li>
            <li>
              If you turn on phone alerts on a device, the address and keys your browser&apos;s push service gave it,
              and which kinds you chose. An alert carries the same words as the notification and goes through that push
              service (Apple, Google or Mozilla). Turn it off in Settings and the device is forgotten.
            </li>
            <li>
              If you open the landing, sign-up or sign-in page, a count of that page for the day, with the campus code
              in the link or the name of the site that linked to us. It is a number added to a total: no cookie, address
              or ID, so it can&apos;t be traced to you.
            </li>
            <li>
              Only if you tick &ldquo;Let classmates start from this setup&rdquo; when you import a syllabus: the course
              code, term and your school, with the grading categories, weights, drops and grade scale. It has no PDF,
              scores, names, dates or account ID, so it stays for classmates in the same course and term even if you
              delete your account. Nothing is shared unless you tick it.
            </li>
            <li>
              Simple counts of which features you use each day (for example &ldquo;synced Canvas&rdquo; or &ldquo;added
              a journal entry&rdquo;), so the person running the site can see whether it is useful. The counts hold no
              content, and are removed when your account is deleted.
            </li>
            <li>
              A cookie that keeps you signed in. If you open a link that carries a campus code (for example
              &ldquo;?ref=orientation&rdquo;), a short cookie remembers that code for 30 days and it is saved with your
              account when you sign up, so the person running the site can see which channels bring students. It names a
              channel, never you. There are no ads, no third-party trackers and no outside analytics services. The only
              outside services that handle your data are listed under &ldquo;Who handles your data&rdquo; below.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">How it is used</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Your email address is used to confirm your account, to send password-reset links you ask for and, as set
              out under &ldquo;Email&rdquo; below, study emails you can turn down or off.
            </li>
            <li>
              Your course site is read with your own calendar link (and, for Canvas, your own token), only to bring your
              courses, due dates and grades in.
            </li>
            <li>
              Syllabi, transcripts and degree reports you upload are sent to Google&apos;s Gemini to read out grading
              rules, dates, courses and requirements. Transcript and degree-report PDFs are not kept; what was read from
              them (your courses and grades, your requirements) is. Syllabi and other files you upload are kept.{" "}
              <GoogleDataNote /> Skip the upload if you&apos;re not comfortable with that (you can enter a transcript by
              hand). We don&apos;t sell or share your data with anyone else.
            </li>
            <li>
              The AI is Google Gemini. It uses your own key if you add one, otherwise the site&apos;s own key. If your
              institution provides your account, it uses only your institution&apos;s own paid key, with a monthly limit
              per student.
            </li>
            <li>
              When you ask the Advisor a question, this site first searches your own syllabus text, to-dos, dates,
              grades, earlier chats and (unless you turn it off in Settings) journal notes, plus any school documents
              the site owner has added. Only the passages that match, with your question and your grades, are sent to
              Gemini (with your key, your institution&apos;s or the site&apos;s own) to write the answer. The search
              happens on this server and the search index is deleted with your account.
            </li>
            <li>
              Feedback, ideas and one-question surveys you send are shown to the site owner without your name, and are
              deleted with your account. The optional &quot;why are you leaving&quot; note is kept with no link to you.
              The site also keeps day-level counts (how many students used it, how many errors), never who or what.
            </li>
            <li>{RATING_NOTICE}</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Email</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Account emails (confirming your address, resetting your password) always come. Depending on your settings
              you may also get short study emails: deadline heads-ups, grade changes, a weekly recap, setup and syllabus
              reminders, a welcome, check-ins after time away or at the start and end of a term, a semester recap,
              product news, and a notice if your Canvas connection breaks.
            </li>
            <li>
              Choose how often (Normal, Light, Minimal or Off) and which kinds in <b>Settings → Alerts → Email</b>.
              Every study email has Email settings, Fewer emails and Unsubscribe links, and your mail app&apos;s own
              Unsubscribe button works too. Account emails still come if you unsubscribe from the rest.
            </li>
            <li>
              <b>What we track:</b> links in these emails go through this site, which notes whether and when you first
              clicked. We also note whether you used the site within 3 days after an email. The site owner sees counts
              per kind of email. If you ignore three emails in a row, we send you fewer. We use no tracking pixel to see
              whether you opened an email. A mail scanner can register a click that wasn&apos;t you. A bounce or a spam
              complaint puts your address on a do-not-send list.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">If your institution provides your account</h2>
          <p>You&apos;re covered by an institution only if you joined with its invite link or its school sign-in.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Your academic advisor.</b> Your institution assigns you one academic advisor. Once your
              institution&apos;s data agreement with us is in place, your advisor can see: your name; your courses with
              current letter grade and percent; how many assignments are missing; a few alerts; how recently you used
              the app; and your degree progress and draft degree plan. The alerts are a course below your own goal, 3 or
              more missing assignments, a course that fell 5 or more points, and having stopped using the app. Your
              advisor also sees anything you choose to send them, such as a meeting brief or a journal entry, until you
              withdraw it.
            </li>
            <li>
              <b>What staff can never see:</b> your chats with the AI Advisor, your journal, your notes, your files or
              your syllabi, unless you send one of them to your advisor yourself. This includes the questions you ask
              the AI Advisor and its answers, even when your advisor asks the AI about you.
            </li>
            <li>
              <b>Advisor notes.</b> Your advisor may keep private notes about your advising. You can&apos;t see them. If
              your institution assigns you a new advisor, the new advisor sees what you shared and these notes, and your
              previous advisor loses access.
            </li>
            <li>
              <b>Your institution&apos;s administrators</b> see your name, email, advisor, advising groups, expected
              graduation date, when you joined, and whether you&apos;re active or on leave. They see grade trends only
              as totals for groups of three or more students, never yours alone, unless they are also your advisor.
            </li>
            <li>
              <b>Your advisor&apos;s AI questions.</b> Your academic advisor can ask the AI Advisor questions about you,
              such as &ldquo;Which of my students are below their goal?&rdquo;. The AI sees only what your advisor
              already sees: your name; your courses with current letter grade and percent; how many assignments are
              missing; the alerts; how recently you used the app; your degree progress and draft degree plan; anything
              you chose to send your advisor; and your institution&apos;s approved sources, such as its handbook. It
              never sees your chats with the AI Advisor, your journal, your notes, your files, your syllabi, or your
              Canvas announcements, pages and files. It runs only on your institution&apos;s own paid Gemini key, and is
              never used to train AI models.
            </li>
            <li>
              <b>Advisor activity record.</b> We keep a record of what your advisor and your institution&apos;s
              administrators do in the app: questions they ask the AI Advisor about students, tasks they assign,
              messages they send, and approvals. The record names the advisor and the student it concerns, and the
              question text. Your advisor and your institution&apos;s primary administrator can read it. You can&apos;t
              see it, and the site owner reads it only to fix a problem you or your institution ask about, and that look
              is recorded. It is deleted when your institution&apos;s license ends, after 30 days.
            </li>
            <li>
              <b>Tasks from your advisor.</b> Your advisor can give you a short to-do, such as &ldquo;Book a meeting
              with the registrar&rdquo;. You see it in the app and can mark it done. Your advisor sees whether it is
              done and when. A task is not graded and is not part of your academic record.
            </li>
            <li>
              <b>Announcements.</b> Your advisor can send messages to you, or to all the students they advise. Your
              institution&apos;s administrators can send messages to every student, or to a group you&apos;re in. They
              appear in the app, and by email only if you turn that on. Nobody can see whether you&apos;ve read them.
            </li>
            <li>
              <b>Groups.</b> Your institution may place you in advising groups (for example, student-athletes or
              exchange students). You can see your groups in Settings → Privacy. Your advisor and administrators use
              them to sort lists and send messages. A group&apos;s liaison sees only your name, your advisor and whether
              you&apos;re active, unless they are your own advisor.
            </li>
            <li>
              <b>Microsoft school sign-in.</b> If your institution uses it, we receive your name, your email and an ID
              for you in the institution&apos;s directory (we ask for sign-in, profile and email only). We store them to
              make or link your account. We never store a Microsoft password.
            </li>
            <li>
              <b>Support.</b> To help your institution, Student Success Advisor&apos;s owner can view your
              institution&apos;s pages, read only. Every view is recorded, and your institution can see the record.
            </li>
            <li>
              <b>On a leave of absence,</b> your account and data are kept. Your advisor stops seeing your information,
              and the AI Advisor pauses until your institution marks you as returned.
            </li>
            <li>
              <b>When you leave,</b> your institution can mark you as having left. Your advisor stops seeing your
              information at once. You then have 30 days to download your data before your account is deleted.
            </li>
            <li>
              <b>Graduation reminders.</b> In the 30 days before your expected graduation date, we remind you in the
              app, and by email to your school address and your personal email if you added one, that your school
              account will close and how to add a personal email and download your data. These reminders are about your
              account only, so you get them even if you turned announcement email off. We send nothing else to your
              personal email.
            </li>
            <li>
              <b>When you graduate.</b> We use the expected graduation date from your institution&apos;s records. If
              your institution has not given us an official date, nothing closes on its own: your institution&apos;s
              administrator confirms the date. If the date changes, we follow the new date. On the date, your advisor
              stops seeing your information and you have 30 days to download your data before your account is deleted.
            </li>
            <li>
              <b>When your institution&apos;s license ends,</b> everyone at the institution (students, advisors and
              administrators) is told by email and in the app, and gets a personal link to download their data. The link
              works for 30 days. After that, your account and all its data are deleted. Your institution receives its
              own advising records (who advised whom, and advisor notes).
            </li>
            <li>
              <b>Personal email (optional).</b> Your school account may close when you leave. You can add a personal
              email so you can still sign in and download your data. We use it only for that and for notices about your
              account closing.
            </li>
            <li>
              <b>Deleted means deleted.</b> Deleted data is gone from the live site at once. Copies in backups age out
              within 30 days. You can also delete your account yourself at any time in Settings.
            </li>
          </ul>
          <h3 className="font-heading font-semibold">If you&apos;re an advisor or administrator</h3>
          <p>
            We keep your name, work email, title and school sign-in ID; the notes and announcements you write; and a
            record of what you do in the app (approvals, assignments, uploads, announcements). Your institution&apos;s
            administrators and Student Success Advisor&apos;s owner can see that record. Your account is for advising
            your own institution&apos;s students only. When you leave the institution, or its license ends, your account
            is deleted after 30 days. The notes you wrote stay with the students as your institution&apos;s advising
            records.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Who handles your data</h2>
          <p>These services process data for the site. Nothing is sold, and there are no ads or outside analytics.</p>
          <ul className="list-disc space-y-1 pl-5">
            {PROCESSORS.map((p) => (
              <li key={p.name}>
                <b>{p.name}</b>, {p.role}. It gets: {p.receives}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">
            What the site owner can and can&apos;t do with your data
          </h2>
          <p>Student Success Advisor is run by one person, the site owner. Other users can&apos;t see your data.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>What the owner&apos;s console shows.</b> For each account: name, email, institution, the optional
              &ldquo;about you&rdquo; answers, when you signed up, when you last used the site, and your email settings.
              The owner can resend a confirmation email, send a password reset, switch an account off, or delete it. For
              a student covered by an institution, the owner tells the institution when they switch off or delete an
              account, unless it&apos;s to stop abuse or a security problem.
            </li>
            <li>
              <b>Server access.</b> The owner has access to the server and holds the encryption key, so they can
              technically read what is stored there, including saved keys, but never your password. They use that access
              only to run, secure and fix the site, or when you or your institution ask for help. They never browse
              students&apos; data. When they look at one institution&apos;s data, the look is recorded in that
              institution&apos;s activity record, the same as a support view.
            </li>
            <li>
              <b>Your chats.</b> The owner never reads your chats with the AI Advisor. The only exception is an answer
              you choose to send: rating an answer with a thumbs up or down shares that one question and answer, without
              your name.
            </li>
            <li>
              <b>Combined numbers.</b> The owner may use combined, anonymous numbers about how the site is used (for
              example, &ldquo;most students used the Advisor every week&rdquo;), including on the website and in
              presentations. They never include names, never name your institution, and never describe a group of fewer
              than 10 students.
            </li>
            <li>
              <b>AI.</b> The AI is Google Gemini. For students covered by an institution, it runs only on your
              institution&apos;s own paid Gemini key, under your institution&apos;s agreement with Google, which does
              not let Google use the content to improve its products. Your institution sets a monthly limit per student.
              We never use your data to train AI models. Individual students who add their own free Gemini key are told
              that Google&apos;s free-tier terms apply to what they send with it.
            </li>
            <li>
              <b>Never.</b> Your data is never sold, never used for ads, and never used to sell you or your institution
              anything else.
            </li>
            <li>
              <b>Legal requests.</b> We hand over data only when the law requires it. We tell you and your institution
              first, unless the law forbids it.
            </li>
            <li>
              <b>If something goes wrong.</b> If your data is exposed in a security breach, we tell your institution and
              you promptly.
            </li>
            <li>
              <b>If the site is sold or closes.</b> Institutions are told in advance. Your data moves only with the
              service, under these same promises, or it is deleted after everyone has had 30 days to download it.
            </li>
            <li>
              <b>Hosting.</b> The site is hosted on Fly.io in the United States. The database is backed up daily.
              Backups are kept about a week on the server, and up to 30 days in Fly&apos;s disk snapshots.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Deleting your data</h2>
          <p>
            <b>Settings → Privacy → Delete my account</b> removes your account, courses, grades, syllabi and saved keys
            right away. Copies in backups age out within 30 days. Sign-ups never confirmed are removed after 7 days.
          </p>
        </section>

        <p className="text-muted-foreground">
          <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
            Terms of use
          </Link>{" "}
          ·{" "}
          <Link href="/signup" className="underline underline-offset-4 hover:text-foreground">
            Create an account
          </Link>{" "}
          ·{" "}
          <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
            Sign in
          </Link>
        </p>
      </article>
    </div>
  );
}
