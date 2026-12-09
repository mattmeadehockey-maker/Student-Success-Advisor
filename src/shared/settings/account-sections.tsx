import Link from "next/link";
import { PROCESSORS } from "@/shared/lib/processors";
import { buttonVariants } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { ChangePasswordForm, DeleteAccountForm } from "./account-forms";

/** Changing the password (on You). */
export function PasswordCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription className="text-xs">
          Changing it signs you out everywhere else. Forgot it? Use &ldquo;Forgot password&rdquo; on the sign-in page
          and we&apos;ll email you a link.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChangePasswordForm />
      </CardContent>
    </Card>
  );
}

/** What is stored and where it goes (on Privacy). */
export function YourDataCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>What&apos;s stored, and where it goes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          Your name, username, email and a scrambled form of your password; your courses, scores, assignments, goals,
          journal and Advisor chats; the syllabus and transcript PDFs you upload; and, if you add them, your Canvas link
          and token and your Gemini key (both encrypted).
        </p>
        <p>
          PDFs you upload, and your course details when you ask the Advisor (assignment names, scores and due dates), go
          to Google Gemini to be read and answered, using your own key. Your email is used only to confirm your account
          and to send a password reset when you ask for one.
        </p>
        <p>
          Outside services that handle it:{" "}
          {PROCESSORS.map((p, i) => (
            <span key={p.name}>
              {i > 0 && "; "}
              <b className="font-medium text-foreground">{p.name}</b> ({p.role.split(",")[0]})
            </span>
          ))}
          . Rate an Advisor answer and the question and answer are kept with the rating, without your name.{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            What each one receives
          </Link>
          .
        </p>
        <p>
          Whoever runs this site&apos;s server can technically read what&apos;s stored, including the keys, so only use
          it if you trust them.
        </p>
      </CardContent>
    </Card>
  );
}

/** Download everything the site holds about the student (on Privacy). */
export function DownloadDataCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Download my data</CardTitle>
        <CardDescription className="text-xs">
          One ZIP with everything you&apos;ve added or synced (courses, scores, journal, chats, settings) as readable
          files, plus the PDFs you uploaded. It leaves out your password and saved keys.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* A plain link, not next/link: it is a file download, so it must never be prefetched. */}
        <a href="/api/export" download className={buttonVariants({ variant: "outline", size: "sm" })}>
          Download my data
        </a>
      </CardContent>
    </Card>
  );
}

/** Deleting the account (on Privacy). */
export function DeleteAccountCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Delete my account and data</CardTitle>
        <CardDescription className="text-xs">
          Removes your account, courses, scores, journal, chats, syllabi (including the PDFs) and saved keys. It
          can&apos;t be undone. Your Canvas account and Gemini key themselves aren&apos;t touched; revoke them there if
          you want.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DeleteAccountForm />
      </CardContent>
    </Card>
  );
}
