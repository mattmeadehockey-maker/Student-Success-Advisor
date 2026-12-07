import { Loader2, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb } from "@/shared/app-shell/breadcrumb";
import { Loading } from "@/shared/app-shell/no-data";
import { TranscriptReview } from "@/features/data/transcript/components/review";
import { ManualRetryButtons } from "@/features/data/transcript/components/retry-buttons";
import { getTranscriptReview } from "@/features/data/data/transcript";

export const metadata: Metadata = { title: "Review transcript" };

export default function ReviewTranscriptPage({ params }: PageProps<"/transcript/[id]">) {
  return (
    <>
      <Breadcrumb
        trail={[
          { label: "Settings", href: "/settings" },
          { label: "Links & API connectors", href: "/settings/connections#upload" },
          { label: "Review" },
        ]}
      />
      <Suspense fallback={<Loading label="transcript" />}>
        <ReviewContent params={params} />
      </Suspense>
    </>
  );
}

async function ReviewContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getTranscriptReview(id);
  if (!r) notFound();

  const header = (
    <header className="mb-3">
      <h1 className="text-xl font-semibold tracking-tight">Review transcript</h1>
      <p className="text-sm text-muted-foreground">{r.fileName}</p>
    </header>
  );

  if (r.status === "applied")
    return (
      <>
        {header}
        <p className="text-sm">
          This transcript was imported.{" "}
          <Link href="/transcript" className="font-medium underline underline-offset-4">
            See your history
          </Link>
        </p>
      </>
    );

  if (r.status === "ready" && r.draft)
    return (
      <>
        {header}
        <TranscriptReview importId={r.id} initialDraft={r.draft} scaleRows={r.scaleRows} />
      </>
    );

  const extracting = r.status === "extracting";
  return (
    <>
      {header}
      <div className="space-y-4 rounded-lg border p-5">
        <p className="flex items-start gap-2 text-sm">
          {extracting ? (
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          )}
          {extracting
            ? "This transcript is still being read, or reading was interrupted. Refresh in a moment, or upload it again."
            : (r.error ?? "What Gemini read couldn't be loaded. Upload it again, or enter it by hand.")}
        </p>
        <ManualRetryButtons importId={r.id} />
      </div>
    </>
  );
}
