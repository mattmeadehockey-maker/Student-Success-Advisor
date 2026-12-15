import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/shared/db/client";
import { CanvasSettings, SsoSettings, WorkdaySettings } from "@/features/institution-setup/forms";
import { connectionInfo } from "@/shared/institution/connections";
import { institutionForSetupToken } from "@/shared/institution/setup-link";
import { Loading } from "@/shared/app-shell/no-data";

export const metadata: Metadata = { title: "Institution setup", robots: { index: false, follow: false } };

export default function InstitutionSetupPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<Loading label="the setup page" />}>
      <Setup params={params} />
    </Suspense>
  );
}

async function Setup({ params }: { params: Promise<{ token: string }> }) {
  await connection(); // the link's expiry check reads the clock, so render at request time
  const { token } = await params;
  const institution = institutionForSetupToken(db, token);
  if (!institution) notFound();
  const sso = connectionInfo(db, institution.id, "sso");
  const canvas = connectionInfo(db, institution.id, "canvas");
  const wd = connectionInfo(db, institution.id, "workday");
  const redirect = `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/sso/callback`;
  const who = { token } as const;
  return (
    <main className="mx-auto max-w-3xl space-y-8 p-6 text-sm">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-semibold">Set up {institution.name}</h1>
        <p className="text-muted-foreground">
          Student Success Advisor only reads grades and degree progress. It never registers, drops or changes anything
          in your systems. Everything below is optional except sign-in. Secrets are encrypted when saved and never shown
          again.
        </p>
      </header>
      <section className="space-y-2">
        <h2 className="font-medium">1. Microsoft sign-in</h2>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>In Microsoft Entra, register a new application (single tenant, accounts in this directory only).</li>
          <li>
            Add a Web redirect address: <code className="select-all">{redirect}</code>
          </li>
          <li>Under Certificates &amp; secrets, make a client secret and copy its Value.</li>
          <li>
            Under API permissions, the delegated Microsoft Graph permissions openid, profile and email are enough. Grant
            admin consent if your tenant requires it.
          </li>
          <li>
            Optional: to make advisors sign in as advisors, add a groups claim to the token and paste that group&apos;s
            object id below.
          </li>
        </ol>
        <SsoSettings
          who={who}
          current={
            sso
              ? {
                  tenantId: String(sso.config.tenantId ?? ""),
                  clientId: String(sso.config.clientId ?? ""),
                  advisorGroupId: String(sso.config.advisorGroupId ?? ""),
                  secretSet: sso.secretSet,
                }
              : null
          }
        />
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">2. Canvas (optional)</h2>
        <p className="text-muted-foreground">
          Your Canvas address, so students from your institution start with it filled in.
        </p>
        <CanvasSettings who={who} baseUrl={String(canvas?.config.baseUrl ?? "")} />
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">3. Workday report (optional, later)</h2>
        <p className="text-muted-foreground">
          A read-only custom report published as a web service, and an integration system user allowed to run only that
          report. We test it once, with no student, to confirm access.
        </p>
        <WorkdaySettings
          who={who}
          current={
            wd
              ? {
                  reportUrl: String(wd.config.reportUrl ?? ""),
                  username: String(wd.config.username ?? ""),
                  studentParam: String(wd.config.studentParam ?? "Student"),
                  secretSet: wd.secretSet,
                  status: wd.status,
                }
              : null
          }
        />
      </section>
    </main>
  );
}
