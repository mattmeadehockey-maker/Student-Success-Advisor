/**
 * The Node-only half of instrumentation.ts (kept apart so the edge build never tries to bundle the database).
 * Runs once when the server starts. Connects the site's health log to the places that can't reach the database
 * themselves (the Gemini client) and records server errors (route and error name only, never what was in the page).
 */

export async function registerNode() {
  const [{ db }, { logHealth }, { setGeminiObserver, setGeminiUsageObserver }, { recordAiUsage }, { currentAiScope }] =
    await Promise.all([
      import("@/shared/db/client"),
      import("@/shared/health/log"),
      import("@/shared/gemini/client"),
      import("@/shared/gemini/cost"),
      import("@/shared/gemini/usage-scope"),
    ]);
  setGeminiObserver((e) => logHealth(db, { kind: "ai", ok: e.ok, source: e.source, detail: e.detail }));
  // The cost meter: each call's tokens, filed under the student and feature it was made for.
  setGeminiUsageObserver((u) => recordAiUsage(db, currentAiScope(), u));
  await sweepStuckReads();
  if (process.env.NODE_ENV === "production") {
    startAlertChecks();
    startDigestJob();
    startEmailEngine();
    startLibraryRefresh();
  }
}

/** A restart mid-read leaves a document "extracting" forever; mark those failed so Retry shows up. */
async function sweepStuckReads() {
  try {
    const [{ db }, { sweepStuckExtractions }] = await Promise.all([
      import("@/shared/db/client"),
      import("@/shared/gemini/stuck"),
    ]);
    sweepStuckExtractions(db, new Date());
  } catch {
    // Not worth stopping start-up.
  }
}

const g = globalThis as unknown as { __alertTimer?: NodeJS.Timeout };

/** Every 30 minutes, email the admins if something has turned red (at most once per problem per day). */
function startAlertChecks() {
  if (g.__alertTimer) return;
  const check = async () => {
    try {
      const [
        { db },
        { healthSummary },
        { healthTiles },
        { readServerFacts },
        { sendUrgentAlerts },
        { sendEmail },
        { emailConfig },
      ] = await Promise.all([
        import("@/shared/db/client"),
        import("@/shared/health/log"),
        import("@/shared/health/status"),
        import("@/shared/health/facts"),
        import("@/shared/health/alerts"),
        import("@/shared/email/send"),
        import("@/shared/email/config"),
      ]);
      const { rollUp } = await import("@/shared/health/daily");
      rollUp(db);
      await sendUrgentAlerts(db, healthTiles(healthSummary(db), readServerFacts()), sendEmail, emailConfig().appUrl);
    } catch {
      // Shows up on the Admin page as a site error.
      const [{ db }, { logHealth }] = await Promise.all([import("@/shared/db/client"), import("@/shared/health/log")]);
      logHealth(db, { kind: "error", ok: false, source: "alert check", detail: "check failed" });
    }
  };
  g.__alertTimer = setInterval(check, 30 * 60_000);
  g.__alertTimer.unref();
  setTimeout(check, 2 * 60_000).unref();
}

const dg = globalThis as unknown as { __digestTimer?: NodeJS.Timeout };

/** Every 30 minutes, send the weekly digest to students whose local time is Sunday evening (once a week each). */
function startDigestJob() {
  if (dg.__digestTimer) return;
  const tick = async () => {
    try {
      const [{ db }, { sendDueDigests }, { sendEmail }, { emailConfig }] = await Promise.all([
        import("@/shared/db/client"),
        import("@/shared/digest/store"),
        import("@/shared/email/send"),
        import("@/shared/email/config"),
      ]);
      await sendDueDigests(db, sendEmail, emailConfig());
    } catch {
      const [{ db }, { logHealth }] = await Promise.all([import("@/shared/db/client"), import("@/shared/health/log")]);
      logHealth(db, { kind: "error", ok: false, source: "weekly digest", detail: "digest job failed" });
    }
  };
  dg.__digestTimer = setInterval(tick, 30 * 60_000);
  dg.__digestTimer.unref();
  setTimeout(tick, 5 * 60_000).unref();
}

const eg = globalThis as unknown as { __emailEngineTimer?: NodeJS.Timeout };

/**
 * Every 15 minutes, let the email engine decide what (if anything) each student should get. Admin → Email's mode
 * switch controls it: "off" (the default) makes this a no-op.
 */
function startEmailEngine() {
  if (eg.__emailEngineTimer) return;
  const tick = async () => {
    try {
      const [{ db }, { runEmailEngine }, { sendEmail }, { emailConfig }] = await Promise.all([
        import("@/shared/db/client"),
        import("@/features/email/run"),
        import("@/shared/email/send"),
        import("@/shared/email/config"),
      ]);
      await runEmailEngine({ db, send: sendEmail, cfg: emailConfig() });
    } catch {
      const [{ db }, { logHealth }] = await Promise.all([import("@/shared/db/client"), import("@/shared/health/log")]);
      logHealth(db, { kind: "error", ok: false, source: "email engine", detail: "email engine tick failed" });
    }
  };
  eg.__emailEngineTimer = setInterval(tick, 15 * 60_000);
  eg.__emailEngineTimer.unref();
  setTimeout(tick, 7 * 60_000).unref();
}

const lg = globalThis as unknown as { __libraryTimer?: NodeJS.Timeout };

/** Once a day, read again the school library's web pages that are a month old (a few at a time). */
function startLibraryRefresh() {
  if (lg.__libraryTimer) return;
  const tick = async () => {
    try {
      const { refreshStaleLibraryDocs } = await import("@/shared/knowledge/library-sync");
      await refreshStaleLibraryDocs();
    } catch {
      const [{ db }, { logHealth }] = await Promise.all([import("@/shared/db/client"), import("@/shared/health/log")]);
      logHealth(db, { kind: "error", ok: false, source: "library refresh", detail: "refresh job failed" });
    }
  };
  lg.__libraryTimer = setInterval(tick, 24 * 60 * 60_000);
  lg.__libraryTimer.unref();
  setTimeout(tick, 15 * 60_000).unref();
}

export async function reportRequestError(err: unknown, request: { path: string }) {
  const [{ db }, { logHealth }] = await Promise.all([import("@/shared/db/client"), import("@/shared/health/log")]);
  const name = err instanceof Error ? err.name : "Error";
  // Route only: ids in the path are swapped out, and the query string is dropped.
  const route = request.path
    .split("?")[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id");
  logHealth(db, { kind: "error", ok: false, source: route, detail: name });
}
