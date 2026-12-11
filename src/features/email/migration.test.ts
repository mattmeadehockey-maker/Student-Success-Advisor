import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

/** The 0059 backfill: every existing student gets preferences; the recap stays on only where the digest was on. */
describe("0059 email_engine backfill", () => {
  it("copies digest choices and gives everyone else a light cadence with the recap off", () => {
    const sql = fs.readFileSync(path.resolve(process.cwd(), "drizzle/0059_email_engine.sql"), "utf8");
    const parts = sql.split("--> statement-breakpoint").map((s) => s.trim());
    const sqlite = new Database(":memory:");
    sqlite.exec("create table students (id text primary key);");
    sqlite.exec(
      "create table digest_settings (id text, student_id text, enabled integer, token text);" +
        "insert into students values ('a'),('b'),('c');" +
        "insert into digest_settings values ('1','a',1,'tok-a'),('2','b',0,'tok-b');",
    );
    for (const p of parts) sqlite.exec(p);
    const rows = sqlite
      .prepare(
        "select student_id id, cadence, cadence_source src, kinds_off off, token from email_preferences order by student_id",
      )
      .all() as { id: string; cadence: string; src: string; off: string; token: string }[];
    expect(rows.map((r) => [r.id, r.cadence, r.src, r.off, r.token === "tok-a" || r.token === "tok-b"])).toEqual([
      ["a", "light", "default", "[]", true],
      ["b", "light", "default", '["weekly_recap"]', true],
      ["c", "light", "default", '["weekly_recap"]', false],
    ]);
    expect(rows[2].token).toMatch(/^[0-9a-f]{48}$/);
  });
});
