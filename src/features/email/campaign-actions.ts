"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { accounts, emailCampaigns } from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import { sendEmail } from "@/shared/email/send";
import { parseAudience, resolveAudience, sendCampaign, sendTest } from "./campaigns";

const str = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? "")
    .trim()
    .slice(0, max);

/** A path on this site only, so a broadcast can't point anywhere else. */
const sitePath = (p: string) => (p.startsWith("/") && !p.startsWith("//") && !p.includes("\\") ? p : "/");

export async function saveCampaign(formData: FormData): Promise<void> {
  const admin = await requireOwner();
  const id = str(formData, "id", 64);
  const values = {
    name: str(formData, "name", 80) || "Untitled",
    subject: str(formData, "subject", 90),
    preheader: str(formData, "preheader", 120),
    body: str(formData, "body", 4000),
    ctaLabel: str(formData, "ctaLabel", 40) || "Open Student Success Advisor",
    ctaPath: sitePath(str(formData, "ctaPath", 200) || "/"),
    audience: parseAudience(
      formData.getAll("stage").map(String),
      str(formData, "tags", 200),
      str(formData, "excludeTags", 200),
    ),
  };
  if (id) {
    db.update(emailCampaigns).set(values).where(eq(emailCampaigns.id, id)).run();
  } else {
    const row = db
      .insert(emailCampaigns)
      .values({ ...values, createdBy: admin.username })
      .returning({ id: emailCampaigns.id })
      .get();
    revalidatePath("/owner/email/broadcasts");
    redirect(`/owner/email/broadcasts?c=${row.id}`);
  }
  revalidatePath("/owner/email/broadcasts");
  redirect(`/owner/email/broadcasts?c=${id}&saved=1`);
}

/** One copy to the signed-in admin's own address. */
export async function testCampaign(formData: FormData): Promise<void> {
  const admin = await requireOwner();
  const id = str(formData, "id", 64);
  const c = db.select().from(emailCampaigns).where(eq(emailCampaigns.id, id)).get();
  const me = db.select({ email: accounts.email }).from(accounts).where(eq(accounts.id, admin.accountId)).get();
  if (!c || !me) redirect("/owner/email/broadcasts");
  const res = await sendTest(c, emailConfig(), me.email, sendEmail);
  redirect(`/owner/email/broadcasts?c=${id}&test=${res.ok ? "sent" : "failed"}`);
}

/** Sends to the audience, but only when the admin typed "SEND <count>" with the count they were shown. */
export async function sendCampaignNow(formData: FormData): Promise<void> {
  await requireOwner();
  const id = str(formData, "id", 64);
  const c = db.select().from(emailCampaigns).where(eq(emailCampaigns.id, id)).get();
  if (!c) redirect("/owner/email/broadcasts");
  const count = resolveAudience(db, c.audience).length;
  if (str(formData, "confirm", 20) !== `SEND ${count}`) redirect(`/owner/email/broadcasts?c=${id}&err=confirm`);
  const res = await sendCampaign(db, c, emailConfig(), sendEmail);
  revalidatePath("/owner/email/broadcasts");
  redirect(
    `/owner/email/broadcasts?c=${id}&${"error" in res ? `err=${encodeURIComponent(res.error)}` : `done=${res.sent + res.dryRun}`}`,
  );
}
