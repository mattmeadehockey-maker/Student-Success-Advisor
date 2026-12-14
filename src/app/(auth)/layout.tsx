import Link from "next/link";
import { Wordmark } from "@/shared/brand/logo";
import { VisitMark } from "@/shared/usage/visit-mark";

/** Sign-in and sign-up sit outside the app shell: no menu, just the name and a form on a light-gray page. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-muted px-4 py-10">
      <VisitMark />
      <Link href="/welcome" aria-label="Student Success Advisor" className="mb-8 block">
        <Wordmark className="text-3xl sm:text-4xl" />
      </Link>
      <div className="w-full max-w-sm rounded-md border bg-card p-6 shadow-sm">{children}</div>
    </main>
  );
}
