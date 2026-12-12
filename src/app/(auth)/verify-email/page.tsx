import { Clock } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/shared/auth/actions";
import { findAccountById } from "@/shared/auth/accounts";
import { VerifyEmailActions } from "@/shared/auth/email-forms";
import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";

export const metadata: Metadata = { title: "Confirm your email" };

/** Where a new account waits until its email is confirmed. The rest of the app sends unconfirmed accounts here. */
export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <>
      <h1 className="mb-4 font-heading text-xl font-semibold">Check your email</h1>
      <Suspense>
        <Waiting searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Waiting({ searchParams }: { searchParams: PageProps<"/verify-email">["searchParams"] }) {
  const session = await currentSession();
  if (!session) redirect("/login");
  if (session.emailVerified) redirect("/");
  const account = findAccountById(db, session.accountId);
  if (!account) redirect("/login");
  const unsent = (await searchParams).unsent === "1";
  return (
    <div className="space-y-5 text-sm">
      {unsent ? (
        <p role="alert" className="text-destructive">
          Your account was made, but the email couldn&apos;t be sent just now. Try sending it again below.
        </p>
      ) : (
        <>
          <p>
            We sent a link to <span className="font-medium break-all">{account.email}</span>. Click it to confirm your
            address and open your account.
          </p>
          <div role="note" className="flex gap-3 rounded-lg border border-primary/25 bg-primary/5 p-3">
            <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <p>
              <span className="font-medium">This email might take a moment to appear in your inbox.</span> Keep this
              page open. If it still isn&apos;t there after 1 minute, check your spam, junk or promotions folder.
            </p>
          </div>
        </>
      )}
      <VerifyEmailActions waitSeconds={unsent ? 0 : 60} />
      <form action={signOut} className="text-center">
        <button type="submit" className="text-sm text-muted-foreground underline underline-offset-4">
          Sign out
        </button>
      </form>
    </div>
  );
}
