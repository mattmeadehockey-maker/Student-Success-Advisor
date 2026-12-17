import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { GeminiKeyForm } from "@/shared/gemini/gemini-key-form";
import { geminiStatus } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";
import { buttonVariants } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { GoogleDataNote } from "@/shared/gemini/google-data-note";

export const metadata: Metadata = { title: "Your own AI key" };

export default function AiKeyPage() {
  return (
    <SettingsScreen
      title="Your own AI key"
      description="The Advisor and syllabus reading run on Google's Gemini AI. Your account includes some each day; your own free Google key removes the limits."
    >
      <Suspense fallback={<Loading label="your key" />}>
        <KeyCard />
      </Suspense>
    </SettingsScreen>
  );
}

const AI_STUDIO_URL = "https://aistudio.google.com/apikey";

/** A three-step guide ending in the key box: open AI Studio, make a key, paste it and test it. */
async function KeyCard() {
  const student = await getCurrentStudent();
  const gemini = geminiStatus(student.id);
  // Covered by an institution: its key is the only one used, so there is nothing to add here (restructure plan 7.14).
  if (gemini.source === "school" || gemini.blocked)
    return (
      <Card size="sm">
        <CardContent className="text-sm text-muted-foreground">
          {gemini.blocked ?? "Your institution provides the Advisor, so you don't need a key of your own."}
        </CardContent>
      </Card>
    );
  const hosted = gemini.source === "hosted";
  const hasKey = gemini.source === "settings" || gemini.source === "env";
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            {hasKey ? "Your Gemini key" : hosted ? "Want no limits? Add your own key" : "Get your free Gemini key"}
          </CardTitle>
          <CardDescription className="text-xs">
            {hasKey
              ? "Use the test button to check that it still works, or paste a new key to replace it."
              : hosted
                ? "The Advisor and the uploads already work with the AI included with your account: 20 messages a day and 5 syllabus or transcript readings a week. A free key of your own removes those limits."
                : "Until you add one, the Advisor and the syllabus and transcript uploads stay locked. It's free, needs no card, and takes about a minute."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-5 text-sm">
            <Step n={1} title="Open Google AI Studio">
              <p className="text-muted-foreground">
                Sign in with a Google account. A personal one is safest; some school accounts have this switched off.
              </p>
              <a
                href={AI_STUDIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Open AI Studio <ExternalLink aria-hidden />
              </a>
            </Step>
            <Step n={2} title="Create a key and copy it">
              <p className="text-muted-foreground">
                Choose <b className="font-medium text-foreground">Create API key</b>. If it asks for a project, pick or
                create one. Then use the copy button next to the new key.
              </p>
            </Step>
            <Step n={3} title="Paste it here and test it">
              <GeminiKeyForm source={hosted ? "none" : gemini.source} model={gemini.model} />
            </Step>
          </ol>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>What the key is used for</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <p>
            Google sees what you ask the Advisor, the grade details it needs to answer, and any syllabus or transcript
            PDF you upload. Nobody else uses your key, and it is never shown again once saved.
          </p>
          <p>
            <GoogleDataNote /> Skip the upload if you wouldn&apos;t want that.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
        aria-hidden
      >
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="font-medium">
          <span className="sr-only">Step {n}: </span>
          {title}
        </h3>
        {children}
      </div>
    </li>
  );
}
