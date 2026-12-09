import { Suspense } from "react";
import { flyMachines, resendStatus } from "@/shared/connections/providers";
import { connectionToken, flyAppName, isConnected } from "@/shared/connections/store";
import { db } from "@/shared/db/client";
import { getSecretKey } from "@/shared/secrets/key";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { ConnectionForm, RestartSiteButton } from "./admin-forms";

const Dot = ({ ok }: { ok: boolean }) => (
  <span aria-hidden className={`mr-1.5 inline-block size-2 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
);

async function FlyStatus() {
  const token = connectionToken(db, "fly", getSecretKey());
  if (!token)
    return <p className="text-sm text-muted-foreground">Not connected yet. Save a key below to see the server.</p>;
  const r = await flyMachines(token, flyAppName(db));
  if (!r.ok) return <p className="text-sm text-destructive">{r.message}</p>;
  return (
    <div className="space-y-2">
      <ul className="space-y-1 text-sm">
        {r.machines.map((m) => (
          <li key={m.id}>
            <Dot ok={m.state === "started"} />
            Server {m.id.slice(0, 6)}: {m.state === "started" ? "running" : m.state}
            {m.region && ` · ${m.region}`}
            {m.updatedAt && ` · changed ${new Date(m.updatedAt).toLocaleDateString("en-US")}`}
          </li>
        ))}
      </ul>
      <RestartSiteButton />
    </div>
  );
}

async function ResendCard() {
  const key = connectionToken(db, "resend", getSecretKey());
  if (!key) return <p className="text-sm text-muted-foreground">Not connected yet. Save a full-access key below.</p>;
  const r = await resendStatus(key);
  if (!r.ok) return <p className="text-sm text-destructive">{r.message}</p>;
  return (
    <div className="space-y-1 text-sm">
      {r.domains.length === 0 && <p className="text-muted-foreground">No sending domain set up in Resend.</p>}
      {r.domains.map((d) => (
        <p key={d.name}>
          <Dot ok={d.status === "verified"} />
          {d.name}: {d.status === "verified" ? "verified, email can be sent" : `${d.status} (finish setup in Resend)`}
        </p>
      ))}
      {r.recent && (
        <p className="text-muted-foreground">
          Last {r.recent.total} emails: {r.recent.bounced} bounced, {r.recent.complained} marked as spam.
        </p>
      )}
    </div>
  );
}

/** Fly and Resend at a glance, with where to paste their keys. Rendered only for admins. */
export function ProviderCards() {
  const flyApp = flyAppName(db);
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Fly (the server)</CardTitle>
          <CardDescription className="text-xs">
            Use a key limited to this one app (<code>fly tokens create deploy -a {flyApp}</code>). The only change the
            site ever makes with it is the restart button.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={<p className="text-sm text-muted-foreground">Checking Fly…</p>}>
            <FlyStatus />
          </Suspense>
          <ConnectionForm
            provider="fly"
            saved={isConnected(db, "fly")}
            app={flyApp}
            tokenHelp="paste the app-limited key"
          />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Resend (email)</CardTitle>
          <CardDescription className="text-xs">
            Looking at your domain and bounces needs a full-access key; it is only used to read.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={<p className="text-sm text-muted-foreground">Checking Resend…</p>}>
            <ResendCard />
          </Suspense>
          <ConnectionForm provider="resend" saved={isConnected(db, "resend")} tokenHelp="paste a full-access key" />
        </CardContent>
      </Card>
    </>
  );
}
