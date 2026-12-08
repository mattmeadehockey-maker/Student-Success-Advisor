"use client";

import { startTransition, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { resetPastSemesterOrder, setPastSemesterOrder } from "@/features/data/transcript/past-actions";
import { cn } from "@/shared/lib/utils";
import { SemesterHeadingRow } from "@/features/courses/components/semester-heading";

export interface PastSemesterItem {
  id: string;
  name: string;
  /** The quiet numbers on the heading (rendered on the server). */
  stats: ReactNode;
  /** The semester's course cards (rendered on the server). */
  content: ReactNode;
}

/**
 * The earlier semesters as bars that open to their courses. Drag a bar by its handle (or focus the handle and press
 * the up and down arrow keys) to reorder; the order is saved as soon as it changes.
 */
export function PastSemesterList({ items, reordered }: { items: PastSemesterItem[]; reordered: boolean }) {
  const [order, setOrder] = useState(() => items.map((i) => i.id));
  const [saved, setSaved] = useState(order);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The server list is the truth: follow it when it changes (a reset, a new semester).
  const serverOrder = items.map((i) => i.id).join(",");
  const [seen, setSeen] = useState(serverOrder);
  if (seen !== serverOrder) {
    setSeen(serverOrder);
    setOrder(items.map((i) => i.id));
    setSaved(items.map((i) => i.id));
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  const shown = order.map((id) => byId.get(id)).filter((i): i is PastSemesterItem => !!i);

  const save = (next: string[]) => {
    if (next.join(",") === saved.join(",")) return;
    setMessage(null);
    startTransition(async () => {
      const result = await setPastSemesterOrder(next);
      if (result.ok) setSaved(next);
      else {
        setMessage(result.message);
        setOrder(saved);
      }
    });
  };

  const moved = (list: string[], id: string, to: number) => {
    const from = list.indexOf(id);
    if (from < 0 || to < 0 || to >= list.length || from === to) return list;
    const next = list.slice();
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
  };

  const onHandleKey = (e: KeyboardEvent, id: string) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const next = moved(order, id, order.indexOf(id) + (e.key === "ArrowUp" ? -1 : 1));
    setOrder(next);
    save(next);
  };

  const onDragStart = (e: DragEvent<HTMLElement>, id: string) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
    // Collapse the bodies a moment later (changing the page inside dragstart can cancel the drag).
    setTimeout(() => setDragId(id), 0);
  };

  const onDragOverRow = (e: DragEvent<HTMLElement>, id: string) => {
    if (!dragId) return;
    e.preventDefault();
    if (id !== dragId) setOrder((prev) => moved(prev, dragId, prev.indexOf(id)));
  };

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <>
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      {reordered && (
        <button
          type="button"
          onClick={() => startTransition(async () => void (await resetPastSemesterOrder()))}
          className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Put earlier semesters back newest first
        </button>
      )}
      <ul className="space-y-5" aria-label="Earlier semesters" hidden={shown.length === 0}>
        {shown.map((item, index) => {
          const isOpen = open.has(item.id) && dragId === null;
          return (
            <li
              key={item.id}
              onDragOver={(e) => onDragOverRow(e, item.id)}
              onDrop={(e) => e.preventDefault()}
              className={cn("rounded-lg transition-colors", dragId === item.id && "bg-primary/5 opacity-70")}
            >
              <SemesterHeadingRow
                name={item.name}
                isOpen={isOpen}
                onToggle={() => toggle(item.id)}
                draggable
                onDragStart={(e) => onDragStart(e, item.id)}
                onDragEnd={() => {
                  setDragId(null);
                  save(order);
                }}
                grip={{
                  label: `Reorder ${item.name}: drag, or use the up and down arrow keys (position ${index + 1} of ${shown.length})`,
                  onKeyDown: (e) => onHandleKey(e, item.id),
                }}
                title={
                  <button
                    type="button"
                    onClick={() => toggle(item.id)}
                    className="max-w-full truncate rounded-sm text-left hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {item.name}
                  </button>
                }
                meta={item.stats}
              />
              {isOpen && (
                <ul className="mt-1.5 divide-y rounded-[var(--radius-panel)] border bg-card px-5 shadow-[var(--shadow-box)]">
                  {item.content}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
