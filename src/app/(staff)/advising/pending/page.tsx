import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentStaff, staffHome } from "@/shared/auth/guards";
import { Card, CardContent } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Waiting for approval" };

/** What a new advisor sees until an Administrator approves the account. Nothing else is reachable. */
export default function PendingPage() {
  return (
    <Suspense fallback={null}>
      <Pending />
    </Suspense>
  );
}

async function Pending() {
  const me = await currentStaff();
  if (me.staff.status === "active") redirect(staffHome(me.staff));
  return (
    <Card size="sm" className="mx-auto mt-10 max-w-lg">
      <CardContent className="space-y-2 text-sm">
        <h1 className="text-base font-semibold">Waiting for approval</h1>
        {me.staff.status === "pending" ? (
          <p className="text-muted-foreground">
            Thanks. An administrator at {me.institution.name} will approve your account. We&apos;ll email you.
          </p>
        ) : (
          <p className="text-muted-foreground">
            Your access to {me.institution.name} has ended. Ask your institution&apos;s administrator if this is a
            mistake.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
