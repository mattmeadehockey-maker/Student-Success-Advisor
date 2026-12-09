import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { GeminiKeyForm } from "@/shared/gemini/gemini-key-form";
import { geminiStatus } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "AI key" };

export default function AiKeyPage() {
  return (
    <SettingsScreen
      title="AI key"
      description="Your own free Gemini key powers the Advisor and reads the PDFs you upload. It's stored encrypted and used only for your account."
    >
      <Suspense fallback={<Loading label="your key" />}>
        <KeyCard />
      </Suspense>
    </SettingsScreen>
  );
}

async function KeyCard() {
  const student = await getCurrentStudent();
  const gemini = geminiStatus(student.id);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Gemini key</CardTitle>
        <CardDescription className="text-xs">
          Until you add one, the Advisor and the syllabus and transcript uploads stay locked. Getting a key is free and
          takes about a minute.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GeminiKeyForm source={gemini.source} model={gemini.model} />
      </CardContent>
    </Card>
  );
}
