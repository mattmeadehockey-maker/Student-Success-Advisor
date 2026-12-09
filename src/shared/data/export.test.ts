import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import {
  accounts,
  assignments,
  calendarFeeds,
  courses,
  digestSettings,
  gradingCategories,
  journalEntries,
  studentIntegrations,
  students,
} from "@/shared/db/schema";
import { addChatMessage, createConversation } from "@/features/chat/data/messages";
import { buildExport, exportTables, exportedTables, NOT_EXPORTED, unplacedTables } from "./export";

/** Reads a ZIP the way any unzip tool does: from the central directory at the end. */
function readZip(buf: Buffer): Map<string, Buffer> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let o = buf.readUInt32LE(end + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(o)).toBe(0x02014b50);
    const method = buf.readUInt16LE(o + 10);
    const size = buf.readUInt32LE(o + 20);
    const nameLen = buf.readUInt16LE(o + 28);
    const extra = buf.readUInt16LE(o + 30) + buf.readUInt16LE(o + 32);
    const local = buf.readUInt32LE(o + 42);
    const name = buf.subarray(o + 46, o + 46 + nameLen).toString();
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    out.set(name, method === 8 ? inflateRawSync(body) : Buffer.from(body));
    o += 46 + nameLen + extra;
  }
  return out;
}

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "export-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function person(db: Db, label: string) {
  const s = db
    .insert(students)
    .values({ name: `Student ${label}`, firstName: `First${label}` })
    .returning()
    .get();
  db.insert(accounts)
    .values({ studentId: s.id, username: `user${label}`, email: `${label}@x.test`, passwordHash: `HASH-${label}` })
    .run();
  db.insert(studentIntegrations)
    .values({ studentId: s.id, geminiKeyEnc: `GEMINI-SECRET-${label}`, canvasTokenEnc: `CANVAS-SECRET-${label}` })
    .run();
  db.insert(calendarFeeds)
    .values({ studentId: s.id, tokenHash: `FEEDHASH-${label}` })
    .run();
  db.insert(digestSettings)
    .values({ studentId: s.id, token: `DIGESTTOKEN-${label}` })
    .run();
  const course = db
    .insert(courses)
    .values({
      studentId: s.id,
      name: `Course ${label}`,
      code: "CHEM 201",
      term: "Fall",
      termStartDate: "2026-09-01",
      gradingMode: "weighted",
    })
    .returning()
    .get();
  const cat = db
    .insert(gradingCategories)
    .values({ courseId: course.id, name: `Labs ${label}`, weight: 100, position: 0 })
    .returning()
    .get();
  db.insert(assignments)
    .values({
      courseId: course.id,
      categoryId: cat.id,
      title: `Assignment ${label}`,
      pointsPossible: 10,
      status: "upcoming",
    })
    .run();
  db.insert(journalEntries)
    .values({ studentId: s.id, note: `Journal ${label}`, tag: "event" })
    .run();
  const chat = createConversation(db, s.id, { question: `Question ${label}` });
  addChatMessage(db, s.id, chat, "user", `Question ${label}`);
  addChatMessage(db, s.id, chat, "assistant", `Answer ${label}`);
  fs.mkdirSync(path.join(dir, s.id), { recursive: true });
  fs.writeFileSync(path.join(dir, s.id, `syllabus-${label}.pdf`), `PDF BYTES ${label}`);
  return s.id;
}

describe("download my data", () => {
  it("has every student table: nothing is missing from both the export and the not-exported list", () => {
    const db = openDb(":memory:");
    const all = (
      db.$client.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all() as {
        name: string;
      }[]
    ).map((r) => r.name);
    const exported = new Set(exportedTables(db));
    for (const t of all) expect(exported.has(t) || t in NOT_EXPORTED, `${t} is in neither list`).toBe(true);
    expect(unplacedTables(db)).toEqual([]);
    for (const t of ["students", "courses", "assignments", "journal_entries", "chat_messages"])
      expect(exported.has(t)).toBe(true);
  });

  it("contains the student's own rows and PDFs, and nothing of another student", () => {
    const db = openDb(":memory:");
    const a = person(db, "A");
    person(db, "B");
    const files = readZip(buildExport(db, a, dir));
    const text = [...files.entries()]
      .filter(([n]) => !n.startsWith("uploads/"))
      .map(([, d]) => d.toString())
      .join("\n");
    for (const mine of ["Course A", "Assignment A", "Journal A", "Answer A", "StudentA".replace("Student", "Student ")])
      expect(text).toContain(mine);
    expect(text).not.toMatch(/\bB\b|Course B|Assignment B|Journal B|Answer B|Question B|userB|B@x\.test/);
    expect(files.get(`uploads/syllabus-A.pdf`)?.toString()).toBe("PDF BYTES A");
    expect([...files.keys()].some((n) => n.includes("-B."))).toBe(false);
    expect(files.has("README.txt")).toBe(true);
    expect(JSON.parse(files.get("data/courses.json")!.toString())).toHaveLength(1);
  });

  it("never includes passwords, tokens or encrypted secrets", () => {
    const db = openDb(":memory:");
    const a = person(db, "A");
    const all = [...readZip(buildExport(db, a, dir)).values()].map((d) => d.toString()).join("\n");
    for (const secret of ["HASH-A", "GEMINI-SECRET-A", "CANVAS-SECRET-A", "FEEDHASH-A", "DIGESTTOKEN-A"])
      expect(all).not.toContain(secret);
    const accountsExport = exportTables(db, a).find((t) => t.table === "accounts")!;
    expect(accountsExport.omitted).toContain("password_hash");
    expect(accountsExport.rows[0]).toMatchObject({ username: "userA" });
    expect(all).toContain("password_hash"); // named in the README as left out
  });

  it("works for a student with no uploads folder", () => {
    const db = openDb(":memory:");
    const a = person(db, "A");
    fs.rmSync(path.join(dir, a), { recursive: true });
    const files = readZip(buildExport(db, a, dir));
    expect([...files.keys()].some((n) => n.startsWith("uploads/"))).toBe(false);
    expect(files.has("data/students.json")).toBe(true);
  });
});
