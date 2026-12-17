import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { confirmPersonalEmail } from "@/shared/auth/personal-email";
import { db } from "@/shared/db/client";

export const metadata: Metadata = { title: "Confirm your personal email" };

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <Suspense>
      <Confirm searchParams={searchParams} />
    </Suspense>
  );
}

async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const ok = confirmPersonalEmail(db, (await searchParams).token ?? "");
  return (
    <div className="space-y-3 text-sm">
      <h1 className="font-heading text-xl font-semibold">
        {ok ? "Personal email confirmed" : "This link isn't valid"}
      </h1>
      <p>
        {ok
          ? "You can now use it to sign in if your school account closes."
          : "It may have been used or expired. Add the address again in Settings."}
      </p>
      <Link href="/" className="underline underline-offset-4">
        Continue
      </Link>
    </div>
  );
}
