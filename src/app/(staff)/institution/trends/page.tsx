import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { advisorStudents, MIN_GROUP, officeView } from "@/shared/institution/advisor";
import { agreementOn } from "@/shared/institution/console-data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Trends" };

export default function TrendsPage() {
  return (
    <Suspense fallback={<Loading label="trends" />}>
      <Trends />
    </Suspense>
  );
}

/** The whole institution at once, with no names: common alerts and courses where grades fell. */
async function Trends() {
  const me = await requireAdministrator();
  if (!agreementOn(db, me.institution.id))
    return <p className="text-sm text-muted-foreground">Trends appear once your data agreement is signed.</p>;
  const office = officeView(advisorStudents(db, me.institution.id));
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          {office.students} students, {office.withAlerts} with an alert
        </CardTitle>
        <CardDescription className="text-xs">
          Groups under {MIN_GROUP} students are hidden. No names appear here.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 text-sm sm:grid-cols-2">
        <Block
          title="Most common alerts"
          empty="No alert affects three or more students."
          items={office.commonAlerts.map((a) => `${a.alert}: ${a.students}`)}
        />
        <Block
          title="Courses where grades fell"
          empty="No course has three or more students whose grade fell."
          items={office.hardCourses.map((c) => `${c.course}: ${c.students} students`)}
        />
      </CardContent>
    </Card>
  );
}

function Block({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="space-y-1.5">
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
