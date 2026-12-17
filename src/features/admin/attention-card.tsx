import Link from "next/link";
import { db } from "@/shared/db/client";
import { currentSignupPolicy } from "@/shared/auth/site-settings";
import { inbox } from "@/shared/feedback/feedback";
import { institutionAttention, institutionSummaries } from "@/shared/institution/attention";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

/** Admin home: what needs attention now, then each institution's seats. */
export function AttentionCard() {
  const items = institutionAttention(db);
  const unread = inbox(db).filter((i) => !i.done).length;
  const schools = institutionSummaries(db);
  const policy = currentSignupPolicy(db);
  const none = items.length === 0 && unread === 0;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
        <CardDescription className="text-xs">
          {none
            ? "No institution or feedback items waiting. Site health is the line above."
            : "Things that are waiting on you."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!none && (
          <ul className="space-y-1">
            {items.map((i) => (
              <li key={`${i.institutionId}-${i.text}`}>
                <Link href="/owner/institutions" className="underline underline-offset-2">
                  {i.school}
                </Link>{" "}
                {i.text}.
              </li>
            ))}
            {unread > 0 && (
              <li>
                <Link href="/owner/feedback" className="underline underline-offset-2">
                  {unread} feedback {unread === 1 ? "item" : "items"}
                </Link>{" "}
                not marked done.
              </li>
            )}
          </ul>
        )}
        <p className="text-muted-foreground">
          Individual sign-up:{" "}
          <Link href="/owner/institutions" className="underline underline-offset-2">
            {policy === "open" ? "open to anyone" : policy === "invite" ? "invite only" : "closed"}
          </Link>
          . Institution codes and school sign-in {policy === "closed" ? "(sign-in only)" : "always"} work.
        </p>
        {schools.length > 0 && (
          <div>
            <p className="label-caps mb-1">Institutions</p>
            <ul className="divide-y">
              {schools.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2 py-1">
                  <span>{s.name}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {s.seatsUsed}
                    {s.seatLimit !== null ? ` of ${s.seatLimit}` : ""} students ·{" "}
                    {s.status === "ended" ? "ended" : s.advisorViewEnabled ? "live" : "setting up"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
