import type { NextConfig } from "next";
import { securityHeaders } from "./src/shared/lib/security-headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Don't announce the framework and version on every response.
  poweredByHeader: false,
  // Old addresses keep working. The timeline became the Calendar, which moved from / to the Planner when / became
  // Home; syllabi are uploaded in Settings (now Links & API connectors); Plan became the Dashboard's tabs and then the Planner's; Statistics was
  // split between Home, the Planner and Settings; Insights and Data moved into the Planner and Settings.
  // Query strings (?view=list, ?course=…, ?semester=…) carry over.
  async redirects() {
    const planTab = { type: "query" as const, key: "tab", value: "(?<tab>week|month|semester)" };
    return [
      { source: "/timeline", destination: "/planner/calendar", permanent: false },
      // Old Calendar links: "/?view=list" and "/?month=2026-09" still open the Calendar. A bare "/" is Home.
      { source: "/", has: [{ type: "query", key: "view" }], destination: "/planner/calendar", permanent: false },
      { source: "/", has: [{ type: "query", key: "month" }], destination: "/planner/calendar", permanent: false },
      { source: "/calendar", destination: "/planner/calendar", permanent: false },
      // Syllabi, the transcript, the course site and the API keys now share one Settings page.
      { source: "/syllabus/new", destination: "/settings/connections#upload", permanent: false },
      { source: "/settings/syllabi", destination: "/settings/connections#upload", permanent: false },
      { source: "/settings/transcript", destination: "/settings/connections#upload", permanent: false },
      { source: "/settings/canvas", destination: "/settings/connections#links", permanent: false },
      // The plan tabs: /courses?tab=week (Dashboard) and /plan?tab=month (older) open the Planner's page for them.
      { source: "/courses", has: [planTab], destination: "/planner/plan?view=:tab", permanent: false },
      { source: "/plan", has: [planTab], destination: "/planner/plan?view=:tab", permanent: false },
      { source: "/plan", destination: "/planner/plan", permanent: false },
      // The Planner opens on the Calendar; its week, month and semester pages are views of one Plan page.
      { source: "/planner", destination: "/planner/calendar", permanent: false },
      { source: "/planner/:view(week|month|semester)", destination: "/planner/plan?view=:view", permanent: false },
      // Insights is the Planner's third tab (Records joined Trends; Lost points joined the drivers).
      { source: "/insights", destination: "/planner/insights", permanent: false },
      { source: "/insights/trends", destination: "/planner/insights#trends", permanent: false },
      { source: "/insights/records", destination: "/planner/insights#trends", permanent: false },
      { source: "/insights/drivers", destination: "/planner/insights#drivers", permanent: false },
      { source: "/insights/lost-points", destination: "/planner/insights#drivers", permanent: false },
      // The old Statistics page, in both of its old places, and Data (now a section of the Settings page).
      { source: "/statistics", destination: "/planner/insights", permanent: false },
      { source: "/insights/statistics", destination: "/planner/insights", permanent: false },
      { source: "/data", destination: "/settings/connections#data", permanent: false },
    ];
  },
  async headers() {
    // The syllabus PDF route is left out of the policy: browsers' built-in PDF viewers don't cope with a
    // locked-down Content-Security-Policy, and the route sets its own nosniff and no-store headers.
    return [{ source: "/((?!syllabus/[^/]+/pdf).*)", headers: securityHeaders(process.env.NODE_ENV === "production") }];
  },
  experimental: {
    // Syllabus PDFs are uploaded through a server action (limit checked again
    // in the action: 10 MB). The default action body limit is 1 MB.
    serverActions: { bodySizeLimit: "11mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
