/**
 * Builds the Advisor's passages from the student's real data (courses and their grades, journal, tasks, dates, older
 * chat) and keeps the index in step with it. Cheap and local: nothing is sent anywhere, and an unchanged source is
 * skipped by its hash, so it is safe to call before every question. No Next imports.
 */

import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  assignments,
  chatConversations,
  chatMessages,
  courses,
  gradingCategories,
  journalEntries,
  journalEntryCourses,
  keyDates,
  personalEvents,
  semesters,
  tasks,
  type Assignment,
  type GradingCategory,
} from "@/shared/db/schema";
import { courseLabel } from "@/shared/lib/course-name";
import { ymdInTz } from "@/shared/lib/dates";
import { hashText, splitText } from "./chunk";
import { dropMissing, writeSource, type KnowledgeKind, type Passage } from "./store";

/** Turns one source's text into passages that share a hash. */
export function passagesFor(
  base: { kind: KnowledgeKind; sourceId: string; courseId?: string | null; title: string; href?: string | null },
  text: string,
): Passage[] {
  const contentHash = hashText(`${base.title}\n${text}`);
  return splitText(text).map((t, position) => ({ ...base, text: t, contentHash, position }));
}

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** One course: its grading rules and every assignment with its score, so old terms and old items are searchable. */
export function courseText(
  course: {
    code: string;
    name: string;
    displayName?: string | null;
    instructor?: string | null;
    targetGrade: string | null;
  },
  semesterName: string | null,
  categories: Pick<GradingCategory, "id" | "name" | "weight" | "dropLowest" | "notes">[],
  items: Pick<Assignment, "title" | "dueAt" | "pointsPossible" | "score" | "status" | "categoryId" | "isExtraCredit">[],
  timeZone: string,
): string {
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const lines = [
    `${courseLabel(course)}: ${course.name}${semesterName ? ` (${semesterName})` : ""}.${course.instructor ? ` Instructor: ${course.instructor}.` : ""} Goal: ${course.targetGrade ?? "not chosen yet"}.`,
    "Grading categories:",
    ...categories.map(
      (c) =>
        `- ${c.name}: ${pts(c.weight)}%${c.dropLowest ? `, lowest ${c.dropLowest} dropped` : ""}${c.notes ? `. ${c.notes}` : ""}`,
    ),
    "Assignments:",
    ...items.map((a) => {
      const due = a.dueAt ? `due ${ymdInTz(a.dueAt, timeZone)}` : "no due date";
      const score = a.score === null ? a.status : `scored ${pts(a.score)}/${pts(a.pointsPossible)}`;
      const cat = a.categoryId ? catName.get(a.categoryId) : null;
      return `- ${a.title} (${cat ?? "uncategorised"}${a.isExtraCredit ? ", extra credit" : ""}): ${due}, ${score}`;
    }),
  ];
  return lines.join("\n");
}

export interface RefreshOptions {
  timeZone: string;
  /** Whether journal notes may be searched (the student's switch). When false, any indexed journal is removed. */
  journal: boolean;
  /** The chat being asked in: its messages go to the model directly, so they are not also searched. */
  openChat?: string | null;
}

/** Brings the student's index up to date. Returns how many sources were rewritten. */
export function refreshStudentIndex(db: Db, studentId: string, opts: RefreshOptions): number {
  let changed = 0;
  const write = (p: Passage[]) => {
    if (writeSource(db, studentId, p)) changed++;
  };

  // Courses with their rules and assignments.
  const myCourses = db.select().from(courses).where(eq(courses.studentId, studentId)).all();
  const courseIds = myCourses.map((c) => c.id);
  const semName = new Map(
    db
      .select({ id: semesters.id, name: semesters.name })
      .from(semesters)
      .where(eq(semesters.studentId, studentId))
      .all()
      .map((s) => [s.id, s.name]),
  );
  const cats = courseIds.length
    ? db.select().from(gradingCategories).where(inArray(gradingCategories.courseId, courseIds)).all()
    : [];
  const items = courseIds.length
    ? db
        .select()
        .from(assignments)
        .where(inArray(assignments.courseId, courseIds))
        .orderBy(asc(assignments.dueAt))
        .all()
    : [];
  for (const c of myCourses) {
    const text = courseText(
      c,
      c.semesterId ? (semName.get(c.semesterId) ?? c.term) : c.term,
      cats.filter((x) => x.courseId === c.id),
      items.filter((x) => x.courseId === c.id),
      opts.timeZone,
    );
    write(
      passagesFor(
        {
          kind: "course",
          sourceId: c.id,
          courseId: c.id,
          title: `${courseLabel(c)} grades and assignments`,
          href: `/courses/${c.id}`,
        },
        text,
      ),
    );
  }
  dropMissing(db, studentId, "course", courseIds);

  // Tasks and dates, one source per course (plus one for personal events).
  const myTasks = courseIds.length
    ? db.select().from(tasks).where(inArray(tasks.courseId, courseIds)).orderBy(asc(tasks.scheduledFor)).all()
    : [];
  const dates = courseIds.length
    ? db.select().from(keyDates).where(inArray(keyDates.courseId, courseIds)).orderBy(asc(keyDates.date)).all()
    : [];
  const dateKept: string[] = [];
  const taskKept: string[] = [];
  for (const c of myCourses) {
    const t = myTasks.filter((x) => x.courseId === c.id);
    if (t.length) {
      taskKept.push(c.id);
      write(
        passagesFor(
          {
            kind: "task",
            sourceId: c.id,
            courseId: c.id,
            title: `${courseLabel(c)} to-do list`,
            href: `/courses/${c.id}`,
          },
          t
            .map((x) => `- ${x.scheduledFor}: ${x.title} (${x.estimatedMinutes} min)${x.done ? " [done]" : ""}`)
            .join("\n"),
        ),
      );
    }
    const d = dates.filter((x) => x.courseId === c.id);
    if (d.length) {
      dateKept.push(c.id);
      write(
        passagesFor(
          { kind: "event", sourceId: c.id, courseId: c.id, title: `${courseLabel(c)} key dates`, href: "/calendar" },
          d.map((x) => `- ${x.date}: ${x.title} (${x.type})`).join("\n"),
        ),
      );
    }
  }
  const mine = db
    .select()
    .from(personalEvents)
    .where(eq(personalEvents.studentId, studentId))
    .orderBy(asc(personalEvents.date))
    .all();
  if (mine.length) {
    dateKept.push("personal");
    write(
      passagesFor(
        { kind: "event", sourceId: "personal", title: "Your own calendar events", href: "/calendar" },
        mine.map((x) => `- ${x.date}: ${x.title} (${x.type})`).join("\n"),
      ),
    );
  }
  dropMissing(db, studentId, "task", taskKept);
  dropMissing(db, studentId, "event", dateKept);

  // Journal, only when the student allows it.
  if (opts.journal) {
    const entries = db
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.studentId, studentId))
      .orderBy(desc(journalEntries.createdAt))
      .all();
    const links = entries.length
      ? db
          .select()
          .from(journalEntryCourses)
          .where(
            inArray(
              journalEntryCourses.entryId,
              entries.map((e) => e.id),
            ),
          )
          .all()
      : [];
    const label = new Map(myCourses.map((c) => [c.id, courseLabel(c)]));
    for (const e of entries) {
      // A habit saved from the Advisor's habit card: something the student means to keep doing.
      if (e.kind === "habit") {
        write(
          passagesFor(
            { kind: "journal", sourceId: e.id, title: "A habit you saved", href: "/journal?tab=habits" },
            `The student saved this study habit to keep: ${e.note}`,
          ),
        );
        continue;
      }
      const day = e.eventStart ?? ymdInTz(e.createdAt, opts.timeZone);
      const span = e.eventEnd && e.eventEnd !== day ? `${day} to ${e.eventEnd}` : day;
      const forCourses = links
        .filter((l) => l.entryId === e.id)
        .map((l) => label.get(l.courseId))
        .filter(Boolean);
      const text = `${e.note}\nTag: ${e.tag}.${e.impact ? ` Effect on school: ${e.impact}.` : ""}${forCourses.length ? ` About: ${forCourses.join(", ")}.` : ""}`;
      write(passagesFor({ kind: "journal", sourceId: e.id, title: `Journal, ${span}`, href: "/journal" }, text));
    }
    dropMissing(
      db,
      studentId,
      "journal",
      entries.map((e) => e.id),
    );
  } else {
    dropMissing(db, studentId, "journal", []);
  }

  // Earlier chats, one source per question and answer, titled with the chat's name. The chat being asked in is left
  // out: its messages go to the model as they are. Messages from before conversations existed have no chat.
  const titles = new Map(
    db
      .select({ id: chatConversations.id, title: chatConversations.title })
      .from(chatConversations)
      .where(eq(chatConversations.studentId, studentId))
      .all()
      .map((c) => [c.id, c.title]),
  );
  const older = db
    .select({
      id: chatMessages.id,
      role: chatMessages.role,
      content: chatMessages.content,
      at: chatMessages.createdAt,
      chat: chatMessages.conversationId,
    })
    .from(chatMessages)
    .where(eq(chatMessages.studentId, studentId))
    .orderBy(asc(chatMessages.createdAt), asc(chatMessages.id))
    .all()
    .filter((m) => !opts.openChat || m.chat !== opts.openChat);
  const chatKept: string[] = [];
  for (let i = 0; i < older.length; i++) {
    const m = older[i];
    if (m.role !== "user") continue;
    const next = older[i + 1];
    const reply = next?.role === "assistant" && next.chat === m.chat ? next.content : "";
    const title = m.chat ? titles.get(m.chat) : undefined;
    chatKept.push(m.id);
    write(
      passagesFor(
        {
          kind: "chat",
          sourceId: m.id,
          title: `Earlier chat, ${ymdInTz(m.at, opts.timeZone)}${title ? ` (${title})` : ""}`,
        },
        `The student asked: ${m.content.slice(0, 600)}\nThe Advisor answered: ${reply.slice(0, 1400)}`,
      ),
    );
  }
  dropMissing(db, studentId, "chat", chatKept);

  return changed;
}

/** Indexes a syllabus's full text (read from the PDF elsewhere). An empty text removes the doc's passages. */
export function indexSyllabusText(
  db: Db,
  studentId: string,
  doc: { id: string; courseId: string | null; courseLabel: string | null },
  text: string,
): boolean {
  const title = `${doc.courseLabel ?? "Course"} syllabus`;
  const passages = passagesFor(
    { kind: "syllabus", sourceId: doc.id, courseId: doc.courseId, title, href: `/syllabus/${doc.id}/pdf` },
    text,
  );
  return writeSource(db, studentId, passages);
}
