import type { NextConfig } from "next";
import { securityHeaders } from "./src/shared/lib/security-headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Don't announce the framework and version on every response.
  poweredByHeader: false,
  // Old addresses: the timeline became the Calendar, syllabi are uploaded in Settings, and Plan moved to the Dashboard.
  // Query strings (?view=list, ?course=…) carry over.
  async redirects() {
    return [
      { source: "/timeline", destination: "/", permanent: false },
      { source: "/syllabus/new", destination: "/settings/syllabi", permanent: false },
      // Plan became three tabs on the Dashboard. A bare /plan opens This week; /plan?tab=month keeps its tab.
      { source: "/plan", missing: [{ type: "query", key: "tab" }], destination: "/courses?tab=week", permanent: false },
      { source: "/plan", destination: "/courses", permanent: false },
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
