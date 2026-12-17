import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireOwner } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { listRatedAnswers } from "@/features/chat/data/messages";
import { countBySource } from "@/shared/health/log";
import { inbox, pulseSummary } from "@/shared/feedback/feedback";
import { DoneButton } from "@/features/admin/admin-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminFeedbackPage() {
  return (
    <Suspense fallback={<Loading label="feedback" />}>
      <Feedback />
    </Suspense>
  );
}

const KIND = { feedback: "Feedback", idea: "Idea", leaving: "Why they left" } as const;

async function Feedback() {
  await requireOwner();
  const items = inbox(db);
  const pulse = pulseSummary(db);
  const rated = listRatedAnswers(db);
  const unbacked7 = countBySource(db, "advisor-unbacked", 7);
  const unbacked30 = countBySource(db, "advisor-unbacked", 30);
  const toolsFailed7 = countBySource(db, "advisor-tools-fail", 7);
  const ups = rated.filter((r) => r.rating === "up").length;
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>How well the site works for them</CardTitle>
          <CardDescription className="text-xs">
            The 1 to 5 question students are asked every so often (last 90 days).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pulse.total === 0 ? (
            <p className="text-sm text-muted-foreground">No answers yet.</p>
          ) : (
            <p className="text-sm">
              <span className="text-2xl font-semibold tabular-nums">{pulse.average?.toFixed(1)}</span> out of 5, from{" "}
              {pulse.total} {pulse.total === 1 ? "answer" : "answers"} (1s to 5s: {pulse.spread.join(", ")}).
            </p>
          )}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Advisor answers students rated ({rated.length})</CardTitle>
          <CardDescription className="text-xs">
            Thumbs on each answer, newest first, with the question it replied to. No names.
            {rated.length > 0 && ` ${ups} up, ${rated.length - ups} down.`} Answers that got a “double-check this
            number” mark (a number not found in the student’s data): {unbacked7} in the last 7 days, {unbacked30} in 30.
            Answers written without exact grade calculations because that step failed: {toolsFailed7} in the last 7
            days. Only the counts are kept.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rated.length === 0 ? (
            <p className="text-sm text-muted-foreground">No ratings yet.</p>
          ) : (
            <ul className="divide-y">
              {rated.map((r) => (
                <li key={r.id} className="space-y-1 py-2 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {r.rating === "up" ? "Thumbs up" : "Thumbs down"}
                    {r.reason && ` · ${r.reason}`} · {r.ratedAt.toLocaleDateString("en-US")}
                  </p>
                  {r.question && <p className="font-medium break-words">{r.question}</p>}
                  <p className="line-clamp-4 break-words whitespace-pre-wrap text-muted-foreground">{r.answer}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Notes ({items.length})</CardTitle>
          <CardDescription className="text-xs">No names. Ideas show their votes.</CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="divide-y">
              {items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      {KIND[i.kind]}
                      {i.kind === "idea" && ` · ${i.votes} ${i.votes === 1 ? "vote" : "votes"}`} ·{" "}
                      {i.at.toLocaleDateString("en-US")}
                    </p>
                    <p className={`break-words ${i.done ? "text-muted-foreground line-through" : ""}`}>{i.message}</p>
                  </div>
                  <DoneButton id={i.id} done={i.done} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
