import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { GeminiKeyForm } from "@/shared/gemini/gemini-key-form";
import { JournalSwitch } from "@/features/chat/components/journal-switch";
import { geminiStatus } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";
import { CourseSiteSection } from "@/features/data/canvas/components/course-site-section";
import { SyllabusSection } from "@/features/courses/syllabus/components/syllabus-section";
import { TranscriptSection } from "@/features/data/transcript/components/transcript-section";
import { AuditSection } from "@/features/data/components/audit-section";
import { BackupCard, SyncHealth } from "@/features/data/components/data-health";
import { BoxGrid } from "@/features/insights/components/box-grid";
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
        {" · "}
        <Link href="#data" className={link}>
          Data checks and backups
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

      <Section
        id="data"
        title="4. Data checks and backups"
        hint="Is the data right and complete? Nothing here changes your data: each fix is made on the page it links to, which asks first."
      >
        <Suspense fallback={<Loading label="data checks" />}>
          <DataChecks />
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
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Gemini API key (free)</CardTitle>
          <CardDescription className="text-xs">
            Runs the Advisor chat, reads your syllabus and transcript PDFs and suggests study steps. Without it the chat
            and the upload forms below stay locked.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GeminiKeyForm source={gemini.source} model={gemini.model} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>What the Advisor can read</CardTitle>
          <CardDescription className="text-xs">
            The Advisor searches your syllabi, to-dos, dates, grades, past chats and the school library to answer you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <JournalSwitch initial={student.advisorUsesJournal} />
        </CardContent>
      </Card>
    </>
  );
}

async function DataChecks() {
  // The current semester (the picker isn't on Settings pages).
  return (
    <div className="space-y-4">
      <BoxGrid>
        <AuditSection semesterId={undefined} />
      </BoxGrid>
      <div className="grid gap-4 md:grid-cols-2">
        <SyncHealth semesterId={undefined} />
        <BackupCard />
      </div>
    </div>
  );
}
