/** "Sign in with your school": the email's domain picks the school, then Microsoft takes over. */
export function SchoolSignInBox({
  label = "Sign in with your school",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <form action="/sso/start" method="get" className={compact ? "space-y-2" : "mt-6 space-y-2 border-t pt-4"}>
      <label htmlFor="sso-email" className="text-sm font-medium">
        {label}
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
  );
}
