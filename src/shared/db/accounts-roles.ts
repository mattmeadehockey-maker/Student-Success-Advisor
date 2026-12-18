/**
 * Separates staff from students in `accounts` (restructure plan, Phase 2, section 5.2). Adds `role`, makes `student_id`
 * optional, renames `is_admin` to `is_owner`, and adds the personal-email columns, with the rule that a student account
 * always has a student record and a staff account never does (a CHECK).
 *
 * SQLite can't loosen NOT NULL in place, so `accounts` is rebuilt the way SQLite's documentation prescribes. That has to
 * happen outside a migration (which runs in a transaction, where switching foreign keys off does nothing, and dropping
 * `accounts` would erase its sessions). Does nothing once `role` exists, so it is safe on every start.
 *
 * Accounts that were advisors (rows in `institution_staff`, copied from the old `school_advisors` by migration 0076) become
 * staff and lose their student record, but only if that record is empty. A staff account whose student record has courses
 * is kept as a student and its staff row is removed (the names come back in `keptAsStudent`), so no real data is ever deleted by this step.
 */

import type Database from "better-sqlite3";

export interface RolesResult {
  rebuilt: boolean;
  convertedToStaff: number;
  keptAsStudent: string[];
}

const NEW_TABLE = `CREATE TABLE \`accounts_new\` (
  \`id\` text PRIMARY KEY NOT NULL,
  \`role\` text DEFAULT 'student' NOT NULL,
  \`student_id\` text,
  \`username\` text NOT NULL,
  \`email\` text NOT NULL,
  \`password_hash\` text NOT NULL,
  \`must_change_password\` integer DEFAULT false NOT NULL,
  \`email_verified_at\` integer,
  \`is_owner\` integer DEFAULT false NOT NULL,
  \`disabled_at\` integer,
  \`signup_ref\` text,
  \`personal_email\` text,
  \`personal_email_verified_at\` integer,
  \`totp_secret\` text,
  \`totp_enabled_at\` integer,
  \`totp_last_step\` integer,
  \`recovery_codes\` text,
  \`created_at\` integer DEFAULT (unixepoch() * 1000) NOT NULL,
  FOREIGN KEY (\`student_id\`) REFERENCES \`students\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  CHECK ((\`role\` = 'student') = (\`student_id\` IS NOT NULL))
)`;

/** Only a staff account may have a staff row (the database refuses it otherwise). */
const STAFF_TRIGGER = `CREATE TRIGGER IF NOT EXISTS institution_staff_needs_staff_account
BEFORE INSERT ON institution_staff
WHEN (SELECT role FROM accounts WHERE id = NEW.account_id) IS NOT 'staff'
BEGIN SELECT RAISE(ABORT, 'Only a staff account can be added to an institution staff.'); END`;

export function splitStaffFromStudents(sqlite: Database.Database): RolesResult {
  const result = rebuild(sqlite);
  sqlite.exec(STAFF_TRIGGER);
  return result;
}

function rebuild(sqlite: Database.Database): RolesResult {
  const cols = sqlite.pragma("table_info(accounts)") as { name: string }[];
  if (cols.some((c) => c.name === "role")) return { rebuilt: false, convertedToStaff: 0, keptAsStudent: [] };

  let converted = 0;
  const kept: string[] = [];
  sqlite.pragma("foreign_keys = OFF");
  try {
    sqlite.pragma("busy_timeout = 15000");
    sqlite.exec("BEGIN IMMEDIATE");
    // Another process (a build worker, a second start) may have finished the rebuild while this one waited for the lock.
    if ((sqlite.pragma("table_info(accounts)") as { name: string }[]).some((c) => c.name === "role")) {
      sqlite.exec("COMMIT");
      return { rebuilt: false, convertedToStaff: 0, keptAsStudent: [] };
    }
    try {
      sqlite.exec(NEW_TABLE);
      sqlite.exec(
        `INSERT INTO accounts_new (id, role, student_id, username, email, password_hash, must_change_password, email_verified_at, is_owner, disabled_at, signup_ref, created_at)
         SELECT id, 'student', student_id, username, email, password_hash, must_change_password, email_verified_at, is_admin, disabled_at, signup_ref, created_at FROM accounts`,
      );
      sqlite.exec("DROP TABLE accounts");
      sqlite.exec("ALTER TABLE accounts_new RENAME TO accounts");
      sqlite.exec("CREATE UNIQUE INDEX `accounts_username_unique` ON `accounts` (lower(`username`))");
      sqlite.exec("CREATE UNIQUE INDEX `accounts_email_unique` ON `accounts` (lower(`email`))");
      sqlite.exec("CREATE UNIQUE INDEX `accounts_student_id_unique` ON `accounts` (`student_id`)");
      sqlite.exec(
        "CREATE UNIQUE INDEX `accounts_personal_email_unique` ON `accounts` (lower(`personal_email`)) WHERE `personal_email` IS NOT NULL",
      );

      // Former advisors become staff: no student record, and only when that record is empty.
      const staff = sqlite
        .prepare(
          `SELECT a.id AS accountId, a.username AS username, a.student_id AS studentId,
                  (SELECT count(*) FROM courses c WHERE c.student_id = a.student_id) AS courses
           FROM institution_staff f JOIN accounts a ON a.id = f.account_id`,
        )
        .all() as { accountId: string; username: string; studentId: string; courses: number }[];
      for (const s of staff) {
        if (s.courses > 0) {
          kept.push(s.username);
          sqlite.prepare("DELETE FROM institution_staff WHERE account_id = ?").run(s.accountId);
          continue;
        }
        sqlite.prepare("UPDATE accounts SET role = 'staff', student_id = NULL WHERE id = ?").run(s.accountId);
        sqlite.prepare("DELETE FROM students WHERE id = ?").run(s.studentId); // its (empty) data cascades
        converted++;
      }

      const broken = sqlite.pragma("foreign_key_check") as unknown[];
      if (broken.length > 0) throw new Error("Foreign key check failed after rebuilding accounts.");
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  } finally {
    sqlite.pragma("foreign_keys = ON");
  }
  return { rebuilt: true, convertedToStaff: converted, keptAsStudent: kept };
}
