/**
 * "Download my data": one ZIP with a JSON file per table the student owns, plus their uploaded PDFs. Every query is
 * scoped to the student. Passwords, tokens and encrypted secrets are never included (README.txt in the ZIP says so).
 * No `server-only` import, so tests run it on an in-memory database.
 */

import fs from "node:fs";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import type { Db } from "@/shared/db/connection";

/** Tables that have a student_id column: every row of the student's own is exported. */
const BY_STUDENT = "student_id = ?";

/** Tables with no student_id, reached through the student's courses, assignments or journal entries. */
const OWN_COURSES = "course_id in (select id from courses where student_id = ?)";
const CHILDREN: Record<string, string> = {
  assignments: OWN_COURSES,
  grading_categories: OWN_COURSES,
  grade_rules: OWN_COURSES,
  grade_scale_entries: OWN_COURSES,
  key_dates: OWN_COURSES,
  tasks: OWN_COURSES,
  subtask_plans:
    "assignment_id in (select a.id from assignments a join courses c on c.id = a.course_id where c.student_id = ?)",
  announcements:
    "id in (select announcement_id from announcement_recipients where student_id = ?) and retracted_at is null",
  journal_entry_courses: "entry_id in (select id from journal_entries where student_id = ?)",
};

/** Tables that are not the student's data, with why. A test fails when a table is in neither list. */
export const NOT_EXPORTED: Record<string, string> = {
  __drizzle_migrations: "the database's own bookkeeping",
  admin_events: "the site owner's activity log",
  advisor_activity: "what an advisor asked the AI about students: the advisor's and the institution's record, not the student's",
  institution_events: "the institution's record of what support did, not about one student",
  cost_entries: "the site owner's costs",
  daily_stats: "site-wide day counts, not about one student",
  admin_segments: "the site owner's saved filters",
  email_campaigns: "announcements the site owner wrote",
  student_tags: "labels the site owner put on accounts",
  student_segments: "what the email engine worked out (stage and engagement); recomputed daily",
  email_kind_settings: "site-wide email settings set by the site owner",
  email_suppressions: "addresses that bounced or complained, kept for the whole site",
  email_tokens: "one-time email links (secrets)",
  health_events: "site error log",
  invites: "invite codes (secrets); links you made are listed in the app",
  knowledge_chunks: "the Advisor's search index, rebuilt from the data that is exported",
  knowledge_vectors:
    "the Advisor's search index (numbers for searching by meaning), rebuilt from the data that is exported",
  knowledge_fts: "the search index's word list",
  knowledge_fts_config: "the search index's word list",
  knowledge_fts_content: "the search index's word list",
  knowledge_fts_data: "the search index's word list",
  knowledge_fts_docsize: "the search index's word list",
  knowledge_fts_idx: "the search index's word list",
  library_docs: "institution documents added by the site owner",
  school_settings: "booking pages set by the site owner",
  institutions: "customer institutions set up by the site owner",
  institution_connections: "institution connection settings and encrypted keys, set by the site owner",
  institution_setup_links: "private setup links for an institution, made by the site owner",
  sso_identities: "which school sign-in belongs to which account",
  advisor_notes: "an advisor's private notes; the student can't see them, so they are not in the student's download",
  advisor_assignment_history: "the institution's record of who advised whom",
  student_groups: "groups the institution made; a student's own labels are listed with their membership",
  institution_requests: "requests from institutions asking for access; not about a student",
  institution_staff: "which accounts are advisors or administrators of an institution; staff have no student data",
  school_dates: "dates from school calendars added by the site owner",
  push_subscriptions: "phone alert addresses and keys (secrets); turn them off in Settings",
  page_visits: "site-wide visit counts, not about one student",
  sessions: "sign-in sessions (secrets)",
  shared_syllabi: "setups classmates chose to share; they hold no student ID, so none is yours to export",
  site_settings: "site-wide settings",
};

/** Columns never exported: passwords, tokens, and anything stored encrypted. */
const SECRET_COLUMN = /password|token|secret|_enc$/i;

export interface ExportFile {
  name: string;
  data: Buffer;
}

export interface TableExport {
  table: string;
  rows: Record<string, unknown>[];
  /** Columns left out because they hold secrets. */
  omitted: string[];
}

function tableNames(db: Db): string[] {
  return (
    db.$client
      .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name")
      .all() as { name: string }[]
  ).map((r) => r.name);
}

function columnsOf(db: Db, table: string): string[] {
  return (db.$client.prepare(`select name from pragma_table_info('${table}')`).all() as { name: string }[]).map(
    (c) => c.name,
  );
}

/** Every table the export covers, found from the database itself so a new student table is picked up. */
export function exportedTables(db: Db): string[] {
  return tableNames(db).filter((t) => !(t in NOT_EXPORTED));
}

/** Tables the export cannot place (no student_id, not a known child, not excluded). Empty when the list is complete. */
export function unplacedTables(db: Db): string[] {
  return exportedTables(db).filter(
    (t) => t !== "students" && !(t in CHILDREN) && !columnsOf(db, t).includes("student_id"),
  );
}

export function exportTables(db: Db, studentId: string): TableExport[] {
  const out: TableExport[] = [];
  for (const table of exportedTables(db)) {
    let where: string;
    if (table === "students") where = "id = ?";
    else if (table in CHILDREN) where = CHILDREN[table];
    else if (columnsOf(db, table).includes("student_id")) where = BY_STUDENT;
    else continue; // reported by unplacedTables, and a test fails on it
    const cols = columnsOf(db, table);
    const keep = cols.filter((c) => !SECRET_COLUMN.test(c));
    const rows = db.$client
      .prepare(`select ${keep.map((c) => `"${c}"`).join(", ")} from "${table}" where ${where}`)
      .all(studentId) as Record<string, unknown>[];
    out.push({ table, rows, omitted: cols.filter((c) => SECRET_COLUMN.test(c)) });
  }
  return out;
}

function listFiles(dir: string, rel = ""): string[] {
  const here = path.join(dir, rel);
  if (!fs.existsSync(here)) return [];
  return fs.readdirSync(here, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, r) : [r];
  });
}

const README = (omitted: string[], when: Date) => `Your data from Student Success Advisor
Exported ${when.toISOString()}

Each .json file in data/ is one table: a list of your rows. Your uploaded PDFs are in uploads/.

Left out on purpose: your password (even the scrambled form), sign-in sessions, email links, and your saved Canvas and
Gemini secrets. They are never exported. Columns omitted: ${omitted.length ? omitted.join(", ") : "none"}.
`;

/** The files of one student's export (JSON per table, README, uploads). */
export function exportFiles(db: Db, studentId: string, uploadsRoot: string, now: Date = new Date()): ExportFile[] {
  const tables = exportTables(db, studentId);
  const files: ExportFile[] = tables.map((t) => ({
    name: `data/${t.table}.json`,
    data: Buffer.from(`${JSON.stringify(t.rows, null, 2)}\n`),
  }));
  const omitted = tables.flatMap((t) => t.omitted.map((c) => `${t.table}.${c}`));
  files.unshift({ name: "README.txt", data: Buffer.from(README(omitted, now)) });
  const own = path.join(uploadsRoot, studentId);
  for (const rel of listFiles(own)) files.push({ name: `uploads/${rel}`, data: fs.readFileSync(path.join(own, rel)) });
  return files;
}

/** A ZIP file (deflate where it helps), built in memory. */
export function buildZip(files: ExportFile[], now: Date = new Date()): Buffer {
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name);
    const packed = deflateRawSync(f.data);
    const deflated = packed.length < f.data.length;
    const body = deflated ? packed : f.data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(deflated ? 8 : 0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc32(f.data), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, body);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(deflated ? 8 : 0, 10);
    entry.writeUInt16LE(dosTime, 12);
    entry.writeUInt16LE(dosDate, 14);
    entry.writeUInt32LE(crc32(f.data), 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(f.data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + name.length + body.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

/** The whole download. */
export function buildExport(db: Db, studentId: string, uploadsRoot: string, now: Date = new Date()): Buffer {
  return buildZip(exportFiles(db, studentId, uploadsRoot, now), now);
}
