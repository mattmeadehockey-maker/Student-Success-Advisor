import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Old addresses: the timeline became the Calendar, and syllabi are uploaded in Settings.
  // Query strings (?view=list, ?course=…) carry over.
  async redirects() {
    return [
      { source: "/timeline", destination: "/", permanent: false },
      { source: "/syllabus/new", destination: "/settings/syllabi", permanent: false },
    ];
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
