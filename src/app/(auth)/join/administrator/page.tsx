import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/shared/db/client";
import { administratorInviteInfo } from "@/shared/institution/requests";
import { RedirectIfSignedIn } from "../../redirect-if-signed-in";
import { JoinAdminForm } from "./join-form";

export const metadata: Metadata = { title: "Set up your institution" };

type Props = { searchParams: Promise<{ code?: string }> };

/** The page an institution's Administrator opens from the emailed invite: a password, and the account is made. */
export default function JoinAdministratorPage({ searchParams }: Props) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <Suspense>
        <Join searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Join({ searchParams }: Props) {
  const code = (await searchParams).code ?? "";
  const info = administratorInviteInfo(db, code);
  if (!info)
    return (
      <div className="space-y-3 text-sm">
        <h1 className="font-heading text-xl font-semibold">This link is not active</h1>
        <p>It may have been used or expired. Ask us to send a new invite.</p>
        <Link href="/login" className="font-medium underline underline-offset-4">
          Sign in
        </Link>
      </div>
    );
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-semibold">Set up {info.institutionName}</h1>
      <p className="text-sm text-muted-foreground">
        You&apos;ll sign in as <span className="font-medium text-foreground">{info.email}</span>. Choose a password.
      </p>
      <JoinAdminForm code={code} />
    </div>
  );
}
