import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { db } from "@/shared/db/client";
import { adminBulkTag, adminSetBudget, adminSetKind, adminSetMode } from "@/features/email/admin-actions";
import { findStudents, outcomeCounts, recentLog } from "@/features/email/admin-queries";
import { CADENCE_INFO, DEFAULTS, KINDS } from "@/features/email/kinds";
import { getSegment, STAGES, STAGE_LABELS } from "@/features/email/segments";
import { ensurePrefs } from "@/features/email/store";
import {
  ENGINE_MODES,
  getEngineMode,
  getKindOverrides,
  getMinGapHours,
  getWeeklyBudget,
} from "@/features/email/settings";
import { tagsByStudent } from "@/features/email/tags";
import { emailMetrics } from "@/features/email/tracking";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const MODE_HELP: Record<string, string> = {
  off: "Nothing is decided or sent.",
  dry_run: "Decides and logs what it would send, sends nothing. Start here.",
  admins_only: "Sends for admin accounts only.",
  live: "Sends to everyone who qualifies.",
};

const pct = (n: number) => `${Math.round(n * 100)}%`;
const stamp = (d: Date) =>
  d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function AdminEmailPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading label="email" />}>
      <Console searchParams={searchParams} />
    </Suspense>
  );
}

async function Console({ searchParams }: Props) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const mode = getEngineMode(db);
  const overrides = getKindOverrides(db);
  const metrics = new Map(emailMetrics(db, 30).map((m) => [m.kind, m]));
  const counts = outcomeCounts(db, 7);
  const found = q ? findStudents(db, q) : [];
  const log = recentLog(db, { limit: 40 });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Engine</h2>
        <form action={adminSetMode} className="flex flex-wrap items-center gap-2">
          {ENGINE_MODES.map((m) => (
            <Button key={m} name="mode" value={m} type="submit" variant={m === mode ? "default" : "outline"} size="sm">
              {m.replace("_", " ")}
            </Button>
          ))}
        </form>
        <p className="text-sm text-muted-foreground">
          Now: <b>{mode.replace("_", " ")}</b>. {MODE_HELP[mode]} Last 7 days: {counts.byStatus.sent ?? 0} sent,{" "}
          {counts.byStatus.dry_run ?? 0} dry-run, {counts.byStatus.skipped ?? 0} held back,{" "}
          {counts.byStatus.failed ?? 0} failed.
        </p>
        {counts.reasons.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Held back because: {counts.reasons.map((r) => `${r.reason} (${r.n})`).join(", ")}.
          </p>
        )}
        <form action={adminSetBudget} className="flex flex-wrap items-end gap-2 text-sm">
          <label className="grid gap-1">
            Emails per week at Normal
            <Input name="weekly" type="number" min={0} max={7} defaultValue={getWeeklyBudget(db)} className="w-24" />
          </label>
          <label className="grid gap-1">
            Hours between emails
            <Input name="gap" type="number" min={0} max={240} defaultValue={getMinGapHours(db)} className="w-24" />
          </label>
          <Button type="submit" size="sm" variant="outline">
            Save
          </Button>
          <span className="text-muted-foreground">
            Light = {CADENCE_INFO.light.weeklyBudget}/week, Minimal = 1 per 2 weeks. Defaults {DEFAULTS.weeklyBudget}{" "}
            and {DEFAULTS.minGapHours}h.
          </span>
        </form>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Rollout</h2>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Dry run for about 3 days. Check the log below: is the mix of sent and held back what you would want?</li>
          <li>Admins only for a week (tag a few friendly students beta and use broadcasts to them first).</li>
          <li>Live. After 30 days compare return rates by type and turn off anything under about 5%.</li>
        </ol>
        <p className="text-muted-foreground">
          Before going live: set the RESEND_WEBHOOK_SECRET secret and add the webhook in Resend so bounces and spam
          complaints stop further email, and decide on a postal address for the footer.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Email types</h2>
        <p className="text-sm text-muted-foreground">
          Last 30 days. Return = back on the site within 3 days of the send.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-3">Type</th>
                <th className="pr-3">Sent</th>
                <th className="pr-3">Clicked</th>
                <th className="pr-3">Returned</th>
                <th className="pr-3">Settings</th>
                <th>Preview</th>
              </tr>
            </thead>
            <tbody>
              {KINDS.map((k) => {
                const m = metrics.get(k.key);
                const o = overrides[k.key];
                return (
                  <tr key={k.key} className="border-t align-top">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{k.label}</div>
                      <div className="text-xs text-muted-foreground">{k.description}</div>
                    </td>
                    <td className="pr-3">{m?.sent ?? 0}</td>
                    <td className="pr-3">{m ? `${m.clicked} (${pct(m.clickRate)})` : "-"}</td>
                    <td className="pr-3">{m ? `${m.returned} (${pct(m.returnRate)})` : "-"}</td>
                    <td className="pr-3">
                      <form action={adminSetKind} className="flex flex-wrap items-center gap-1">
                        <input type="hidden" name="kind" value={k.key} />
                        <label className="flex items-center gap-1">
                          <input type="checkbox" name="enabled" defaultChecked={o?.enabled ?? true} /> on
                        </label>
                        <Input
                          name="gap"
                          type="number"
                          min={0}
                          placeholder="gap h"
                          defaultValue={o?.minGapHours ?? ""}
                          className="h-7 w-20"
                        />
                        <Input
                          name="max"
                          type="number"
                          min={0}
                          placeholder="max"
                          defaultValue={o?.maxPerWindow ?? ""}
                          className="h-7 w-16"
                        />
                        <Input
                          name="days"
                          type="number"
                          min={0}
                          placeholder="days"
                          defaultValue={o?.windowDays ?? ""}
                          className="h-7 w-16"
                        />
                        <Button type="submit" size="sm" variant="outline" className="h-7">
                          Save
                        </Button>
                      </form>
                    </td>
                    <td>
                      <a className="underline" href={`/admin/email/preview/${k.key}`} target="_blank" rel="noreferrer">
                        preview
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Students</h2>
        <form className="flex gap-2">
          <Input name="q" defaultValue={q} placeholder="Username, email or name (4+ letters)" className="max-w-sm" />
          <Button type="submit" size="sm" variant="outline">
            Find
          </Button>
        </form>
        {found.map((s) => {
          const seg = getSegment(db, s.studentId);
          const prefs = ensurePrefs(db, s.studentId);
          const tags = tagsByStudent(db, [s.studentId]).get(s.studentId) ?? [];
          return (
            <div key={s.studentId} className="space-y-2 rounded-lg border p-3 text-sm">
              <div className="font-medium">
                {s.username} <span className="text-muted-foreground">{s.email}</span>
              </div>
              <div className="text-muted-foreground">
                {STAGE_LABELS[seg.stage]} · engagement {seg.engagement} · {prefs.cadence} ({prefs.cadenceSource}) ·
                tags: {tags.join(", ") || "none"}
                {prefs.unsubscribedAt ? " · unsubscribed" : ""}
                {prefs.kindsOff.length ? ` · off: ${prefs.kindsOff.join(", ")}` : ""}
              </div>
              <LogTable rows={recentLog(db, { studentId: s.studentId, limit: 15 })} showWho={false} />
            </div>
          );
        })}
        <form action={adminBulkTag} className="flex flex-wrap items-center gap-2 text-sm">
          Tag everyone in
          <select name="stage" className="h-8 rounded-md border bg-background px-2">
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABELS[s]}
              </option>
            ))}
          </select>
          with
          <Input name="tag" placeholder="tag" className="h-8 w-32" />
          <label className="flex items-center gap-1">
            <input type="checkbox" name="remove" /> remove instead
          </label>
          <Button type="submit" size="sm" variant="outline">
            Apply
          </Button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Broadcasts</h2>
        <p className="text-sm">
          <a className="underline" href="/admin/email/broadcasts">
            Write and send a one-off announcement
          </a>
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Log</h2>
        <LogTable rows={log} showWho />
      </section>
    </div>
  );
}

function LogTable({ rows, showWho }: { rows: ReturnType<typeof recentLog>; showWho: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t align-top">
              <td className="py-1 pr-3 whitespace-nowrap">{stamp(r.at)}</td>
              {showWho && <td className="pr-3">{r.who}</td>}
              <td className="pr-3">{r.kind}</td>
              <td className="pr-3">
                {r.status}
                {r.skipReason ? `: ${r.skipReason}` : ""}
                {r.clickedAt ? " · clicked" : ""}
                {r.returnedAt ? " · returned" : ""}
              </td>
              <td className="text-muted-foreground">{r.subject ?? (r.facts ?? []).join("; ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
