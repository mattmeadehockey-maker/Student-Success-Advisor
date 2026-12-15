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
          or affiliated with any school. Some schools license it for their students, and those students&apos; accounts
          are covered by &ldquo;If your school covers your account&rdquo; below. Here is what it keeps and why.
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
              The AI is Google Gemini. It uses your own key if you add one, otherwise your school&apos;s key if your
              school supplied one (with a monthly limit per student), otherwise the site&apos;s own key.
            </li>
            <li>
              When you ask the Advisor a question, this site first searches your own syllabus text, to-dos, dates,
              grades, earlier chats and (unless you turn it off in Settings) journal notes, plus any school documents
              the site owner has added. Only the passages that match, with your question and your grades, are sent to
              Gemini (with your key, your school&apos;s or the site&apos;s own) to write the answer. The search happens
              on this server and the search index is deleted with your account.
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
          <h2 className="font-heading text-lg font-semibold">If your school covers your account</h2>
          <p>
            You are covered by a school only if you signed up with that school&apos;s invite code or Microsoft school
            sign-in, or the site owner moved your account into it (you get a notification if so).
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>What the school&apos;s advisors can see,</b> once the school&apos;s advisor view is switched on: your
              name, your course codes with current letter grade and percent, how many assignments are missing, a few
              alerts, and how recently you used the app. The alerts are a course below your own goal, 3 or more missing
              assignments, a course that fell 5 or more points, and having stopped using the app. They also see office
              totals, and groups under 3 students are hidden.
            </li>
            <li>
              <b>What they can never see:</b> your Advisor chats, your journal, your notes, your files or your syllabi.
            </li>
            <li>You can see this on Settings → Privacy, and you can delete your account at any time.</li>
            <li>
              <b>When a school&apos;s license ends,</b> its advisors lose access straight away. You become an individual
              user and keep your account and your own data. The school&apos;s AI key stops being used for you, and the
              school&apos;s Microsoft sign-in stops working; use &ldquo;Forgot password&rdquo; on the sign-in page to
              set a password.
            </li>
            <li>
              <b>Microsoft school sign-in:</b> if your school uses it, we receive your name, your email and an ID for
              you in the school&apos;s directory (we ask for sign-in, profile and email only). We store them to make or
              link your account. We do not store a Microsoft password.
            </li>
            <li>
              <b>Canvas:</b> the school can only fill in its Canvas address for you. Your grades still come through your
              own Canvas link or token.
            </li>
            <li>
              <b>Workday:</b> a school can save the settings for a read-only Workday report. Nothing reads
              students&apos; Workday records today. If that changes, this page will say what is read and kept.
            </li>
          </ul>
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
          <h2 className="font-heading text-lg font-semibold">Who can see it</h2>
          <p>
            Other users can&apos;t see your data. The person who runs the site has access to the server, so they can
            technically read what is stored there, including your saved keys (they hold the encryption key), but never
            your password. They don&apos;t look at it except to fix problems you ask about. The site is hosted on Fly.io
            in the United States, and the database is backed up daily; backups are kept about a week on the server and
            up to 30 days in Fly&apos;s disk snapshots.
          </p>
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
