import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { capacityOf } from "@/shared/institution/capacity";
import { listStaff } from "@/shared/institution/staff";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Institution" };

/** The Administrator's first page: seats and people at a glance. The full console arrives in the next phases. */
export default function InstitutionPage() {
  return (
    <Suspense fallback={<Loading label="your institution" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const me = await requireAdministrator();
  const seats = capacityOf(db, me.institution.id);
  const staff = listStaff(db, me.institution.id);
  const advisors = staff.filter((s) => s.role === "advisor" && s.status === "active").length;
  const admins = staff.filter((s) => s.role === "administrator" && s.status === "active").length;
  return (
    <>
      <PageHeader title={me.institution.name} tip="Your institution at a glance." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Seats used"
          value={seats.limit === null ? String(seats.used) : `${seats.used} of ${seats.limit}`}
        />
        <Stat label="Advisors" value={String(advisors)} />
        <Stat label="Administrators" value={String(admins)} />
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription className="text-xs">{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent />
    </Card>
  );
}
