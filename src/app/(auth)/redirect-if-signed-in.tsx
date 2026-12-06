import { redirect } from "next/navigation";
import { currentSession } from "@/shared/auth/session";

/** Someone already signed in has no use for these pages. Reads cookies, so render it inside <Suspense>. */
export async function RedirectIfSignedIn() {
  if (await currentSession()) redirect("/courses");
  return null;
}
