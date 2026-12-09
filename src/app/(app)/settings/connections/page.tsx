import type { Metadata } from "next";
import { ConnectionsForwarder } from "./forwarder";

export const metadata: Metadata = { title: "Settings" };

/**
 * The old "Links & API connectors" page, split on 2026-12-09 into Canvas & sync, AI key, Uploads and Data & backups.
 * Old links (in notifications, emails, bookmarks) end in #links, #api, #upload or #data, which only the browser sees,
 * so a small client step sends each to its new page.
 */
export default function ConnectionsPage() {
  return <ConnectionsForwarder />;
}
