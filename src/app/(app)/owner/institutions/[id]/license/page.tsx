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
          {s.status === "ended"
            ? "This license has ended."
            : "Ending the license switches off the advisor view and removes every student from the institution. They keep their own accounts as individual students."}
        </CardDescription>
      </CardHeader>
      {s.status !== "ended" && (
        <CardContent>
          <EndLicenseForm institutionId={s.id} name={s.name} />
        </CardContent>
      )}
    </Card>
  );
}
