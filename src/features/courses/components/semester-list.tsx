"use client";

import { ChevronRight, GripVertical, Loader2, Plus } from "lucide-react";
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
import { Input } from "@/shared/ui/input";
import { createSemester, renameSemester, setSemesterOrder } from "@/shared/semesters/actions";
import { SEMESTER_NAME_MAX } from "@/shared/semesters/limits";
import { cn } from "@/shared/lib/utils";

export interface SemesterItem {
  id: string;
  name: string;
  courseCount: number;
  /** The course previews (rendered on the server). */
  content: ReactNode;
  /** The syllabus upload for this semester. */
  upload: ReactNode;
}

/**
 * The Courses page's semesters: each drops down to show its courses and a syllabus upload. Click a name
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
        <div className="rounded-lg border p-6 text-sm">
          <p className="font-medium">No semesters yet.</p>
          <p className="mt-1 text-muted-foreground">
            Add one above (for example &ldquo;Fall 2027&rdquo;), then upload a syllabus inside it.
          </p>
        </div>
      )}
      <ul className="space-y-2" aria-label="Semesters">
        {shown.map((item, index) => {
          const isOpen = open.has(item.id) && dragId === null;
          return (
            <li
              key={item.id}
              onDragOver={(e) => onDragOverRow(e, item.id)}
              onDrop={(e) => e.preventDefault()}
              className={cn(
                "overflow-hidden rounded-md border",
                dragId === item.id && "border-primary bg-primary/5 opacity-70",
              )}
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
                <div className="space-y-3 border-t px-3 py-3">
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
    <div
      className="flex items-center gap-1.5 bg-muted px-2 py-1.5"
      draggable={!editing}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <button
        type="button"
        aria-label={`Reorder ${item.name}: drag, or use the up and down arrow keys (position ${index + 1} of ${total})`}
        title="Drag to reorder"
        onKeyDown={onHandleKey}
        className="shrink-0 cursor-grab rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={`${isOpen ? "Hide" : "Show"} ${item.name}`}
        className="shrink-0 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ChevronRight className={cn("size-4 transition-transform", isOpen && "rotate-90")} aria-hidden />
      </button>
      {editing ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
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
            className="h-8 max-w-xs"
          />
          {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
          {error && (
            <span role="alert" className="text-xs text-destructive">
              {error}
            </span>
          )}
        </form>
      ) : (
        <button
          type="button"
          onClick={start}
          title="Click to rename"
          className="min-w-0 truncate rounded-sm px-1.5 py-0.5 text-left text-base font-bold hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          {item.name}
        </button>
      )}
      <span className="ml-auto shrink-0 pr-1 text-xs text-muted-foreground">
        {item.courseCount} {item.courseCount === 1 ? "course" : "courses"}
      </span>
    </div>
  );
}

function AddSemester() {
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
      if (result.ok) setName("");
      else setError(result.message);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={SEMESTER_NAME_MAX}
        placeholder="New semester, e.g. Fall 2027"
        aria-label="New semester name"
        aria-invalid={error ? true : undefined}
        className="h-8 max-w-xs"
        disabled={pending}
      />
      <Button type="submit" size="sm" variant="outline" disabled={pending || !name.trim()}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
        Add semester
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </form>
  );
}
