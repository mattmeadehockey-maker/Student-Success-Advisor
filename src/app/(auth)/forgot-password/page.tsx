import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/shared/auth/email-forms";
import { RedirectIfSignedIn } from "../redirect-if-signed-in";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="mb-2 font-heading text-xl font-semibold">Forgot your password?</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Enter the email you signed up with and we&apos;ll send a link to choose a new one. The email also reminds you of
        your username.
      </p>
      <ForgotPasswordForm />
    </>
  );
}
