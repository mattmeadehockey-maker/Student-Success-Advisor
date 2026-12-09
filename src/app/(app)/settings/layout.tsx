import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isVisitorDemoActive } from "@/shared/data/demo";

/** Settings is for real accounts: someone in the public demo is sent to the demo notice instead. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <DemoGate />
      </Suspense>
      {children}
    </>
  );
}

async function DemoGate() {
  if (await isVisitorDemoActive()) redirect("/demo/read-only");
  return null;
}
