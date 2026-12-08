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
import { AccountForms } from "@/shared/settings/account-sections";
import { signOut } from "@/shared/auth/actions";
import { signOutEverywhere } from "@/shared/auth/account-actions";
import { getAccountSummary } from "@/shared/data/account";
import { getCurrentStudent } from "@/shared/data/courses";
import { allTimeZones } from "@/shared/lib/timezone";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <SettingsScreen title="Account" description="You stay signed in on this browser until you sign out.">
      <Suspense fallback={<Loading label="your account" />}>
        <AccountDetails />
      </Suspense>
    </SettingsScreen>
  );
}

async function AccountDetails() {
  const student = await getCurrentStudent();
  const account = await getAccountSummary(student.id);

  return (
    <>
      {account?.mustChangePassword && (
        <p
          role="alert"
          className="rounded-md border border-amber-600/40 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
        >
          Your password was reset by the person running this app. Choose a new one below.
        </p>
      )}
      <Card size="sm">
        <CardContent className="space-y-4">
          <dl className="divide-y text-sm">
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">{student.firstName && student.lastName ? student.name : "Not added yet"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-medium">{account?.username ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium">{account?.email ?? "—"}</dd>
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
      <Card size="sm">
        <CardHeader>
          <CardTitle>Your name</CardTitle>
          <CardDescription className="text-xs">
            Shown in your Home greeting and to the person running this site.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm firstName={student.firstName} lastName={student.lastName} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            About you <span className="font-normal text-muted-foreground">· optional</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Helps the person running this site see who it&apos;s useful for. Only they can see your answers; leave
            anything blank.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm initial={getProfile(db, student.id)} />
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
      <AccountForms />
    </>
  );
}
