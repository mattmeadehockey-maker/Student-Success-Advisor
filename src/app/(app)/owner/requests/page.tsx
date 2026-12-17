import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireOwner } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { ApproveForm, DeclineForm, InviteAdministratorForm } from "@/features/admin/request-forms";
import { listRequests } from "@/shared/institution/requests";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Requests" };

export default function RequestsPage() {
  return (
    <Suspense fallback={<Loading label="the requests" />}>
      <Requests />
    </Suspense>
  );
}

async function Requests() {
  await requireOwner();
  const all = listRequests(db);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Institutions that asked for access from the public form. Approving makes the institution as a free pilot; then
        invite its primary Administrator.
      </p>
      {all.length === 0 && <p className="text-sm text-muted-foreground">No requests yet.</p>}
      {all.map((r) => (
        <Card key={r.id} size="sm">
          <CardHeader>
            <CardTitle>
              {r.institutionName}{" "}
              <span className="text-xs font-normal text-muted-foreground">{r.status === "new" ? "new" : r.status}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {r.contactName}
              {r.contactRole ? `, ${r.contactRole}` : ""} · {r.contactEmail}
              {r.approxStudents ? ` · about ${r.approxStudents} students` : ""}
              {r.emailDomain ? ` · ${r.emailDomain}` : ""} · {r.createdAt.toLocaleDateString("en-US")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {r.message && <p className="whitespace-pre-line">{r.message}</p>}
            {r.status === "new" && (
              <>
                <ApproveForm requestId={r.id} seats={r.approxStudents} />
                <DeclineForm requestId={r.id} />
              </>
            )}
            {r.status === "approved" && r.institutionId && (
              <InviteAdministratorForm institutionId={r.institutionId} email={r.contactEmail} />
            )}
            {r.status === "declined" && r.declineNote && (
              <p className="text-xs text-muted-foreground">Note: {r.declineNote}</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
