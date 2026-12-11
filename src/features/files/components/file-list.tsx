import { FileText } from "lucide-react";
import { FILE_KIND_LABELS } from "@/features/files/classify";
import type { FileItem } from "@/features/files/list";
import { InfoTitle } from "@/shared/components/info-button";
import { FileRowActions } from "./file-row-actions";

const STATUS: Record<string, string> = {
  extracting: "Reading…",
  ready: "Ready to check",
  failed: "Couldn't read it",
  confirmed: "Saved",
  applied: "Applied",
};

function Row({
  name,
  kind,
  status,
  href,
  children,
}: {
  name: string;
  kind: string;
  status: string;
  href?: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="rounded-xl border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 basis-48 truncate font-medium">{name}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{kind}</span>
        <span className="text-xs text-muted-foreground">{status}</span>
        {href && (
          <a
            href={href}
            target={href.endsWith("/pdf") ? "_blank" : undefined}
            rel="noreferrer"
            className="text-xs font-medium text-primary underline-offset-2 hover:underline"
          >
            Open
          </a>
        )}
      </div>
      {children}
    </li>
  );
}

/** Everything the student has dropped, newest first: syllabi and transcripts open their own check; other documents have controls here. */
export function FileList({ items, hosted }: { items: FileItem[]; hosted: boolean }) {
  return (
    <section aria-label="Your files" className="space-y-2">
      <InfoTitle
        className="label-caps"
        label="About your files"
        note="Syllabi and transcripts are read and checked before anything is saved. Other documents are kept private: only your Advisor searches them. If you leave 'May help other students' on, the site's admin may add a useful one to the shared school library."
      >
        Your files
      </InfoTitle>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          Nothing here yet. Drop a PDF above and it shows up in this list.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((it) =>
            it.type === "syllabus" ? (
              <Row
                key={`s-${it.id}`}
                name={it.name}
                kind={it.course ? `Syllabus · ${it.course}` : "Syllabus"}
                status={it.status === "failed" && it.error ? it.error : (STATUS[it.status] ?? it.status)}
                href={`/syllabus/${it.id}`}
              />
            ) : it.type === "transcript" ? (
              <Row
                key={`t-${it.id}`}
                name={it.name}
                kind="Transcript"
                status={it.status === "failed" && it.error ? it.error : (STATUS[it.status] ?? it.status)}
                href={`/transcript/${it.id}`}
              />
            ) : (
              <Row
                key={`f-${it.id}`}
                name={it.name}
                kind={FILE_KIND_LABELS[it.file.kind]}
                status={
                  it.file.status === "ready"
                    ? "Your Advisor can use it"
                    : it.file.status === "needs_ocr"
                      ? "Scanned: not readable yet"
                      : (it.file.error ?? "Couldn't read it")
                }
                href={`/files/${it.id}/pdf`}
              >
                <FileRowActions
                  id={it.id}
                  kind={it.file.kind}
                  status={it.file.status}
                  shareable={it.file.shareable}
                  hosted={hosted}
                />
              </Row>
            ),
          )}
        </ul>
      )}
    </section>
  );
}
