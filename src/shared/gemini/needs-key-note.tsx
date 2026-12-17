import Link from "next/link";
import { geminiStatus } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";

/**
 * The one note shown under a locked upload form: no AI is set up for this account. A student covered by an institution is
 * told what their institution is doing (they never add a key of their own); anyone else is pointed at Settings.
 */
export async function NeedsKeyNote({ children }: { children?: React.ReactNode }) {
  const blocked = geminiStatus((await getCurrentStudent()).id).blocked;
  if (blocked) return <p className="mt-2 text-xs text-muted-foreground">{blocked}</p>;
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
