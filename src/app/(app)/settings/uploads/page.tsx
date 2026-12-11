import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { SyllabusSection } from "@/features/courses/syllabus/components/syllabus-section";
import { TranscriptSection } from "@/features/data/transcript/components/transcript-section";

export const metadata: Metadata = { title: "Syllabi and transcript" };

export default function UploadsPage({ searchParams }: PageProps<"/settings/uploads">) {
  return (
    <SettingsScreen
      title="Syllabi and transcript"
      description="Add a syllabus for each course and your latest transcript. We read each PDF for you, and you check everything before it's saved."
    >
      <p className="rounded-xl border bg-accent/50 p-3 text-sm">
        Have several files, or a handbook or school policies too?{" "}
        <Link href="/files" className="font-medium text-primary underline-offset-2 hover:underline">
          Drop them all on the Files page
        </Link>
        .
      </p>
      <Suspense fallback={<Loading label="uploads" />}>
        <div id="upload" className="scroll-mt-20 space-y-4">
          <SyllabusSection searchParams={searchParams} />
          <TranscriptSection searchParams={searchParams} />
        </div>
      </Suspense>
    </SettingsScreen>
  );
}
