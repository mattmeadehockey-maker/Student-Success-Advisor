import type { NextConfig } from "next";
import { securityHeaders } from "./src/shared/lib/security-headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Don't announce the framework and version on every response.
  poweredByHeader: false,
  // Old addresses keep working. The Calendar is its own page at /calendar; the Plan pages and their study plan were
  // removed, so their links open the Calendar. Courses and Progress are tabs of the Gradebook. Syllabi are uploaded in
  // Settings. Insights and Statistics were removed: the Advisor chat answers those questions.
  // Query strings (?view=list, ?month=…, ?semester=…) carry over.
  async redirects() {
    const planTab = { type: "query" as const, key: "tab", value: "(?<tab>week|month|semester)" };
    const progressTab = { type: "query" as const, key: "tab", value: "(?<tab>gpa)" };
    const habitsTab = { type: "query" as const, key: "tab", value: "habits" };
    return [
      { source: "/timeline", destination: "/calendar", permanent: false },
      // Old Calendar links: "/?view=list" and "/?month=2026-09" still open the Calendar. A bare "/" is the Advisor.
      { source: "/", has: [{ type: "query", key: "view" }], destination: "/calendar", permanent: false },
      { source: "/", has: [{ type: "query", key: "month" }], destination: "/calendar", permanent: false },
      { source: "/planner", destination: "/calendar", permanent: false },
      { source: "/planner/calendar", destination: "/calendar", permanent: false },
      // Syllabi and the transcript are uploaded on Settings → Uploads.
      { source: "/syllabus/new", destination: "/settings/uploads", permanent: false },
      { source: "/settings/syllabi", destination: "/settings/uploads", permanent: false },
      { source: "/settings/transcript", destination: "/settings/uploads", permanent: false },
      // The Plan pages (week, month, semester) and their preferences were removed.
      { source: "/courses", has: [planTab], destination: "/calendar", permanent: false },
      { source: "/plan", destination: "/calendar", permanent: false },
      { source: "/planner/plan", destination: "/calendar", permanent: false },
      { source: "/planner/:view(week|month|semester)", destination: "/calendar", permanent: false },
      { source: "/settings/plan", destination: "/settings", permanent: false },
      // Courses and Progress became the Gradebook's tabs. Course pages keep their /courses/<id> address.
      { source: "/courses", destination: "/gradebook", permanent: false },
      { source: "/progress", has: [progressTab], destination: "/gradebook?tab=:tab", permanent: false },
      { source: "/progress", destination: "/gradebook?tab=gpa", permanent: false },
      // The Habits tab became the Advisor's daily habit.
      { source: "/gradebook", has: [habitsTab], destination: "/gradebook?tab=gpa", permanent: false },
      // Insights and the old Statistics page were removed: the Advisor chat answers those questions.
      { source: "/planner/insights", destination: "/", permanent: false },
      { source: "/insights", destination: "/", permanent: false },
      { source: "/insights/:path*", destination: "/", permanent: false },
      { source: "/statistics", destination: "/", permanent: false },
      // Data checks are on Settings → Data & backups.
      { source: "/data", destination: "/settings/data", permanent: false },
      // Organizations became Institutions and the Admin pages became the Owner pages. Links in old emails still work,
      // and setup links already sent to a school's IT contact keep opening.
      { source: "/admin/schools/:path*", destination: "/owner/institutions/:path*", permanent: false },
      { source: "/admin/schools", destination: "/owner/institutions", permanent: false },
      { source: "/admin/:path*", destination: "/owner/:path*", permanent: false },
      { source: "/admin", destination: "/owner", permanent: false },
      { source: "/school-setup/:token", destination: "/institution-setup/:token", permanent: false },
    ];
  },
  async headers() {
    // The syllabus PDF route is left out of the policy: browsers' built-in PDF viewers don't cope with a
    // locked-down Content-Security-Policy, and the route sets its own nosniff and no-store headers.
    return [{ source: "/((?!(?:syllabus|files)/[^/]+/pdf).*)", headers: securityHeaders(process.env.NODE_ENV === "production") }];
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
