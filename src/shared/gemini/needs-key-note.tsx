import Link from "next/link";

/** The one note shown under a locked upload form: no AI is set up for this account (no site key, no own key). */
export function NeedsKeyNote({ children }: { children?: React.ReactNode }) {
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Reading a PDF needs AI, which isn&apos;t switched on for your account yet.{" "}
      <Link href="/settings/ai" className="font-medium underline underline-offset-4">
        Add a free Google key in Settings → Advanced (about a minute)
      </Link>
      {children ?? "."}
    </p>
  );
}
