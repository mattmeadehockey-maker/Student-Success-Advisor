"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const BY_PART: Record<string, string> = {
  links: "/settings/canvas",
  api: "/settings/ai",
  upload: "/settings/uploads",
  uploaded: "/settings/uploads",
  data: "/settings/data",
};

/** Sends an old /settings/connections#part link to the page that part now lives on, keeping any ?query. */
export function ConnectionsForwarder() {
  const router = useRouter();
  useEffect(() => {
    const part = window.location.hash.slice(1);
    const page = BY_PART[part] ?? "/settings/canvas";
    router.replace(`${page}${window.location.search}${part === "uploaded" ? "#uploaded" : ""}`);
  }, [router]);
  return <p className="text-sm text-muted-foreground">Opening settings…</p>;
}
