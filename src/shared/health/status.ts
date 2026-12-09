/**
 * Turns the health log and a few facts about the server into the green / amber / red tiles on the Admin page,
 * each with one plain sentence on what to do. Pure: everything it needs is passed in, so tests can check it.
 */

import type { HealthKind, KindSummary } from "./log";

export type Level = "good" | "warn" | "bad";

export interface Tile {
  key: "errors" | "backups" | "disk" | "email" | "sync" | "ai" | "signin" | "canvas";
  label: string;
  level: Level;
  /** What is happening, in a few words. */
  headline: string;
  /** What to do about it (empty when nothing is wrong). */
  hint: string;
}

export interface ServerFacts {
  /** Newest backup file's date as "YYYY-MM-DD", or null when there is none. */
  newestBackup: string | null;
  /** Free space on the data disk as a fraction (0 to 1), or null when unknown. */
  diskFree: number | null;
  /** Whether the email key is set. */
  emailConfigured: boolean;
  /** True in production, where a missing email key is a real problem. */
  production: boolean;
  /** Off-site backup: null when not set up, else how the last push went (day as "YYYY-MM-DD"). */
  offsite?: { lastOkDay: string | null; failure: string | null } | null;
  /** The latest nightly comparison of our grades with Canvas's own, or null when none has run. */
  canvasCompare?: { compared: number; differs: number } | null;
}

const DAY = 24 * 60 * 60 * 1000;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function ratioTile(s: KindSummary, key: Tile["key"], label: string, noun: [string, string], hint: string): Tile {
  const total = s.ok24 + s.failed24;
  if (total === 0) return { key, label, level: "good", headline: `No ${noun[1]} in the last day`, hint: "" };
  const share = s.failed24 / total;
  const level: Level =
    s.failed24 === 0 ? "good" : share >= 0.7 && s.failed24 >= 3 ? "bad" : share >= 0.3 ? "warn" : "good";
  const headline =
    s.failed24 === 0
      ? `${plural(total, noun[0])} today, all fine`
      : `${s.failed24} of ${plural(total, noun[0])} failed today`;
  return { key, label, level, headline, hint: level === "good" ? "" : hint };
}

export function healthTiles(summaries: KindSummary[], facts: ServerFacts, now: Date = new Date()): Tile[] {
  const by = (k: HealthKind) => summaries.find((s) => s.kind === k)!;
  const tiles: Tile[] = [];

  const err = by("error");
  tiles.push({
    key: "errors",
    label: "Site errors",
    level: err.failed24 >= 5 ? "bad" : err.failed24 >= 1 ? "warn" : "good",
    headline: err.failed24 === 0 ? "No errors today" : `${plural(err.failed24, "error")} today`,
    hint:
      err.failed24 === 0
        ? ""
        : `Something broke for a visitor${err.lastFailure ? ` (on ${err.lastFailure.source})` : ""}. If it keeps happening, tell whoever builds the site.`,
  });

  // Backups
  let backups: Tile;
  if (!facts.newestBackup) {
    backups = {
      key: "backups",
      label: "Backups",
      level: "bad",
      headline: "No backup yet",
      hint: "Your data has no safety copy in the app. Ask whoever runs the site to check the backup job.",
    };
  } else {
    const days = Math.floor((now.getTime() - Date.parse(`${facts.newestBackup}T00:00:00Z`)) / DAY);
    backups = {
      key: "backups",
      label: "Backups",
      level: days >= 3 ? "bad" : days >= 2 ? "warn" : "good",
      headline: days <= 0 ? "Backed up today" : `Last backup ${plural(days, "day")} ago`,
      hint: days >= 2 ? "Daily backups have stopped. Ask whoever runs the site to check the backup job." : "",
    };
    // The off-site copy only ever lifts a good tile to amber; it never makes a red alert on its own.
    const o = facts.offsite;
    if (backups.level === "good") {
      if (o === null)
        backups.hint =
          "No off-site copy yet, so the data is on one disk. See docs/deploy.md, section 5, to set one up.";
      else if (o) {
        const behind =
          o.lastOkDay === null ? Infinity : Math.floor((now.getTime() - Date.parse(`${o.lastOkDay}T00:00:00Z`)) / DAY);
        if (behind >= 2) {
          backups.level = "warn";
          backups.headline = "Off-site copy is behind";
          backups.hint = `${o.lastOkDay ? `The last off-site copy was ${plural(behind, "day")} ago.` : "No off-site copy has worked yet."}${o.failure ? ` It said: ${o.failure}` : ""} Ask whoever runs the site to check the storage settings.`;
        } else backups.hint = `Off-site copy: ${o.lastOkDay === facts.newestBackup ? "today" : o.lastOkDay}.`;
      }
    }
  }
  tiles.push(backups);

  // Our grades against Canvas's own (fresh scores only)
  const cc = facts.canvasCompare;
  if (cc && cc.compared > 0) {
    const share = cc.differs / cc.compared;
    tiles.push({
      key: "canvas",
      label: "Grades vs Canvas",
      level: cc.differs === 0 ? "good" : cc.differs >= 2 && share >= 0.25 ? "bad" : "warn",
      headline:
        cc.differs === 0
          ? `All ${plural(cc.compared, "course")} match Canvas`
          : `${cc.differs} of ${plural(cc.compared, "course")} differ from Canvas`,
      hint:
        cc.differs === 0
          ? ""
          : "Our grade maths or syllabus reading may be off for some courses (counts only; no names are kept). Tell whoever builds the site; students see an amber note on those courses.",
    });
  }

  // Disk
  if (facts.diskFree !== null) {
    const pct = Math.round(facts.diskFree * 100);
    tiles.push({
      key: "disk",
      label: "Storage space",
      level: facts.diskFree < 0.1 ? "bad" : facts.diskFree < 0.25 ? "warn" : "good",
      headline: `${pct}% free`,
      hint:
        facts.diskFree < 0.25
          ? "The site's disk is filling up. Add space in Fly (a one-line change) before it reaches 0%."
          : "",
    });
  }

  // Email
  if (facts.production && !facts.emailConfigured) {
    tiles.push({
      key: "email",
      label: "Email",
      level: "bad",
      headline: "Email is not set up",
      hint: "Nobody can confirm their address or reset a password. The email key is missing from Fly.",
    });
  } else {
    tiles.push(
      ratioTile(
        by("email"),
        "email",
        "Email",
        ["email", "emails"],
        "Resend is refusing or can't send. Check that the sending domain is verified and the key is valid at resend.com.",
      ),
    );
  }

  tiles.push(
    ratioTile(
      by("sync"),
      "sync",
      "Canvas syncs",
      ["sync", "syncs"],
      "Many Canvas syncs are failing. Often a student's token expired; if it is many students at once, Canvas may be down.",
    ),
  );
  tiles.push(
    ratioTile(
      by("ai"),
      "ai",
      "AI calls",
      ["AI call", "AI calls"],
      "Gemini calls are failing. These use students' own keys, so it is usually a quota or key problem, or a Gemini outage.",
    ),
  );

  const si = by("signin");
  tiles.push({
    key: "signin",
    label: "Sign-ins",
    level: si.failed24 >= 60 ? "bad" : si.failed24 >= 20 ? "warn" : "good",
    headline: `${plural(si.ok24, "sign-in")}, ${si.failed24} failed today`,
    hint:
      si.failed24 >= 20
        ? "Unusually many wrong passwords. Someone may be guessing; the site already slows them down."
        : "",
  });

  return tiles;
}

/** One plain-English line for the daily summary. */
export function summaryLine(tiles: Tile[]): string {
  const bad = tiles.filter((t) => t.level === "bad").length;
  const warn = tiles.filter((t) => t.level === "warn").length;
  if (bad) return `${plural(bad, "thing")} need${bad === 1 ? "s" : ""} attention now.`;
  if (warn) return `All running, with ${plural(warn, "thing")} worth a look.`;
  return "Everything is running normally.";
}
