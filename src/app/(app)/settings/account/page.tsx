import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { TimeZoneForm } from "@/components/settings/forms";
import { SettingsScreen } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signOut } from "@/lib/auth/actions";
import { getAccountSummary } from "@/lib/data/account";
import { getCurrentStudent } from "@/lib/data/courses";
import { allTimeZones } from "@/lib/timezone";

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
      <Card size="sm">
        <CardContent className="space-y-4">
          <dl className="divide-y text-sm">
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-medium">{account?.username ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium">{account?.email ?? "—"}</dd>
            </div>
          </dl>
          <form action={signOut}>
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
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
    </>
  );
}
