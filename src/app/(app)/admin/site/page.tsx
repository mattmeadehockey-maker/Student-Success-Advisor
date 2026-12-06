import path from "node:path";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { listAdminEvents, siteCounts } from "@/shared/auth/admin-store";
import { listInvites } from "@/shared/auth/invites";
import { currentSignupPolicy, signupPolicyIsStored } from "@/shared/auth/site-settings";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { defaultDbPath } from "@/shared/db/connection";
import { emailConfig } from "@/shared/email/config";
import { listBackups } from "@/features/data/lib/backup";
import { CreateInviteForm, RevokeInviteButton, SignupModeForm } from "@/features/admin/admin-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminSitePage() {
  return (
    <Suspense fallback={<Loading label="site settings" />}>
      <Site />
    </Suspense>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

async function Site() {
  await requireAdmin();
  const { timezone } = await getCurrentStudent();
  const fmt = (d: Date) =>
    d.toLocaleString("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  const counts = siteCounts(db);
  const mode = currentSignupPolicy(db);
  const fromEnv = !signupPolicyIsStored(db);
  const invites = listInvites(db);
  const backups = listBackups(path.join(path.dirname(defaultDbPath()), "backups"));
  const email = emailConfig();
  const events = listAdminEvents(db, 30);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>At a glance</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Accounts" value={counts.accounts} />
            <Stat label="Email confirmed" value={counts.verified} />
            <Stat label="Sign-ups, last 7 days" value={counts.signupsLast7Days} />
            <Stat label="Active, last 7 days" value={counts.activeLast7Days} />
          </dl>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Who can sign up</CardTitle>
          <CardDescription className="text-xs">
            {fromEnv
              ? "Set by ALLOW_SIGNUPS in fly.toml until you save a choice here."
              : "Saved here; takes effect at once."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignupModeForm mode={mode} />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Server</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y text-sm">
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Email sending</dt>
              <dd className="text-right font-medium">
                {email.apiKey ? "Set up" : "Not set up: RESEND_API_KEY is missing"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Emails come from</dt>
              <dd className="text-right font-medium break-all">{email.from}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Links in emails go to</dt>
              <dd className="text-right font-medium break-all">{email.appUrl}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-muted-foreground">Latest backup</dt>
              <dd className="text-right font-medium">
                {backups[0] ? `${backups[0]} (${backups.length} kept)` : "None yet"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Invites</CardTitle>
          <CardDescription className="text-xs">
            One-time sign-up codes, needed only while sign-ups are invite only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <CreateInviteForm />
          {invites.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                  <span>
                    <span className="font-medium">{i.label}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      {i.status === "used"
                        ? `used${i.usedBy ? ` by ${i.usedBy}` : ""}`
                        : i.status === "expired"
                          ? "expired"
                          : `unused, until ${fmt(i.expiresAt)}`}
                    </span>
                  </span>
                  {i.status === "unused" && <RevokeInviteButton inviteId={i.id} />}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Admin log</CardTitle>
          <CardDescription className="text-xs">What admins did here, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {events.map((e) => (
                <li key={e.id}>
                  <span className="text-xs text-muted-foreground tabular-nums">{fmt(e.createdAt)}</span>{" "}
                  <span className="font-medium">{e.actorName}</span> {e.action}
                  {e.target ? `: ${e.target}` : ""}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
