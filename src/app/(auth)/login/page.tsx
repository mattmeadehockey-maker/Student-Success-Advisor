import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SchoolSignInBox } from "@/shared/auth/school-sign-in";
import { SignInForm } from "@/shared/auth/auth-forms";
import { RedirectIfSignedIn } from "../redirect-if-signed-in";

export const metadata: Metadata = { title: "Sign in" };

async function SsoNotice({ searchParams }: { searchParams: Promise<{ sso?: string }> }) {
  const { sso } = await searchParams;
  if (!sso) return null;
  return (
    <p role="alert" className="mb-3 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive">
      {sso.slice(0, 200)}
    </p>
  );
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ sso?: string }> }) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="mb-4 font-heading text-xl font-semibold">Sign in</h1>
      <Suspense fallback={null}>
        <SsoNotice searchParams={searchParams} />
      </Suspense>
      <SignInForm />
      <SchoolSignInBox />
      <p className="mt-3 text-center text-sm text-muted-foreground">
        <Link href="/signin/personal" className="underline underline-offset-4">
          Can&apos;t use your school sign-in?
        </Link>
      </p>
    </>
  );
}
