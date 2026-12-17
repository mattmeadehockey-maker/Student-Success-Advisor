import { db } from "@/shared/db/client";
import { EVENT_LABEL, eventsFor } from "@/shared/institution/events";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

/** What Student Success Advisor's support did at this institution. Shown to its Administrators, and to the owner. */
export function ActivityCard({ institutionId, title = "Support activity" }: { institutionId: string; title?: string }) {
  const events = eventsFor(db, institutionId, 20);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription className="text-xs">
          Every time the site owner looks at your institution&apos;s pages or data, it is written here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span>
                  {EVENT_LABEL[e.kind] ?? e.kind}
                  {e.detail ? <span className="text-muted-foreground"> · {e.detail}</span> : null}
                </span>
                <span className="tabular-nums text-xs text-muted-foreground">{e.at.toLocaleString("en-US")}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
