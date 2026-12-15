import { desc } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { db } from "@/shared/db/client";
import { emailCampaigns } from "@/shared/db/schema";
import { saveCampaign, sendCampaignNow, testCampaign } from "@/features/email/campaign-actions";
import { resolveAudience } from "@/features/email/campaigns";
import { STAGES, STAGE_LABELS } from "@/features/email/segments";
import { getEngineMode } from "@/features/email/settings";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function BroadcastsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading label="broadcasts" />}>
      <Broadcasts searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Broadcasts({ searchParams }: Props) {
  const sp = await searchParams;
  const selected = one(sp.c);
  const all = db.select().from(emailCampaigns).orderBy(desc(emailCampaigns.createdAt)).limit(20).all();
  const c = selected ? all.find((x) => x.id === selected) : undefined;
  const mode = getEngineMode(db);
  const audience = c ? resolveAudience(db, c.audience) : [];
  const err = one(sp.err);
  const note = err
    ? err === "confirm"
      ? "That didn't match, so nothing was sent."
      : err
    : one(sp.done)
      ? `Done: ${one(sp.done)} recipients.`
      : one(sp.test)
        ? one(sp.test) === "sent"
          ? "Test sent to your own address."
          : "The test failed to send."
        : one(sp.saved)
          ? "Saved."
          : "";
  const locked = !!c && c.status !== "draft";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 text-sm">
        <Link href="/owner/email" className="underline">
          Back to email
        </Link>
        <Link href="/owner/email/broadcasts" className="underline">
          New broadcast
        </Link>
      </div>
      {note && <p className="rounded-md border px-3 py-2 text-sm">{note}</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <form action={saveCampaign} className="space-y-3 text-sm">
          <input type="hidden" name="id" value={c?.id ?? ""} />
          <h2 className="text-lg font-semibold">{c ? "Edit broadcast" : "New broadcast"}</h2>
          <Field label="Name (only you see it)">
            <Input name="name" defaultValue={c?.name} />
          </Field>
          <Field label="Subject">
            <Input name="subject" required defaultValue={c?.subject} />
          </Field>
          <Field label="Preview line">
            <Input name="preheader" defaultValue={c?.preheader} />
          </Field>
          <Field label="Message (blank line between paragraphs)">
            <textarea
              name="body"
              required
              rows={7}
              defaultValue={c?.body}
              className="w-full rounded-md border bg-background p-2"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Button text">
              <Input name="ctaLabel" defaultValue={c?.ctaLabel} />
            </Field>
            <Field label="Button goes to (a page on the site)">
              <Input name="ctaPath" defaultValue={c?.ctaPath ?? "/"} />
            </Field>
          </div>
          <fieldset className="space-y-1">
            <legend className="font-medium">Who (none ticked = everyone)</legend>
            <div className="flex flex-wrap gap-3">
              {STAGES.map((s) => (
                <label key={s} className="flex items-center gap-1">
                  <input type="checkbox" name="stage" value={s} defaultChecked={c?.audience.stages.includes(s)} />
                  {STAGE_LABELS[s]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Only with tags (comma separated)">
              <Input name="tags" defaultValue={c?.audience.tags.join(", ")} />
            </Field>
            <Field label="Leave out tags">
              <Input name="excludeTags" defaultValue={c?.audience.excludeTags.join(", ")} />
            </Field>
          </div>
          <Button type="submit" disabled={locked}>
            Save draft
          </Button>
        </form>

        <aside className="space-y-4 text-sm">
          {c ? (
            <>
              <p>
                Reaches <b>{audience.length}</b> people now (anyone who opted out, paused or unsubscribed is left out).
                Engine mode: <b>{mode.replace("_", " ")}</b>.
              </p>
              {c.status === "sent" ? (
                <p>
                  Sent {c.sentAt?.toLocaleString("en-US")} to {c.recipientCount} people.
                </p>
              ) : (
                <>
                  <form action={testCampaign}>
                    <input type="hidden" name="id" value={c.id} />
                    <Button type="submit" variant="outline" size="sm">
                      Send a test to me
                    </Button>
                  </form>
                  <form action={sendCampaignNow} className="space-y-2">
                    <input type="hidden" name="id" value={c.id} />
                    <label className="grid gap-1">
                      <span>
                        Type <code>SEND {audience.length}</code> to send for real
                      </span>
                      <Input name="confirm" autoComplete="off" />
                    </label>
                    <Button type="submit" size="sm" disabled={mode === "off"}>
                      Send to {audience.length}
                    </Button>
                    {mode === "off" && <p className="text-muted-foreground">Turn the engine on first.</p>}
                  </form>
                </>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">Save a draft to test it and see who it reaches.</p>
          )}
          <div>
            <h3 className="mb-1 font-medium">Past and draft</h3>
            <ul className="space-y-1">
              {all.map((x) => (
                <li key={x.id}>
                  <Link href={`/owner/email/broadcasts?c=${x.id}`} className="underline">
                    {x.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">{x.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
