import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { db } from "@/shared/db/client";
import { getCurrentStudent } from "@/shared/data/courses";
import { InviteCard } from "@/shared/auth/invite-card";
import { listStudentInvites } from "@/shared/auth/invites";
import { FeedCard } from "@/shared/feed/feed-card";
import { hasLiveFeed } from "@/shared/feed/feed";
import { toggleDigest } from "@/shared/digest/actions";
import { isDigestOn } from "@/shared/digest/store";
import { NOTIFICATION_CHOICES } from "@/features/notifications/due";
import { listSubscriptions } from "@/features/notifications/push";
import { PushCard } from "@/features/notifications/push-card";
import { vapidKeys } from "@/features/notifications/push-send";
import { saveNotificationChoices } from "@/features/notifications/actions";
import { ShareCard } from "@/shared/share/share-card";
import { listLiveShareLinks } from "@/shared/share/links";
import { isVisitorDemo } from "@/shared/data/demo-store";
import type { Student } from "@/shared/db/schema";

export const metadata: Metadata = { title: "Alerts and sharing" };

export default function AlertsPage() {
  return (
    <SettingsScreen title="Alerts and sharing" tip="What we tell you about, and who else can see your grades.">
      <Suspense fallback={<Loading label="your alerts" />}>
        <AlertsDetails />
      </Suspense>
    </SettingsScreen>
  );
}

function NotificationsCard({ student }: { student: Student }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>What to tell me about</CardTitle>
        <CardDescription className="text-xs">
          These show on the Notifications page and in the count beside it in the menu. Untick what you don&apos;t need.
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
  );
}

async function AlertsDetails() {
  const student = await getCurrentStudent();
  // A demo viewer can only try the notification choices; the rest sends email or makes real links.
  if (isVisitorDemo(student)) return <NotificationsCard student={student} />;
  const vapid = vapidKeys();
  const digestOn = isDigestOn(db, student.id);
  const feedLive = hasLiveFeed(db, student.id);
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: student.timezone }).format(d);
  const inviteRows = listStudentInvites(db, student.id).map((i) => ({
    id: i.id,
    status: i.status,
    when: day(i.createdAt),
  }));
  const shareLinks = listLiveShareLinks(db, student.id).map((l) => ({
    id: l.id,
    expires: day(l.expiresAt),
    viewed: l.lastViewedAt ? day(l.lastViewedAt) : null,
  }));

  return (
    <>
      <NotificationsCard student={student} />
      {vapid && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Phone alerts</CardTitle>
            <CardDescription className="text-xs">
              A buzz when a new score posts, an exam or big deadline is close, or your school site keeps failing. It
              follows the choices above.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PushCard publicKey={vapid.publicKey} saved={listSubscriptions(db, student.id)} />
          </CardContent>
        </Card>
      )}
      <Card size="sm">
        <CardHeader>
          <CardTitle>Sunday summary email</CardTitle>
          <CardDescription className="text-xs">
            One email on Sunday evening: what is due this week, new scores, and how your courses moved. Off until you
            turn it on.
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
          <CardTitle>Due dates in Google or Apple Calendar</CardTitle>
          <CardDescription className="text-xs">
            A private link your calendar app checks every few hours, so your due dates, exams and events show up there.
            Stop sharing any time and it stops working at once.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FeedCard live={feedLive} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Show my grades to a parent or advisor</CardTitle>
          <CardDescription className="text-xs">
            A read-only link to your courses, grades and GPA that lasts seven days. It never shows your journal, chats,
            notes or uploads. Anyone with the link can see it, so send it only to someone you trust.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ShareCard links={shareLinks} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Invite a classmate</CardTitle>
          <CardDescription className="text-xs">
            A one-time sign-up link. You only see whether it was used, never who used it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InviteCard invites={inviteRows} />
        </CardContent>
      </Card>
    </>
  );
}
