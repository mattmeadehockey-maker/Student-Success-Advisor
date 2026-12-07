import Link from "next/link";

/** The one note shown under a locked upload form: reading a PDF needs the student's free Gemini key. */
export function NeedsKeyNote({ children }: { children?: React.ReactNode }) {
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Reading a PDF needs a free Gemini API key.{" "}
      <Link href="#api" className="font-medium underline underline-offset-4">
        Add one under API connectors above
      </Link>
      {children ?? "."}
    </p>
  );
}
