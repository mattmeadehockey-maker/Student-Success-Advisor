import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { VisitMark } from "@/shared/usage/visit-mark";

const APP_NAME = "Student Success Advisor";

/** Sign-in and sign-up sit outside the app shell: no menu, just the name and a form on a light-gray page. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted px-4 py-10">
      <VisitMark />
      <Link href="/welcome" className="mb-6 flex flex-col items-center gap-3 text-2xl font-bold">
        <span className="flex size-14 items-center justify-center rounded-xl bg-rail text-rail-foreground" aria-hidden>
          <GraduationCap className="size-8" />
        </span>
        {APP_NAME}
      </Link>
      <div className="w-full max-w-sm rounded-md border bg-card p-6 shadow-sm">{children}</div>
    </div>
  );
}
