import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MFA_COOKIE } from "@/shared/auth/constants";
import { readChallenge } from "@/shared/auth/mfa";
import { SecondStepForm } from "@/shared/auth/mfa-forms";
import { getSecretKey } from "@/shared/secrets/key";

export const metadata: Metadata = { title: "Second step", robots: { index: false } };

/** Only reachable right after a correct password for an account with two-step sign-in on. */
async function Gate() {
  await connection(); // the five-minute check below reads the clock
  const id = readChallenge((await cookies()).get(MFA_COOKIE)?.value, getSecretKey());
  if (!id) redirect("/login");
  return <SecondStepForm />;
}

export default function VerifyPage() {
  return (
    <>
      <h1 className="mb-1 font-heading text-xl font-semibold">Second step</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Your password was right. Now enter the code to finish signing in.
      </p>
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        <Link href="/login" className="underline underline-offset-4">
          Start again
        </Link>
      </p>
    </>
  );
}
