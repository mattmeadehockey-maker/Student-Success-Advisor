import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { ClaudeKeyForm } from "@/shared/claude/claude-key-form";
import { claudeStatus } from "@/shared/claude/config";
import { GeminiKeyForm } from "@/shared/gemini/gemini-key-form";
import { geminiStatus } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";
import { CourseSiteSection } from "@/features/data/canvas/components/course-site-section";
import { SyllabusSection } from "@/features/courses/syllabus/components/syllabus-section";
import { TranscriptSection } from "@/features/data/transcript/components/transcript-section";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Links & API connectors" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ConnectionsPage({ searchParams }: { searchParams: SearchParams }) {
  const link = "underline underline-offset-4 hover:text-foreground";
  return (
    <SettingsScreen
      title="Links & API connectors"
      description="Connect your course site, add your free Gemini key, then upload your syllabi and transcript."
    >
      <p className="text-sm text-muted-foreground">
        Jump to:{" "}
        <Link href="#links" className={link}>
          Course site link
        </Link>
        {" · "}
        <Link href="#api" className={link}>
          API connectors
        </Link>
        {" · "}
        <Link href="#upload" className={link}>
          Upload syllabi and transcript
        </Link>
      </p>

      <Section
        id="links"
        title="1. Course site link"
        hint="Where your due dates (and, for Canvas, your scores) come from."
      >
        <Suspense fallback={<Loading label="your course site" />}>
          <CourseSiteSection />
        </Suspense>
      </Section>

      <Section
        id="api"
        title="2. API connectors"
        hint="Keys you paste once. Each is yours, stored encrypted, and used only for your own account."
      >
        <Suspense fallback={<Loading label="your keys" />}>
          <ApiKeys />
        </Suspense>
      </Section>

      <Section
        id="upload"
        title="3. Upload syllabi and transcript"
        hint="This is the only place to upload them. Gemini reads each PDF using your key above, and you review everything before it's saved."
      >
        <Suspense fallback={<Loading label="uploads" />}>
          <SyllabusSection searchParams={searchParams} />
          <TranscriptSection searchParams={searchParams} />
        </Suspense>
      </Section>
    </SettingsScreen>
  );
}

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 space-y-3 pt-2">
      <div>
        <h2 id={`${id}-title`} className="font-heading text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

async function ApiKeys() {
  const student = await getCurrentStudent();
  const gemini = geminiStatus(student.id);
  const claude = claudeStatus(student.id);
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Gemini API key (free)</CardTitle>
          <CardDescription className="text-xs">
            Needed to read a syllabus or transcript PDF. Without it the upload forms below stay locked.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GeminiKeyForm source={gemini.source} model={gemini.model} />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Claude API key (optional)</CardTitle>
          <CardDescription className="text-xs">
            Only for rewording your plan and suggesting study steps. Not used to read PDFs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClaudeKeyForm source={claude.source} model={claude.model} />
        </CardContent>
      </Card>
    </>
  );
}
