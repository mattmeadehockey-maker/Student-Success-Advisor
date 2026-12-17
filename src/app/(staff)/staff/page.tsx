import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentStaff, staffHome } from "@/shared/auth/guards";

/** Where a staff account lands after signing in: its own home, by role and status. Students get a 404. */
export default function StaffRouter() {
  return (
    <Suspense fallback={null}>
      <StaffRedirect />
    </Suspense>
  );
}

async function StaffRedirect() {
  const me = await currentStaff();
  redirect(staffHome(me.staff));
  return null;
}
