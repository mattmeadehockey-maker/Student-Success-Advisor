import type { Metadata } from "next";
import { Suspense } from "react";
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
      <form action="/sso/start" method="get" className="mt-6 space-y-2 border-t pt-4">
        <label htmlFor="sso-email" className="text-sm font-medium">
          Sign in with your school
        </label>
        <div className="flex gap-2">
          <input
            id="sso-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@school.edu"
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          />
          <button type="submit" className="h-9 shrink-0 rounded-md border px-3 text-sm font-medium hover:bg-muted">
            Continue
          </button>
        </div>
      </form>
    </>
  );
}
