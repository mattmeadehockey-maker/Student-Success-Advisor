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
import { InviteCard } from "@/shared/auth/invite-card";
import { listStudentInvites } from "@/shared/auth/invites";
import { FeedCard } from "@/shared/feed/feed-card";
import { hasLiveFeed } from "@/shared/feed/feed";
import { toggleDigest } from "@/shared/digest/actions";
import { saveShowStreak } from "@/features/progress/actions";
import { NOTIFICATION_CHOICES } from "@/features/notifications/due";
import { listSubscriptions } from "@/features/notifications/push";
import { PushCard } from "@/features/notifications/push-card";
import { vapidKeys } from "@/features/notifications/push-send";
import { saveNotificationChoices } from "@/features/notifications/actions";
import { isDigestOn } from "@/shared/digest/store";
import { allTimeZones } from "@/shared/lib/timezone";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <SettingsScreen title="Account" description="Your name, how you sign in, your time zone and how the site looks.">
      <Suspense fallback={<Loading label="your account" />}>
        <AccountDetails />
      </Suspense>
    </SettingsScreen>
  );
}

async function AccountDetails() {
  const student = await getCurrentStudent();
  const account = await getAccountSummary(student.id);
  const vapid = vapidKeys();
  const digestOn = isDigestOn(db, student.id);
  const feedLive = hasLiveFeed(db, student.id);
  const inviteRows = listStudentInvites(db, student.id).map((i) => ({
    id: i.id,
    status: i.status,
    when: i.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: student.timezone }),
  }));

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
          <p className="text-xs text-muted-foreground">You stay signed in on this browser until you sign out.</p>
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
          <CardTitle>Notifications</CardTitle>
          <CardDescription className="text-xs">
            What shows on the Notifications page and in the count next to it in the menu. Untick what you don&apos;t
            need.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={saveNotificationChoices} className="space-y-3">
            {NOTIFICATION_CHOICES.map((c) => (
              <label key={c.kind} className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  name="on"
                  value={c.kind}
                  defaultChecked={!student.notificationsOff.includes(c.kind)}
                  className="mt-1 size-4"
                />
                <span>
                  <span className="font-medium">{c.label}</span>
                  <span className="block text-xs text-muted-foreground">{c.detail}</span>
                </span>
              </label>
            ))}
            <Button type="submit" variant="outline">
              Save
            </Button>
          </form>
        </CardContent>
      </Card>
      {vapid && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Phone alerts</CardTitle>
            <CardDescription className="text-xs">
              A buzz when a new score posts, an exam or big deadline is close, or Canvas keeps failing, using the same
              words as the Notifications page. It follows the choices above.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PushCard publicKey={vapid.publicKey} saved={listSubscriptions(db, student.id)} />
          </CardContent>
        </Card>
      )}
      <Card size="sm">
        <CardHeader>
          <CardTitle>Weeks on track</CardTitle>
          <CardDescription className="text-xs">
            A quiet line on the Journal page: how many finished weeks in a row everything due was handed in. No badges,
            nothing lost when a week slips.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={saveShowStreak} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="show" value={student.showStreak ? "no" : "yes"} />
            <Button type="submit" variant={student.showStreak ? "outline" : "default"}>
              {student.showStreak ? "Hide it" : "Show it"}
            </Button>
            <span className="text-sm text-muted-foreground">{student.showStreak ? "Showing" : "Hidden"}</span>
          </form>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Weekly email</CardTitle>
          <CardDescription className="text-xs">
            One email on Sunday evening: what is due this week, new scores, and how your courses moved. Off until you
            turn it on, and only sent to a confirmed address.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={toggleDigest} className="flex items-center gap-3">
            <input type="hidden" name="enabled" value={digestOn ? "no" : "yes"} />
            <Button type="submit" variant={digestOn ? "outline" : "default"}>
              {digestOn ? "Turn off" : "Turn on"}
            </Button>
            <span className="text-sm text-muted-foreground">{digestOn ? "On" : "Off"}</span>
          </form>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Invite a classmate</CardTitle>
          <CardDescription className="text-xs">
            Make a link and send it to someone. You only see whether it was used, never who used it or anything about
            them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InviteCard invites={inviteRows} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Calendar feed</CardTitle>
          <CardDescription className="text-xs">
            Put your due dates, exams and events in Google or Apple Calendar. It is a private address your calendar app
            checks every few hours; stop sharing any time and it stops working at once.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FeedCard live={feedLive} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription className="text-xs">
            Saved on this browser. The moon button in the top bar switches it too.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AppearanceForm />
        </CardContent>
      </Card>
      <PasswordCard />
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
    </>
  );
}
