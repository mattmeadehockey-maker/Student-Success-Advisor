import "server-only";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { students } from "@/lib/db/schema";

/**
 * Whether this student is the person who set the app up (the oldest student). Only that account may
 * fall back to keys and links in `.env.local`; everyone else uses what they saved in Settings.
 */
export function isSetupOwner(studentId: string): boolean {
  const owner = db.select({ id: students.id }).from(students).orderBy(asc(students.createdAt)).limit(1).get();
  return owner?.id === studentId;
}
