import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignUpForm } from "@/shared/auth/auth-forms";
import { countAccounts } from "@/shared/auth/accounts";
import { signupMode } from "@/shared/auth/signup-policy";
import { currentSignupPolicy } from "@/shared/auth/site-settings";
import { SchoolSignInBox } from "@/shared/auth/school-sign-in";
import { db } from "@/shared/db/client";
import { inviteInstitutionName } from "@/shared/institution/join";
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
        <p>New sign-ups are closed. If your school uses this app, sign in with your school email below.</p>
        <SchoolSignInBox compact label="Sign in with your school" />
        <p className="text-center text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    );
  const institution = inviteCode ? inviteInstitutionName(db, inviteCode) : null;
  return (
    <div className="space-y-4">
      {institution && (
        <p className="rounded-md border bg-card px-3 py-2 text-sm">
          You are joining <span className="font-medium">{institution}</span>. Its advising office will be able to see
          summaries and alerts about your grades, never your chats or journal.
        </p>
      )}
      {mode === "invite" && !institution && (
        <p className="text-sm text-muted-foreground">
          Student Success Advisor is offered through your institution. Ask your advising office for your invite link.
        </p>
      )}
      <SignUpForm needsInvite={mode === "invite"} inviteCode={inviteCode} />
      {mode === "invite" && !institution && (
        <div className="border-t pt-4">
          <SchoolSignInBox compact label="Joining through your school? Sign in with your school email" />
        </div>
      )}
    </div>
  );
}
