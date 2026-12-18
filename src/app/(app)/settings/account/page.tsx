import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { TimeZoneForm } from "@/shared/settings/forms";
import { SettingsScreen } from "@/shared/settings/parts";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { NameForm } from "@/shared/settings/name-form";
import { ProfileForm } from "@/features/home/components/profile-form";
import { getProfile } from "@/features/home/lib/profile";
import { db } from "@/shared/db/client";
import { PasswordCard } from "@/shared/settings/account-sections";
import { AppearanceForm } from "@/shared/theme/appearance-form";
import { signOut } from "@/shared/auth/actions";
import { signOutEverywhere } from "@/shared/auth/account-actions";
import { getAccountSummary } from "@/shared/data/account";
import { getCurrentStudent } from "@/shared/data/courses";
import { isVisitorDemo } from "@/shared/data/demo-store";
import { reopenSetup } from "@/features/home/onboarding-actions";
import { PersonalEmailForm } from "@/features/institution/personal-email-form";
import { allTimeZones } from "@/shared/lib/timezone";
import { currentSession } from "@/shared/auth/session";
import { mfaOn, otpauthUri, pendingSecret, recoveryCodesLeft } from "@/shared/auth/mfa";
import { MfaPanel } from "@/shared/auth/mfa-forms";
import { getSecretKey } from "@/shared/secrets/key";

export const metadata: Metadata = { title: "You" };

export default function AccountPage() {
  return (
    <SettingsScreen title="You" tip="Your name, school, how you sign in, your time zone and how the site looks.">
      <Suspense fallback={<Loading label="your account" />}>
        <AccountDetails />
      </Suspense>
    </SettingsScreen>
  );
}

function AppearanceCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription className="text-xs">Saved on this browser.</CardDescription>
      </CardHeader>
      <CardContent>
        <AppearanceForm />
      </CardContent>
    </Card>
  );
}

async function AccountDetails() {
  const student = await getCurrentStudent();
  // A demo viewer sees only what is safe to play with: the look of the site and which notifications show.
  if (isVisitorDemo(student)) return <AppearanceCard />;
  const account = await getAccountSummary(student.id);
  const session = await currentSession();

  return (
    <>
      {account?.mustChangePassword && (
        <p
          role="alert"
          className="rounded-md border border-amber-600/40 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
        >
          Your password was reset by the person running this site. Choose a new one below.
        </p>
      )}
      <Card size="sm">
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            You sign in with your email (or your username). You stay signed in on this browser until you sign out.
          </p>
          <dl className="divide-y text-sm">
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium break-all">{account?.email ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-medium">{account?.username ?? "—"}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <form action={signOut}>
              <Button type="submit" variant="outline">
                Sign out
              </Button>
            </form>
            <form action={signOutEverywhere}>
              <Button type="submit" variant="outline">
                Sign out everywhere
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
      <PersonalEmailCard studentId={student.id} />
      {session?.isOwner && account && <MfaCard accountId={session.accountId} email={account.email} />}
      <Card size="sm">
        <CardHeader>
          <CardTitle>Your name</CardTitle>
          <CardDescription className="text-xs">
            The Advisor greets you by your first name. The person running this site sees it too.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm firstName={student.firstName} lastName={student.lastName} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Time zone</CardTitle>
          <CardDescription className="text-xs">
            Decides what &ldquo;today&rdquo; is and which day each due time lands on.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TimeZoneForm timezone={student.timezone} zones={allTimeZones()} confirmed={student.timezoneSet} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            Your school and year <span className="font-normal text-muted-foreground">· optional</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Your school sets its grading rules where we know them (Babson today). The rest helps whoever runs this site
            see who it&apos;s useful for; only they see it. Leave anything blank.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm initial={getProfile(db, student.id)} />
        </CardContent>
      </Card>
      <AppearanceCard />
      <PasswordCard />
      <Card size="sm">
        <CardHeader>
          <CardTitle>Quick setup</CardTitle>
          <CardDescription className="text-xs">
            Walk through the setup again: your school site, your courses, syllabi and transcript. Nothing you have is
            removed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={reopenSetup}>
            <Button type="submit" variant="outline">
              Re-open setup
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}

/** Two-step sign-in for the site owner: an authenticator app code after the password. */
function MfaCard({ accountId, email }: { accountId: string; email: string }) {
  const key = getSecretKey();
  const on = mfaOn(db, accountId);
  const secret = on ? null : pendingSecret(db, accountId, key);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Two-step sign-in</CardTitle>
        <CardDescription className="text-xs">
          The owner pages can read every account, so they get a second lock: a code from an authenticator app.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MfaPanel
          status={on ? "on" : secret ? "pending" : "off"}
          secret={secret}
          uri={secret ? otpauthUri(secret, email) : null}
          codesLeft={on ? recoveryCodesLeft(db, accountId) : 0}
        />
      </CardContent>
    </Card>
  );
}

/** A personal email, for getting back into the account if a school account closes. Shown only to students at an institution. */
async function PersonalEmailCard({ studentId }: { studentId: string }) {
  const row = db.$client
    .prepare(
      "select a.personal_email as email, a.personal_email_verified_at as verified, s.institution_id as inst from accounts a join students s on s.id = a.student_id where s.id = ?",
    )
    .get(studentId) as { email: string | null; verified: number | null; inst: string | null } | undefined;
  if (!row?.inst) return null;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Personal email</CardTitle>
        <CardDescription className="text-xs">
          So you can still reach your data after you leave school. We use it only to get you back in and for download
          and closing notices, never marketing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PersonalEmailForm current={row.email} confirmed={!!row.verified} />
      </CardContent>
    </Card>
  );
}
