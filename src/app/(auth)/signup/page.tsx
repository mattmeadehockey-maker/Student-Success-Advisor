import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignUpForm } from "@/shared/auth/auth-forms";
import { countAccounts } from "@/shared/auth/accounts";
import { signupMode } from "@/shared/auth/signup-policy";
import { currentSignupPolicy } from "@/shared/auth/site-settings";
import { db } from "@/shared/db/client";
import { RedirectIfSignedIn } from "../redirect-if-signed-in";

export const metadata: Metadata = { title: "Create account" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function SignUpPage({ searchParams }: { searchParams: Search }) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="mb-4 font-heading text-xl font-semibold">Create an account</h1>
      <Suspense>
        <SignUpGate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Shows the form, with an invite-code field when one is needed, or says sign-ups are closed. */
async function SignUpGate({ searchParams }: { searchParams: Search }) {
  await connection();
  const invite = (await searchParams).invite;
  const inviteCode = typeof invite === "string" ? invite.slice(0, 40) : undefined; // the answer depends on the database and the environment, not on the build
  const mode = signupMode(currentSignupPolicy(db), countAccounts(db));
  if (mode === "closed")
    return (
      <div className="space-y-4 text-sm">
        <p>Sign-ups are closed. Ask whoever runs this app to add you.</p>
        <p className="text-center text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    );
  return <SignUpForm needsInvite={mode === "invite"} inviteCode={inviteCode} />;
}
