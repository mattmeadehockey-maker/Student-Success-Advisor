import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { courses, students } from "@/shared/db/schema";
import {
  addChatMessage,
  createConversation,
  deleteConversation,
  getConversation,
  listChat,
  listConversations,
  pinConversation,
  rateAnswer,
  listRatedAnswers,
  renameConversation,
  unpinConversation,
} from "./data/messages";
import { GREETINGS, greetingFor, greetingParts } from "./lib/greetings";
import { suggestQuestions } from "./lib/suggestions";
import { titleFromQuestion } from "./lib/title";
import { nextVisitCookie, parseVisit, pickForVisit } from "./lib/visit";
import { timeAgo } from "./lib/time-ago";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-09T15:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A" }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  /** A chat with one question and answer, last touched `hours` ago. */
  const chat = (student: string, question: string, hours: number) => {
    const id = createConversation(db, student, { question, at: ago(hours) });
    addChatMessage(db, student, id, "user", question, ago(hours));
    addChatMessage(db, student, id, "assistant", `answer to ${question}`, new Date(ago(hours).getTime() + 1));
    return id;
  };
  return { db, a, b, chat };
}

const titles = (list: { title: string }[]) => list.map((c) => c.title);

describe("listConversations", () => {
  it("shows at most 3 recent chats; a 4th from the last day goes to the archive", () => {
    const { db, a, chat } = setup();
    for (const [q, h] of [
      ["one", 1],
      ["two", 2],
      ["three", 3],
      ["four", 4],
    ] as const)
      chat(a, q, h);
    const lists = listConversations(db, a, NOW);
    expect(titles(lists.recent)).toEqual(["one", "two", "three"]);
    expect(titles(lists.archived)).toEqual(["four"]);
    expect(lists.pinned).toEqual([]);
  });

  it("archives unpinned chats with no message for a day", () => {
    const { db, a, chat } = setup();
    chat(a, "fresh", 23.9);
    chat(a, "stale", 24.1);
    const lists = listConversations(db, a, NOW);
    expect(titles(lists.recent)).toEqual(["fresh"]);
    expect(titles(lists.archived)).toEqual(["stale"]);
  });

  it("a new message brings an archived chat back to Recent", () => {
    const { db, a, chat } = setup();
    const old = chat(a, "old", 48);
    expect(addChatMessage(db, a, old, "user", "again", ago(0.1))).toBe(true);
    expect(titles(listConversations(db, a, NOW).recent)).toEqual(["old"]);
  });

  it("keeps pinned chats on the page however old, refuses a 4th pin and lets an unpin free a slot", () => {
    const { db, a, chat } = setup();
    const ids = ["p1", "p2", "p3", "p4"].map((q, i) => chat(a, q, 50 + i));
    for (const id of ids.slice(0, 3)) expect(pinConversation(db, a, id, NOW)).toEqual({ ok: true });
    const refused = pinConversation(db, a, ids[3], NOW);
    expect(refused.ok).toBe(false);
    expect(refused).toMatchObject({ message: expect.stringContaining("up to 3") });
    let lists = listConversations(db, a, NOW);
    expect(titles(lists.pinned)).toEqual(["p1", "p2", "p3"]);
    expect(titles(lists.archived)).toEqual(["p4"]);
    expect(lists.pinned.every((c) => c.pinned)).toBe(true);
    // Pinning an already pinned chat is fine, and doesn't count twice.
    expect(pinConversation(db, a, ids[0], NOW)).toEqual({ ok: true });
    expect(unpinConversation(db, a, ids[1])).toEqual({ ok: true });
    expect(pinConversation(db, a, ids[3], NOW)).toEqual({ ok: true });
    lists = listConversations(db, a, NOW);
    expect(titles(lists.pinned)).toEqual(["p1", "p3", "p4"]);
  });

  it("pinned chats don't use up Recent's 3 places", () => {
    const { db, a, chat } = setup();
    const pinned = chat(a, "pinned", 0.5);
    pinConversation(db, a, pinned, NOW);
    for (const q of ["r1", "r2", "r3"]) chat(a, q, 1);
    const lists = listConversations(db, a, NOW);
    expect(titles(lists.pinned)).toEqual(["pinned"]);
    expect(lists.recent).toHaveLength(3);
    expect(lists.archived).toEqual([]);
  });

  it("renames and deletes, with the messages going too", () => {
    const { db, a, chat } = setup();
    const id = chat(a, "rename me", 1);
    expect(renameConversation(db, a, id, "  Chem   plan ")).toEqual({ ok: true });
    expect(getConversation(db, a, id)?.title).toBe("Chem plan");
    expect(renameConversation(db, a, id, "   ").ok).toBe(false);
    expect(renameConversation(db, a, id, "x".repeat(81)).ok).toBe(false);
    expect(deleteConversation(db, a, id)).toEqual({ ok: true });
    expect(getConversation(db, a, id)).toBeNull();
    expect(listChat(db, a, id)).toEqual([]);
  });

  it("keeps each student's chats to themselves", () => {
    const { db, a, b, chat } = setup();
    const mine = chat(a, "mine", 1);
    chat(b, "theirs", 1);
    expect(titles(listConversations(db, a, NOW).recent)).toEqual(["mine"]);
    expect(getConversation(db, b, mine)).toBeNull();
    expect(listChat(db, b, mine)).toEqual([]);
    expect(addChatMessage(db, b, mine, "user", "sneaky")).toBe(false);
    expect(pinConversation(db, b, mine).ok).toBe(false);
    expect(unpinConversation(db, b, mine).ok).toBe(false);
    expect(renameConversation(db, b, mine, "hacked").ok).toBe(false);
    expect(deleteConversation(db, b, mine).ok).toBe(false);
    expect(listChat(db, a, mine).map((m) => m.content)).toEqual(["mine", "answer to mine"]);
    expect(getConversation(db, a, mine)?.title).toBe("mine");
  });

  it("keeps a course only when it is the student's own", () => {
    const { db, a, b } = setup();
    const own = db
      .insert(courses)
      .values({ studentId: a, name: "Chem", code: "CHEM 201", term: "Fall", termStartDate: "2026-09-01" })
      .returning()
      .get();
    const other = db
      .insert(courses)
      .values({ studentId: b, name: "Bio", code: "BIO 101", term: "Fall", termStartDate: "2026-09-01" })
      .returning()
      .get();
    expect(getConversation(db, a, createConversation(db, a, { question: "q", courseId: own.id }))?.courseId).toBe(
      own.id,
    );
    expect(
      getConversation(db, a, createConversation(db, a, { question: "q", courseId: other.id }))?.courseId,
    ).toBeNull();
  });

  it("lists a chat's messages oldest first, the newest when limited", () => {
    const { db, a } = setup();
    const id = createConversation(db, a, { question: "q1", at: ago(3) });
    addChatMessage(db, a, id, "user", "q1", ago(3));
    addChatMessage(db, a, id, "assistant", "a1", ago(2));
    addChatMessage(db, a, id, "user", "q2", ago(1));
    expect(listChat(db, a, id).map((m) => m.content)).toEqual(["q1", "a1", "q2"]);
    expect(listChat(db, a, id, 1).map((m) => m.content)).toEqual(["q2"]);
  });
});

describe("titleFromQuestion", () => {
  it("uses the question on one line, cut at a word near 60 characters", () => {
    expect(titleFromQuestion("  What do I need\non the  final? ")).toBe("What do I need on the final?");
    const long = "What do I need on the CHEM 201 final exam to keep an A minus in the course overall";
    const t = titleFromQuestion(long);
    expect(t.length).toBeLessThanOrEqual(61);
    expect(t.endsWith("…")).toBe(true);
    expect(long.startsWith(t.slice(0, -1))).toBe(true);
    expect(titleFromQuestion("   ")).toBe("New chat");
  });
});

describe("migration 0042 (conversations)", () => {
  it('files each student\'s existing messages under one "Earlier chat"', () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const dir = path.resolve(process.cwd(), "drizzle");
    const run = (file: string) => {
      for (const stmt of fs.readFileSync(path.join(dir, file), "utf8").split("--> statement-breakpoint"))
        sqlite.exec(stmt);
    };
    const files = fs
      .readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const f of files.filter((f) => f < "0042")) run(f);

    sqlite.exec(`INSERT INTO students (id, name) VALUES ('s1', 'A'), ('s2', 'B'), ('s3', 'C')`);
    sqlite.exec(`INSERT INTO chat_messages (id, student_id, role, content, created_at) VALUES
      ('m1', 's1', 'user', 'q1', 1000), ('m2', 's1', 'assistant', 'a1', 2000), ('m3', 's1', 'user', 'q2', 5000),
      ('m4', 's2', 'user', 'other', 3000)`);
    run(files.find((f) => f.startsWith("0042"))!);

    const chats = sqlite.prepare("SELECT * FROM chat_conversations ORDER BY student_id").all() as {
      id: string;
      student_id: string;
      title: string;
      created_at: number;
      last_message_at: number;
      pinned_at: number | null;
    }[];
    expect(chats.map((c) => [c.student_id, c.title, c.created_at, c.last_message_at, c.pinned_at])).toEqual([
      ["s1", "Earlier chat", 1000, 5000, null],
      ["s2", "Earlier chat", 3000, 3000, null],
    ]);
    expect(chats[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const msgs = sqlite.prepare("SELECT id, student_id, conversation_id FROM chat_messages ORDER BY id").all() as {
      id: string;
      student_id: string;
      conversation_id: string;
    }[];
    const chatOf = new Map(chats.map((c) => [c.student_id, c.id]));
    for (const m of msgs) expect(m.conversation_id).toBe(chatOf.get(m.student_id));
    // Deleting the chat deletes its messages.
    sqlite.prepare("DELETE FROM chat_conversations WHERE id = ?").run(chatOf.get("s1"));
    expect(sqlite.prepare("SELECT count(*) n FROM chat_messages WHERE student_id = 's1'").get()).toEqual({ n: 0 });
  });
});

describe("visit rotation", () => {
  it("goes round a list in order and wraps", () => {
    expect([0, 1, 2, 3, 4].map((v) => pickForVisit(["a", "b", "c"], v))).toEqual(["a", "b", "c", "a", "b"]);
    expect(pickForVisit([], 3)).toBeNull();
  });

  it("reads and moves on the visit cookie", () => {
    expect(parseVisit(undefined)).toBe(0);
    expect(parseVisit("abc")).toBe(0);
    expect(parseVisit("-2")).toBe(0);
    expect(parseVisit("7")).toBe(7);
    expect(nextVisitCookie(7)).toMatch(/^ssa_visit=8; path=\/;/);
  });

  it("shows every greeting once before any repeats, with or without a name", () => {
    expect(GREETINGS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GREETINGS).size).toBe(GREETINGS.length);
    const round = GREETINGS.map((_, v) => greetingFor(v));
    expect(new Set(round).size).toBe(GREETINGS.length);
    expect(greetingFor(GREETINGS.length)).toBe(round[0]);
    expect(greetingFor(1)).not.toBe(greetingFor(0));
    expect(greetingParts("Sam", 0)).toEqual({ hello: "Hi Sam,", line: GREETINGS[0] });
    const demo = greetingParts(null, 0);
    expect(demo.hello).toBeNull();
    expect(demo.line.charAt(0)).toBe(demo.line.charAt(0).toUpperCase());
  });

  it("picks one suggested question per visit from the usual list", () => {
    const list = suggestQuestions({
      courses: [],
      semesterStart: null,
      examKeyDates: [],
      cumulativeGpa: null,
      honors: [],
      now: NOW,
      timeZone: "America/New_York",
    });
    expect(list.length).toBeGreaterThan(1);
    expect(pickForVisit(list, 0)).toBe(list[0]);
    expect(pickForVisit(list, 1)).toBe(list[1]);
    expect(pickForVisit(list, list.length)).toBe(list[0]);
  });
});

describe("timeAgo", () => {
  it("reads like a person would say it", () => {
    const now = NOW.getTime();
    expect(timeAgo(now - 20_000, now)).toBe("Just now");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(timeAgo(now - 3 * HOUR, now)).toBe("3 h ago");
    expect(timeAgo(now - 30 * HOUR, now)).toBe("Yesterday");
    expect(timeAgo(now - 6 * 24 * HOUR, now, "UTC")).toBe("Dec 3");
  });
});

describe("rating answers", () => {
  it("rates, changes and removes a rating on the student's own answer", () => {
    const { db, a } = setup();
    const chat = createConversation(db, a, { question: "What is my GPA?" });
    addChatMessage(db, a, chat, "user", "What is my GPA?");
    addChatMessage(db, a, chat, "assistant", "3.4");
    const answer = listChat(db, a, chat).find((m) => m.role === "assistant")!;
    expect(answer.rating).toBeNull();
    expect(rateAnswer(db, a, answer.id, "down", "Wrong number").ok).toBe(true);
    expect(listChat(db, a, chat).find((m) => m.id === answer.id)!.rating).toBe("down");
    expect(rateAnswer(db, a, answer.id, "up", "Too long").ok).toBe(true); // reason only kept with a thumbs-down
    expect(listRatedAnswers(db)[0]).toMatchObject({ rating: "up", reason: null });
    expect(rateAnswer(db, a, answer.id, "down", "made up reason").ok).toBe(true);
    expect(listRatedAnswers(db)[0].reason).toBeNull();
    expect(rateAnswer(db, a, answer.id, null).ok).toBe(true);
    expect(listChat(db, a, chat).find((m) => m.id === answer.id)!.rating).toBeNull();
    expect(listRatedAnswers(db)).toHaveLength(0);
  });

  it("refuses another student's answer and the student's own questions", () => {
    const { db, a, b } = setup();
    const chat = createConversation(db, a, { question: "Hi" });
    addChatMessage(db, a, chat, "user", "Hi");
    addChatMessage(db, a, chat, "assistant", "Hello");
    const msgs = listChat(db, a, chat);
    const q = msgs.find((m) => m.role === "user")!;
    const answer = msgs.find((m) => m.role === "assistant")!;
    expect(rateAnswer(db, b, answer.id, "down").ok).toBe(false);
    expect(rateAnswer(db, a, q.id, "up").ok).toBe(false);
    expect(listRatedAnswers(db)).toHaveLength(0);
  });

  it("lists rated answers newest first with their question and no student", () => {
    const { db, a } = setup();
    const chat = createConversation(db, a, { question: "One" });
    const at = new Date("2026-12-09T10:00:00Z");
    for (const q of ["First question", "Second question"]) {
      addChatMessage(db, a, chat, "user", q, at);
      addChatMessage(db, a, chat, "assistant", `Answer to ${q}`, at); // same millisecond on purpose
    }
    const answers = listChat(db, a, chat).filter((m) => m.role === "assistant");
    const first = answers.find((m) => m.content.includes("First"))!;
    const second = answers.find((m) => m.content.includes("Second"))!;
    rateAnswer(db, a, first.id, "up", null, new Date("2026-12-09T11:00:00Z"));
    rateAnswer(db, a, second.id, "down", "Too long", new Date("2026-12-09T12:00:00Z"));
    const list = listRatedAnswers(db);
    expect(list.map((r) => r.question)).toEqual(["Second question", "First question"]);
    expect(list[0]).toMatchObject({ rating: "down", reason: "Too long", answer: "Answer to Second question" });
    expect(Object.keys(list[0])).not.toContain("studentId");
  });
});
