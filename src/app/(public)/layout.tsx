import { Suspense } from "react";
import { RedirectIfSignedIn } from "../(auth)/redirect-if-signed-in";
import { VisitMark } from "@/shared/usage/visit-mark";

/** Public pages (landing, Babson version) sit outside the app shell. Someone already signed in goes to the app. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <VisitMark />
      {children}
    </div>
  );
}
