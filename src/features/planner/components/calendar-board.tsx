"use client";

import { CalendarPlus, MapPin, Pencil, Repeat, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { courseHref } from "@/features/planner/data/personal";
import type { TimelineItem, TimelineView } from "@/features/planner/data/timeline";
import { removeCalendarEvent } from "@/features/planner/plan/events-actions";
import { blankDraft, draftFromEvent, EventForm, type EventDraft } from "./add-event";
import { formatDay, monthGrid, monthOf } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";

/** Items shown per calendar day before the rest fold into "+N more". */
const MAX_DAY_ITEMS = 2;

type Dialogue =
  | { kind: "day"; ymd: string }
  | { kind: "item"; item: TimelineItem; from: string | null }
  | { kind: "form"; draft: EventDraft };

const REPEAT_TEXT = { none: "", daily: "Every day", weekly: "Every week", monthly: "Every month" } as const;

function whenText(i: TimelineItem): string {
  const m = i.mine;
  const day = (ymd: string) => formatDay(ymd, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  if (!m) return `${day(i.ymd)}${i.time ? ` · ${i.time}` : ""}`;
  const end = m.endDate && m.endDate > m.startYmd ? m.endDate : null;
  const last = end ? formatDay(end, { weekday: "short", month: "short", day: "numeric" }) : null;
  return `${day(m.startYmd)}${last ? ` to ${last}` : ""}${i.time ? ` · ${i.time}` : " · All day"}`;
}

/** The month grid, with the filter, a day panel and an event card, all opened by tapping. */
export function CalendarBoard({
  view,
  month,
  courses,
}: {
  view: TimelineView;
  month: string;
  courses: { id: string; code: string }[];
}) {
  const [showClass, setShowClass] = useState(true);
  const [showMine, setShowMine] = useState(true);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [pending, startTransition] = useTransition();

  const items = view.items.filter((i) => (i.mine ? showMine : showClass));
  const byDay = new Map<string, TimelineItem[]>();
  for (const i of items) {
    if (!byDay.has(i.ymd)) byDay.set(i.ymd, []);
    byDay.get(i.ymd)!.push(i);
  }
  const weeks = monthGrid(month);
  const monthLabel = formatDay(`${month}-01`, { month: "long", year: "numeric" });
  const close = () => setDialogue(null);
  const openDay = (ymd: string) => setDialogue({ kind: "day", ymd });

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {(
          [
            ["Class dates", showClass, setShowClass],
            ["My events", showMine, setShowMine],
          ] as const
        ).map(([label, on, setOn]) => (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => setOn(!on)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs",
              on ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground line-through hover:bg-muted",
            )}
          >
            {label}
          </button>
        ))}
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => setDialogue({ kind: "form", draft: blankDraft(view.today) })}
        >
          <CalendarPlus aria-hidden /> Add event
        </Button>
      </div>

      <section
        aria-label={`Calendar for ${monthLabel}`}
        className="flex flex-1 flex-col overflow-hidden rounded-md border"
      >
        <div className="grid shrink-0 grid-cols-7 border-b bg-muted text-xs font-bold text-muted-foreground">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="px-2 py-1">
              {d}
            </div>
          ))}
        </div>
        <div
          className="grid flex-1 max-md:[grid-template-rows:none] max-md:auto-rows-[4.5rem]"
          style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(5.5rem, auto))` }}
        >
          {weeks.map((week) => (
            <div key={week[0]} className="grid grid-cols-7 border-b last:border-b-0">
              {week.map((day) => {
                const dayItems = byDay.get(day) ?? [];
                const inMonth = monthOf(day) === month;
                const isToday = day === view.today;
                const shown = dayItems.length > MAX_DAY_ITEMS ? dayItems.slice(0, MAX_DAY_ITEMS - 1) : dayItems;
                const hidden = dayItems.length - shown.length;
                return (
                  <div
                    key={day}
                    onClick={() => openDay(day)}
                    className={cn(
                      "flex cursor-pointer flex-col gap-0.5 overflow-hidden border-r p-1 last:border-r-0 hover:bg-muted/40",
                      !inMonth && "bg-muted/30",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Open ${formatDay(day, { month: "long", day: "numeric" })}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openDay(day);
                      }}
                      className={cn(
                        "flex size-[18px] shrink-0 items-center justify-center text-xs tabular-nums",
                        inMonth ? "text-foreground" : "text-muted-foreground",
                        isToday && "rounded-full bg-primary font-semibold text-primary-foreground",
                      )}
                    >
                      {Number(day.slice(8))}
                    </button>
                    {dayItems.length > 0 && (
                      <div className="flex flex-wrap gap-0.5 md:hidden" aria-hidden>
                        {dayItems.slice(0, 4).map((i) => (
                          <span
                            key={i.id}
                            className="size-2 rounded-full"
                            style={{ backgroundColor: i.course.color }}
                          />
                        ))}
                      </div>
                    )}
                    {shown.map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDialogue({ kind: "item", item: i, from: null });
                        }}
                        className={cn(
                          "block shrink-0 truncate rounded-sm border-l-[3px] bg-muted/40 px-1.5 text-left text-xs leading-[18px] hover:bg-muted max-md:hidden",
                          (i.ymd < view.today || i.status === "graded" || i.status === "submitted") && "opacity-75",
                          i.isExam && "font-semibold",
                          i.kind === "key-date" && "italic",
                        )}
                        style={{ borderLeftColor: i.course.color }}
                      >
                        {i.title}
                      </button>
                    ))}
                    {hidden > 0 && (
                      <span className="shrink-0 truncate px-1.5 text-xs leading-[18px] text-muted-foreground max-md:hidden">
                        +{hidden} more
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {dialogue && (
        <Dialog open onOpenChange={(o) => !o && close()}>
          <DialogContent>
            {dialogue.kind === "day" && (
              <div className="space-y-4">
                <div>
                  <DialogTitle>
                    {formatDay(dialogue.ymd, { weekday: "long", month: "long", day: "numeric" })}
                  </DialogTitle>
                  <DialogDescription>
                    {(byDay.get(dialogue.ymd) ?? []).length === 0 ? "Nothing on this day." : "Tap an item for details."}
                  </DialogDescription>
                </div>
                <ul className="divide-y rounded-lg border">
                  {(byDay.get(dialogue.ymd) ?? []).map((i) => (
                    <li key={i.id}>
                      <button
                        type="button"
                        onClick={() => setDialogue({ kind: "item", item: i, from: dialogue.ymd })}
                        className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-muted/50"
                      >
                        <span className="mt-1.5">
                          <CourseDot color={i.course.color} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block", i.isExam && "font-semibold")}>{i.title}</span>
                          <span className="block text-xs text-muted-foreground">
                            {[i.course.code, i.time ?? (i.mine ? "All day" : null), i.status]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex justify-between gap-2">
                  <Button variant="outline" onClick={close}>
                    Close
                  </Button>
                  <Button onClick={() => setDialogue({ kind: "form", draft: blankDraft(dialogue.ymd) })}>
                    <CalendarPlus aria-hidden /> Add event
                  </Button>
                </div>
              </div>
            )}

            {dialogue.kind === "item" && (
              <ItemCard
                item={dialogue.item}
                pending={pending}
                onBack={dialogue.from ? () => openDay(dialogue.from!) : null}
                onClose={close}
                onEdit={() => {
                  const i = dialogue.item;
                  setDialogue({
                    kind: "form",
                    draft: draftFromEvent(i.mine!, i.title, i.keyDateType ?? "other"),
                  });
                }}
                onDelete={() => {
                  const i = dialogue.item;
                  if (
                    !window.confirm(
                      `Remove "${i.title}" from your calendar?${i.mine && i.mine.repeat !== "none" ? " This removes every repeat." : ""}`,
                    )
                  )
                    return;
                  startTransition(async () => {
                    await removeCalendarEvent(i.mine!.id);
                    close();
                  });
                }}
              />
            )}

            {dialogue.kind === "form" && <EventForm courses={courses} draft={dialogue.draft} onClose={close} />}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** A title that opens the item's card (with Edit and Delete for your own events), for the List view. */
export function ItemOpener({
  item,
  courses,
  className,
}: {
  item: TimelineItem;
  courses: { id: string; code: string }[];
  className?: string;
}) {
  const [state, setState] = useState<"closed" | "card" | "form">("closed");
  const [pending, startTransition] = useTransition();
  const close = () => setState("closed");
  return (
    <>
      <button type="button" className={className} onClick={() => setState("card")}>
        {item.title}
      </button>
      {state !== "closed" && (
        <Dialog open onOpenChange={(o) => !o && close()}>
          <DialogContent>
            {state === "card" ? (
              <ItemCard
                item={item}
                pending={pending}
                onBack={null}
                onClose={close}
                onEdit={() => setState("form")}
                onDelete={() => {
                  const repeats = item.mine && item.mine.repeat !== "none";
                  if (
                    !window.confirm(
                      `Remove "${item.title}" from your calendar?${repeats ? " This removes every repeat." : ""}`,
                    )
                  )
                    return;
                  startTransition(async () => {
                    await removeCalendarEvent(item.mine!.id);
                    close();
                  });
                }}
              />
            ) : (
              <EventForm
                courses={courses}
                draft={draftFromEvent(item.mine!, item.title, item.keyDateType ?? "other")}
                onClose={close}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function ItemCard({
  item: i,
  pending,
  onBack,
  onClose,
  onEdit,
  onDelete,
}: {
  item: TimelineItem;
  pending: boolean;
  onBack: (() => void) | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const m = i.mine;
  const href = courseHref(i.course);
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5">
        <span className="mt-2">
          <CourseDot color={i.course.color} />
        </span>
        <div className="min-w-0">
          <DialogTitle className={cn(i.isExam && "font-semibold")}>{i.title}</DialogTitle>
          <DialogDescription>{whenText(i)}</DialogDescription>
        </div>
      </div>
      <dl className="space-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted-foreground">{m && !m.courseId ? "Label" : "Course"}</dt>
          <dd>
            {href ? (
              <Link href={href} className="text-primary hover:underline">
                {i.course.code}
              </Link>
            ) : (
              i.course.code
            )}
            {i.course.name !== i.course.code && <span className="text-muted-foreground"> · {i.course.name}</span>}
          </dd>
        </div>
        {i.keyDateType && i.keyDateType !== "other" && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Kind</dt>
            <dd>{i.keyDateType === "exam" ? "Exam" : "No class"}</dd>
          </div>
        )}
        {i.status && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Status</dt>
            <dd className="capitalize">{i.status}</dd>
          </div>
        )}
        {i.pointsPossible !== null && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Points</dt>
            <dd>{i.pointsPossible}</dd>
          </div>
        )}
        {m && m.repeat !== "none" && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Repeats</dt>
            <dd className="flex items-center gap-1.5">
              <Repeat className="size-3.5 text-muted-foreground" aria-hidden />
              {REPEAT_TEXT[m.repeat]}
              {m.repeatUntil &&
                ` until ${formatDay(m.repeatUntil, { month: "short", day: "numeric", year: "numeric" })}`}
            </dd>
          </div>
        )}
        {m?.location && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Where</dt>
            <dd className="flex items-center gap-1.5">
              <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
              {m.location}
            </dd>
          </div>
        )}
        {m?.notes && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Notes</dt>
            <dd className="min-w-0 whitespace-pre-wrap">{m.notes}</dd>
          </div>
        )}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" onClick={onBack ?? onClose}>
          {onBack ? "Back" : "Close"}
        </Button>
        {m && (
          <div className="flex gap-2">
            <Button variant="outline" disabled={pending} onClick={onDelete}>
              <Trash2 aria-hidden /> Delete
            </Button>
            <Button onClick={onEdit}>
              <Pencil aria-hidden /> Edit
            </Button>
          </div>
        )}
        {!m && href && <Button render={<Link href={href} />}>Open course</Button>}
      </div>
    </div>
  );
}
