import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/shared/db/client";
import { joinInfo } from "@/shared/institution/join";
import { RedirectIfSignedIn } from "../../../redirect-if-signed-in";
import { AdvisorJoinForm } from "./advisor-form";

export const metadata: Metadata = { title: "Join as an advisor" };

type Props = { params: Promise<{ institution: string }> };

/** Where an advisor asks to join an institution. An administrator approves them before they see anything. */
export default function AdvisorJoinPage({ params }: Props) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <Suspense>
        <Join params={params} />
      </Suspense>
    </>
  );
}

async function Join({ params }: Props) {
  const info = joinInfo(db, (await params).institution);
  if (!info)
    return (
      <div className="space-y-3 text-sm">
        <h1 className="font-heading text-xl font-semibold">This link is not active</h1>
        <p>Ask your administrator for a new one.</p>
      </div>
    );
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-semibold">Join {info.name} as an advisor</h1>
      <p className="text-sm text-muted-foreground">
        Use your {info.name} email. After you confirm it, an administrator approves your account and you&apos;ll get an
        email.
      </p>
      <AdvisorJoinForm institutionId={info.id} />
      {info.ssoReady && (
        <p className="text-sm text-muted-foreground">
          Your school sign-in works too:{" "}
          <Link href={`/join/${info.id}`} className="font-medium text-foreground underline underline-offset-4">
            use it here
          </Link>
          .
        </p>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
