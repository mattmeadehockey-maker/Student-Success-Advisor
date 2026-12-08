/**
 * The Advisor's retrieval test set: realistic questions on a small demo student, each with the passage that must come
 * back near the top. A change to chunking, search or ranking that loses one of these fails here, before a student
 * ever asks it.
 */

import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { assignments, courses, gradingCategories, journalEntries, keyDates, tasks } from "@/shared/db/schema";
import { indexSyllabusText, refreshStudentIndex } from "@/shared/knowledge/sources";
import { search, writeSource } from "@/shared/knowledge/store";
import { hashText } from "@/shared/knowledge/chunk";

vi.mock("server-only", () => ({}));

const SYLLABUS = `FIN 3520 Security Valuation, Fall 2026.

Grading: Exams 60%, homework 25%, participation 15%. The lowest homework grade is dropped.

Late work policy: Homework submitted late loses 10% per day for up to three days. After three days it earns no credit unless you have an approved extension from the instructor.

Attendance: Attendance is recorded but not graded. More than four unexcused absences lowers the participation score.

Exams: The midterm is closed book. You may bring one handwritten formula sheet to the final exam. Calculators are allowed on all exams.

Office hours: Professor Gregory holds office hours Tuesdays and Thursdays from 2 to 4 pm in the Cutler Center.

Academic integrity: Students must follow the Honor Code. Group work is allowed only on the weekly case study.`;

function demo() {
  const db = openDb(":memory:");
  const r = createAccount(db, { username: "sam", email: "sam@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  const student = r.studentId;
  const course = db
    .insert(courses)
    .values({
      studentId: student,
      name: "Security Valuation",
      code: "FIN 3520",
      term: "Fall 2026",
      termStartDate: "2026-09-01",
    })
    .returning()
    .get();
  const cat = db.insert(gradingCategories).values({ courseId: course.id, name: "Exams", weight: 60 }).returning().get();
  db.insert(assignments)
    .values({
      courseId: course.id,
      categoryId: cat.id,
      title: "Midterm Exam",
      pointsPossible: 100,
      score: 68,
      status: "graded",
      dueAt: new Date("2026-10-20T14:00:00Z"),
    })
    .run();
  db.insert(tasks)
    .values({ courseId: course.id, title: "Practice bond pricing problems", scheduledFor: "2026-12-10" })
    .run();
  db.insert(keyDates).values({ courseId: course.id, title: "Final Exam", date: "2026-12-16", type: "exam" }).run();
  db.insert(journalEntries)
    .values({
      studentId: student,
      note: "Got the flu and missed a week of classes and the second homework",
      tag: "Sick",
      impact: "negative",
      eventStart: "2026-10-05",
    })
    .run();
  refreshStudentIndex(db, student, { timeZone: "America/New_York", journal: true, recentChat: 20 });
  indexSyllabusText(db, student, { id: "doc1", courseId: course.id, courseLabel: "FIN 3520" }, SYLLABUS);
  writeSource(db, null, [
    {
      kind: "library",
      sourceId: "honors",
      title: "Honors and Latin distinctions",
      text: "Cum laude requires a 3.30 GPA, magna cum laude 3.50, and summa cum laude 3.75. Honors are computed on all graded credits.",
      contentHash: hashText("honors"),
    },
  ]);
  return { db, student };
}

// [question, expected kind, a phrase the top-3 results must contain]
const CASES: [string, string, string][] = [
  ["What is the late policy?", "syllabus", "10% per day"],
  ["How much do I lose if I turn in homework late", "syllabus", "10% per day"],
  ["Is attendance graded?", "syllabus", "not graded"],
  ["Can I bring a formula sheet to the final?", "syllabus", "formula sheet"],
  ["Are calculators allowed on exams", "syllabus", "Calculators"],
  ["When are office hours?", "syllabus", "Tuesdays and Thursdays"],
  ["Is group work allowed?", "syllabus", "weekly case study"],
  ["Is the lowest homework dropped", "syllabus", "lowest homework"],
  ["What did I score on the midterm?", "course", "68/100"],
  ["When is the final exam?", "event", "2026-12-16"],
  ["What should I practice this week", "task", "bond pricing"],
  ["Why did my grades drop in October, was I sick?", "journal", "flu"],
  ["What GPA do I need for magna cum laude?", "library", "3.50"],
];

describe("retrieval test set", () => {
  const { db, student } = demo();
  for (const [question, kind, phrase] of CASES) {
    it(`finds the ${kind} passage for: ${question}`, () => {
      const top = search(db, student, question, { limit: 3 });
      const hit = top.find((h) => h.kind === kind && h.text.includes(phrase));
      expect(hit, `top results: ${top.map((h) => `${h.kind}:${h.title}`).join(" | ")}`).toBeTruthy();
    });
  }
});
