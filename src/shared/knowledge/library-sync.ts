import "server-only";

/**
 * The school library's AI steps, run on the site's own key (they serve every student of a school, not one):
 * embedding new passages, reading a calendar's dates, and reading web documents again when they get old. Each step is
 * best-effort: a failure leaves the document searchable by keyword.
 */

import { db } from "@/shared/db/client";
import { createGeminiClient, toGeminiSchema } from "@/shared/gemini/client";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { serverEnv } from "@/shared/lib/env";
import { siteKey } from "@/shared/gemini/config";
import { embedderFor, embedModel } from "./embedder";
import { getLibraryDoc, libraryText, replaceLibraryText, staleWebDocs } from "./library";
import { readSchoolDates, replaceSchoolDates } from "./school-dates";
import { embedMissing } from "./store";
import { readWebAddress } from "./web-text";

/** The key the site's own AI work runs on; null when neither key is set. */
export function siteGeminiKey(): string | null {
  return siteKey() ?? serverEnv().geminiApiKey ?? null;
}

/** Embeds the library's new passages and, for a calendar, reads its dates again. Returns how many dates were found. */
export async function afterLibraryChange(docId: string): Promise<{ dates: number | null }> {
  const key = siteGeminiKey();
  const doc = getLibraryDoc(db, docId);
  if (!key || !doc) return { dates: null };
  return withAiScope({ studentId: null, feature: "library" }, async () => {
    let dates: number | null = null;
    if (doc.kind === "calendar") {
      try {
        const env = serverEnv();
        const client = createGeminiClient(key, { fallbackModel: env.geminiDocFallbackModel });
        const found = await readSchoolDates(libraryText(db, doc.id), async (system, userText, schema) => {
          const r = await client.generateJson({
            model: env.geminiDocModel,
            system,
            userText,
            schema: toGeminiSchema(schema),
            maxOutputTokens: 8_000,
            timeoutMs: 120_000,
          });
          return r.text;
        });
        replaceSchoolDates(db, doc.id, { school: doc.school, institutionId: doc.institutionId }, found);
        dates = found.length;
      } catch {
        // The calendar stays searchable; its dates just aren't on the fact sheet.
      }
    }
    try {
      await embedMissing(db, null, embedderFor(key), embedModel(), 1_000);
    } catch {
      // Embedded on a later question instead.
    }
    return { dates };
  });
}

/** Reads a web document's pages again. Returns a sentence for the admin. */
export async function refreshLibraryDoc(docId: string): Promise<{ ok: boolean; message: string }> {
  const doc = getLibraryDoc(db, docId);
  if (!doc?.sourceUrl) return { ok: false, message: "Only documents added from a web address can be read again." };
  try {
    const read = await readWebAddress(doc.sourceUrl, { followLinks: doc.followLinks });
    const changed = replaceLibraryText(db, doc.id, read.text);
    if (!changed) return { ok: true, message: `"${doc.title}" hasn't changed since it was last read.` };
    const { dates } = await afterLibraryChange(doc.id);
    return {
      ok: true,
      message: `Read "${doc.title}" again (${read.pages.length} page${read.pages.length === 1 ? "" : "s"}).${dates !== null ? ` Found ${dates} calendar dates.` : ""}`,
    };
  } catch {
    return { ok: false, message: `"${doc.title}" couldn't be read again. The copy from before is kept.` };
  }
}

/** The monthly job: reads again a few web documents that have gone a month without a read. */
export async function refreshStaleLibraryDocs(max = 5): Promise<number> {
  let n = 0;
  for (const doc of staleWebDocs(db).slice(0, max)) {
    const r = await refreshLibraryDoc(doc.id);
    if (r.ok) n++;
  }
  return n;
}
