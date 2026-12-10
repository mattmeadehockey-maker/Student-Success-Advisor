import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isVisitorDemoActive } from "@/shared/data/demo";
import { demoSettingsAccess } from "@/shared/lib/demo-settings";
import { DemoExplainer } from "@/features/demo/components/demo-explainer";

/**
 * Settings is for real accounts. Someone in a demo may open the safe pages (grades and GPA, the look and notifications),
 * sees a read-only explainer where a page needs a real account (course site, AI key, uploads), and is sent to the demo
 * notice for the rest.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <DemoAware>{children}</DemoAware>
    </Suspense>
  );
}

async function DemoAware({ children }: { children: React.ReactNode }) {
  if (!(await isVisitorDemoActive())) return children;
  const path = (await headers()).get("x-ssa-path") ?? "";
  const access = demoSettingsAccess(path);
  if (access === "closed") redirect("/demo/read-only");
  if (access === "explain") return <DemoExplainer path={path} />;
  return children;
}
