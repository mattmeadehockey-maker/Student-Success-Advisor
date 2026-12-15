/**
 * Each institution's advising booking page, kept as data (school_settings) so a new institution is a setting, not code. A
 * student gets their institution's link by matching their profile institution to the setting's institution (schoolsMatch). No Next
 * imports, so tests use an in-memory database.
 */

import { asc } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { schoolSettings } from "@/shared/db/schema";
import { institutionIdForName, isForAudience, studentAudience } from "@/shared/knowledge/store";

export interface BookingLink {
  url: string;
  /** What the institution calls it ("Advisor Link"), or "the booking page". */
  label: string;
  school: string;
}

/** An https link, or an empty value to remove it. */
export function checkBookingUrl(raw: string): { ok: true; url: string | null } | { ok: false; message: string } {
  const value = raw.trim();
  if (!value) return { ok: true, url: null };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, message: "That isn't a web address." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "Use an https:// address." };
  if (value.length > 500) return { ok: false, message: "That address is too long." };
  return { ok: true, url: url.toString() };
}

export function listSchoolSettings(db: Db) {
  return db.select().from(schoolSettings).orderBy(asc(schoolSettings.school)).all();
}

/** Saves (or, with a null url, clears) an institution's booking page. */
export function setBookingLink(db: Db, school: string, url: string | null, label: string | null): void {
  const name = school.trim().slice(0, 120);
  if (!name) return;
  const bookingLabel = label?.trim().slice(0, 60) || null;
  // A name that means a customer institution is kept by that institution's id.
  const institutionId = institutionIdForName(db, name);
  db.insert(schoolSettings)
    .values({ institutionId, school: name, bookingUrl: url, bookingLabel })
    .onConflictDoUpdate({
      target: schoolSettings.school,
      set: { institutionId, bookingUrl: url, bookingLabel, updatedAt: new Date() },
    })
    .run();
}

/** The booking page for a student's institution, or null when it has none (or they gave no institution). */
export function bookingLinkFor(db: Db, studentId: string): BookingLink | null {
  const aud = studentAudience(db, studentId);
  if (!aud.school) return null;
  const row = listSchoolSettings(db).find((s) => s.bookingUrl && isForAudience(s, aud));
  return row?.bookingUrl
    ? { url: row.bookingUrl, label: row.bookingLabel ?? "the booking page", school: row.school }
    : null;
}
