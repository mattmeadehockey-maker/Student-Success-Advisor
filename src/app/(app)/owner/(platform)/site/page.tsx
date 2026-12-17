import path from "node:path";
import { Suspense } from "react";
import { HealthStrip } from "@/features/admin/health-strip";
import { Loading } from "@/shared/app-shell/no-data";
import { requireOwner } from "@/shared/auth/admin";
import { listAdminEvents, siteCounts, siteInsights } from "@/shared/auth/admin-store";
import { listInvites } from "@/shared/auth/invites";
import {
  currentSignupPolicy,
  monitorLink,
  signupPolicyIsStored,
  supportText,
  supportTextIsCustom,
} from "@/shared/auth/site-settings";
import { adminStartDemo, exitDemo } from "@/shared/auth/admin-actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { isDemoActive } from "@/shared/data/demo";
import { Button } from "@/shared/ui/button";
import { db } from "@/shared/db/client";
import { defaultDbPath } from "@/shared/db/connection";
import { emailConfig } from "@/shared/email/config";
import { listBackups } from "@/features/data/lib/backup";
import { CLASS_YEAR_LABELS, HEARD_FROM_LABELS } from "@/features/home/lib/profile";
import { USAGE_LABELS } from "@/shared/usage/usage";
import {
  BackupNowButton,
  CreateInviteForm,
  MonitorLinkForm,
  SupportTextForm,
  RevokeInviteButton,
  SignupModeForm,
  TestEmailButton,
} from "@/features/admin/admin-forms";
import { ProviderCards } from "@/features/admin/provider-cards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminSitePage() {
  return (
    <Suspense fallback={<Loading label="site settings" />}>
      <Site />
    </Suspense>
  );
}

function Tally({ title, rows, empty }: { title: string; rows: { name: string; n: number }[]; empty: string }) {
  return (
    <div className="rounded-md border p-3">
      <h3 className="text-xs text-muted-foreground">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1 space-y-0.5 text-sm">
          {rows.slice(0, 8).map((r) => (
            <li key={r.name} className="flex justify-between gap-3">
              <span className="truncate">{r.name}</span>
              <span className="tabular-nums text-muted-foreground">{r.n}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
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
  await requireOwner();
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
  const insights = siteInsights(db);
  const pct = (n: number) => (counts.accounts ? `${Math.round((100 * n) / counts.accounts)}%` : "—");
  const mode = currentSignupPolicy(db);
  const fromEnv = !signupPolicyIsStored(db);
  const invites = listInvites(db);
  const backups = listBackups(path.join(path.dirname(defaultDbPath()), "backups"));
  const email = emailConfig();
  const events = listAdminEvents(db, 30);
  const demoOn = await isDemoActive();
  const monitor = monitorLink(db);
  const support = supportText(db);
  const supportCustom = supportTextIsCustom(db);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <nav aria-label="On this page" className="flex flex-wrap gap-x-4 gap-y-1 text-sm lg:col-span-2">
        <a href="#health" className="text-primary underline underline-offset-4">
          Health
        </a>
        <a href="#overview" className="text-primary underline underline-offset-4">
          Numbers
        </a>
        <a href="#access" className="text-primary underline underline-offset-4">
          Sign-ups and invites
        </a>
        <a href="#server" className="text-primary underline underline-offset-4">
          Server and monitoring
        </a>
        <a href="#students" className="text-primary underline underline-offset-4">
          Student safety and demo
        </a>
        <a href="#history" className="text-primary underline underline-offset-4">
          Owner log
        </a>
      </nav>

      <div id="health" className="scroll-mt-4 lg:col-span-2">
        <Suspense fallback={null}>
          <HealthStrip />
        </Suspense>
      </div>

      <div id="overview" className="scroll-mt-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-semibold">Numbers</h2>
        <p className="text-sm text-muted-foreground">How many people use the site and how far they get.</p>
      </div>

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

      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Setup and use</CardTitle>
          <CardDescription className="text-xs">
            How far new accounts get, and what they use. Use counts are simple per-day tallies (no content).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Time zone set" value={pct(insights.setup.timezone)} />
            <Stat label="Canvas connected" value={pct(insights.setup.canvas)} />
            <Stat label="Gemini key added" value={pct(insights.setup.gemini)} />
            <Stat label="Syllabus imported" value={pct(insights.setup.syllabus)} />
            <Stat label="Used a feature, 7 days" value={insights.weeklyUsers} />
          </dl>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tally
              title="Features used, last 7 days"
              rows={insights.features.map((x) => ({ name: USAGE_LABELS[x.feature], n: x.accounts }))}
              empty="No use yet."
            />
            <Tally title="Schools" rows={insights.schools} empty="Nobody has said yet." />
            <Tally
              title="Year"
              rows={insights.classYears.map((x) => ({
                name: CLASS_YEAR_LABELS[x.name as keyof typeof CLASS_YEAR_LABELS] ?? x.name,
                n: x.n,
              }))}
              empty="Nobody has said yet."
            />
            <Tally
              title="How they found you"
              rows={insights.heardFrom.map((x) => ({
                name: HEARD_FROM_LABELS[x.name as keyof typeof HEARD_FROM_LABELS] ?? x.name,
                n: x.n,
              }))}
              empty="Nobody has said yet."
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {insights.profilesAnswered} of {counts.accounts} answered the optional About-you card.
          </p>
        </CardContent>
      </Card>

      <div id="access" className="scroll-mt-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-semibold">Sign-ups and invites</h2>
        <p className="text-sm text-muted-foreground">Who is allowed to create an account.</p>
      </div>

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

      <div id="server" className="scroll-mt-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-semibold">Server and monitoring</h2>
        <p className="text-sm text-muted-foreground">Backups, email, AI providers and the outside monitor.</p>
      </div>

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
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3 border-t pt-3">
            <BackupNowButton />
            <TestEmailButton />
          </div>
        </CardContent>
      </Card>

      <ProviderCards />

      <Card size="sm">
        <CardHeader>
          <CardTitle>External monitor</CardTitle>
          <CardDescription className="text-xs">
            The site can&apos;t report that it is down, so a free outside service should watch{" "}
            <code className="break-all">{email.appUrl}/healthz</code> and email you. Setup steps are in the
            running-the-site guide.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {monitor ? (
            <a
              href={monitor}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium underline underline-offset-4"
            >
              Open your monitor
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">No monitor linked yet.</p>
          )}
          <MonitorLinkForm saved={monitor} />
        </CardContent>
      </Card>

      <div id="students" className="scroll-mt-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-semibold">Student safety and demo</h2>
        <p className="text-sm text-muted-foreground">What students in distress are shown, and the sample demo.</p>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Support contacts for students in distress</CardTitle>
          <CardDescription className="text-xs">
            If a student writes that they are struggling, the Advisor answers kindly, doesn&apos;t diagnose, shares this
            text and offers to keep helping with coursework.{" "}
            {supportCustom
              ? "Your own text is in use."
              : "The default is in use: add your school's counselling centre."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SupportTextForm saved={support} />
        </CardContent>
      </Card>

      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Demo mode</CardTitle>
          <CardDescription className="text-xs">
            Fills the site with fake classes so you can show it to friends. Your real data stays untouched and comes
            back when you exit; the fake data is deleted then.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {demoOn ? (
            <form action={exitDemo}>
              <Button type="submit" size="sm" variant="outline">
                Exit demo mode
              </Button>
            </form>
          ) : (
            <form action={adminStartDemo}>
              <Button type="submit" size="sm">
                Turn on demo mode
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <div id="history" className="scroll-mt-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-semibold">Owner log</h2>
        <p className="text-sm text-muted-foreground">What admins have changed recently.</p>
      </div>

      <Card size="sm" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Owner log</CardTitle>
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
