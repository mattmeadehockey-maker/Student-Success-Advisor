"use client";

import { ChevronRight, GripVertical } from "lucide-react";
import { startTransition, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { resetPastSemesterOrder, setPastSemesterOrder } from "@/features/data/transcript/past-actions";
import { cn } from "@/shared/lib/utils";

export interface PastSemesterItem {
  id: string;
  name: string;
  /** The right-hand numbers on the bar (rendered on the server). */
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
      <ul className="space-y-2" aria-label="Earlier semesters" hidden={shown.length === 0}>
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
              <div
                className="flex items-center gap-1.5 bg-muted px-2 py-1.5"
                draggable
                onDragStart={(e) => onDragStart(e, item.id)}
                onDragEnd={() => {
                  setDragId(null);
                  save(order);
                }}
              >
                <button
                  type="button"
                  aria-label={`Reorder ${item.name}: drag, or use the up and down arrow keys (position ${index + 1} of ${shown.length})`}
                  title="Drag to reorder"
                  onKeyDown={(e) => onHandleKey(e, item.id)}
                  className="shrink-0 cursor-grab rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
                >
                  <GripVertical className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(item.id)}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Hide" : "Show"} ${item.name}`}
                  className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronRight
                    className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")}
                    aria-hidden
                  />
                  <span className="min-w-0 truncate px-1.5 text-base font-bold">{item.name}</span>
                  <span className="ml-auto shrink-0">{item.stats}</span>
                </button>
              </div>
              {isOpen && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4 border-t px-3 py-3">
                  {item.content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
