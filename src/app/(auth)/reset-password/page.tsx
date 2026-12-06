import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { peekEmailToken } from "@/shared/auth/email-tokens";
import { ResetPasswordForm } from "@/shared/auth/email-forms";
import { db } from "@/shared/db/client";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <>
      <h1 className="mb-4 font-heading text-xl font-semibold">Choose a new password</h1>
      <Suspense>
        <Reset searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Reset({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  await connection();
  const token = (await searchParams).token;
  const who = typeof token === "string" ? peekEmailToken(db, token, "reset") : null;
  if (!who || typeof token !== "string")
    return (
      <p className="text-sm">
        This link doesn&apos;t work any more. It may have been used, replaced by a newer one, or expired after an hour.{" "}
        <Link href="/forgot-password" className="font-medium underline underline-offset-4">
          Ask for a new link
        </Link>
        .
      </p>
    );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        For the account <span className="font-medium text-foreground">{who.username}</span>. Every browser signed in to
        it will be signed out.
      </p>
      <ResetPasswordForm token={token} />
    </div>
  );
}
