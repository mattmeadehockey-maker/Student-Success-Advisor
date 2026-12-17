import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { advisorInstitutionFor } from "@/shared/institution/advisor";
import { advisorOf } from "@/shared/institution/assignments";
import { groupMemberIds, isLiaison } from "@/shared/institution/groups";
import { studentsInInstitution } from "@/shared/institution/institutions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { listGroups } from "@/shared/institution/groups";

export const metadata: Metadata = { title: "Group" };

type Props = { params: Promise<{ id: string }> };

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the group" />}>
      <Group params={params} />
    </Suspense>
  );
}

/** A group's liaison sees names only: who is in it and who their advisor is. Nothing about grades or notes. */
async function Group({ params }: Props) {
  const { id } = await params;
  const me = await requireAdvisorRole();
  if (!isLiaison(db, me.accountId, id) || !advisorInstitutionFor(db, me.accountId)) notFound();
  const group = listGroups(db, me.institution.id).find((g) => g.id === id);
  if (!group) notFound();
  const members = new Set(groupMemberIds(db, id));
  const rows = studentsInInstitution(db, me.institution.id).filter((s) => members.has(s.id));
  return (
    <>
      <PageHeader title={group.name} tip="You are the liaison for this group." />
      <Card size="sm">
        <CardHeader>
          <CardTitle>{rows.length} students</CardTitle>
          <CardDescription className="text-xs">
            Names and advisors only. You see a student&apos;s grades and notes only if they are assigned to you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {rows.map((s) => (
              <li key={s.id} className="flex justify-between py-1.5">
                <span>{s.name}</span>
                <span className="text-muted-foreground">{advisorOf(db, s.id)?.name ?? "Not assigned"}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
