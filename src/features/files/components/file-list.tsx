import { AlertCircle, Check, ChevronRight, Loader2 } from "lucide-react";
import { FILE_KIND_LABELS, type GuessedKind } from "@/features/files/classify";
import type { FileItem } from "@/features/files/list";
import { InfoTitle } from "@/shared/components/info-button";
import { cn } from "@/shared/lib/utils";
import { RemoveReportButton } from "@/features/data/degree/components/remove-report-button";
import { FileRowActions } from "./file-row-actions";
import { KindIcon } from "./kind-icon";
import { SyllabusCourseSelect } from "./syllabus-course-select";

type Tone = "good" | "wait" | "bad" | "busy";

function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const Icon = tone === "busy" ? Loader2 : tone === "bad" ? AlertCircle : tone === "good" ? Check : null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1",
        tone === "good" && "text-emerald-700 dark:text-emerald-400",
        tone === "wait" && "text-amber-700 dark:text-amber-300",
        tone === "bad" && "text-destructive",
        tone === "busy" && "text-muted-foreground",
      )}
    >
      {Icon ? (
        <Icon className={cn("size-3.5", tone === "busy" && "animate-spin")} aria-hidden />
      ) : (
        <span className="size-1.5 rounded-full bg-current" aria-hidden />
      )}
      {children}
    </span>
  );
}

function Row({
  name,
  kind,
  label,
  date,
  status,
  href,
  action,
  children,
}: {
  name: string;
  kind: GuessedKind;
  label: string;
  date: string;
  status: React.ReactNode;
  href: string;
  action: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="rounded-xl border bg-card p-3 text-sm shadow-xs transition-colors hover:border-primary/25">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <KindIcon kind={kind} />
        <div className="min-w-0 flex-1 basis-52">
          <p className="truncate font-medium" title={name}>
            {name}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>{label}</span>
            <span aria-hidden>·</span>
            <span>{date}</span>
            <span aria-hidden className="max-sm:hidden">
              ·
            </span>
            <span className="max-sm:basis-full">{status}</span>
          </p>
        </div>
        <a
          href={href}
          target={href.endsWith("/pdf") ? "_blank" : undefined}
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
        >
          {action}
          <ChevronRight className="size-3.5" aria-hidden />
        </a>
        {children}
      </div>
    </li>
  );
}

function reviewStatus(status: string, error: string | null): { tone: Tone; text: string; action: string } {
  if (status === "extracting") return { tone: "busy", text: "Reading…", action: "Open" };
  if (status === "failed") return { tone: "bad", text: error ?? "Couldn't read it", action: "Try again" };
  if (status === "ready") return { tone: "wait", text: "Check it, then save", action: "Review" };
  return { tone: "good", text: status === "applied" ? "Applied" : "Saved", action: "Open" };
}

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="label-caps">
        {title} <span className="font-normal text-muted-foreground">({count})</span>
      </h3>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

function Empty() {
  const tiles: [GuessedKind, string, string][] = [
    ["syllabus", "Syllabi", "Exact weights, drop rules and exam dates."],
    ["transcript", "Your transcript", "Earlier semesters and your cumulative GPA."],
    ["handbook", "Policies and handbooks", "Your Advisor quotes them when you ask."],
  ];
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {tiles.map(([kind, title, body]) => (
        <div key={title} className="flex gap-3 rounded-xl border border-dashed p-3 text-sm">
          <KindIcon kind={kind} />
          <div>
            <p className="font-medium">{title}</p>
            <p className="text-xs text-muted-foreground">{body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Everything the student has dropped, grouped by what it is; syllabi and transcripts open their own check. */
export function FileList({
  items,
  hosted,
  timeZone,
  courses,
}: {
  items: FileItem[];
  hosted: boolean;
  timeZone: string;
  courses: { id: string; code: string }[];
}) {
  const day = (at: number) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(new Date(at));
  const syllabi = items.filter((i) => i.type === "syllabus");
  const transcripts = items.filter((i) => i.type === "transcript");
  const reports = items.filter((i) => i.type === "progress");
  const docs = items.filter((i) => i.type === "file");
  return (
    <section aria-label="Your files" className="space-y-4">
      <InfoTitle
        className="label-caps"
        label="About your files"
        note="Syllabi and transcripts are read and checked before anything is saved. Other documents are kept private: only your Advisor searches them. If 'May help other students' stays on, the site's admin may add a useful one to the shared school library."
      >
        Your files
      </InfoTitle>
      {items.length === 0 && <Empty />}
      {docs.length > 0 && (
        <Group title="School documents" count={docs.length}>
          {docs.map((it) => {
            if (it.type !== "file") return null;
            const f = it.file;
            const status =
              f.status === "ready" ? (
                <Status tone="good">Your Advisor can use it</Status>
              ) : f.status === "needs_ocr" ? (
                <Status tone="wait">Scanned: not readable yet</Status>
              ) : (
                <Status tone="bad">{f.error ?? "Couldn't read it"}</Status>
              );
            return (
              <Row
                key={`f-${it.id}`}
                name={it.name}
                kind={f.kind}
                label={FILE_KIND_LABELS[f.kind]}
                date={day(it.at)}
                status={status}
                href={`/files/${it.id}/pdf`}
                action="Open"
              >
                <FileRowActions id={it.id} kind={f.kind} status={f.status} shareable={f.shareable} hosted={hosted} />
              </Row>
            );
          })}
        </Group>
      )}
      {syllabi.length > 0 && (
        <Group title="Syllabi" count={syllabi.length}>
          {syllabi.map((it) => {
            if (it.type !== "syllabus") return null;
            const s = reviewStatus(it.status, it.error);
            return (
              <Row
                key={`s-${it.id}`}
                name={it.name}
                kind="syllabus"
                label={it.course ? `Syllabus · ${it.course}` : "Syllabus"}
                date={day(it.at)}
                status={<Status tone={s.tone}>{s.text}</Status>}
                href={`/syllabus/${it.id}`}
                action={s.action}
              >
                {it.status === "ready" && (
                  <SyllabusCourseSelect docId={it.id} courseId={it.courseId} courses={courses} />
                )}
              </Row>
            );
          })}
        </Group>
      )}
      {transcripts.length > 0 && (
        <Group title="Transcripts" count={transcripts.length}>
          {transcripts.map((it) => {
            if (it.type !== "transcript") return null;
            const s = reviewStatus(it.status, it.error);
            return (
              <Row
                key={`t-${it.id}`}
                name={it.name}
                kind="transcript"
                label="Transcript"
                date={day(it.at)}
                status={<Status tone={s.tone}>{s.text}</Status>}
                href={`/transcript/${it.id}`}
                action={s.action}
              />
            );
          })}
        </Group>
      )}
      {reports.length > 0 && (
        <Group title="Degree progress" count={reports.length}>
          {reports.map((it, i) => {
            if (it.type !== "progress") return null;
            const status =
              it.status === "extracting" ? (
                <Status tone="busy">Reading…</Status>
              ) : it.status === "failed" ? (
                <Status tone="bad">{it.error ?? "Couldn't read it"}</Status>
              ) : (
                <Status tone="good">
                  {i === reports.findIndex((r) => r.status === "ready") ? "Current" : "Older"}
                </Status>
              );
            return (
              <Row
                key={`p-${it.id}`}
                name={it.name}
                kind="progress"
                label="Degree progress report"
                date={day(it.at)}
                status={status}
                href="/gradebook?tab=degree"
                action="Open"
              >
                <RemoveReportButton id={it.id} name={it.name} />
              </Row>
            );
          })}
        </Group>
      )}
    </section>
  );
}
