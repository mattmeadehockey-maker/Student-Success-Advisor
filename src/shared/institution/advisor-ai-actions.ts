"use server";

/** An advisor's question to the AI about their own students (feature A). The institution's Gemini key pays for it. */

import { requireAdvisorOf, requireAdvisorRole, staffReadOnly } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { createGeminiClient } from "@/shared/gemini/client";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { serverEnv } from "@/shared/lib/env";
import { getSecretKey } from "@/shared/secrets/key";
import { advisorInstitutionFor } from "./advisor";
import { askAboutStudents } from "./advisor-ai";
import { connectionInfo, connectionSecret } from "./connections";

export type AskState = { ok: true; answer: string; question: string } | { ok: false; message: string } | null;

const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

export async function askAdvisorAi(_p: AskState, fd: FormData): Promise<AskState> {
  const studentId = text(fd, "studentId");
  const me = studentId ? await requireAdvisorOf(studentId) : await requireAdvisorRole();
  if (staffReadOnly(me))
    return { ok: false, message: "This is read only right now (a support view, or the license is ending)." };
  const institution = advisorInstitutionFor(db, me.accountId);
  if (!institution) return { ok: false, message: "Your students appear here once the data agreement is in place." };
  if (institution.status === "ended" || institution.status === "closed")
    return { ok: false, message: `${institution.name}'s license has ended.` };
  const info = connectionInfo(db, institution.id, "gemini");
  const apiKey =
    info?.secretSet && info.status !== "failed" ? connectionSecret(db, institution.id, "gemini", getSecretKey()) : null;
  if (!apiKey) return { ok: false, message: "The AI isn't set up for your institution yet. Ask your Administrator." };
  const question = text(fd, "question");
  const r = await withAiScope({ studentId: null, feature: "advisor" }, () =>
    askAboutStudents(
      db,
      { advisorAccountId: me.accountId, institutionId: institution.id, question, studentId: studentId || null },
      { client: createGeminiClient(apiKey), model: serverEnv().geminiModel },
    ),
  );
  return r.ok ? { ok: true, answer: r.answer, question } : r;
}
