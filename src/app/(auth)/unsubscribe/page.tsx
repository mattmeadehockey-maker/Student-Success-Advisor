import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { unsubscribeDigest } from "@/shared/digest/actions";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

/**
 * Opened from the link at the bottom of the weekly email. Nothing changes until the button is pressed, so an email
 * scanner that follows links can't unsubscribe someone by accident. No sign-in needed: the token is the key.
 */
type Search = Promise<Record<string, string | string[] | undefined>>;

export default function UnsubscribePage({ searchParams }: { searchParams: Search }) {
  return (
    <>
      <h1 className="mb-4 font-heading text-xl font-semibold">Weekly email</h1>
      <Suspense>
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ searchParams }: { searchParams: Search }) {
  const { t: token, done } = await searchParams;
  if (done === "1")
    return (
      <p className="text-sm">
        You are unsubscribed. You can turn the weekly email back on any time in Settings, under{" "}
        <Link href="/settings/account" className="font-medium underline underline-offset-4">
          Account
        </Link>
        .
      </p>
    );
  if (typeof token !== "string" || !token)
    return (
      <p className="text-sm">
        This link is missing its code. You can also turn the weekly email off in Settings, under{" "}
        <Link href="/settings/account" className="font-medium underline underline-offset-4">
          Account
        </Link>
        .
      </p>
    );
  return (
    <form action={unsubscribeDigest} className="space-y-4">
      <p className="text-sm">Stop the weekly email? You can turn it back on any time in Settings.</p>
      <input type="hidden" name="token" value={token} />
      <Button type="submit">Unsubscribe</Button>
    </form>
  );
}
