import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of use" };

/**
 * PLACEHOLDER for the owner to decide (idea X1, open question 1): the youngest age allowed to sign up. 18 is the safe
 * default. Allowing 13 and up would need more care in these terms, the privacy notice and any sharing features.
 */
const MINIMUM_AGE = 18;

/** Plain-language terms of use, linked from sign-up, the privacy notice and the landing page. Open to everyone. */
export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-muted px-4 py-10">
      <article className="mx-auto max-w-2xl space-y-5 rounded-md border bg-card p-6 text-sm leading-relaxed shadow-sm">
        <h1 className="font-heading text-2xl font-semibold">Terms of use</h1>
        <p>
          Student Success Advisor is a small study tool run by one student for friends and classmates. By creating an
          account or using the site you agree to these terms. They are written to be read, and they are short on
          purpose.
        </p>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Not official school advice</h2>
          <p>
            This site is not run or endorsed by any school. Some institutions license it for their students; that does
            not make it an official school system, and it never registers, drops or files anything for you. Nothing
            here, including what the Advisor says, is academic, financial, medical or legal advice. For decisions that
            matter (dropping a course, graduation requirements, financial aid), check with your school or your advisor.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Grades are estimates</h2>
          <p>
            Grades, averages, GPA and &ldquo;what you need on the final&rdquo; are calculated from the scores, weights
            and rules that you or your course site supplied, and from syllabi read by an AI model that can make
            mistakes. They are estimates. Your course site (Canvas or similar) and your school&apos;s registrar are the
            official record. If this site and the official record disagree, the official record is right.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Who may sign up</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>You must be at least {MINIMUM_AGE} years old.</li>
            <li>One account per person, with a real email address you can read.</li>
            <li>Keep your password to yourself. You are responsible for what happens under your account.</li>
            <li>
              Sign-ups can be limited or closed at any time, and the person running the site can remove an account.
            </li>
            <li>
              If your institution provides your account (you joined with its invite link or school sign-in), your
              institution decides who joins and which academic advisor you have. Your advisor and your
              institution&apos;s administrators see only what the{" "}
              <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
                privacy notice
              </Link>{" "}
              describes, and never your chats, journal, notes, files or syllabi unless you send them. Your account lasts
              while you&apos;re at the institution and its license is active. When you graduate or leave, or the license
              ends, you get 30 days to download your data, then the account and its data are deleted.
            </li>
            <li>
              <b>Dates from your institution.</b> Your graduation date and enrollment status come from your
              institution&apos;s records, not from us. If they are wrong, ask your institution to correct them; we
              follow the corrected record.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Acceptable use</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Use the site for your own studies, with your own courses, grades and accounts.</li>
            <li>
              Don&apos;t try to read other people&apos;s data, break the site, overload it or probe it for weaknesses.
            </li>
            <li>
              Don&apos;t use it to cheat or to break your school&apos;s rules. What you do with an answer is up to you.
            </li>
            <li>
              Only upload syllabi and documents you are allowed to have, and don&apos;t upload anything about other
              people.
            </li>
            <li>
              The Advisor runs on Google Gemini. If you add your own key, keep to Google&apos;s terms for it, and know
              that its usage and limits are between you and Google. An institution&apos;s key comes with a monthly limit
              per student, and the site&apos;s own key may have limits too.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Institution licenses</h2>
          <p>
            An institution&apos;s license lets its students, advisors and administrators use the service. Seats count
            students only. When they run out, new students can&apos;t join until the institution adds seats. Advisor and
            administrator accounts are for advising students of their own institution only, and must not be shared. The
            institution provides and pays for the AI its people use, through its own key, and sets a monthly limit per
            student. Each institution also signs a separate data agreement with us.
          </p>
          <p>
            <b>Advisor tools.</b> The AI Advisor, and the AI tools your advisor uses, can be wrong. They help people
            plan; they are not official academic advice and do not replace your academic advisor, registrar or faculty.
            Tasks and messages in the app do not change your enrollment, grades or any record held by your institution.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">Deleting your account</h2>
          <p>
            <b>Settings → Privacy → Delete my account</b> removes your account and everything in it right away. Copies
            in backups age out within 30 days. See the{" "}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              privacy notice
            </Link>{" "}
            for what is kept and why. The person running the site may also delete an account that breaks these terms.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">No guarantees</h2>
          <p>
            The site is free and run by a student in spare time. It is provided as it is: it may have bugs, go down, or
            change or end, and the person running it is not liable for missed deadlines, wrong estimates or lost data.
            Please keep your own copy of anything important. If the terms change in a way that matters, the change will
            be announced on the site.
          </p>
          <p className="text-muted-foreground">
            This page is a plain-language summary, not legal advice. It should be reviewed by a lawyer if the site grows
            beyond friends and classmates.
          </p>
        </section>

        <p className="text-muted-foreground">
          <Link href="/signup" className="underline underline-offset-4 hover:text-foreground">
            Create an account
          </Link>{" "}
          ·{" "}
          <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
            Sign in
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            Privacy
          </Link>
        </p>
      </article>
    </div>
  );
}
