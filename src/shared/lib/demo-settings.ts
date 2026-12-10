/**
 * Which Settings pages a demo viewer may open. Pure, so it is tested on its own. A page is "open" (it works in the
 * sandbox), "explain" (a read-only page about what you would do there) or "closed" (sent to the demo notice).
 */
export type DemoSettingsAccess = "open" | "explain" | "closed";

export function demoSettingsAccess(pathname: string): DemoSettingsAccess {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (
    path === "/settings" ||
    path === "/settings/grading" ||
    path === "/settings/account" ||
    path === "/settings/alerts"
  )
    return "open";
  if (path === "/settings/canvas" || path === "/settings/ai" || path === "/settings/uploads") return "explain";
  return "closed";
}
