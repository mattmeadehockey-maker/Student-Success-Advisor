import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { EndLicenseForm } from "@/features/admin/institution-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function LicensePage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the license" />}>
      <License params={params} />
    </Suspense>
  );
}

async function License({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>License</CardTitle>
        <CardDescription className="text-xs">
          {s.status === "ended" || s.status === "closed"
            ? "This license has ended."
            : s.status === "closing"
              ? `This license is ending. Everything at ${s.name} is deleted on ${s.deleteAfter?.toLocaleDateString("en-US")}.`
              : "Ending the license emails everyone a download link. Staff become read only; students keep using the app. After 30 days every account and all data at the institution is deleted. This cannot be undone."}
        </CardDescription>
      </CardHeader>
      {(s.status === "pilot" || s.status === "licensed") && (
        <CardContent>
          <EndLicenseForm institutionId={s.id} name={s.name} />
        </CardContent>
      )}
    </Card>
  );
}
