"use client";

import { Loader2, Pencil, Plus } from "lucide-react";
import {
  startTransition,
  useEffect,
  useRef,
  useState,
  useTransition,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Button } from "@/shared/ui/button";
import { hoverControl, SemesterHeadingRow } from "./semester-heading";
import { Input } from "@/shared/ui/input";
import { createSemester, renameSemester, setSemesterOrder } from "@/shared/semesters/actions";
import { SEMESTER_NAME_MAX } from "@/shared/semesters/limits";
import { cn } from "@/shared/lib/utils";

export interface SemesterItem {
  id: string;
  name: string;
  /** The quiet numbers on the heading: course count, credits and GPA. */
  meta: ReactNode;
  /** The course previews (rendered on the server). */
  content: ReactNode;
  /** The syllabus upload for this semester. */
  upload: ReactNode;
}

/**
 * The Gradebook Courses tab's semesters: each drops down to show its courses and a syllabus upload. Click a name
 * to rename it; drag a row by its handle (or focus the handle and press the up and down arrow keys) to
 * reorder. The order is saved as soon as it changes.
 */
export function SemesterList({ items }: { items: SemesterItem[] }) {
  const [order, setOrder] = useState(() => items.map((i) => i.id));
  const [open, setOpen] = useState<Set<string>>(() => new Set(items.slice(0, 1).map((i) => i.id)));
  const [dragId, setDragId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(order);

  // The server list is the truth: follow it when semesters are added or when a save settles.
  const serverOrder = items.map((i) => i.id).join(",");
  const [seen, setSeen] = useState(serverOrder);
  const [known, setKnown] = useState(() => new Set(items.map((i) => i.id)));
  if (seen !== serverOrder) {
    setSeen(serverOrder);
    const added = items.filter((i) => !known.has(i.id)).map((i) => i.id);
    if (added.length > 0) {
      setKnown(new Set(items.map((i) => i.id)));
      setOpen((prev) => new Set([...prev, ...added]));
    }
    setOrder(items.map((i) => i.id));
    setSaved(items.map((i) => i.id));
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  const shown = order.map((id) => byId.get(id)).filter((i): i is SemesterItem => !!i);

  const save = (next: string[]) => {
    if (next.join(",") === saved.join(",")) return;
    setMessage(null);
    startTransition(async () => {
      const result = await setSemesterOrder(next);
      if (result.ok) setSaved(next);
      else {
        setMessage(result.message);
        setOrder(saved);
      }
    });
  };

  const move = (id: string, to: number) => {
    setOrder((prev) => {
      const from = prev.indexOf(id);
      if (from < 0 || to < 0 || to >= prev.length || from === to) return prev;
      const next = prev.slice();
      next.splice(from, 1);
      next.splice(to, 0, id);
      return next;
    });
  };

  const onHandleKey = (e: KeyboardEvent, id: string) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const from = order.indexOf(id);
    const to = e.key === "ArrowUp" ? from - 1 : from + 1;
    if (to < 0 || to >= order.length) return;
    const next = order.slice();
    next.splice(from, 1);
    next.splice(to, 0, id);
    setOrder(next);
    save(next);
  };

  const onDragStart = (e: DragEvent<HTMLElement>, id: string) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
    // Collapse the bodies a moment later (changing the page inside dragstart can cancel the drag), so
    // every row is the same height while it moves.
    setTimeout(() => setDragId(id), 0);
  };

  const onDragOverRow = (e: DragEvent<HTMLElement>, id: string) => {
    if (!dragId) return;
    e.preventDefault();
    if (id !== dragId) move(dragId, order.indexOf(id));
  };

  const endDrag = () => {
    setDragId(null);
    save(order);
  };

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="space-y-3">
      <AddSemester />
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      {shown.length === 0 && (
        <div className="ui-empty-page">
          <p className="font-medium">No semesters yet.</p>
          <p className="mt-1 text-muted-foreground">
            Add one above (for example &ldquo;Fall 2027&rdquo;), then upload a syllabus inside it.
          </p>
        </div>
      )}
      <ul className="space-y-5" aria-label="Semesters">
        {shown.map((item, index) => {
          const isOpen = open.has(item.id) && dragId === null;
          return (
            <li
              key={item.id}
              onDragOver={(e) => onDragOverRow(e, item.id)}
              onDrop={(e) => e.preventDefault()}
              className={cn("rounded-lg transition-colors", dragId === item.id && "bg-primary/5 opacity-70")}
            >
              <SemesterHeader
                item={item}
                index={index}
                total={shown.length}
                isOpen={isOpen}
                onToggle={() => toggle(item.id)}
                onDragStart={(e) => onDragStart(e, item.id)}
                onDragEnd={endDrag}
                onHandleKey={(e) => onHandleKey(e, item.id)}
              />
              {isOpen && (
                <div className="mt-1.5 space-y-3">
                  {item.content}
                  {item.upload}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SemesterHeader({
  item,
  index,
  total,
  isOpen,
  onToggle,
  onDragStart,
  onDragEnd,
  onHandleKey,
}: {
  item: SemesterItem;
  index: number;
  total: number;
  isOpen: boolean;
  onToggle: () => void;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onHandleKey: (e: KeyboardEvent) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const start = () => {
    setDraft(item.name);
    setError(null);
    setEditing(true);
  };

  const commit = () => {
    const name = draft.replace(/\s+/g, " ").trim();
    if (name === item.name) {
      setEditing(false);
      return;
    }
    setBusy(true);
    startTransition(async () => {
      const result = await renameSemester(item.id, name);
      setBusy(false);
      if (result.ok) setEditing(false);
      else {
        setError(result.message);
        inputRef.current?.focus();
      }
    });
  };

  return (
    <SemesterHeadingRow
      name={item.name}
      isOpen={isOpen}
      onToggle={onToggle}
      draggable={!editing}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      grip={{
        label: `Reorder ${item.name}: drag, or use the up and down arrow keys (position ${index + 1} of ${total})`,
        onKeyDown: onHandleKey,
      }}
      meta={item.meta}
      title={
        editing ? (
          <form
            className="flex min-w-0 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              commit();
            }}
          >
            <Input
              ref={inputRef}
              value={draft}
              maxLength={SEMESTER_NAME_MAX}
              aria-label="Semester name"
              aria-invalid={error ? true : undefined}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => !busy && commit()}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setEditing(false);
                }
              }}
              className="h-8 w-48 rounded-full px-3"
            />
            {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
            {error && (
              <span role="alert" className="text-xs font-normal text-destructive">
                {error}
              </span>
            )}
          </form>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            className="max-w-full truncate rounded-sm text-left hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            {item.name}
          </button>
        )
      }
      actions={
        !editing && (
          <button
            type="button"
            onClick={start}
            aria-label={`Rename ${item.name}`}
            title="Rename"
            className={cn(
              hoverControl,
              "shrink-0 rounded-full p-1 text-muted-foreground/70 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
            )}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )
      }
    />
  );
}

function AddSemester() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startAdd] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.set("name", name);
    setError(null);
    startAdd(async () => {
      const result = await createSemester(null, fd);
      if (result.ok) {
        setName("");
        setOpen(false);
      } else setError(result.message);
    });
  };

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Plus className="size-4" aria-hidden /> Add semester
      </button>
    );

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        maxLength={SEMESTER_NAME_MAX}
        placeholder="New semester, e.g. Fall 2027"
        aria-label="New semester name"
        aria-invalid={error ? true : undefined}
        className="h-8 w-64 rounded-full px-3"
        disabled={pending}
      />
      <Button type="submit" size="sm" variant="outline" className="rounded-full" disabled={pending || !name.trim()}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
        Add
      </Button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Cancel
      </button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </form>
  );
}
