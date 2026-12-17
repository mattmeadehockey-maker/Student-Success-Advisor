import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { findAccountById } from "@/shared/auth/accounts";
import { currentStaff } from "@/shared/auth/guards";
import { signOutEverywhere } from "@/shared/auth/account-actions";
import { signOut } from "@/shared/auth/actions";
import { db } from "@/shared/db/client";
import { PasswordCard } from "@/shared/settings/account-sections";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Settings" };

/** A staff member's own account: how they sign in, the password, signing out. */
export default function StaffAccountPage() {
  return (
    <Suspense fallback={<Loading label="your account" />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const me = await currentStaff();
  const account = findAccountById(db, me.accountId);
  return (
    <>
      <PageHeader title="Settings" tip={`${me.institution.name}. Your sign-in and password.`} />
      <div className="max-w-xl space-y-4">
        {account?.mustChangePassword && (
          <p
            role="alert"
            className="rounded-md border border-amber-600/40 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
          >
            Your password was set for you. Choose a new one below.
          </p>
        )}
        <Card size="sm">
          <CardContent className="space-y-4">
            <dl className="divide-y text-sm">
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium break-all">{account?.email ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Role</dt>
                <dd className="font-medium">{me.staff.role === "administrator" ? "Administrator" : "Advisor"}</dd>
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
        <PasswordCard />
      </div>
    </>
  );
}
