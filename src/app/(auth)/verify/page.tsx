import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmEmailForm } from "@/shared/auth/email-forms";

export const metadata: Metadata = { title: "Confirm your email" };

/**
 * Opened from the emailed link. Nothing happens until the button is pressed, so an email scanner that
 * follows links can't use the token up.
 */
export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <>
      <h1 className="mb-4 font-heading text-xl font-semibold">Confirm your email</h1>
      <Suspense>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Confirm({ searchParams }: { searchParams: PageProps<"/verify">["searchParams"] }) {
  const token = (await searchParams).token;
  if (typeof token !== "string" || !token)
    return (
      <p className="text-sm">
        This link is missing its code. Open the newest email we sent, or{" "}
        <Link href="/login" className="font-medium underline underline-offset-4">
          sign in
        </Link>{" "}
        to send another.
      </p>
    );
  return <ConfirmEmailForm token={token} />;
}
