"use server";

/**
 * Saving a school's connection settings, from the Admin page or from a setup link opened by the school's IT contact.
 * Either an admin (schoolId) or a live link token authorises the call; the link can only change connection settings.
 */

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/shared/auth/admin";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { clientAddress } from "@/shared/auth/client-ip";
import { limitedFor, recordHit, type Limit } from "@/shared/auth/rate-limit";
import { db } from "@/shared/db/client";
import { getSecretKey } from "@/shared/secrets/key";
import {
  saveCanvasSettings,
  saveSsoSettings,
  saveWorkdaySettings,
  testWorkday,
  type SettingsResult,
} from "./connection-settings";
import { createSetupLink, revokeSetupLinks, schoolForSetupToken } from "./setup-link";
import { listSchools } from "./schools";

export type SetupState = (SettingsResult & { link?: string }) | null;

const SETUP_TRIES: Limit = { name: "school-setup", max: 60, windowMs: 15 * 60_000 };
const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

/** Who is allowed to change this school's settings: an admin naming the school, or the holder of a live link. */
async function authorise(fd: FormData): Promise<{ schoolId: string; by: string } | { error: string }> {
  const token = text(fd, "token");
  if (token) {
    const ip = await clientAddress();
    if (limitedFor(SETUP_TRIES, ip) > 0) return { error: "Too many tries. Wait a little and try again." };
    recordHit(SETUP_TRIES, ip);
    const school = schoolForSetupToken(db, token);
    return school
      ? { schoolId: school.id, by: "school IT link" }
      : { error: "This link has expired. Ask for a new one." };
  }
  const admin = await requireAdmin();
  const school = listSchools(db).find((s) => s.id === text(fd, "schoolId"));
  return school ? { schoolId: school.id, by: admin.username } : { error: "That school no longer exists." };
}

const log = (by: string, action: string, schoolId: string) => {
  const name = listSchools(db).find((s) => s.id === schoolId)?.name;
  logAdminEvent(db, { actorAccountId: null, actorName: by, action, target: name });
};

async function run(fd: FormData, label: string, work: (schoolId: string) => SettingsResult | Promise<SettingsResult>) {
  const who = await authorise(fd);
  if ("error" in who) return { ok: false, message: who.error } satisfies SettingsResult;
  const result = await work(who.schoolId);
  if (result.ok) log(who.by, label, who.schoolId);
  revalidatePath("/admin/schools");
  return result;
}

export async function setupSso(_p: SetupState, fd: FormData): Promise<SetupState> {
  return run(fd, "saved the school sign-in settings", (id) =>
    saveSsoSettings(db, id, getSecretKey(), {
      tenantId: text(fd, "tenantId"),
      clientId: text(fd, "clientId"),
      clientSecret: text(fd, "clientSecret"),
      advisorGroupId: text(fd, "advisorGroupId"),
    }),
  );
}

export async function setupCanvas(_p: SetupState, fd: FormData): Promise<SetupState> {
  return run(fd, "saved the school Canvas address", (id) =>
    saveCanvasSettings(db, id, getSecretKey(), { baseUrl: text(fd, "baseUrl") }),
  );
}

export async function setupWorkday(_p: SetupState, fd: FormData): Promise<SetupState> {
  return run(fd, "saved the school Workday settings", async (id) => {
    const saved = saveWorkdaySettings(db, id, getSecretKey(), {
      reportUrl: text(fd, "reportUrl"),
      username: text(fd, "username"),
      password: text(fd, "password"),
      studentParam: text(fd, "studentParam"),
    });
    if (!saved.ok) return saved;
    const tested = await testWorkday(db, id, getSecretKey());
    return {
      ok: tested.ok,
      message: tested.ok ? "Saved. Workday accepted the integration user." : `Saved, but: ${tested.message}`,
    };
  });
}

/** Admin only: makes a 14-day setup link for a school's IT contact (the address is shown once). */
export async function adminMakeSetupLink(_p: SetupState, fd: FormData): Promise<SetupState> {
  const admin = await requireAdmin();
  const school = listSchools(db).find((s) => s.id === text(fd, "schoolId"));
  if (!school) return { ok: false, message: "That school no longer exists." };
  const { token, expiresAt } = createSetupLink(db, school.id);
  log(admin.username, "made a school setup link", school.id);
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return {
    ok: true,
    message: `Send this to the school's IT contact. It works until ${expiresAt.toLocaleDateString("en-US")} and can only change connection settings.`,
    link: `${base}/school-setup/${token}`,
  };
}

export async function adminRevokeSetupLinks(_p: SetupState, fd: FormData): Promise<SetupState> {
  const admin = await requireAdmin();
  const school = listSchools(db).find((s) => s.id === text(fd, "schoolId"));
  if (!school) return { ok: false, message: "That school no longer exists." };
  revokeSetupLinks(db, school.id);
  log(admin.username, "revoked school setup links", school.id);
  return { ok: true, message: "All setup links for this school are turned off." };
}
