import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { db } from "@/shared/db/client";
import { InstitutionAiKeyForm } from "@/features/admin/institution-forms";
import { CanvasSettings, SsoSettings, WorkdaySettings } from "@/features/institution-setup/forms";
import { SetupLinkForm } from "@/features/institution-setup/link-form";
import { connectionInfo } from "@/shared/institution/connections";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function ConnectionsPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the connections" />}>
      <Connections params={params} />
    </Suspense>
  );
}

async function Connections({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  const aiKey = connectionInfo(db, s.id, "gemini");
  const sso = connectionInfo(db, s.id, "sso");
  const canvas = connectionInfo(db, s.id, "canvas");
  const wd = connectionInfo(db, s.id, "workday");
  const callback = `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/sso/callback`;
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>School sign-in (Microsoft)</CardTitle>
          <CardDescription className="text-xs">
            Redirect address for the institution&apos;s app registration: <code className="select-all">{callback}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5 text-sm">
          <SsoSettings
            who={{ institutionId: s.id }}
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
          <p className="text-xs text-muted-foreground">Status: {sso?.status ?? "not set up"}</p>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Canvas address</CardTitle>
        </CardHeader>
        <CardContent>
          <CanvasSettings who={{ institutionId: s.id }} baseUrl={String(canvas?.config.baseUrl ?? "")} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Workday report</CardTitle>
        </CardHeader>
        <CardContent>
          <WorkdaySettings
            who={{ institutionId: s.id }}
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
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Institution AI key</CardTitle>
          <CardDescription className="text-xs">
            Students use this key after their own and before the site&apos;s, within the monthly allowance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InstitutionAiKeyForm
            institutionId={s.id}
            keySet={!!aiKey?.secretSet}
            monthlyCap={s.aiMonthlyCapPerStudent}
          />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Let the institution&apos;s IT enter these themselves</CardTitle>
        </CardHeader>
        <CardContent>
          <SetupLinkForm institutionId={s.id} />
        </CardContent>
      </Card>
    </div>
  );
}
