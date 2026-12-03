import Link from "next/link";

const APP_NAME = "Student Success Advisor";

/** Sign-in and sign-up sit outside the app shell: no menu, just the name and a form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link
        href="/login"
        className="mb-6 font-serif text-[26px] font-semibold tracking-[0.01em] [font-variant-caps:small-caps]"
      >
        {APP_NAME}
      </Link>
      <div className="w-full max-w-sm rounded-lg border bg-card p-6 shadow-sm">{children}</div>
    </div>
  );
}
