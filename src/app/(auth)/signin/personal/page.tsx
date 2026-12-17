import type { Metadata } from "next";
import Link from "next/link";
import { PersonalSigninForm } from "./form";

export const metadata: Metadata = { title: "Sign in with your personal email" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-semibold">Can&apos;t use your school sign-in?</h1>
      <p className="text-sm text-muted-foreground">
        If you added a personal email in Settings, we&apos;ll send a one-time sign-in link to it.
      </p>
      <PersonalSigninForm />
      <p className="text-sm">
        <Link href="/login" className="underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
