import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { listIdeas } from "@/shared/feedback/feedback";
import { FeedbackForm, VoteButton } from "@/features/feedback/components";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Feedback" };

export default function FeedbackPage() {
  return (
    <>
      <PageHeader title="Feedback & ideas" description="Tell the owner what to fix or build, and vote on ideas." />
      <Suspense fallback={<Loading label="feedback" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const student = await getCurrentStudent();
  const ideas = listIdeas(db, student.id);
  return (
    <div className="max-w-3xl space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Send a note</CardTitle>
          <CardDescription className="text-xs">
            The owner reads these without seeing your name. Don&apos;t include passwords or private details.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FeedbackForm />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Ideas ({ideas.length})</CardTitle>
          <CardDescription className="text-xs">
            Vote for what you&apos;d use. The most wanted come first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ideas.length === 0 ? (
            <p className="text-sm text-muted-foreground">No ideas yet. Be the first.</p>
          ) : (
            <ul className="divide-y">
              {ideas.map((i) => (
                <li key={i.id} className="flex items-start gap-3 py-2">
                  <VoteButton ideaId={i.id} votes={i.votes} mine={i.mine} />
                  <p className="min-w-0 text-sm break-words">
                    {i.message}
                    {i.done && (
                      <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-800">Done</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
