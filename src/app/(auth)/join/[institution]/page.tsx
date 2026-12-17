import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SchoolSignInBox } from "@/shared/auth/school-sign-in";
import { db } from "@/shared/db/client";
import { joinInfo } from "@/shared/institution/join";
import { RedirectIfSignedIn } from "../../redirect-if-signed-in";

export const metadata: Metadata = { title: "Join your institution" };

type Props = { params: Promise<{ institution: string }> };

/** An institution's own link: sign in with the school account, or enter the invite code the advising office gave you. */
export default function JoinPage({ params }: Props) {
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
        <p>Ask your advising office for a new one.</p>
        <p className="text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    );
  return (
    <div className="space-y-5">
      <h1 className="font-heading text-xl font-semibold">Join {info.name}</h1>
      {info.ssoReady && <SchoolSignInBox label={`Your ${info.name} email`} compact />}
      <form action="/signup" method="get" className={info.ssoReady ? "space-y-2 border-t pt-4" : "space-y-2"}>
        <label htmlFor="join-code" className="text-sm font-medium">
          {info.ssoReady ? "Or use an invite code" : "Invite code from your advising office"}
        </label>
        <div className="flex gap-2">
          <input
            id="join-code"
            name="invite"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          />
          <button type="submit" className="h-9 shrink-0 rounded-md border px-3 text-sm font-medium hover:bg-muted">
            Continue
          </button>
        </div>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Are you an advisor?{" "}
        <Link href={`/join/${info.id}/advisor`} className="font-medium text-foreground underline underline-offset-4">
          Join as an advisor
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
