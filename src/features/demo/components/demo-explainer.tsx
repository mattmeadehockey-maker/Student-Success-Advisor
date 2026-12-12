import Link from "next/link";
import { PageHeader } from "@/shared/app-shell/page-header";
import { platformGuide } from "@/features/data/canvas/platforms";
import { buttonVariants } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

interface Explainer {
  title: string;
  description: string;
  heading: string;
  points: string[];
  steps?: string[];
  sample?: boolean;
}

function explainerFor(path: string): Explainer | null {
  if (path.startsWith("/settings/canvas"))
    return {
      title: "School site",
      description: "Link your course site once and your due dates (and your scores) come in by themselves.",
      heading: "What you would do here",
      points: [
        "Pick your course site (Canvas, Moodle, Blackboard, Brightspace, or a Google, Outlook or Apple calendar).",
        "Paste the calendar link from it. That's it: courses and due dates appear, and the link refreshes by itself.",
        "The link covers this term only. Earlier terms and their final grades come from your transcript.",
        "No Canvas key? Upload a screenshot of your Canvas Grades page (or paste it) on a course's Assignments tab or in setup.",
      ],
      steps: platformGuide("canvas").steps,
    };
  if (path.startsWith("/settings/ai"))
    return {
      title: "AI key",
      description: "What powers the Advisor and the PDF reading.",
      heading: "How the AI works",
      points: [
        "Every account comes with included AI: the Advisor chat, and reading syllabi and transcripts, within a daily and weekly allowance.",
        "Want no limits? Add your own free Gemini key here. It takes about a minute and needs no card.",
        "Your key is stored encrypted and is used only for your account.",
      ],
    };
  if (path.startsWith("/settings/uploads"))
    return {
      title: "Uploads",
      description: "Syllabi for your courses and your latest transcript.",
      heading: "Why upload a syllabus",
      points: [
        "A syllabus gives the exact grading weights, drop-the-lowest rules and exam dates, so every number in the app is exact.",
        "Upload the PDF and it reads the rules for you. You check them before they count.",
        "A transcript fills in your earlier semesters and your cumulative GPA.",
      ],
      sample: true,
    };
  return null;
}

/** A read-only page for a demo viewer in place of a Settings page that needs a real account. */
export function DemoExplainer({ path }: { path: string }) {
  const e = explainerFor(path);
  if (!e) return null;
  return (
    <>
      <PageHeader title={e.title} description={e.description} />
      <div className="max-w-3xl space-y-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>{e.heading}</CardTitle>
            <CardDescription className="text-xs">This is the demo, so nothing here can be changed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <ul className="list-disc space-y-1.5 pl-5">
              {e.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {e.steps && (
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
                {e.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {e.sample && (
                <Link href="/demo/syllabus-sample" className={buttonVariants({ size: "sm" })}>
                  See how syllabus reading works
                </Link>
              )}
              <Link href="/signup" className={buttonVariants({ size: "sm", variant: "outline" })}>
                Create an account
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
